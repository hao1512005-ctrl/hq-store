import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  Building2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Factory,
  MapPin,
  Menu,
  Package,
  Pencil,
  Phone,
  Plus,
  Search,
  Trash2,
  Upload,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import AdminNotificationBell from "../../components/AdminNotificationBell";
import SupplierModal, {
  type SupplierFormData,
  type SupplierPartnerType,
} from "../../components/SupplierModal";
import { API_BASE, supplierApi, type Supplier } from "../../services/api";
import { confirmDialog } from "../../utils/notify";
import { normalizeSearchText } from "../../utils/productFilters";

interface SupplierMetaEntry {
  partnerType?: SupplierPartnerType;
  note?: string;
}

type SupplierCategory = "all" | "warehouse" | "workshop";

const ITEMS_PER_PAGE = 5;
const SUPPLIER_META_STORAGE_KEY = "hq_supplier_meta_v1";

function loadSupplierMetaMap(): Record<number, SupplierMetaEntry> {
  try {
    const raw = localStorage.getItem(SUPPLIER_META_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<number, SupplierMetaEntry>;
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

function saveSupplierMetaEntry(id: number, entry: SupplierMetaEntry) {
  try {
    const map = loadSupplierMetaMap();
    map[id] = entry;
    localStorage.setItem(SUPPLIER_META_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
}

function removeSupplierMetaEntry(id: number) {
  try {
    const map = loadSupplierMetaMap();
    delete map[id];
    localStorage.setItem(SUPPLIER_META_STORAGE_KEY, JSON.stringify(map));
  } catch {
    // Ignore storage quota errors
  }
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

function classifySupplier(
  supplier: Supplier,
  meta?: SupplierMetaEntry
): {
  kind: "warehouse" | "workshop";
  badgeLabel: string;
  badgeClass: string;
  subtitle: string;
} {
  const explicitKind = meta?.partnerType;
  const normalizedName = normalizeSearchText(supplier.name || "");
  const isWorkshop = explicitKind
    ? explicitKind === "workshop"
    : normalizedName.includes("xuong") ||
      normalizedName.includes("may") ||
      normalizedName.includes("gia cong") ||
      normalizedName.includes("factory");

  const customNote = meta?.note?.trim();

  if (isWorkshop) {
    return {
      kind: "workshop",
      badgeLabel: "Xưởng may",
      badgeClass: "border border-amber-200/80 bg-amber-50 text-amber-700",
      subtitle: customNote || "Xưởng gia công hàng may mặc",
    };
  }

  return {
    kind: "warehouse",
    badgeLabel: "Tổng kho",
    badgeClass: "border border-indigo-200/80 bg-indigo-50 text-indigo-700",
    subtitle: customNote || "Nhà cung cấp vải & kho phân phối",
  };
}

function extractRegion(address?: string): string {
  if (!address?.trim()) return "";
  const parts = address
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 0 ? parts[parts.length - 1] : "";
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const SupplierManager = () => {
  const navigate = useNavigate();
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [supplierMetaMap, setSupplierMetaMap] = useState<
    Record<number, SupplierMetaEntry>
  >(() => loadSupplierMetaMap());
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");
  const [regionFilter, setRegionFilter] = useState("all");
  const [typeFilter, setTypeFilter] = useState<SupplierCategory>("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingSupplier, setEditingSupplier] = useState<Supplier | null>(null);
  const [formData, setFormData] = useState<SupplierFormData>({
    name: "",
    phone: "",
    address: "",
    partnerType: "",
    note: "",
  });

  const quickSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      supplierApi.getAll(),
      axios
        .get<{ status?: string }[]>(`${API_BASE}/orders/admin/all`)
        .catch(() => ({ data: [] as { status?: string }[] })),
    ])
      .then(([suppliersData, ordersRes]) => {
        if (cancelled) return;
        setSuppliers(Array.isArray(suppliersData) ? suppliersData : []);
        const ordersList = Array.isArray(ordersRes.data) ? ordersRes.data : [];
        setPendingOrdersCount(
          ordersList.filter(
            (order) => (order.status || "").toLowerCase() === "pending"
          ).length
        );
      })
      .catch(() => {
        if (!cancelled) {
          toast.error("Không thể tải danh sách nhà cung cấp.");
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

  const regionOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const supplier of suppliers) {
      const region = extractRegion(supplier.address);
      if (region) unique.add(region);
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "vi"));
  }, [suppliers]);

  const counts = useMemo(() => {
    let workshop = 0;
    let warehouse = 0;
    for (const supplier of suppliers) {
      const meta = classifySupplier(supplier, supplierMetaMap[supplier.id]);
      if (meta.kind === "workshop") workshop += 1;
      else warehouse += 1;
    }
    return {
      total: suppliers.length,
      workshop,
      warehouse,
    };
  }, [suppliers, supplierMetaMap]);

  const filteredSuppliers = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchTerm.trim());

    return suppliers.filter((supplier) => {
      const meta = classifySupplier(supplier, supplierMetaMap[supplier.id]);
      if (typeFilter !== "all" && meta.kind !== typeFilter) return false;

      if (regionFilter !== "all") {
        const region = extractRegion(supplier.address);
        if (region !== regionFilter) return false;
      }

      if (normalizedQuery) {
        const fields = [
          supplier.name,
          supplier.phone || "",
          supplier.address || "",
          meta.subtitle,
          `#${supplier.id}`,
        ].map((f) => normalizeSearchText(f));
        if (!fields.some((val) => val.includes(normalizedQuery))) {
          return false;
        }
      }

      return true;
    });
  }, [suppliers, supplierMetaMap, searchTerm, regionFilter, typeFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredSuppliers.length / ITEMS_PER_PAGE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedSuppliers = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredSuppliers.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredSuppliers, safeCurrentPage]);

  const handleEdit = (supplier: Supplier) => {
    const savedMeta = supplierMetaMap[supplier.id];
    const classified = classifySupplier(supplier, savedMeta);
    setEditingSupplier(supplier);
    setFormData({
      id: supplier.id,
      name: supplier.name,
      phone: supplier.phone || "",
      address: supplier.address || "",
      partnerType: savedMeta?.partnerType || classified.kind,
      note: savedMeta?.note ?? "",
    });
    setIsModalOpen(true);
  };

  const handleAddNew = () => {
    setEditingSupplier(null);
    setFormData({
      name: "",
      phone: "",
      address: "",
      partnerType: "",
      note: "",
    });
    setIsModalOpen(true);
  };

  const handleSave = async () => {
    const apiPayload = {
      id: formData.id,
      name: formData.name.trim(),
      phone: formData.phone?.trim() || "",
      address: formData.address?.trim() || "",
    };
    const nextMeta: SupplierMetaEntry = {
      partnerType: formData.partnerType || undefined,
      note: formData.note?.trim() || undefined,
    };

    try {
      if (editingSupplier) {
        await supplierApi.update(editingSupplier.id, apiPayload);
        saveSupplierMetaEntry(editingSupplier.id, nextMeta);
        setSupplierMetaMap((prev) => ({
          ...prev,
          [editingSupplier.id]: nextMeta,
        }));
        setSuppliers((prev) =>
          prev.map((s) =>
            s.id === editingSupplier.id ? { ...s, ...apiPayload } : s
          )
        );
        toast.success("Cập nhật nhà cung cấp thành công!");
      } else {
        const newSupplier = await supplierApi.create(apiPayload);
        if (newSupplier?.id) {
          saveSupplierMetaEntry(newSupplier.id, nextMeta);
          setSupplierMetaMap((prev) => ({
            ...prev,
            [newSupplier.id]: nextMeta,
          }));
        }
        setSuppliers((prev) => [...prev, newSupplier]);
        toast.success("Thêm nhà cung cấp thành công!");
      }
      setIsModalOpen(false);
    } catch (error: unknown) {
      toast.error(
        `Lỗi: ${error instanceof Error ? error.message : "Không thể lưu"}`
      );
    }
  };

  const handleDelete = async (supplier: Supplier) => {
    const confirmed = await confirmDialog({
      title: "Xóa nhà cung cấp",
      message: `Bạn có chắc muốn xóa nhà cung cấp "${supplier.name}"?`,
      confirmText: "Xác nhận xóa",
      cancelText: "Hủy",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await supplierApi.delete(supplier.id);
      removeSupplierMetaEntry(supplier.id);
      setSupplierMetaMap((prev) => {
        const next = { ...prev };
        delete next[supplier.id];
        return next;
      });
      setSuppliers((prev) => prev.filter((s) => s.id !== supplier.id));
      toast.success("Xóa nhà cung cấp thành công!");
    } catch (error: unknown) {
      toast.error(
        `Lỗi: ${error instanceof Error ? error.message : "Không thể xóa"}`
      );
    }
  };

  const handleExportCsv = () => {
    if (filteredSuppliers.length === 0) {
      toast.info("Không có nhà cung cấp nào để xuất.");
      return;
    }
    const headers = [
      "ID",
      "Tên nhà cung cấp",
      "Điện thoại",
      "Địa chỉ",
      "Loại",
      "Ghi chú",
    ];
    const rows = filteredSuppliers.map((sup) => {
      const classified = classifySupplier(sup, supplierMetaMap[sup.id]);
      return [
        `#${String(sup.id).padStart(2, "0")}`,
        sup.name,
        sup.phone || "",
        sup.address || "",
        classified.badgeLabel,
        classified.subtitle,
      ];
    });
    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((line) => line.map(escapeCsvCell).join(","))
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `nha-cung-cap-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất danh sách ${filteredSuppliers.length} nhà cung cấp.`);
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);
  const rangeStart =
    filteredSuppliers.length === 0
      ? 0
      : (safeCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * ITEMS_PER_PAGE,
    filteredSuppliers.length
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
              aria-label="Mở menu quản trị"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-black tracking-tight text-[#141414] md:text-2xl">
                QUẢN LÝ NHÀ CUNG CẤP
              </h1>
              <p className="mt-0.5 text-xs text-neutral-500">
                Quản lý thông tin nhà cung cấp, xưởng sản xuất và liên hệ H&amp;Q
                Store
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
            {/* 3 KPI Summary Cards */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Total Suppliers */}
              <button
                type="button"
                onClick={() => {
                  setTypeFilter("all");
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  typeFilter === "all"
                    ? "border-[#141414] bg-white"
                    : "border-[#EAE8E3] bg-white hover:border-neutral-300"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Tổng nhà cung cấp
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/70 bg-indigo-50 text-indigo-600">
                    <Building2 className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {counts.total}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  NHÀ CUNG CẤP ĐỐI TÁC
                </p>
              </button>

              {/* Workshops */}
              <button
                type="button"
                onClick={() => {
                  setTypeFilter((prev) =>
                    prev === "workshop" ? "all" : "workshop"
                  );
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  typeFilter === "workshop"
                    ? "border-amber-400 bg-amber-50/30"
                    : "border-[#EAE8E3] bg-white hover:border-amber-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Xưởng sản xuất
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50/80 text-amber-700">
                    <Factory className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {counts.workshop}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  ĐƠN VỊ MAY GIA CÔNG
                </p>
              </button>

              {/* Distribution Warehouses */}
              <button
                type="button"
                onClick={() => {
                  setTypeFilter((prev) =>
                    prev === "warehouse" ? "all" : "warehouse"
                  );
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  typeFilter === "warehouse"
                    ? "border-emerald-400 bg-emerald-50/30"
                    : "border-[#EAE8E3] bg-white hover:border-emerald-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Kho phân phối
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-600">
                    <Package className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {counts.warehouse}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  TỔNG KHO VẬN CHUYỂN
                </p>
              </button>
            </section>

            {/* Suppliers Table Card */}
            <section className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs">
              {/* Control Bar */}
              <div className="flex flex-wrap items-center gap-2.5 border-b border-[#EAE8E3] p-4">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm kiếm theo tên nhà cung cấp, điện thoại hoặc địa chỉ..."
                    className="w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-10 pr-4 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414] focus:bg-white"
                  />
                </div>

                {/* Region Filter */}
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400">
                    Khu vực:
                  </span>
                  <select
                    aria-label="Lọc theo khu vực"
                    value={regionFilter}
                    onChange={(e) => {
                      setRegionFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-[68px] pr-8 text-xs font-bold text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                  >
                    <option value="all">Tất cả</option>
                    {regionOptions.map((region) => (
                      <option key={region} value={region}>
                        {region}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                </div>

                {/* Type Filter */}
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400">
                    Loại:
                  </span>
                  <select
                    aria-label="Lọc theo loại đối tác"
                    value={typeFilter}
                    onChange={(e) => {
                      setTypeFilter(e.target.value as SupplierCategory);
                      setCurrentPage(1);
                    }}
                    className="cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-12 pr-8 text-xs font-bold text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                  >
                    <option value="all">Tất cả</option>
                    <option value="warehouse">Tổng kho</option>
                    <option value="workshop">Xưởng may</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                </div>

                <button
                  type="button"
                  onClick={handleAddNew}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm nhà cung cấp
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

              {/* Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[820px] text-left">
                  <thead>
                    <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                      <th className="py-3 pl-5 pr-3">ID</th>
                      <th className="py-3 px-3">TÊN NHÀ CUNG CẤP</th>
                      <th className="py-3 px-3">ĐIỆN THOẠI</th>
                      <th className="py-3 px-3">ĐỊA CHỈ</th>
                      <th className="py-3 px-3">LOẠI ĐỐI TÁC</th>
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
                          Đang tải danh sách nhà cung cấp...
                        </td>
                      </tr>
                    ) : paginatedSuppliers.length === 0 ? (
                      <tr>
                        <td
                          colSpan={6}
                          className="py-14 text-center text-neutral-400"
                        >
                          Không tìm thấy nhà cung cấp phù hợp.
                        </td>
                      </tr>
                    ) : (
                      paginatedSuppliers.map((supplier) => {
                        const meta = classifySupplier(
                          supplier,
                          supplierMetaMap[supplier.id]
                        );
                        return (
                          <tr
                            key={supplier.id}
                            className="transition hover:bg-[#FAF9F6]/60"
                          >
                            <td className="py-4 pl-5 pr-3 font-mono font-semibold text-neutral-400">
                              #{String(supplier.id).padStart(2, "0")}
                            </td>

                            <td className="py-4 px-3">
                              <p className="font-bold text-[#141414]">
                                {supplier.name}
                              </p>
                              <p className="mt-0.5 text-[11px] text-neutral-500">
                                {meta.subtitle}
                              </p>
                            </td>

                            <td className="py-4 px-3">
                              {supplier.phone ? (
                                <span className="inline-flex items-center gap-1.5 font-medium text-[#141414]">
                                  <Phone className="h-3.5 w-3.5 text-neutral-400" />
                                  {supplier.phone}
                                </span>
                              ) : (
                                <span className="text-neutral-400">—</span>
                              )}
                            </td>

                            <td className="py-4 px-3">
                              {supplier.address ? (
                                <span className="inline-flex items-center gap-1.5 text-neutral-700">
                                  <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
                                  <span>{supplier.address}</span>
                                </span>
                              ) : (
                                <span className="text-neutral-400">—</span>
                              )}
                            </td>

                            <td className="py-4 px-3">
                              <span
                                className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold whitespace-nowrap ${meta.badgeClass}`}
                              >
                                {meta.badgeLabel}
                              </span>
                            </td>

                            <td className="py-4 pl-3 pr-5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleEdit(supplier)}
                                  title="Chỉnh sửa nhà cung cấp"
                                  aria-label={`Chỉnh sửa ${supplier.name}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDelete(supplier)}
                                  title="Xóa nhà cung cấp"
                                  aria-label={`Xóa ${supplier.name}`}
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
                  {filteredSuppliers.length} nhà cung cấp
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

      {/* Create / Edit Supplier Modal */}
      <SupplierModal
        isOpen={isModalOpen}
        editingSupplier={editingSupplier}
        formData={formData}
        onClose={() => setIsModalOpen(false)}
        onFormDataChange={setFormData}
        onSave={handleSave}
      />
    </div>
  );
};

export default SupplierManager;
