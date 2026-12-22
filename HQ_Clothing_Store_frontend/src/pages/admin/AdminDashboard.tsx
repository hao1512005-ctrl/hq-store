import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import axios from "axios";
import {
  ArrowRight,
  BarChart3,
  Bell,
  Building2,
  FileText,
  Menu,
  Package,
  Search,
  Shirt,
  ShoppingBag,
  Tag,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import AdminSidebar from "../../components/AdminSidebar";
import { API_BASE } from "../../services/api";

interface AdminOrderRecord {
  id: number;
  orderCode: string;
  fullName: string;
  totalAmount: number;
  status: string;
  paymentStatus?: string;
  orderDate?: string;
  paymentDate?: string | null;
}

interface AdminVariantRecord {
  stockQuantity?: number;
}

interface AdminProductRecord {
  id: number;
  variants?: AdminVariantRecord[];
}

interface AdminUserRecord {
  id: number;
  createdAt?: string;
}

interface RevenueTrendPoint {
  label: string;
  fullDate: string;
  revenue: number;
}

interface QuickShortcut {
  title: string;
  path: string;
  badge: number;
  hideZero?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  iconBoxClass: string;
  badgeClass: string;
}

function formatCompactMoney(amount: number): string {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)}M`;
  }
  return `${(amount / 1_000).toFixed(1)}K`;
}

function formatAxisMoney(amount: number): string {
  if (amount >= 1_000_000) {
    return `${(amount / 1_000_000).toFixed(1)}M`;
  }
  if (amount === 0) return "0K";
  return `${Math.round(amount / 1_000)}K`;
}

function formatCompactCount(count: number): string {
  if (count >= 1_000) {
    return `${(count / 1_000).toFixed(1)}K`;
  }
  return String(count);
}

function formatShortDayMonth(date: Date): string {
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  return `${day}/${month}`;
}

function getDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function isOrderRevenueCounted(order: AdminOrderRecord): boolean {
  const status = (order.status || "").toLowerCase();
  const paymentStatus = (order.paymentStatus || "").toLowerCase();
  return (
    status === "paid" ||
    status === "completed" ||
    status === "success" ||
    paymentStatus === "paid" ||
    Boolean(order.paymentDate)
  );
}

function getOrderStatusBadge(status: string): { label: string; className: string } {
  const normalized = (status || "").toLowerCase();
  if (normalized === "pending") {
    return {
      label: "Chờ xử lý",
      className: "border border-amber-200/80 bg-amber-50 text-amber-700",
    };
  }
  if (normalized === "shipping") {
    return {
      label: "Đang giao",
      className: "border border-sky-200/80 bg-sky-50 text-sky-700",
    };
  }
  if (normalized === "success" || normalized === "completed") {
    return {
      label: "Hoàn thành",
      className: "border border-emerald-200/80 bg-emerald-50 text-emerald-700",
    };
  }
  return {
    label: "Đã hủy",
    className: "border border-red-200/80 bg-red-50 text-red-700",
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

const AdminDashboard = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);

  const [orders, setOrders] = useState<AdminOrderRecord[]>([]);
  const [products, setProducts] = useState<AdminProductRecord[]>([]);
  const [users, setUsers] = useState<AdminUserRecord[]>([]);
  const [suppliersCount, setSuppliersCount] = useState(0);
  const [promotionsCount, setPromotionsCount] = useState(0);
  const [newsCount, setNewsCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const authRaw = sessionStorage.getItem("auth");
    if (!authRaw) {
      toast.error("Vui lòng đăng nhập trước!");
      navigate("/auth");
      return;
    }

    let role = "";
    try {
      const parsed = JSON.parse(authRaw) as { user?: { role?: string } };
      role = parsed?.user?.role?.toLowerCase() || "";
    } catch {
      role = "";
    }

    if (role !== "admin") {
      toast.error("Bạn không có quyền truy cập trang này!");
      navigate("/home");
      return;
    }

    let cancelled = false;
    Promise.all([
      axios.get<AdminOrderRecord[]>(`${API_BASE}/orders/admin/all`).catch(() => ({ data: [] })),
      axios.get<AdminProductRecord[]>(`${API_BASE}/products/admin/all`).catch(() => ({ data: [] })),
      axios.get<AdminUserRecord[]>(`${API_BASE}/users`).catch(() => ({ data: [] })),
      axios.get<unknown[]>(`${API_BASE}/suppliers`).catch(() => ({ data: [] })),
      axios.get<unknown[]>(`${API_BASE}/promotions`).catch(() => ({ data: [] })),
      axios.get<unknown[]>(`${API_BASE}/news/admin/all`).catch(() => ({ data: [] })),
    ])
      .then(([ordersRes, productsRes, usersRes, suppliersRes, promotionsRes, newsRes]) => {
        if (cancelled) return;
        setOrders(Array.isArray(ordersRes.data) ? ordersRes.data : []);
        setProducts(Array.isArray(productsRes.data) ? productsRes.data : []);
        setUsers(Array.isArray(usersRes.data) ? usersRes.data : []);
        setSuppliersCount(Array.isArray(suppliersRes.data) ? suppliersRes.data.length : 0);
        setPromotionsCount(Array.isArray(promotionsRes.data) ? promotionsRes.data.length : 0);
        setNewsCount(Array.isArray(newsRes.data) ? newsRes.data.length : 0);
      })
      .catch((error) => {
        console.error("Error loading admin dashboard:", error);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [navigate]);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const metrics = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const todayKey = getDateKey(today);

    const yesterday = new Date(today);
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayKey = getDateKey(yesterday);

    let todayRevenue = 0;
    let yesterdayRevenue = 0;
    let todayOrdersCount = 0;
    let pendingOrdersCount = 0;

    const revenueByDay = new Map<string, number>();

    for (const order of orders) {
      if ((order.status || "").toLowerCase() === "pending") {
        pendingOrdersCount += 1;
      }
      if (!order.orderDate) continue;
      const parsed = new Date(order.orderDate);
      if (Number.isNaN(parsed.getTime())) continue;
      const dayKey = getDateKey(parsed);

      if (dayKey === todayKey) {
        todayOrdersCount += 1;
      }

      if (isOrderRevenueCounted(order)) {
        const amount = Number(order.totalAmount || 0);
        revenueByDay.set(dayKey, (revenueByDay.get(dayKey) || 0) + amount);
        if (dayKey === todayKey) {
          todayRevenue += amount;
        } else if (dayKey === yesterdayKey) {
          yesterdayRevenue += amount;
        }
      }
    }

    let revenueDeltaText = "0%";
    if (yesterdayRevenue > 0) {
      const pct = Math.round(((todayRevenue - yesterdayRevenue) / yesterdayRevenue) * 100);
      revenueDeltaText = `${pct >= 0 ? "+" : ""}${pct}%`;
    } else if (todayRevenue > 0) {
      revenueDeltaText = "+100%";
    }

    const totalStock = products.reduce((sum, product) => {
      const variants = Array.isArray(product.variants) ? product.variants : [];
      return (
        sum +
        variants.reduce(
          (varSum, variant) => varSum + Number(variant.stockQuantity || 0),
          0
        )
      );
    }, 0);

    const lowStockVariants = products.reduce((sum, product) => {
      const variants = Array.isArray(product.variants) ? product.variants : [];
      return (
        sum +
        variants.filter((variant) => Number(variant.stockQuantity || 0) <= 5).length
      );
    }, 0);

    const chartPoints: RevenueTrendPoint[] = [];
    for (let offset = 6; offset >= 0; offset -= 1) {
      const d = new Date(today);
      d.setDate(today.getDate() - offset);
      const key = getDateKey(d);
      chartPoints.push({
        label: formatShortDayMonth(d),
        fullDate: key,
        revenue: revenueByDay.get(key) || 0,
      });
    }

    const startRange = chartPoints[0]?.label || "";
    const endRange = chartPoints[chartPoints.length - 1]?.label || "";
    const latestDayRevenue = chartPoints[chartPoints.length - 1]?.revenue || 0;
    const peakRevenue = Math.max(
      latestDayRevenue,
      ...chartPoints.map((pt) => pt.revenue)
    );

    const totalCustomers = users.length;
    const recentUsersCutoff = new Date(today);
    recentUsersCutoff.setDate(today.getDate() - 7);
    const recentUsersCount = users.filter((u) => {
      if (!u.createdAt) return false;
      const d = new Date(u.createdAt);
      return !Number.isNaN(d.getTime()) && d >= recentUsersCutoff;
    }).length;
    const customerBadgeText =
      totalCustomers > 0 && recentUsersCount > 0
        ? `+${Math.max(1, Math.round((recentUsersCount / totalCustomers) * 100))}%`
        : `${totalCustomers} TK`;

    return {
      todayRevenue,
      revenueDeltaText,
      pendingOrdersCount,
      todayOrdersCount,
      totalCustomers,
      customerBadgeText,
      totalStock,
      lowStockVariants,
      chartPoints,
      rangeLabel: `${startRange} - ${endRange}`,
      highlightRevenue: latestDayRevenue > 0 ? latestDayRevenue : peakRevenue,
    };
  }, [orders, products, users]);

  const latestOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const sorted = [...orders].sort((a, b) => {
      const tA = a.orderDate ? new Date(a.orderDate).getTime() : 0;
      const tB = b.orderDate ? new Date(b.orderDate).getTime() : 0;
      return tB - tA;
    });
    const filtered = query
      ? sorted.filter(
          (o) =>
            (o.orderCode || "").toLowerCase().includes(query) ||
            (o.fullName || "").toLowerCase().includes(query)
        )
      : sorted;
    return filtered.slice(0, 4);
  }, [orders, searchTerm]);

  const quickShortcuts = useMemo<QuickShortcut[]>(() => {
    const all: QuickShortcut[] = [
      {
        title: "Sản phẩm",
        path: "/admin/products",
        badge: products.length,
        icon: Shirt,
        iconBoxClass: "bg-indigo-50 text-indigo-600",
        badgeClass: "bg-indigo-50 text-indigo-700",
      },
      {
        title: "Đơn hàng",
        path: "/orders",
        badge: orders.length,
        icon: ShoppingBag,
        iconBoxClass: "bg-amber-50 text-amber-600",
        badgeClass: "bg-amber-50 text-amber-700",
      },
      {
        title: "Khách hàng",
        path: "/customers",
        badge: users.length,
        icon: Users,
        iconBoxClass: "bg-emerald-50 text-emerald-600",
        badgeClass: "bg-emerald-50 text-emerald-700",
      },
      {
        title: "Khuyến mãi",
        path: "/admin/promotions",
        badge: promotionsCount,
        icon: Tag,
        iconBoxClass: "bg-rose-50 text-rose-600",
        badgeClass: "bg-rose-50 text-rose-700",
      },
      {
        title: "Kho",
        path: "/admin/inventory",
        badge: metrics.lowStockVariants,
        hideZero: true,
        icon: Package,
        iconBoxClass: "bg-violet-50 text-violet-600",
        badgeClass: "bg-violet-50 text-violet-700",
      },
      {
        title: "Nhà cung cấp",
        path: "/suppliers",
        badge: suppliersCount,
        icon: Building2,
        iconBoxClass: "bg-teal-50 text-teal-600",
        badgeClass: "bg-teal-50 text-teal-700",
      },
      {
        title: "Báo cáo thống kê",
        path: "/reports",
        badge: metrics.todayOrdersCount || orders.length,
        icon: BarChart3,
        iconBoxClass: "bg-purple-50 text-purple-600",
        badgeClass: "bg-purple-50 text-purple-700",
      },
      {
        title: "Tin tức",
        path: "/admin/news",
        badge: newsCount,
        icon: FileText,
        iconBoxClass: "bg-red-50 text-red-600",
        badgeClass: "bg-red-50 text-red-700",
      },
    ];

    const query = searchTerm.trim().toLowerCase();
    return query
      ? all.filter((item) => item.title.toLowerCase().includes(query))
      : all;
  }, [
    products.length,
    orders.length,
    users.length,
    promotionsCount,
    metrics.lowStockVariants,
    metrics.todayOrdersCount,
    suppliersCount,
    newsCount,
    searchTerm,
  ]);

  const adminInitial = useMemo(() => getAdminInitial(), []);

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={metrics.pendingOrdersCount}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAE8E3] bg-[#FAF9F6] px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Mở hoặc thu gọn thanh điều hướng"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#EAE8E3] bg-white text-neutral-700 transition hover:border-[#141414] hover:text-[#141414]"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-extrabold uppercase tracking-tight text-[#141414] sm:text-2xl">
                BẢNG ĐIỀU KHIỂN
              </h1>
              <p className="text-xs text-neutral-500">
                Tổng quan vận hành và chỉ số kinh doanh H&amp;Q Store
              </p>
            </div>
          </div>

          {/* Right Quick Actions */}
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-2 rounded-full border border-[#EAE8E3] bg-white px-3.5 py-1.5 shadow-2xs focus-within:border-[#141414]">
              <Search className="h-3.5 w-3.5 text-neutral-400" />
              <input
                ref={searchInputRef}
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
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
              aria-label="Thông báo đơn hàng chờ xử lý"
              className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-neutral-700 transition hover:border-[#141414]"
            >
              <Bell className="h-4 w-4" />
              {metrics.pendingOrdersCount > 0 && (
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
          <div className="mx-auto max-w-[1400px] space-y-5">
            {/* Row 1: 4 KPI Stat Cards */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* KPI 1: Revenue Today */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs transition hover:shadow-sm">
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Doanh thu hôm nay
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-50 text-indigo-600">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <div className="flex items-baseline gap-1.5">
                    <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                      {loading ? "..." : formatCompactMoney(metrics.todayRevenue)}
                    </span>
                    <span className="text-[11px] font-semibold uppercase text-neutral-400">
                      VND
                    </span>
                  </div>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-semibold text-indigo-700">
                    {metrics.revenueDeltaText}
                  </span>
                </div>
              </div>

              {/* KPI 2: Pending Orders */}
              <button
                type="button"
                onClick={() => navigate("/orders")}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-neutral-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Đơn hàng chờ xử lý
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-50 text-amber-600">
                    <Package className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                    {loading ? "..." : metrics.pendingOrdersCount}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      metrics.pendingOrdersCount > 0
                        ? "bg-amber-50 text-amber-700"
                        : "bg-emerald-50 text-emerald-700"
                    }`}
                  >
                    {metrics.pendingOrdersCount > 0 ? "Cần duyệt" : "Đã xử lý"}
                  </span>
                </div>
              </button>

              {/* KPI 3: Customers */}
              <button
                type="button"
                onClick={() => navigate("/customers")}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-neutral-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Khách hàng mới
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-50 text-emerald-600">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                    {loading ? "..." : metrics.totalCustomers}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                    {metrics.customerBadgeText}
                  </span>
                </div>
              </button>

              {/* KPI 4: Inventory Stock */}
              <button
                type="button"
                onClick={() => navigate("/admin/inventory")}
                className="cursor-pointer rounded-2xl border border-[#EAE8E3] bg-white p-5 text-left shadow-2xs transition hover:border-neutral-300 hover:shadow-sm"
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-semibold text-neutral-600">
                    Sản phẩm tồn kho
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-50 text-violet-600">
                    <Shirt className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-4 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                    {loading ? "..." : formatCompactCount(metrics.totalStock)}
                  </span>
                  <span
                    className={`rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${
                      metrics.lowStockVariants > 10
                        ? "bg-amber-50 text-amber-700"
                        : "bg-sky-50 text-sky-700"
                    }`}
                  >
                    {metrics.lowStockVariants > 10 ? "Cần nhập thêm" : "Ổn định"}
                  </span>
                </div>
              </button>
            </section>

            {/* Row 2: Revenue Chart + Latest Orders */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-12">
              {/* 7-Day Revenue Area Chart */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-6 shadow-2xs lg:col-span-7">
                <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold uppercase tracking-tight text-[#141414]">
                      BIỂU ĐỒ DOANH THU 7 NGÀY GẦN NHẤT
                    </h2>
                    <p className="mt-0.5 text-xs text-neutral-500">
                      Doanh thu theo ngày ({metrics.rangeLabel})
                    </p>
                  </div>
                  <div className="text-right">
                    <span className="text-sm font-extrabold text-[#3B49DF]">
                      {formatCompactMoney(metrics.highlightRevenue)} VND
                    </span>
                  </div>
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart
                      data={metrics.chartPoints}
                      margin={{ top: 10, right: 12, left: -10, bottom: 0 }}
                    >
                      <defs>
                        <linearGradient id="hqRevenueGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="#3B49DF" stopOpacity={0.22} />
                          <stop offset="95%" stopColor="#3B49DF" stopOpacity={0.01} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid
                        strokeDasharray="3 3"
                        vertical={false}
                        stroke="#F0EFEA"
                      />
                      <XAxis
                        dataKey="label"
                        tick={{ fontSize: 11, fill: "#737373" }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tickFormatter={formatAxisMoney}
                        tick={{ fontSize: 11, fill: "#737373" }}
                        axisLine={false}
                        tickLine={false}
                        width={46}
                      />
                      <Tooltip
                        formatter={(value) => [
                          `${Number(value || 0).toLocaleString("vi-VN")}đ`,
                          "Doanh thu",
                        ]}
                        contentStyle={{
                          borderRadius: "12px",
                          border: "1px solid #EAE8E3",
                          fontSize: "12px",
                          boxShadow: "0 10px 24px -8px rgba(20,20,20,0.12)",
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#3B49DF"
                        strokeWidth={2.2}
                        fill="url(#hqRevenueGrad)"
                        activeDot={{ r: 5, fill: "#3B49DF", stroke: "#FFFFFF", strokeWidth: 2 }}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </div>

              {/* Latest Orders */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-6 shadow-2xs lg:col-span-5">
                <div className="mb-4 flex items-center justify-between gap-2">
                  <h2 className="text-sm font-extrabold uppercase tracking-tight text-[#141414]">
                    ĐƠN HÀNG MỚI NHẤT
                  </h2>
                  <button
                    type="button"
                    onClick={() => navigate("/orders")}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs font-semibold text-[#3B49DF] transition hover:underline"
                  >
                    <span>Xem tất cả</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>

                {latestOrders.length === 0 ? (
                  <div className="flex h-48 items-center justify-center text-xs text-neutral-400">
                    {loading ? "Đang tải đơn hàng..." : "Chưa có đơn hàng phù hợp."}
                  </div>
                ) : (
                  <div className="divide-y divide-[#EAE8E3]">
                    {latestOrders.map((order) => {
                      const badge = getOrderStatusBadge(order.status);
                      return (
                        <button
                          key={order.id}
                          type="button"
                          onClick={() => navigate("/orders")}
                          className="flex w-full cursor-pointer items-center justify-between gap-3 py-3.5 text-left transition hover:bg-[#FAF9F6]/70"
                        >
                          <div className="min-w-0">
                            <p className="truncate font-mono text-xs font-bold text-[#141414]">
                              #{order.orderCode}
                            </p>
                            <p className="mt-0.5 truncate text-xs text-neutral-500">
                              {order.fullName || "Khách vãng lai"}
                            </p>
                          </div>

                          <div className="flex shrink-0 items-center gap-2.5">
                            <span className="text-xs font-extrabold text-[#141414]">
                              {Number(order.totalAmount || 0).toLocaleString("vi-VN")}đ
                            </span>
                            <span
                              className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${badge.className}`}
                            >
                              {badge.label}
                            </span>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            </section>

            {/* Row 3: Quick Access Shortcuts */}
            <section className="rounded-2xl border border-[#EAE8E3] bg-white p-6 shadow-2xs">
              <div className="mb-4">
                <h2 className="text-sm font-extrabold uppercase tracking-tight text-[#141414]">
                  TRUY CẬP NHANH
                </h2>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Lối tắt truy cập các phân mục quản lý.
                </p>
              </div>

              {quickShortcuts.length === 0 ? (
                <p className="py-6 text-center text-xs text-neutral-400">
                  Không tìm thấy phân mục phù hợp với &ldquo;{searchTerm}&rdquo;.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                  {quickShortcuts.map((item) => {
                    const Icon = item.icon;
                    const showBadge = !(item.hideZero && item.badge === 0);
                    return (
                      <button
                        key={item.path}
                        type="button"
                        onClick={() => navigate(item.path)}
                        className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6]/60 px-4 py-3 text-left transition hover:border-[#141414] hover:bg-white"
                      >
                        <span className="flex min-w-0 items-center gap-3">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${item.iconBoxClass}`}
                          >
                            <Icon className="h-4 w-4" />
                          </span>
                          <span className="truncate text-xs font-bold text-[#141414]">
                            {item.title}
                          </span>
                        </span>

                        {showBadge && (
                          <span
                            className={`inline-flex h-5 min-w-[24px] shrink-0 items-center justify-center rounded-full px-2 text-[11px] font-bold ${item.badgeClass}`}
                          >
                            {item.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminDashboard;
