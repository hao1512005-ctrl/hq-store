import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  ArrowRight,
  Bell,
  ChevronLeft,
  ChevronRight,
  Crown,
  DollarSign,
  Download,
  Mail,
  Menu,
  Pencil,
  Phone,
  Search,
  SlidersHorizontal,
  Trash2,
  TrendingUp,
  Users,
  X,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import CustomerModal from "../../components/CustomerModal";
import { API_BASE } from "../../services/api";
import { confirmDialog } from "../../utils/notify";

interface CustomerApiRecord {
  id: number;
  fullName: string;
  email: string;
  phone?: string;
  address?: string;
  status: boolean;
  createdAt: string;
  latestOrderStatus?: string | null;
}

interface AdminOrderRecord {
  id: number;
  userId?: number | null;
  orderCode: string;
  totalAmount: number;
  status: string;
  orderDate: string;
}

type CustomerTier = "Vàng" | "Bạc" | "Thành viên";
type CustomerTabKey = "all" | "loyal" | "new" | "no_orders";
type SortMode = "newest" | "spent_desc" | "orders_desc";

interface EnrichedCustomer extends CustomerApiRecord {
  ordersCount: number;
  totalSpent: number;
  lastOrderDate: string | null;
  ordersList: AdminOrderRecord[];
  tier: CustomerTier;
}

const ITEMS_PER_PAGE = 5;

function computeCustomerTier(ordersCount: number, totalSpent: number): CustomerTier {
  if (totalSpent >= 1_500_000 || ordersCount >= 3) return "Vàng";
  if (totalSpent >= 500_000 || ordersCount >= 1) return "Bạc";
  return "Thành viên";
}

function getTierBadgeStyle(tier: CustomerTier): string {
  if (tier === "Vàng") {
    return "border border-amber-200/80 bg-amber-50 text-amber-700";
  }
  if (tier === "Bạc") {
    return "border border-slate-200 bg-slate-100 text-slate-700";
  }
  return "border border-[#EAE8E3] bg-[#FAF9F6] text-neutral-600";
}

function getAvatarTone(id: number): string {
  const tones = [
    "bg-indigo-50 text-indigo-600 border-indigo-100",
    "bg-sky-50 text-sky-600 border-sky-100",
    "bg-emerald-50 text-emerald-600 border-emerald-100",
    "bg-amber-50 text-amber-700 border-amber-100",
    "bg-rose-50 text-rose-600 border-rose-100",
  ];
  return tones[Math.abs(id) % tones.length];
}

function formatShortDate(dateString?: string | null): string {
  if (!dateString) return "—";
  const parsed = new Date(dateString);
  if (Number.isNaN(parsed.getTime())) return "—";
  const dd = String(parsed.getDate()).padStart(2, "0");
  const mm = String(parsed.getMonth() + 1).padStart(2, "0");
  const yyyy = parsed.getFullYear();
  return `${dd}/${mm}/${yyyy}`;
}

function formatRevenueShort(amount: number): string {
  if (amount >= 1_000_000) return `${(amount / 1_000_000).toFixed(1)}M`;
  if (amount >= 1_000) return `${(amount / 1_000).toFixed(1)}K`;
  return String(amount);
}

function getOrderStatusChip(status: string): { label: string; className: string } {
  const normalized = (status || "").toLowerCase();
  if (normalized === "success" || normalized === "completed") {
    return { label: "Đã giao", className: "text-emerald-600" };
  }
  if (normalized === "shipping") {
    return { label: "Đang giao", className: "text-amber-600" };
  }
  if (normalized === "pending") {
    return { label: "Chờ xử lý", className: "text-sky-600" };
  }
  return { label: "Đã hủy", className: "text-red-500" };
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

const CustomerManager = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [customers, setCustomers] = useState<CustomerApiRecord[]>([]);
  const [allOrders, setAllOrders] = useState<AdminOrderRecord[]>([]);
  const [loading, setLoading] = useState(true);

  const [activeTab, setActiveTab] = useState<CustomerTabKey>("all");
  const [searchTerm, setSearchTerm] = useState("");
  const [tierFilter, setTierFilter] = useState<CustomerTier | "all">("all");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedCustomerId, setSelectedCustomerId] = useState<number | null>(null);
  const [isFullModalOpen, setIsFullModalOpen] = useState(false);

  const [editingCustomer, setEditingCustomer] = useState<EnrichedCustomer | null>(null);
  const [editFullName, setEditFullName] = useState("");
  const [editPhone, setEditPhone] = useState("");
  const [editAddress, setEditAddress] = useState("");
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const quickSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;

    Promise.all([
      axios.get<CustomerApiRecord[]>(`${API_BASE}/users`),
      axios
        .get<AdminOrderRecord[]>(`${API_BASE}/orders/admin/all`)
        .catch(() => ({ data: [] as AdminOrderRecord[] })),
    ])
      .then(([usersRes, ordersRes]) => {
        if (cancelled) return;
        const loadedUsers = Array.isArray(usersRes.data) ? usersRes.data : [];
        const loadedOrders = Array.isArray(ordersRes.data) ? ordersRes.data : [];
        setCustomers(loadedUsers);
        setAllOrders(loadedOrders);
        if (loadedUsers.length > 0) {
          setSelectedCustomerId((prev) => prev ?? loadedUsers[0].id);
        }
      })
      .catch((error) => {
        console.error("Lỗi khi tải khách hàng:", error);
        if (!cancelled) {
          toast.error("Không thể tải danh sách khách hàng.");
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
    const handleKey = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        quickSearchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, []);

  const enrichedCustomers = useMemo<EnrichedCustomer[]>(() => {
    const ordersByUser = new Map<number, AdminOrderRecord[]>();
    for (const order of allOrders) {
      if (!order.userId) continue;
      const list = ordersByUser.get(order.userId) || [];
      list.push(order);
      ordersByUser.set(order.userId, list);
    }

    return customers.map((customer) => {
      const userOrders = [...(ordersByUser.get(customer.id) || [])].sort(
        (a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime()
      );
      const validOrders = userOrders.filter(
        (o) => (o.status || "").toLowerCase() !== "cancel"
      );
      const totalSpent = validOrders.reduce(
        (sum, o) => sum + Number(o.totalAmount || 0),
        0
      );
      const ordersCount = userOrders.length;
      const lastOrderDate = userOrders[0]?.orderDate || null;
      const tier = computeCustomerTier(validOrders.length, totalSpent);

      return {
        ...customer,
        ordersCount,
        totalSpent,
        lastOrderDate,
        ordersList: userOrders,
        tier,
      };
    });
  }, [customers, allOrders]);

  const kpiStats = useMemo(() => {
    const now = new Date();
    const sevenDaysAgo = new Date(now);
    sevenDaysAgo.setDate(now.getDate() - 7);
    const fourteenDaysAgo = new Date(now);
    fourteenDaysAgo.setDate(now.getDate() - 14);

    let recentCount = 0;
    let loyalCount = 0;
    let newCustomersCount = 0;
    let noOrderCount = 0;
    let totalCustomerRevenue = 0;
    let buyingCustomers = 0;
    let returningCustomers = 0;

    for (const c of enrichedCustomers) {
      totalCustomerRevenue += c.totalSpent;
      if (c.tier === "Vàng" || c.tier === "Bạc") {
        loyalCount += 1;
      }
      if (c.ordersCount === 0) {
        noOrderCount += 1;
      } else {
        buyingCustomers += 1;
        if (c.ordersCount >= 2) {
          returningCustomers += 1;
        }
      }

      if (c.createdAt) {
        const created = new Date(c.createdAt);
        if (!Number.isNaN(created.getTime())) {
          if (created >= sevenDaysAgo) recentCount += 1;
          if (created >= fourteenDaysAgo) newCustomersCount += 1;
        }
      }
    }

    const total = enrichedCustomers.length;
    const growthPercent =
      total > 0 && recentCount > 0
        ? `+${Math.max(1, Math.round((recentCount / total) * 100))}%`
        : "0%";
    const repeatRate =
      buyingCustomers > 0
        ? Math.round((returningCustomers / buyingCustomers) * 100)
        : 0;

    const pendingOrdersCount = allOrders.filter(
      (o) => (o.status || "").toLowerCase() === "pending"
    ).length;

    return {
      total,
      growthPercent,
      loyalCount,
      newCustomersCount,
      noOrderCount,
      totalCustomerRevenue,
      repeatRate,
      pendingOrdersCount,
    };
  }, [enrichedCustomers, allOrders]);

  const filteredCustomers = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const fourteenDaysAgo = new Date();
    fourteenDaysAgo.setDate(fourteenDaysAgo.getDate() - 14);

    const list = enrichedCustomers.filter((c) => {
      if (activeTab === "loyal" && c.tier === "Thành viên") return false;
      if (activeTab === "no_orders" && c.ordersCount > 0) return false;
      if (activeTab === "new") {
        const created = new Date(c.createdAt);
        if (Number.isNaN(created.getTime()) || created < fourteenDaysAgo) {
          return false;
        }
      }
      if (tierFilter !== "all" && c.tier !== tierFilter) return false;

      if (query) {
        const matchesName = (c.fullName || "").toLowerCase().includes(query);
        const matchesEmail = (c.email || "").toLowerCase().includes(query);
        const matchesPhone = (c.phone || "").toLowerCase().includes(query);
        const matchesCode = `#kh${String(c.id).padStart(3, "0")}`.includes(query);
        if (!matchesName && !matchesEmail && !matchesPhone && !matchesCode) {
          return false;
        }
      }
      return true;
    });

    const sorted = [...list];
    if (sortMode === "spent_desc") {
      sorted.sort((a, b) => b.totalSpent - a.totalSpent);
    } else if (sortMode === "orders_desc") {
      sorted.sort((a, b) => b.ordersCount - a.ordersCount);
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      );
    }
    return sorted;
  }, [enrichedCustomers, activeTab, tierFilter, searchTerm, sortMode]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredCustomers.length / ITEMS_PER_PAGE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedCustomers = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredCustomers.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredCustomers, safeCurrentPage]);

  const selectedCustomer = useMemo(() => {
    if (enrichedCustomers.length === 0) return null;
    return (
      enrichedCustomers.find((c) => c.id === selectedCustomerId) ||
      filteredCustomers[0] ||
      enrichedCustomers[0]
    );
  }, [enrichedCustomers, filteredCustomers, selectedCustomerId]);

  const handleTabChange = (tab: CustomerTabKey) => {
    setActiveTab(tab);
    setCurrentPage(1);
  };

  const handleDeleteCustomer = async (customer: EnrichedCustomer) => {
    const confirmed = await confirmDialog({
      title: "Xóa khách hàng",
      message: `Bạn có chắc muốn xóa tài khoản "${customer.fullName}" (#KH${String(
        customer.id
      ).padStart(3, "0")}) không?`,
      confirmText: "Xác nhận xóa",
      cancelText: "Hủy",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await axios.delete(`${API_BASE}/users/${customer.id}`);
      setCustomers((prev) => prev.filter((c) => c.id !== customer.id));
      if (selectedCustomerId === customer.id) {
        setSelectedCustomerId(null);
      }
      toast.success("Đã xóa khách hàng thành công.");
    } catch (error) {
      console.error(error);
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.error(
        message || "Không thể xóa khách hàng do còn dữ liệu đơn hàng liên quan."
      );
    }
  };

  const handleOpenEdit = (customer: EnrichedCustomer) => {
    setEditingCustomer(customer);
    setEditFullName(customer.fullName || "");
    setEditPhone(customer.phone || "");
    setEditAddress(customer.address || "");
  };

  const handleSaveEdit = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingCustomer) return;
    if (!editFullName.trim()) {
      toast.warning("Họ và tên khách hàng không được để trống.");
      return;
    }

    setIsSavingEdit(true);
    try {
      await axios.put(`${API_BASE}/users/${editingCustomer.id}/info`, {
        fullName: editFullName.trim(),
        phone: editPhone.trim(),
        address: editAddress.trim(),
      });
      setCustomers((prev) =>
        prev.map((c) =>
          c.id === editingCustomer.id
            ? {
                ...c,
                fullName: editFullName.trim(),
                phone: editPhone.trim(),
                address: editAddress.trim(),
              }
            : c
        )
      );
      toast.success("Đã cập nhật thông tin khách hàng.");
      setEditingCustomer(null);
    } catch (error) {
      console.error(error);
      toast.error("Không thể cập nhật thông tin khách hàng.");
    } finally {
      setIsSavingEdit(false);
    }
  };

  const handleExportCsv = () => {
    if (filteredCustomers.length === 0) {
      toast.info("Không có dữ liệu khách hàng để xuất.");
      return;
    }
    const headers = [
      "MaKH",
      "HoTen",
      "Email",
      "SoDienThoai",
      "Hang",
      "SoDonHang",
      "TongChiTieu",
      "LanCuoiMua",
    ];
    const rows = filteredCustomers.map((c) => [
      `#KH${String(c.id).padStart(3, "0")}`,
      `"${(c.fullName || "").replace(/"/g, '""')}"`,
      `"${(c.email || "").replace(/"/g, '""')}"`,
      `"${(c.phone || "").replace(/"/g, '""')}"`,
      c.tier,
      String(c.ordersCount),
      String(c.totalSpent),
      formatShortDate(c.lastOrderDate),
    ]);
    const csvContent =
      "\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "hq-store-customers.csv";
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất ${filteredCustomers.length} khách hàng ra file CSV.`);
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);
  const rangeStart =
    filteredCustomers.length === 0
      ? 0
      : (safeCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * ITEMS_PER_PAGE,
    filteredCustomers.length
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={kpiStats.pendingOrdersCount}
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
                QUẢN LÝ KHÁCH HÀNG
              </h1>
              <p className="text-xs text-neutral-500">
                Quản lý hồ sơ, phân hạng và lịch sử mua hàng H&amp;Q Store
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
                placeholder="Tìm nhanh..."
                className="w-28 bg-transparent text-xs text-[#141414] outline-none placeholder:text-neutral-400 sm:w-44"
              />
              <span className="hidden rounded border border-[#EAE8E3] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-400 sm:inline">
                ⌘K
              </span>
            </div>

            <button
              type="button"
              onClick={() => navigate("/orders")}
              title="Đơn hàng chờ xử lý"
              aria-label="Đơn hàng chờ xử lý"
              className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-neutral-700 transition hover:border-[#141414]"
            >
              <Bell className="h-4 w-4" />
              {kpiStats.pendingOrdersCount > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate("/profile")}
              title="Tài khoản quản trị"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-linear-to-br from-indigo-500 to-violet-600 text-xs font-bold text-white shadow-xs transition hover:opacity-90"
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
              {/* Total Customers */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Tổng khách hàng
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                    {loading ? "..." : kpiStats.total}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    {kpiStats.growthPercent}
                  </span>
                </div>
              </div>

              {/* VIP / Loyal Customers */}
              <button
                type="button"
                onClick={() => handleTabChange("loyal")}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-neutral-300"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Khách hàng VIP / Thân thiết
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <Crown className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4">
                  <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                    {loading
                      ? "..."
                      : String(kpiStats.loyalCount).padStart(2, "0")}
                  </span>
                </div>
              </button>

              {/* Total Customer Revenue */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Tổng doanh thu khách
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <DollarSign className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4">
                  <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                    {loading
                      ? "..."
                      : formatRevenueShort(kpiStats.totalCustomerRevenue)}
                  </span>
                </div>
              </div>

              {/* Repeat Rate */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Tỷ lệ quay lại
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4">
                  <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                    {loading ? "..." : `${kpiStats.repeatRate}%`}
                  </span>
                </div>
              </div>
            </section>

            {/* Row 2: Master-Detail Customer Workspace */}
            <section className="grid grid-cols-1 items-start gap-5 xl:grid-cols-12">
              {/* Left Table Card */}
              <div className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs xl:col-span-8">
                {/* Filter Tabs */}
                <div className="flex flex-wrap items-center gap-6 border-b border-[#EAE8E3] px-5 pt-3.5 text-xs">
                  {(
                    [
                      {
                        key: "all",
                        label: `Tất cả (${kpiStats.total})`,
                      },
                      {
                        key: "loyal",
                        label: `Thân thiết (${kpiStats.loyalCount})`,
                      },
                      {
                        key: "new",
                        label: `Khách mới (${kpiStats.newCustomersCount})`,
                      },
                      {
                        key: "no_orders",
                        label: `Chưa có đơn (${kpiStats.noOrderCount})`,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = activeTab === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => handleTabChange(tab.key)}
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

                {/* Search + Action Toolbar */}
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE8E3] px-5 py-3.5">
                  <div className="relative min-w-[220px] flex-1 max-w-sm">
                    <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                    <input
                      type="text"
                      value={searchTerm}
                      onChange={(e) => {
                        setSearchTerm(e.target.value);
                        setCurrentPage(1);
                      }}
                      placeholder="Tìm tên, email, SĐT..."
                      className="w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-9 pr-3 text-xs text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                    />
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={handleExportCsv}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-[#3B49DF] px-4 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Xuất CSV</span>
                    </button>

                    <div className="relative">
                      <button
                        type="button"
                        onClick={() => setShowFilterPanel((prev) => !prev)}
                        className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                          tierFilter !== "all" || sortMode !== "newest"
                            ? "border-[#141414] bg-[#141414] text-white"
                            : "border-[#EAE8E3] bg-white text-neutral-700 hover:border-[#141414]"
                        }`}
                      >
                        <span>Lọc nâng cao</span>
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                      </button>

                      {showFilterPanel && (
                        <div className="absolute right-0 top-full z-30 mt-2 w-60 rounded-xl border border-[#EAE8E3] bg-white p-4 shadow-xl">
                          <div className="space-y-3">
                            <div>
                              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                Lọc theo hạng
                              </label>
                              <select
                                value={tierFilter}
                                onChange={(e) => {
                                  setTierFilter(
                                    e.target.value as CustomerTier | "all"
                                  );
                                  setCurrentPage(1);
                                }}
                                className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none"
                              >
                                <option value="all">Tất cả hạng</option>
                                <option value="Vàng">Hạng Vàng</option>
                                <option value="Bạc">Hạng Bạc</option>
                                <option value="Thành viên">Thành viên</option>
                              </select>
                            </div>

                            <div>
                              <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                                Sắp xếp
                              </label>
                              <select
                                value={sortMode}
                                onChange={(e) => {
                                  setSortMode(e.target.value as SortMode);
                                  setCurrentPage(1);
                                }}
                                className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none"
                              >
                                <option value="newest">Mới nhất</option>
                                <option value="spent_desc">
                                  Chi tiêu cao nhất
                                </option>
                                <option value="orders_desc">
                                  Nhiều đơn nhất
                                </option>
                              </select>
                            </div>

                            <div className="flex items-center justify-between pt-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setTierFilter("all");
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

                {/* Customers Table */}
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[660px] text-left">
                    <thead>
                      <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                        <th className="py-3 pl-5 pr-2 w-8"></th>
                        <th className="py-3 px-3">KHÁCH HÀNG</th>
                        <th className="py-3 px-3">HẠNG</th>
                        <th className="py-3 px-3">ĐƠN HÀNG &amp; CHI TIÊU</th>
                        <th className="py-3 px-3">LẦN CUỐI MUA</th>
                        <th className="py-3 pl-3 pr-5 text-right">THAO TÁC</th>
                      </tr>
                    </thead>

                    <tbody className="divide-y divide-[#EAE8E3] text-xs">
                      {loading ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-14 text-center text-neutral-400"
                          >
                            Đang tải dữ liệu khách hàng...
                          </td>
                        </tr>
                      ) : paginatedCustomers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={6}
                            className="py-14 text-center text-neutral-400"
                          >
                            Không tìm thấy khách hàng phù hợp.
                          </td>
                        </tr>
                      ) : (
                        paginatedCustomers.map((customer) => {
                          const isSelected = selectedCustomer?.id === customer.id;
                          return (
                            <tr
                              key={customer.id}
                              onClick={() => setSelectedCustomerId(customer.id)}
                              className={`cursor-pointer transition ${
                                isSelected
                                  ? "bg-indigo-50/45"
                                  : "hover:bg-[#FAF9F6]/70"
                              }`}
                            >
                              <td className="py-3.5 pl-5 pr-2">
                                <span
                                  className={`flex h-4 w-4 items-center justify-center rounded border transition ${
                                    isSelected
                                      ? "border-[#3B49DF] bg-[#3B49DF] text-white"
                                      : "border-neutral-300 bg-white"
                                  }`}
                                >
                                  {isSelected && (
                                    <span className="h-1.5 w-1.5 rounded-full bg-white" />
                                  )}
                                </span>
                              </td>

                              <td className="py-3.5 px-3">
                                <div className="flex items-center gap-3">
                                  <span
                                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full border text-xs font-bold ${getAvatarTone(
                                      customer.id
                                    )}`}
                                  >
                                    {(customer.fullName || "K")
                                      .trim()
                                      .charAt(0)
                                      .toUpperCase()}
                                  </span>
                                  <div className="min-w-0">
                                    <div className="flex items-center gap-1.5">
                                      <span className="truncate font-bold text-[#141414]">
                                        {customer.fullName}
                                      </span>
                                      <span className="shrink-0 font-mono text-[10px] text-neutral-400">
                                        #KH{String(customer.id).padStart(3, "0")}
                                      </span>
                                    </div>
                                    <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                                      {customer.phone || "Chưa có SĐT"} •{" "}
                                      {customer.email}
                                    </p>
                                  </div>
                                </div>
                              </td>

                              <td className="py-3.5 px-3">
                                <span
                                  className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${getTierBadgeStyle(
                                    customer.tier
                                  )}`}
                                >
                                  {customer.tier}
                                </span>
                              </td>

                              <td className="py-3.5 px-3 font-medium text-[#141414]">
                                {customer.ordersCount > 0 ? (
                                  <span>
                                    {customer.ordersCount} đơn •{" "}
                                    <strong className="font-bold">
                                      {customer.totalSpent.toLocaleString(
                                        "vi-VN"
                                      )}
                                      đ
                                    </strong>
                                  </span>
                                ) : (
                                  <span className="text-neutral-400">
                                    Chưa có đơn
                                  </span>
                                )}
                              </td>

                              <td className="py-3.5 px-3 text-neutral-600">
                                {formatShortDate(customer.lastOrderDate)}
                              </td>

                              <td
                                className="py-3.5 pl-3 pr-5 text-right"
                                onClick={(e) => e.stopPropagation()}
                              >
                                <div className="inline-flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => handleOpenEdit(customer)}
                                    title="Chỉnh sửa thông tin"
                                    aria-label={`Chỉnh sửa ${customer.fullName}`}
                                    className="cursor-pointer rounded-lg p-1.5 text-neutral-500 transition hover:bg-neutral-100 hover:text-[#141414]"
                                  >
                                    <Pencil className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      void handleDeleteCustomer(customer)
                                    }
                                    title="Xóa khách hàng"
                                    aria-label={`Xóa ${customer.fullName}`}
                                    className="cursor-pointer rounded-lg p-1.5 text-neutral-500 transition hover:bg-red-50 hover:text-red-600"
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
                    {filteredCustomers.length} khách hàng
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
              </div>

              {/* Right Customer Detail Panel */}
              <aside className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs xl:sticky xl:top-6 xl:col-span-4">
                <div className="flex items-center justify-between border-b border-[#EAE8E3] pb-3.5">
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.14em] text-[#141414]">
                    CHI TIẾT KHÁCH HÀNG
                  </h2>
                  {selectedCustomer && (
                    <button
                      type="button"
                      onClick={() => setSelectedCustomerId(null)}
                      aria-label="Bỏ chọn khách hàng"
                      className="cursor-pointer rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-[#141414]"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                {!selectedCustomer ? (
                  <div className="py-16 text-center text-xs text-neutral-400">
                    Chọn một khách hàng trong bảng để xem chi tiết.
                  </div>
                ) : (
                  <div className="mt-4 space-y-5">
                    {/* Customer Header */}
                    <div className="flex items-center gap-3.5">
                      <span
                        className={`flex h-12 w-12 shrink-0 items-center justify-center rounded-full border text-base font-bold ${getAvatarTone(
                          selectedCustomer.id
                        )}`}
                      >
                        {(selectedCustomer.fullName || "K")
                          .trim()
                          .charAt(0)
                          .toUpperCase()}
                      </span>
                      <div className="min-w-0">
                        <h3 className="truncate text-base font-extrabold text-[#141414]">
                          {selectedCustomer.fullName}
                        </h3>
                        <div className="mt-1 flex flex-wrap items-center gap-1.5">
                          <span className="font-mono text-[11px] text-neutral-400">
                            #KH{String(selectedCustomer.id).padStart(3, "0")}
                          </span>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${getTierBadgeStyle(
                              selectedCustomer.tier
                            )}`}
                          >
                            Hạng {selectedCustomer.tier}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Quick Action Buttons */}
                    <div className="grid grid-cols-3 gap-2">
                      <a
                        href={
                          selectedCustomer.phone
                            ? `tel:${selectedCustomer.phone}`
                            : undefined
                        }
                        onClick={(e) => {
                          if (!selectedCustomer.phone) {
                            e.preventDefault();
                            toast.info("Khách hàng chưa cập nhật số điện thoại.");
                          }
                        }}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 text-xs font-semibold text-neutral-800 transition hover:border-[#141414]"
                      >
                        <Phone className="h-3.5 w-3.5" />
                        <span>Gọi</span>
                      </a>

                      <a
                        href={`mailto:${selectedCustomer.email}`}
                        className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 text-xs font-semibold text-neutral-800 transition hover:border-[#141414]"
                      >
                        <Mail className="h-3.5 w-3.5" />
                        <span>Email</span>
                      </a>

                      <button
                        type="button"
                        onClick={() => handleOpenEdit(selectedCustomer)}
                        className="inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 text-xs font-semibold text-neutral-800 transition hover:border-[#141414]"
                      >
                        <Pencil className="h-3.5 w-3.5" />
                        <span>Sửa</span>
                      </button>
                    </div>

                    {/* Contact Info Lines */}
                    <div className="space-y-1.5 text-xs text-neutral-600">
                      <p>
                        <span className="text-neutral-400">Điện thoại:</span>{" "}
                        <strong className="font-semibold text-[#141414]">
                          {selectedCustomer.phone || "Chưa cung cấp"}
                        </strong>
                      </p>
                      <p className="truncate">
                        <span className="text-neutral-400">Email:</span>{" "}
                        <strong className="font-semibold text-[#141414]">
                          {selectedCustomer.email}
                        </strong>
                      </p>
                      <p>
                        <span className="text-neutral-400">Địa chỉ:</span>{" "}
                        <strong className="font-semibold text-[#141414]">
                          {selectedCustomer.address || "Chưa cung cấp"}
                        </strong>
                      </p>
                    </div>

                    {/* Summary Strip */}
                    <div className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-4 py-2.5 text-center text-xs font-semibold text-[#141414]">
                      Tổng chi tiêu:{" "}
                      <span className="font-extrabold">
                        {selectedCustomer.totalSpent.toLocaleString("vi-VN")}đ
                      </span>{" "}
                      • {selectedCustomer.ordersCount} đơn hàng
                    </div>

                    {/* Recent Order History */}
                    <div className="space-y-2.5">
                      <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">
                        LỊCH SỬ ĐƠN HÀNG
                      </p>
                      {selectedCustomer.ordersList.length === 0 ? (
                        <p className="rounded-xl border border-dashed border-[#EAE8E3] py-4 text-center text-xs text-neutral-400">
                          Chưa có đơn hàng nào.
                        </p>
                      ) : (
                        <div className="space-y-2 text-xs">
                          {selectedCustomer.ordersList
                            .slice(0, 3)
                            .map((order) => {
                              const statusMeta = getOrderStatusChip(
                                order.status
                              );
                              return (
                                <div
                                  key={order.id}
                                  className="flex items-center justify-between gap-2"
                                >
                                  <span className="truncate font-mono font-semibold text-[#141414]">
                                    • #{order.orderCode}
                                  </span>
                                  <span className="shrink-0 text-neutral-700">
                                    {Number(
                                      order.totalAmount || 0
                                    ).toLocaleString("vi-VN")}
                                    đ •{" "}
                                    <strong className={statusMeta.className}>
                                      {statusMeta.label}
                                    </strong>
                                  </span>
                                </div>
                              );
                            })}
                        </div>
                      )}
                    </div>

                    {/* Bottom Full Profile CTA */}
                    <button
                      type="button"
                      onClick={() => setIsFullModalOpen(true)}
                      className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-[#3B49DF] py-3 text-xs font-bold text-white shadow-xs transition hover:bg-indigo-700"
                    >
                      <span>Xem hồ sơ đầy đủ</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </aside>
            </section>
          </div>
        </main>
      </div>

      {/* Full Profile Modal */}
      <CustomerModal
        isOpen={isFullModalOpen}
        onClose={() => setIsFullModalOpen(false)}
        customer={selectedCustomer}
        orders={selectedCustomer?.ordersList || []}
      />

      {/* Edit Customer Modal */}
      {editingCustomer && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setEditingCustomer(null)}
        >
          <form
            onSubmit={handleSaveEdit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
              <div>
                <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-400">
                  CẬP NHẬT KHÁCH HÀNG
                </p>
                <h3 className="text-base font-extrabold text-[#141414]">
                  {editingCustomer.fullName}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="cursor-pointer rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-[#141414]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              <div>
                <label className="font-bold text-neutral-700">Họ và tên</label>
                <input
                  type="text"
                  value={editFullName}
                  onChange={(e) => setEditFullName(e.target.value)}
                  required
                  className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141414] outline-none focus:border-[#141414] focus:bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-neutral-700">
                  Số điện thoại
                </label>
                <input
                  type="tel"
                  value={editPhone}
                  onChange={(e) => setEditPhone(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141414] outline-none focus:border-[#141414] focus:bg-white"
                />
              </div>

              <div>
                <label className="font-bold text-neutral-700">Địa chỉ</label>
                <input
                  type="text"
                  value={editAddress}
                  onChange={(e) => setEditAddress(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-3.5 py-2.5 text-sm text-[#141414] outline-none focus:border-[#141414] focus:bg-white"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#EAE8E3] bg-[#FAF9F6] px-6 py-4">
              <button
                type="button"
                onClick={() => setEditingCustomer(null)}
                className="cursor-pointer rounded-full border border-[#EAE8E3] bg-white px-5 py-2 text-xs font-bold text-neutral-700 hover:border-[#141414]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSavingEdit}
                className="cursor-pointer rounded-full bg-[#3B49DF] px-6 py-2 text-xs font-bold text-white transition hover:bg-indigo-700 disabled:opacity-50"
              >
                {isSavingEdit ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default CustomerManager;
