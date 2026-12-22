import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  Calendar,
  CalendarCheck,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Clock,
  Eye,
  Hourglass,
  Menu,
  Pencil,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import AdminNotificationBell from "../../components/AdminNotificationBell";
import { API_BASE } from "../../services/api";
import {
  TIME_SLOTS,
  getTodayIsoDate,
  normalizeAppointmentStatus,
  readSavedAppointments,
  resolveStoreById,
  saveAppointmentsList,
  type AppointmentStatus,
  type StoreAppointment,
} from "../../utils/appointments";
import { confirmDialog } from "../../utils/notify";
import { normalizeSearchText } from "../../utils/productFilters";
import { HQ_STORE_LOCATIONS } from "../../utils/storeDirections";

type ConsultationTabKey = "all" | AppointmentStatus;

const ITEMS_PER_PAGE = 5;

function getAdminInitial(): string {
  try {
    const raw = sessionStorage.getItem("auth");
    if (!raw) return "A";
    const parsed = JSON.parse(raw) as {
      user?: { full_name?: string; fullName?: string; email?: string };
    };
    const name =
      parsed.user?.full_name ||
      parsed.user?.fullName ||
      parsed.user?.email ||
      "Admin";
    return name.trim().charAt(0).toUpperCase() || "A";
  } catch {
    return "A";
  }
}

function formatDateVi(isoDate?: string): string {
  if (!isoDate) return "—";
  if (isoDate.includes("-")) {
    const parts = isoDate.split("-");
    if (parts.length === 3) {
      return `${parts[2]}/${parts[1]}/${parts[0]}`;
    }
  }
  const d = new Date(isoDate);
  if (Number.isNaN(d.getTime())) return isoDate;
  return d.toLocaleDateString("vi-VN");
}

function getStatusBadgeMeta(status: AppointmentStatus): {
  label: string;
  className: string;
} {
  if (status === "confirmed") {
    return {
      label: "Đã xác nhận",
      className:
        "border border-emerald-200/80 bg-emerald-50 text-emerald-700",
    };
  }
  if (status === "completed") {
    return {
      label: "Hoàn thành",
      className: "border border-sky-200/80 bg-sky-50 text-sky-700",
    };
  }
  if (status === "cancelled") {
    return {
      label: "Đã hủy",
      className: "border border-red-200/80 bg-red-50 text-red-600",
    };
  }
  return {
    label: "Chờ xác nhận",
    className: "border border-amber-200/80 bg-amber-50 text-amber-700",
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const ConsultationManager = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [appointments, setAppointments] = useState<StoreAppointment[]>(() =>
    readSavedAppointments()
  );
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);

  const [activeTab, setActiveTab] = useState<ConsultationTabKey>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [branchFilter, setBranchFilter] = useState("all");
  const [selectedDateFilter, setSelectedDateFilter] = useState("");
  const [showDateFilter, setShowDateFilter] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [viewingAppointment, setViewingAppointment] =
    useState<StoreAppointment | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingCode, setEditingCode] = useState<string | null>(null);

  const [formState, setFormState] = useState({
    storeId: HQ_STORE_LOCATIONS[0].id,
    date: getTodayIsoDate(),
    timeSlot: TIME_SLOTS[0],
    staffNote: "",
    status: "pending" as AppointmentStatus,
  });

  const quickSearchRef = useRef<HTMLInputElement>(null);
  const todayIso = useMemo(() => getTodayIsoDate(), []);

  useEffect(() => {
    let cancelled = false;
    axios
      .get<{ status?: string }[]>(`${API_BASE}/orders/admin/all`)
      .then((res) => {
        if (cancelled) return;
        const ordersList = Array.isArray(res.data) ? res.data : [];
        setPendingOrdersCount(
          ordersList.filter(
            (order) => (order.status || "").toLowerCase() === "pending"
          ).length
        );
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const syncAppointments = () => {
      setAppointments(readSavedAppointments());
    };
    window.addEventListener("storage", syncAppointments);
    window.addEventListener("hq-appointments-updated", syncAppointments);
    return () => {
      window.removeEventListener("storage", syncAppointments);
      window.removeEventListener("hq-appointments-updated", syncAppointments);
    };
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        quickSearchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const counts = useMemo(() => {
    let pending = 0;
    let confirmed = 0;
    let completed = 0;
    let cancelled = 0;
    let today = 0;

    for (const appt of appointments) {
      const st = normalizeAppointmentStatus(appt.status);
      if (st === "pending") pending += 1;
      else if (st === "confirmed") confirmed += 1;
      else if (st === "completed") completed += 1;
      else cancelled += 1;

      if (appt.date === todayIso) {
        today += 1;
      }
    }

    return {
      all: appointments.length,
      pending,
      confirmed,
      completed,
      cancelled,
      today,
    };
  }, [appointments, todayIso]);

  const filteredAppointments = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchTerm.trim());

    return appointments.filter((appt) => {
      const st = normalizeAppointmentStatus(appt.status);
      if (activeTab !== "all" && st !== activeTab) return false;

      if (branchFilter !== "all" && appt.storeId !== branchFilter) {
        return false;
      }

      if (selectedDateFilter && appt.date !== selectedDateFilter) {
        return false;
      }

      if (normalizedQuery) {
        const fields = [
          appt.code,
          appt.fullName,
          appt.phone,
          appt.storeName,
          appt.service,
          appt.note || "",
        ].map((item) => normalizeSearchText(item));
        if (!fields.some((val) => val.includes(normalizedQuery))) {
          return false;
        }
      }

      return true;
    });
  }, [appointments, activeTab, branchFilter, selectedDateFilter, searchTerm]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredAppointments.length / ITEMS_PER_PAGE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedAppointments = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredAppointments.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredAppointments, safeCurrentPage]);

  const handleOpenEditModal = (appt: StoreAppointment) => {
    setEditingCode(appt.code);
    setFormState({
      storeId: appt.storeId || HQ_STORE_LOCATIONS[0].id,
      date: appt.date || getTodayIsoDate(),
      timeSlot: appt.timeSlot || TIME_SLOTS[0],
      staffNote: appt.staffNote || "",
      status: normalizeAppointmentStatus(appt.status),
    });
    setIsFormModalOpen(true);
  };

  const handleQuickStatusChange = async (
    appt: StoreAppointment,
    nextStatus: AppointmentStatus
  ) => {
    if (nextStatus === "cancelled") {
      const confirmed = await confirmDialog({
        title: "Hủy lịch tư vấn",
        message: `Bạn có chắc muốn hủy lịch hẹn ${appt.code} của khách ${appt.fullName}?`,
        confirmText: "Xác nhận hủy lịch",
        cancelText: "Giữ lại",
        variant: "danger",
      });
      if (!confirmed) return;
    }

    const updated = appointments.map((item) =>
      item.code === appt.code ? { ...item, status: nextStatus } : item
    );
    saveAppointmentsList(updated);
    setAppointments(updated);
    setViewingAppointment(null);

    const statusLabel = getStatusBadgeMeta(nextStatus).label;
    toast.success(`Đã chuyển lịch hẹn ${appt.code} sang "${statusLabel}".`);
  };

  const handleSaveAppointment = (event: FormEvent) => {
    event.preventDefault();
    if (!editingCode) return;
    const store = resolveStoreById(formState.storeId);

    const updated = appointments.map((item) =>
      item.code === editingCode
        ? {
            ...item,
            storeId: store.id,
            storeName: store.name,
            storeAddress: store.address,
            date: formState.date,
            timeSlot: formState.timeSlot.trim() || item.timeSlot,
            staffNote: formState.staffNote.trim(),
            status: formState.status,
          }
        : item
    );
    saveAppointmentsList(updated);
    setAppointments(updated);
    toast.success(`Đã cập nhật lịch hẹn ${editingCode}.`);
    setIsFormModalOpen(false);
  };

  const handleDelete = async (appt: StoreAppointment) => {
    const confirmed = await confirmDialog({
      title: "Xóa lịch tư vấn",
      message: `Bạn có chắc chắn muốn xóa lịch hẹn "${appt.code}" của khách hàng ${appt.fullName}?`,
      confirmText: "Xác nhận xóa",
      cancelText: "Hủy",
      variant: "danger",
    });
    if (!confirmed) return;

    const updated = appointments.filter((item) => item.code !== appt.code);
    saveAppointmentsList(updated);
    setAppointments(updated);
    toast.success(`Đã xóa lịch hẹn ${appt.code}.`);
  };

  const handleExportCsv = () => {
    if (filteredAppointments.length === 0) {
      toast.info("Không có lịch tư vấn nào để xuất.");
      return;
    }
    const headers = [
      "Mã lịch",
      "Khách hàng",
      "Số điện thoại",
      "Ngày hẹn",
      "Khung giờ",
      "Chi nhánh",
      "Nhu cầu tư vấn",
      "Trạng thái",
      "Ghi chú",
    ];
    const rows = filteredAppointments.map((appt) => [
      appt.code,
      appt.fullName,
      appt.phone,
      formatDateVi(appt.date),
      appt.timeSlot,
      appt.storeName,
      appt.service,
      getStatusBadgeMeta(normalizeAppointmentStatus(appt.status)).label,
      appt.note || "",
    ]);

    const csv =
      "\uFEFF" +
      [headers, ...rows]
        .map((line) => line.map(escapeCsvCell).join(","))
        .join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `lich-tu-van-${todayIso}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất danh sách ${filteredAppointments.length} lịch hẹn.`);
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);
  const rangeStart =
    filteredAppointments.length === 0
      ? 0
      : (safeCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * ITEMS_PER_PAGE,
    filteredAppointments.length
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={pendingOrdersCount}
        pendingConsultationsCount={counts.pending}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAE8E3] bg-[#FAF9F6] px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Mở menu quản trị"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-black tracking-tight text-[#141414] md:text-2xl">
                QUẢN LÝ LỊCH TƯ VẤN
              </h1>
              <p className="mt-0.5 text-xs text-neutral-500">
                Tiếp nhận, xác nhận và theo dõi lịch hẹn tư vấn tại cửa hàng
                H&amp;Q Store
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                ref={quickSearchRef}
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm nhanh..."
                className="w-56 rounded-full border border-[#EAE8E3] bg-white py-2 pl-9 pr-12 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[#EAE8E3] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-400">
                ⌘K
              </span>
            </div>

            <AdminNotificationBell pendingOrdersCount={pendingOrdersCount} />

            <button
              type="button"
              onClick={() => navigate("/admin/profile")}
              title="Tài khoản quản trị"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-linear-to-br from-rose-200 to-amber-100 text-xs font-bold text-[#141414] ring-1 ring-[#EAE8E3] transition hover:opacity-90"
            >
              {adminInitial}
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8">
          <div className="mx-auto max-w-[1440px] space-y-5">
            {/* 4 KPI Summary Cards */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              <button
                type="button"
                onClick={() => {
                  setActiveTab("all");
                  setSelectedDateFilter("");
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-neutral-300"
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Tổng lịch hẹn
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/70 bg-indigo-50 text-indigo-600">
                    <Calendar className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {counts.all}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  TỔNG ĐẶT LỊCH
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("pending");
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-amber-200"
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Chờ xác nhận
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50/80 text-amber-700">
                    <Hourglass className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-3xl font-black tracking-tight text-[#141414]">
                    {counts.pending}
                  </span>
                  <span className="rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                    Chờ duyệt
                  </span>
                </div>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  CẦN DUYỆT NGAY
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("all");
                  setSelectedDateFilter((prev) =>
                    prev === todayIso ? "" : todayIso
                  );
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  selectedDateFilter === todayIso
                    ? "border-emerald-400 bg-emerald-50/30"
                    : "border-[#EAE8E3] bg-white hover:border-emerald-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Hôm nay
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-600">
                    <CalendarCheck className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {counts.today}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  LỊCH HẸN TRONG NGÀY
                </p>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveTab("completed");
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-neutral-300"
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Đã hoàn thành
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/70 bg-rose-50 text-rose-500">
                    <CheckCircle2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {counts.completed}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  ĐÃ TƯ VẤN
                </p>
              </button>
            </section>

            {/* Main Table Card */}
            <section className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs">
              {/* Status Tabs */}
              <div className="px-5 pt-4">
                <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-1">
                  {(
                    [
                      { key: "all", label: `Tất cả (${counts.all})` },
                      {
                        key: "pending",
                        label: `Chờ xác nhận (${counts.pending})`,
                      },
                      {
                        key: "confirmed",
                        label: `Đã xác nhận (${counts.confirmed})`,
                      },
                      {
                        key: "completed",
                        label: `Hoàn thành (${counts.completed})`,
                      },
                      {
                        key: "cancelled",
                        label: `Đã hủy (${counts.cancelled})`,
                      },
                    ] as const
                  ).map((tab) => (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.key);
                        setCurrentPage(1);
                      }}
                      className={`cursor-pointer rounded-lg px-3.5 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                        activeTab === tab.key
                          ? "bg-white font-bold text-[#141414] shadow-2xs"
                          : "text-neutral-500 hover:text-[#141414]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Search + Branch + Date + Actions Toolbar */}
              <div className="border-b border-[#EAE8E3] p-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative min-w-[220px] flex-1">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="Tìm theo tên khách, SĐT, mã lịch..."
                      className="w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-10 pr-4 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414] focus:bg-white"
                    />
                  </div>

                  {/* Store Branch Select */}
                  <div className="relative">
                    <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400">
                      Cửa hàng:
                    </span>
                    <select
                      aria-label="Lọc theo chi nhánh"
                      value={branchFilter}
                      onChange={(e) => {
                        setBranchFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-[74px] pr-8 text-xs font-bold text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                    >
                      <option value="all">Tất cả</option>
                      {HQ_STORE_LOCATIONS.map((loc) => (
                        <option key={loc.id} value={loc.id}>
                          {loc.name}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                  </div>

                  {/* Date Filter Toggle */}
                  <button
                    type="button"
                    onClick={() => setShowDateFilter((prev) => !prev)}
                    className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                      showDateFilter || selectedDateFilter
                        ? "border-[#141414] bg-[#141414] text-white"
                        : "border-[#EAE8E3] bg-white text-[#141414] hover:border-[#141414]"
                    }`}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Lọc ngày
                  </button>

                  <button
                    type="button"
                    onClick={handleExportCsv}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2 text-xs font-semibold text-[#141414] transition hover:border-[#141414]"
                  >
                    <Upload className="h-3.5 w-3.5" />
                    Xuất danh sách
                  </button>
                </div>

                {showDateFilter && (
                  <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#EAE8E3] pt-3">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      CHỌN NGÀY HẸN:
                    </span>
                    <input
                      type="date"
                      value={selectedDateFilter}
                      onChange={(e) => {
                        setSelectedDateFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-3 py-1.5 text-xs text-[#141414] outline-none focus:border-[#141414]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDateFilter(todayIso);
                        setCurrentPage(1);
                      }}
                      className="cursor-pointer rounded-lg border border-[#EAE8E3] bg-white px-3 py-1.5 text-xs font-semibold text-[#141414] hover:border-[#141414]"
                    >
                      Hôm nay ({formatDateVi(todayIso)})
                    </button>
                    {selectedDateFilter && (
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedDateFilter("");
                          setCurrentPage(1);
                        }}
                        className="cursor-pointer text-xs font-semibold text-neutral-500 underline hover:text-[#141414]"
                      >
                        Bỏ lọc ngày
                      </button>
                    )}
                  </div>
                )}
              </div>

              {/* Appointments Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left">
                  <thead>
                    <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                      <th className="py-3 pl-5 pr-3">MÃ LỊCH</th>
                      <th className="py-3 px-3">KHÁCH HÀNG</th>
                      <th className="py-3 px-3">NGÀY &amp; GIỜ HẸN</th>
                      <th className="py-3 px-3">CHI NHÁNH / NHU CẦU</th>
                      <th className="py-3 px-3 text-center">TRẠNG THÁI</th>
                      <th className="py-3 pl-3 pr-5 text-right">THAO TÁC</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#EAE8E3] text-xs">
                    {paginatedAppointments.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-16 text-center text-neutral-400"
                        >
                          {appointments.length === 0
                            ? "Chưa có lịch hẹn tư vấn nào từ khách hàng."
                            : "Không tìm thấy lịch hẹn phù hợp với bộ lọc."}
                        </td>
                      </tr>
                    ) : (
                      paginatedAppointments.map((appt) => {
                        const statusMeta = getStatusBadgeMeta(
                          normalizeAppointmentStatus(appt.status)
                        );

                        return (
                          <tr
                            key={appt.code}
                            className="transition hover:bg-[#FAF9F6]/60"
                          >
                            <td className="py-4 pl-5 pr-3">
                              <span className="inline-block rounded-md border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141414]">
                                {appt.code}
                              </span>
                            </td>

                            <td className="py-4 px-3">
                              <p className="font-bold text-[#141414]">
                                {appt.fullName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-neutral-500">
                                {appt.phone}
                              </p>
                            </td>

                            <td className="py-4 px-3 font-semibold text-[#141414]">
                              {formatDateVi(appt.date)} · {appt.timeSlot}
                            </td>

                            <td className="py-4 px-3">
                              <p className="max-w-md truncate font-medium text-[#141414]">
                                {appt.storeName} · {appt.service}
                              </p>
                              {appt.note && (
                                <p className="mt-0.5 max-w-md truncate text-[11px] text-neutral-400">
                                  Ghi chú: {appt.note}
                                </p>
                              )}
                            </td>

                            <td className="py-4 px-3 text-center">
                              <span
                                className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold whitespace-nowrap ${statusMeta.className}`}
                              >
                                {statusMeta.label}
                              </span>
                            </td>

                            <td className="py-4 pl-3 pr-5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setViewingAppointment(appt)}
                                  title="Xem chi tiết lịch hẹn"
                                  aria-label={`Xem chi tiết ${appt.code}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(appt)}
                                  title="Cập nhật lịch hẹn / trạng thái"
                                  aria-label={`Cập nhật ${appt.code}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(appt)}
                                  title="Xóa lịch hẹn"
                                  aria-label={`Xóa ${appt.code}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200/80 bg-white text-red-500 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE8E3] px-5 py-3.5 text-xs text-neutral-500">
                <span>
                  Hiển thị {rangeStart}–{rangeEnd} trong{" "}
                  {filteredAppointments.length} lịch hẹn
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safeCurrentPage === 1}
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(1, prev - 1))
                    }
                    aria-label="Trang trước"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] text-neutral-600 transition hover:border-[#141414] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3.5 w-3.5" />
                  </button>

                  {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                    .slice(
                      Math.max(0, safeCurrentPage - 3),
                      Math.max(5, safeCurrentPage + 2)
                    )
                    .map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => setCurrentPage(pageNum)}
                        className={`h-7 min-w-[28px] cursor-pointer rounded-lg px-2 text-xs font-bold transition ${
                          safeCurrentPage === pageNum
                            ? "border border-[#EAE8E3] bg-[#FAF9F6] text-[#141414] shadow-2xs"
                            : "text-neutral-500 hover:text-[#141414]"
                        }`}
                      >
                        {pageNum}
                      </button>
                    ))}

                  <button
                    type="button"
                    disabled={safeCurrentPage === totalPages}
                    onClick={() =>
                      setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                    }
                    aria-label="Trang sau"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] text-neutral-600 transition hover:border-[#141414] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>

      {/* View Detail Modal */}
      {viewingAppointment && (() => {
        const currentStatus = normalizeAppointmentStatus(
          viewingAppointment.status
        );
        const statusMeta = getStatusBadgeMeta(currentStatus);

        return (
          <div
            role="dialog"
            aria-modal="true"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
            onClick={() => setViewingAppointment(null)}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
            >
              {/* Header */}
              <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
                <div className="flex items-center gap-2.5">
                  <Calendar className="h-4 w-4 text-[#141414]" />
                  <h3 className="text-[15px] font-bold text-[#141414]">
                    Chi tiết lịch tư vấn
                  </h3>
                  <span className="rounded-md bg-[#F6EFE0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#8B6B2E]">
                    {viewingAppointment.code}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setViewingAppointment(null)}
                  aria-label="Đóng"
                  className="cursor-pointer rounded-full p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Body */}
              <div className="space-y-4 p-6 text-xs">
                {/* Highlighted Code + Status Box */}
                <div className="flex items-center justify-between rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-4">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                      MÃ LỊCH HẸN
                    </p>
                    <p className="mt-1 font-mono text-lg font-extrabold text-[#141414]">
                      {viewingAppointment.code.replace(/^#/, "")}
                    </p>
                  </div>
                  <span
                    className={`rounded-full px-3 py-1 text-[11px] font-bold ${statusMeta.className}`}
                  >
                    {statusMeta.label}
                  </span>
                </div>

                {/* 2x2 Info Grid */}
                <div className="grid grid-cols-2 gap-x-6 gap-y-4 px-1">
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                      KHÁCH HÀNG
                    </p>
                    <p className="mt-1 text-[13px] font-bold text-[#141414]">
                      {viewingAppointment.fullName}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                      NGÀY &amp; GIỜ HẸN
                    </p>
                    <p className="mt-1 text-[13px] font-bold text-[#141414]">
                      {formatDateVi(viewingAppointment.date)} ·{" "}
                      {viewingAppointment.timeSlot}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                      SỐ ĐIỆN THOẠI
                    </p>
                    <p className="mt-1 text-[13px] font-bold text-[#141414]">
                      {viewingAppointment.phone}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                      CHI NHÁNH
                    </p>
                    <p className="mt-1 text-[13px] font-bold text-[#141414]">
                      {viewingAppointment.storeName}
                    </p>
                  </div>
                </div>

                {/* Needs & Customer Notes */}
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    NHU CẦU &amp; GHI CHÚ CỦA KHÁCH
                  </p>
                  <div className="mt-1.5 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-3.5 text-[13px] leading-relaxed text-[#141414]">
                    <p className="font-semibold">{viewingAppointment.service}</p>
                    {viewingAppointment.note && (
                      <p className="mt-1 text-neutral-600">
                        {viewingAppointment.note}
                      </p>
                    )}
                    {viewingAppointment.staffNote && (
                      <p className="mt-2 border-t border-[#EAE8E3] pt-2 text-[11px] font-medium text-neutral-500">
                        Ghi chú nhân viên: {viewingAppointment.staffNote}
                      </p>
                    )}
                  </div>
                </div>
              </div>

              {/* Footer Actions */}
              <div className="flex items-center justify-between gap-2 border-t border-[#EAE8E3] px-6 py-4">
                <button
                  type="button"
                  disabled={currentStatus === "cancelled"}
                  onClick={() =>
                    void handleQuickStatusChange(
                      viewingAppointment,
                      "cancelled"
                    )
                  }
                  className="cursor-pointer rounded-xl border border-red-200 bg-white px-4 py-2 text-xs font-bold text-red-600 transition hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Hủy lịch
                </button>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const target = viewingAppointment;
                      setViewingAppointment(null);
                      handleOpenEditModal(target);
                    }}
                    className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-4 py-2 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
                  >
                    Đổi giờ hẹn
                  </button>

                  {currentStatus === "pending" ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickStatusChange(
                          viewingAppointment,
                          "confirmed"
                        )
                      }
                      className="cursor-pointer rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black"
                    >
                      Xác nhận lịch
                    </button>
                  ) : currentStatus === "confirmed" ? (
                    <button
                      type="button"
                      onClick={() =>
                        void handleQuickStatusChange(
                          viewingAppointment,
                          "completed"
                        )
                      }
                      className="cursor-pointer rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black"
                    >
                      Hoàn thành
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setViewingAppointment(null)}
                      className="cursor-pointer rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black"
                    >
                      Đóng
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Update Existing Appointment Modal ("Cập nhật lịch hẹn") */}
      {isFormModalOpen && editingCode && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setIsFormModalOpen(false)}
        >
          <form
            onSubmit={handleSaveAppointment}
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[92vh] w-full max-w-[460px] flex-col overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <CalendarCheck className="h-4 w-4 text-[#141414]" />
                <h3 className="text-[15px] font-bold text-[#141414]">
                  Cập nhật lịch hẹn
                </h3>
                <span className="rounded-md bg-[#F6EFE0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#8B6B2E]">
                  {editingCode}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                aria-label="Đóng"
                className="cursor-pointer rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-[#141414]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto px-6 pb-4 pt-5 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  TRẠNG THÁI MỚI
                </label>
                <div className="relative mt-1.5">
                  <select
                    value={formState.status}
                    onChange={(e) =>
                      setFormState({
                        ...formState,
                        status: e.target.value as AppointmentStatus,
                      })
                    }
                    className="w-full cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-white py-2.5 pl-3.5 pr-9 text-[13px] font-semibold text-[#141414] outline-none transition focus:border-[#141414]"
                  >
                    <option value="pending">Chờ xác nhận</option>
                    <option value="confirmed">Đã xác nhận</option>
                    <option value="completed">Hoàn thành</option>
                    <option value="cancelled">Đã hủy</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                    NGÀY HẸN MỚI
                  </label>
                  <input
                    required
                    type="date"
                    value={formState.date}
                    onChange={(e) =>
                      setFormState({ ...formState, date: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-[13px] text-[#141414] outline-none transition focus:border-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                    GIỜ HẸN MỚI
                  </label>
                  <div className="relative mt-1.5">
                    <input
                      required
                      type="text"
                      list="hq-consultation-time-slots"
                      placeholder="VD: 14:30"
                      value={formState.timeSlot}
                      onChange={(e) =>
                        setFormState({ ...formState, timeSlot: e.target.value })
                      }
                      className="w-full rounded-xl border border-[#EAE8E3] bg-white py-2.5 pl-3.5 pr-9 text-[13px] text-[#141414] outline-none transition focus:border-[#141414]"
                    />
                    <Clock className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                    <datalist id="hq-consultation-time-slots">
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot} />
                      ))}
                    </datalist>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  CHI NHÁNH
                </label>
                <div className="relative mt-1.5">
                  <select
                    value={formState.storeId}
                    onChange={(e) =>
                      setFormState({ ...formState, storeId: e.target.value })
                    }
                    className="w-full cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-white py-2.5 pl-3.5 pr-9 text-[13px] font-medium text-[#141414] outline-none transition focus:border-[#141414]"
                  >
                    {HQ_STORE_LOCATIONS.map((loc) => (
                      <option key={loc.id} value={loc.id}>
                        {loc.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  GHI CHÚ NHÂN VIÊN
                </label>
                <textarea
                  rows={3}
                  placeholder="Nhập ghi chú xác nhận hoặc lý do đổi giờ/hủy lịch..."
                  value={formState.staffNote}
                  onChange={(e) =>
                    setFormState({ ...formState, staffNote: e.target.value })
                  }
                  className="mt-1.5 w-full resize-y rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#EAE8E3] px-6 py-4">
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
              >
                Hủy
              </button>
              <button
                type="submit"
                className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black"
              >
                Lưu cập nhật
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default ConsultationManager;
