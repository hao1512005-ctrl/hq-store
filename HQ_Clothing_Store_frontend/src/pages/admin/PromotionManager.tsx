import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Eye,
  Hourglass,
  Menu,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import AdminNotificationBell from "../../components/AdminNotificationBell";
import { API_BASE } from "../../services/api";
import { confirmDialog } from "../../utils/notify";

interface PromotionRecord {
  id: number;
  code: string;
  description: string;
  discountValue: number;
  discountType: string;
  startDate: string;
  endDate: string;
  status: number | boolean;
}

type PromoRuntimeStatus = "running" | "expired" | "upcoming" | "paused";
type PromoTabKey = "all" | PromoRuntimeStatus;
type PromoTypeFilter = "all" | "Percentage" | "FixedAmount";
type PromoSortMode = "newest" | "value_desc" | "ending_soon";

const ITEMS_PER_PAGE = 5;

function parseDateSafe(input?: string): Date | null {
  if (!input) return null;
  if (input.includes("/")) {
    const parts = input.split("/");
    if (parts.length === 3) {
      const parsed = new Date(`${parts[2]}-${parts[1]}-${parts[0]}T00:00:00`);
      return Number.isNaN(parsed.getTime()) ? null : parsed;
    }
  }
  const parsed = new Date(input);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

function toInputDateValue(input?: string): string {
  const parsed = parseDateSafe(input);
  if (!parsed) return "";
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const d = String(parsed.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatDisplayDate(input?: string): string {
  const parsed = parseDateSafe(input);
  if (!parsed) return "—";
  const d = String(parsed.getDate()).padStart(2, "0");
  const m = String(parsed.getMonth() + 1).padStart(2, "0");
  const y = parsed.getFullYear();
  return `${d}/${m}/${y}`;
}

function getPromotionRuntimeStatus(promo: PromotionRecord): PromoRuntimeStatus {
  const isManualActive = promo.status === 1 || promo.status === true;
  if (!isManualActive) return "paused";

  const today = new Date();
  today.setHours(0, 0, 0, 0);

  const start = parseDateSafe(promo.startDate);
  const end = parseDateSafe(promo.endDate);

  if (end) {
    end.setHours(23, 59, 59, 999);
    if (end < today) return "expired";
  }

  if (start) {
    start.setHours(0, 0, 0, 0);
    if (start > today) return "upcoming";
  }

  return "running";
}

function getStatusBadgeMeta(status: PromoRuntimeStatus): {
  label: string;
  className: string;
} {
  if (status === "running") {
    return {
      label: "Đang chạy",
      className: "border border-emerald-200/80 bg-emerald-50 text-emerald-700",
    };
  }
  if (status === "expired") {
    return {
      label: "Hết hạn",
      className: "border border-red-200/80 bg-red-50 text-red-600",
    };
  }
  if (status === "upcoming") {
    return {
      label: "Sắp diễn ra",
      className: "border border-amber-200/80 bg-amber-50 text-amber-700",
    };
  }
  return {
    label: "Tạm dừng",
    className: "border border-[#EAE8E3] bg-[#FAF9F6] text-neutral-500",
  };
}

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

const PromotionManager = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [promotions, setPromotions] = useState<PromotionRecord[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<PromoTabKey>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [typeFilter, setTypeFilter] = useState<PromoTypeFilter>("all");
  const [sortMode, setSortMode] = useState<PromoSortMode>("newest");
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [viewingPromotion, setViewingPromotion] =
    useState<PromotionRecord | null>(null);
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [editingPromotion, setEditingPromotion] =
    useState<PromotionRecord | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  const [formData, setFormData] = useState({
    code: "",
    description: "",
    discountValue: 0,
    discountType: "Percentage",
    startDate: "",
    endDate: "",
    status: true,
  });

  const quickSearchRef = useRef<HTMLInputElement>(null);

  const reloadPromotions = async () => {
    setLoading(true);
    try {
      const response = await axios.get<PromotionRecord[]>(
        `${API_BASE}/promotions`
      );
      setPromotions(Array.isArray(response.data) ? response.data : []);
    } catch {
      toast.error("Không thể tải danh sách mã khuyến mãi.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      axios.get<PromotionRecord[]>(`${API_BASE}/promotions`),
      axios
        .get<{ status?: string }[]>(`${API_BASE}/orders/admin/all`)
        .catch(() => ({ data: [] as { status?: string }[] })),
    ])
      .then(([promoRes, ordersRes]) => {
        if (cancelled) return;
        setPromotions(Array.isArray(promoRes.data) ? promoRes.data : []);
        const ordersList = Array.isArray(ordersRes.data) ? ordersRes.data : [];
        setPendingOrdersCount(
          ordersList.filter(
            (o) => (o.status || "").toLowerCase() === "pending"
          ).length
        );
      })
      .catch(() => {
        if (!cancelled) {
          toast.error("Lỗi tải dữ liệu khuyến mãi từ máy chủ.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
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
    let running = 0;
    let expired = 0;
    let upcoming = 0;
    let paused = 0;

    for (const promo of promotions) {
      const st = getPromotionRuntimeStatus(promo);
      if (st === "running") running += 1;
      else if (st === "expired") expired += 1;
      else if (st === "upcoming") upcoming += 1;
      else paused += 1;
    }

    return {
      all: promotions.length,
      running,
      expired,
      upcoming,
      paused,
    };
  }, [promotions]);

  const filteredPromotions = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();

    const list = promotions.filter((promo) => {
      const runtimeStatus = getPromotionRuntimeStatus(promo);
      if (activeTab !== "all" && runtimeStatus !== activeTab) return false;
      if (typeFilter !== "all" && promo.discountType !== typeFilter) {
        return false;
      }

      if (query) {
        const matchesCode = (promo.code || "").toLowerCase().includes(query);
        const matchesDesc = (promo.description || "")
          .toLowerCase()
          .includes(query);
        if (!matchesCode && !matchesDesc) return false;
      }
      return true;
    });

    const sorted = [...list];
    if (sortMode === "value_desc") {
      sorted.sort((a, b) => Number(b.discountValue) - Number(a.discountValue));
    } else if (sortMode === "ending_soon") {
      sorted.sort((a, b) => {
        const tA = parseDateSafe(a.endDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        const tB = parseDateSafe(b.endDate)?.getTime() ?? Number.MAX_SAFE_INTEGER;
        return tA - tB;
      });
    } else {
      sorted.sort((a, b) => b.id - a.id);
    }

    return sorted;
  }, [promotions, activeTab, typeFilter, searchTerm, sortMode]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredPromotions.length / ITEMS_PER_PAGE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedPromotions = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredPromotions.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredPromotions, safeCurrentPage]);

  const handleOpenAddModal = () => {
    setEditingPromotion(null);
    setFormData({
      code: "",
      description: "",
      discountValue: 0,
      discountType: "Percentage",
      startDate: "",
      endDate: "",
      status: true,
    });
    setIsFormModalOpen(true);
  };

  const handleOpenEditModal = (promo: PromotionRecord) => {
    setEditingPromotion(promo);
    setFormData({
      code: promo.code || "",
      description: promo.description || "",
      discountValue: Number(promo.discountValue || 0),
      discountType: promo.discountType || "Percentage",
      startDate: toInputDateValue(promo.startDate),
      endDate: toInputDateValue(promo.endDate),
      status: promo.status === 1 || promo.status === true,
    });
    setIsFormModalOpen(true);
  };

  const handleSave = async (event: FormEvent) => {
    event.preventDefault();
    if (!formData.code.trim()) {
      toast.warning("Vui lòng nhập mã khuyến mãi.");
      return;
    }
    if (formData.startDate && formData.endDate && formData.startDate > formData.endDate) {
      toast.warning("Ngày kết thúc phải sau hoặc bằng ngày bắt đầu.");
      return;
    }

    setIsSaving(true);
    const payload = {
      id: editingPromotion ? editingPromotion.id : 0,
      code: formData.code.trim().toUpperCase(),
      description: formData.description.trim(),
      discountValue: Number(formData.discountValue),
      discountType: formData.discountType,
      startDate: formData.startDate,
      endDate: formData.endDate,
      status: formData.status ? 1 : 0,
    };

    try {
      if (editingPromotion) {
        await axios.put(`${API_BASE}/promotions/${editingPromotion.id}`, payload);
        toast.success("Cập nhật mã khuyến mãi thành công!");
      } else {
        await axios.post(`${API_BASE}/promotions`, payload);
        toast.success("Thêm mã khuyến mãi mới thành công!");
      }
      setIsFormModalOpen(false);
      await reloadPromotions();
    } catch {
      toast.error("Không thể lưu mã khuyến mãi. Vui lòng kiểm tra lại dữ liệu.");
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (promo: PromotionRecord) => {
    const confirmed = await confirmDialog({
      title: "Xóa mã khuyến mãi",
      message: `Bạn có chắc chắn muốn xóa mã "${promo.code}" không?`,
      confirmText: "Xác nhận xóa",
      cancelText: "Hủy",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await axios.delete(`${API_BASE}/promotions/${promo.id}`);
      toast.success("Đã xóa mã khuyến mãi thành công!");
      await reloadPromotions();
    } catch {
      toast.error("Lỗi khi xóa mã khuyến mãi!");
    }
  };

  const handleCopyCode = (code: string) => {
    navigator.clipboard?.writeText(code);
    toast.success(`Đã sao chép mã ${code}`);
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);
  const rangeStart =
    filteredPromotions.length === 0
      ? 0
      : (safeCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * ITEMS_PER_PAGE,
    filteredPromotions.length
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={pendingOrdersCount}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAE8E3] bg-[#FAF9F6] px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Mở hoặc thu gọn thanh điều hướng"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#EAE8E3] bg-white text-neutral-700 transition hover:border-[#141414]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-extrabold uppercase tracking-tight text-[#141414] sm:text-2xl">
                QUẢN LÝ KHUYẾN MÃI
              </h1>
              <p className="text-xs text-neutral-500">
                Hệ thống phát hành mã giảm giá, chương trình ưu đãi và chiến dịch H&amp;Q Store
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-full border border-[#EAE8E3] bg-white px-3.5 py-1.5 shadow-2xs focus-within:border-[#141414]">
              <Search className="h-3.5 w-3.5 text-neutral-400" />
              <input
                ref={quickSearchRef}
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm kiếm nhanh..."
                className="w-28 bg-transparent text-xs text-[#141414] outline-none placeholder:text-neutral-400 sm:w-44"
              />
              <span className="hidden rounded border border-[#EAE8E3] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-400 sm:inline">
                ⌘K
              </span>
            </div>

            <AdminNotificationBell pendingOrdersCount={pendingOrdersCount} />

            <button
              type="button"
              onClick={() => navigate("/admin/profile")}
              title="Tài khoản quản trị"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-xs font-bold text-[#141414] transition hover:border-[#141414]"
            >
              {adminInitial}
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8">
          <div className="mx-auto max-w-[1440px] space-y-5">
            {/* Row 1: 4 KPI Cards */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* Total Promotions */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("all");
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-neutral-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Tổng số mã
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/80 bg-amber-50 text-amber-700">
                    <Tag className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-2xl font-extrabold text-[#141414]">
                  {loading ? "..." : counts.all}
                </p>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  TỔNG CHƯƠNG TRÌNH
                </p>
              </button>

              {/* Active */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("running");
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-emerald-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Đang hoạt động
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/80 bg-emerald-50 text-emerald-600">
                    <Zap className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold text-[#141414]">
                    {loading ? "..." : counts.running}
                  </span>
                  <span className="rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    Đang chạy
                  </span>
                </div>
              </button>

              {/* Expired */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab("expired");
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-red-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Đã hết hạn
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200/80 bg-red-50 text-red-600">
                    <Hourglass className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold text-[#141414]">
                    {loading ? "..." : counts.expired}
                  </span>
                  <span className="rounded-full border border-red-200/80 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-600">
                    Hết hạn
                  </span>
                </div>
              </button>

              {/* Upcoming / Paused */}
              <button
                type="button"
                onClick={() => {
                  setActiveTab(counts.upcoming > 0 ? "upcoming" : "paused");
                  setCurrentPage(1);
                }}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-neutral-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Sắp diễn ra / Tạm dừng
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <CalendarClock className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold text-[#141414]">
                    {loading ? "..." : counts.upcoming + counts.paused}
                  </span>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    {counts.paused > 0
                      ? `${counts.paused} tạm dừng`
                      : "Chờ kích hoạt"}
                  </span>
                </div>
              </button>
            </section>

            {/* Row 2: Promotions Table Card */}
            <section className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs">
              {/* Tabs */}
              <div className="flex flex-wrap items-center gap-6 border-b border-[#EAE8E3] px-5 pt-3.5 text-xs">
                {(
                  [
                    { key: "all", label: `Tất cả (${counts.all})` },
                    { key: "running", label: `Đang chạy (${counts.running})` },
                    { key: "expired", label: `Hết hạn (${counts.expired})` },
                    {
                      key: "upcoming",
                      label: `Sắp diễn ra (${counts.upcoming})`,
                    },
                    ...(counts.paused > 0
                      ? [
                          {
                            key: "paused" as const,
                            label: `Tạm dừng (${counts.paused})`,
                          },
                        ]
                      : []),
                  ] as const
                ).map((tab) => {
                  const active = activeTab === tab.key;
                  return (
                    <button
                      key={tab.key}
                      type="button"
                      onClick={() => {
                        setActiveTab(tab.key);
                        setCurrentPage(1);
                      }}
                      className={`cursor-pointer border-b-2 pb-3 font-semibold transition ${
                        active
                          ? "border-[#141414] text-[#141414]"
                          : "border-transparent text-neutral-500 hover:text-[#141414]"
                      }`}
                    >
                      {tab.label}
                    </button>
                  );
                })}
              </div>

              {/* Search & Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE8E3] px-5 py-3.5">
                <div className="relative min-w-[220px] flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm kiếm mã, chương trình..."
                    className="w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-9 pr-3 text-xs text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <button
                    type="button"
                    onClick={handleOpenAddModal}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-black"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Thêm mã mới</span>
                  </button>

                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowFilterPanel((prev) => !prev)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                        typeFilter !== "all" || sortMode !== "newest"
                          ? "border-[#141414] bg-[#141414] text-white"
                          : "border-[#EAE8E3] bg-white text-neutral-700 hover:border-[#141414]"
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Lọc nâng cao</span>
                    </button>

                    {showFilterPanel && (
                      <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-[#EAE8E3] bg-white p-4 shadow-xl">
                        <div className="space-y-3">
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              Loại khuyến mãi
                            </label>
                            <select
                              value={typeFilter}
                              onChange={(e) => {
                                setTypeFilter(
                                  e.target.value as PromoTypeFilter
                                );
                                setCurrentPage(1);
                              }}
                              className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none"
                            >
                              <option value="all">Tất cả loại</option>
                              <option value="Percentage">Phần trăm (%)</option>
                              <option value="FixedAmount">
                                Giảm tiền cố định
                              </option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              Sắp xếp
                            </label>
                            <select
                              value={sortMode}
                              onChange={(e) => {
                                setSortMode(e.target.value as PromoSortMode);
                                setCurrentPage(1);
                              }}
                              className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none"
                            >
                              <option value="newest">Mới nhất</option>
                              <option value="value_desc">
                                Giá trị giảm cao nhất
                              </option>
                              <option value="ending_soon">Sắp hết hạn</option>
                            </select>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setTypeFilter("all");
                                setSortMode("newest");
                                setShowFilterPanel(false);
                              }}
                              className="cursor-pointer text-[11px] font-semibold text-neutral-500 hover:text-[#141414]"
                            >
                              Đặt lại
                            </button>
                            <button
                              type="button"
                              onClick={() => setShowFilterPanel(false)}
                              className="cursor-pointer rounded-full bg-[#141414] px-3 py-1 text-[11px] font-bold text-white"
                            >
                              Xong
                            </button>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              </div>

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[860px] text-left">
                  <thead>
                    <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                      <th className="py-3 pl-5 pr-3">CHƯƠNG TRÌNH</th>
                      <th className="py-3 px-3">MÃ GIẢM GIÁ</th>
                      <th className="py-3 px-3">LOẠI &amp; MỨC GIẢM</th>
                      <th className="py-3 px-3">THỜI GIAN HIỆU LỰC</th>
                      <th className="py-3 px-3">TRẠNG THÁI</th>
                      <th className="py-3 pl-3 pr-5 text-right">HÀNH ĐỘNG</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#EAE8E3] text-xs">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-14 text-center text-neutral-400"
                        >
                          Đang tải danh sách mã khuyến mãi...
                        </td>
                      </tr>
                    ) : paginatedPromotions.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-14 text-center text-neutral-400"
                        >
                          Không tìm thấy mã khuyến mãi phù hợp.
                        </td>
                      </tr>
                    ) : (
                      paginatedPromotions.map((promo) => {
                        const runtimeStatus = getPromotionRuntimeStatus(promo);
                        const statusMeta = getStatusBadgeMeta(runtimeStatus);
                        const isPercent =
                          (promo.discountType || "").toLowerCase() ===
                          "percentage";

                        return (
                          <tr
                            key={promo.id}
                            className="transition hover:bg-[#FAF9F6]/60"
                          >
                            <td className="py-4 pl-5 pr-3">
                              <p className="max-w-xs truncate font-bold text-[#141414]">
                                {promo.description ||
                                  `Ưu đãi mã ${promo.code}`}
                              </p>
                              <p className="mt-0.5 text-[11px] text-neutral-500">
                                {isPercent
                                  ? `Giảm ${Number(promo.discountValue)}% trên giá trị sản phẩm`
                                  : `Giảm trực tiếp ${Number(
                                      promo.discountValue
                                    ).toLocaleString("vi-VN")}đ`}
                              </p>
                            </td>

                            <td className="py-4 px-3">
                              <button
                                type="button"
                                onClick={() => handleCopyCode(promo.code)}
                                title="Sao chép mã"
                                className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1 font-mono text-[11px] font-bold text-[#141414] transition hover:border-[#141414]"
                              >
                                <span>{promo.code}</span>
                                <Copy className="h-3 w-3 text-neutral-400" />
                              </button>
                            </td>

                            <td className="py-4 px-3">
                              <p className="font-semibold text-[#141414]">
                                {isPercent ? "Phần trăm" : "Giảm tiền"}
                              </p>
                              <p className="mt-0.5 text-[11px] text-neutral-500">
                                {isPercent
                                  ? `${Number(promo.discountValue)}%`
                                  : `${Number(
                                      promo.discountValue
                                    ).toLocaleString("vi-VN")}đ`}
                              </p>
                            </td>

                            <td className="py-4 px-3 text-neutral-700">
                              {formatDisplayDate(promo.startDate)} –{" "}
                              {formatDisplayDate(promo.endDate)}
                            </td>

                            <td className="py-4 px-3">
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
                                  onClick={() => setViewingPromotion(promo)}
                                  title="Xem chi tiết"
                                  aria-label={`Xem chi tiết ${promo.code}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditModal(promo)}
                                  title="Chỉnh sửa"
                                  aria-label={`Chỉnh sửa ${promo.code}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(promo)}
                                  title="Xóa mã"
                                  aria-label={`Xóa ${promo.code}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-neutral-500 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600"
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
                  {filteredPromotions.length} khuyến mãi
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
      {viewingPromotion && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setViewingPromotion(null)}
        >
          <div
            className="w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Tag className="h-4 w-4 text-[#141414]" />
                <h3 className="text-[15px] font-bold text-[#141414]">
                  Chi tiết khuyến mãi
                </h3>
                <span className="rounded-md bg-[#F6EFE0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#8B6B2E]">
                  {viewingPromotion.code}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingPromotion(null)}
                aria-label="Đóng"
                className="cursor-pointer rounded-full p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  MÔ TẢ CHƯƠNG TRÌNH
                </p>
                <p className="mt-1.5 rounded-xl border border-[#EAE8E3] bg-[#F7F6F2] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#141414]">
                  {viewingPromotion.description ||
                    `Chương trình ưu đãi áp dụng cho mã ${viewingPromotion.code}`}
                </p>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    GIÁ TRỊ GIẢM
                  </p>
                  <p className="mt-1 text-sm font-extrabold text-[#141414]">
                    {viewingPromotion.discountType === "Percentage"
                      ? `${viewingPromotion.discountValue}%`
                      : `${Number(
                          viewingPromotion.discountValue
                        ).toLocaleString("vi-VN")}đ`}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    LOẠI KHUYẾN MÃI
                  </p>
                  <p className="mt-1 text-sm font-semibold text-[#141414]">
                    {viewingPromotion.discountType === "Percentage"
                      ? "Phần trăm (%)"
                      : "Giảm tiền (VNĐ)"}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div className="rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    NGÀY BẮT ĐẦU
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-[#141414]">
                    {formatDisplayDate(viewingPromotion.startDate)}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-3">
                  <p className="text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    NGÀY KẾT THÚC
                  </p>
                  <p className="mt-1 text-[13px] font-medium text-[#141414]">
                    {formatDisplayDate(viewingPromotion.endDate)}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-3.5 py-2.5">
                <span className="text-[11px] font-bold uppercase tracking-[0.06em] text-neutral-500">
                  TRẠNG THÁI HIỆN TẠI
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                    getStatusBadgeMeta(
                      getPromotionRuntimeStatus(viewingPromotion)
                    ).className
                  }`}
                >
                  {
                    getStatusBadgeMeta(
                      getPromotionRuntimeStatus(viewingPromotion)
                    ).label
                  }
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-6 pb-5 pt-1">
              <button
                type="button"
                onClick={() => setViewingPromotion(null)}
                className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewingPromotion;
                  setViewingPromotion(null);
                  handleOpenEditModal(target);
                }}
                className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-black"
              >
                Chỉnh sửa
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit Modal */}
      {isFormModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setIsFormModalOpen(false)}
        >
          <form
            onSubmit={handleSave}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
              <div className="flex items-center gap-2.5">
                {editingPromotion ? (
                  <Pencil className="h-4 w-4 text-[#141414]" />
                ) : (
                  <Tag className="h-4 w-4 text-[#141414]" />
                )}
                <h3 className="text-[15px] font-bold text-[#141414]">
                  {editingPromotion ? "Sửa khuyến mãi" : "Tạo mới khuyến mãi"}
                </h3>
                {editingPromotion && (
                  <span className="rounded-md bg-[#F6EFE0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#8B6B2E]">
                    {editingPromotion.code}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                aria-label="Đóng"
                className="cursor-pointer rounded-full p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Body */}
            <div className="space-y-4 px-6 pb-4 pt-5 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  MÃ KHUYẾN MÃI
                </label>
                <input
                  required
                  type="text"
                  placeholder="VD: SUMMER2026"
                  value={formData.code}
                  onChange={(e) =>
                    setFormData({
                      ...formData,
                      code: e.target.value.toUpperCase(),
                    })
                  }
                  className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-[#F5F4F0] px-3.5 py-2.5 font-mono text-[13px] font-bold text-[#141414] placeholder:font-sans placeholder:font-normal placeholder:text-neutral-400 outline-none transition focus:border-[#141414] focus:bg-white"
                />
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  MÔ TẢ CHƯƠNG TRÌNH
                </label>
                <textarea
                  rows={3}
                  placeholder="Nhập mô tả ngắn gọn về ưu đãi..."
                  value={formData.description}
                  onChange={(e) =>
                    setFormData({ ...formData, description: e.target.value })
                  }
                  className="mt-1.5 w-full resize-y rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-[13px] text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    GIÁ TRỊ GIẢM
                  </label>
                  <input
                    required
                    type="number"
                    min={1}
                    value={formData.discountValue}
                    onChange={(e) =>
                      setFormData({
                        ...formData,
                        discountValue: Number(e.target.value),
                      })
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-[13px] font-semibold text-[#141414] outline-none transition focus:border-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    LOẠI KHUYẾN MÃI
                  </label>
                  <div className="relative mt-1.5">
                    <select
                      value={formData.discountType}
                      onChange={(e) =>
                        setFormData({
                          ...formData,
                          discountType: e.target.value,
                        })
                      }
                      className="w-full cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-white py-2.5 pl-3.5 pr-9 text-[13px] font-medium text-[#141414] outline-none transition focus:border-[#141414]"
                    >
                      <option value="Percentage">Phần trăm (%)</option>
                      <option value="FixedAmount">Giảm tiền (VNĐ)</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    NGÀY BẮT ĐẦU
                  </label>
                  <input
                    required
                    type="date"
                    value={formData.startDate}
                    onChange={(e) =>
                      setFormData({ ...formData, startDate: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-[13px] text-[#141414] outline-none transition focus:border-[#141414]"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                    NGÀY KẾT THÚC
                  </label>
                  <input
                    required
                    type="date"
                    value={formData.endDate}
                    onChange={(e) =>
                      setFormData({ ...formData, endDate: e.target.value })
                    }
                    className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-[13px] text-[#141414] outline-none transition focus:border-[#141414]"
                  />
                </div>
              </div>

              {/* Switch Toggle */}
              <div className="flex items-center gap-3 pt-1">
                <button
                  type="button"
                  role="switch"
                  aria-checked={formData.status}
                  onClick={() =>
                    setFormData({ ...formData, status: !formData.status })
                  }
                  className={`relative inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full p-0.5 transition-colors ${
                    formData.status
                      ? editingPromotion
                        ? "bg-emerald-500"
                        : "bg-[#141414]"
                      : "bg-neutral-300"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-xs transition-transform ${
                      formData.status ? "translate-x-5" : "translate-x-0"
                    }`}
                  />
                </button>
                <div
                  onClick={() =>
                    setFormData({ ...formData, status: !formData.status })
                  }
                  className="cursor-pointer select-none"
                >
                  <p className="text-[13px] font-bold text-[#141414]">
                    {editingPromotion
                      ? formData.status
                        ? "Đang kích hoạt"
                        : "Tạm dừng"
                      : "Kích hoạt ngay"}
                  </p>
                  {!editingPromotion && (
                    <p className="text-[11px] text-neutral-400">
                      Áp dụng ngay sau khi tạo
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* Footer */}
            <div className="flex items-center justify-end gap-2.5 px-6 pb-5 pt-2">
              <button
                type="button"
                onClick={() => setIsFormModalOpen(false)}
                disabled={isSaving}
                className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSaving}
                className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-black disabled:opacity-50"
              >
                {isSaving
                  ? "Đang lưu..."
                  : editingPromotion
                    ? "Lưu thay đổi"
                    : "Tạo khuyến mãi"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default PromotionManager;
