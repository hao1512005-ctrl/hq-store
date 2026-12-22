import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  Area,
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Box,
  Calendar,
  DollarSign,
  Menu,
  Search,
  TrendingUp,
  Upload,
  Users,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import AdminNotificationBell from "../../components/AdminNotificationBell";
import { API_BASE, statsApi } from "../../services/api";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../../utils/imageFallback";
import { normalizeSearchText } from "../../utils/productFilters";

interface RevenueTrendItem {
  day: string;
  revenue: number;
}

interface CategoryDistributionItem {
  name: string;
  value: number;
}

interface VipCustomerItem {
  name: string;
  orders: number;
  total: number;
}

interface OrderStatusItem {
  name: string;
  value: number;
}

interface AdminOrderSummary {
  id: number;
  userId?: number | null;
  orderCode: string;
  fullName?: string;
  totalAmount: number;
  status: string;
  paymentStatus: string;
  orderDate: string;
}

interface OrderDetailItem {
  productId: number;
  productName: string;
  priceAtPurchase: number;
  quantity: number;
  image?: string;
}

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

interface TopProductMetric {
  productId: number;
  name: string;
  image: string;
  sold: number;
  revenue: number;
}

type DatePresetKey = "today" | "7days" | "30days" | "custom";

const DONUT_COLORS = [
  "#3B5BDB",
  "#2F9E66",
  "#F59F00",
  "#7950F2",
  "#E03131",
  "#141414",
];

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

function formatCurrency(value: number): string {
  return `${Math.round(value || 0).toLocaleString("vi-VN")}đ`;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function formatShortDay(date: Date): string {
  const d = String(date.getDate()).padStart(2, "0");
  const m = String(date.getMonth() + 1).padStart(2, "0");
  return `${d}/${m}`;
}

function getTierBadge(totalSpent: number): {
  label: string;
  className: string;
} {
  if (totalSpent >= 1_500_000) {
    return {
      label: "Vàng",
      className: "border border-amber-200/80 bg-amber-50 text-amber-800",
    };
  }
  if (totalSpent >= 600_000) {
    return {
      label: "Bạc",
      className: "border border-slate-200 bg-slate-100 text-slate-700",
    };
  }
  return {
    label: "Thành viên",
    className: "border border-[#EAE8E3] bg-[#FAF9F6] text-neutral-600",
  };
}

function getPromotionRuntimeMeta(promo: PromotionRecord): {
  label: string;
  className: string;
} {
  const isManualActive = promo.status === 1 || promo.status === true;
  if (!isManualActive) {
    return {
      label: "Tạm dừng",
      className: "border border-[#EAE8E3] bg-[#FAF9F6] text-neutral-500",
    };
  }
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const start = promo.startDate ? new Date(promo.startDate) : null;
  const end = promo.endDate ? new Date(promo.endDate) : null;

  if (end && !Number.isNaN(end.getTime())) {
    end.setHours(23, 59, 59, 999);
    if (end < today) {
      return {
        label: "Hết hạn",
        className: "border border-red-200/80 bg-red-50 text-red-600",
      };
    }
  }
  if (start && !Number.isNaN(start.getTime())) {
    start.setHours(0, 0, 0, 0);
    if (start > today) {
      return {
        label: "Sắp diễn ra",
        className: "border border-amber-200/80 bg-amber-50 text-amber-700",
      };
    }
  }
  return {
    label: "Đang chạy",
    className: "border border-emerald-200/80 bg-emerald-50 text-emerald-700",
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const Statistics = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [preset, setPreset] = useState<DatePresetKey>("7days");
  const [customStart, setCustomStart] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 6);
    return toIsoDate(d);
  });
  const [customEnd, setCustomEnd] = useState(() => toIsoDate(new Date()));
  const [showCustomPopover, setShowCustomPopover] = useState(false);

  const [quickSearch, setQuickSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const [dashboardStats, setDashboardStats] = useState<{
    totalRevenue: number;
    totalOrders: number;
    totalCustomers: number;
    avgOrderValue: number;
    totalProducts: number;
    revenueTrend: RevenueTrendItem[];
    categoryDistribution: CategoryDistributionItem[];
    vipCustomers: VipCustomerItem[];
    orderStatusDistribution: OrderStatusItem[];
  }>({
    totalRevenue: 0,
    totalOrders: 0,
    totalCustomers: 0,
    avgOrderValue: 0,
    totalProducts: 0,
    revenueTrend: [],
    categoryDistribution: [],
    vipCustomers: [],
    orderStatusDistribution: [],
  });

  const [allOrders, setAllOrders] = useState<AdminOrderSummary[]>([]);
  const [promotions, setPromotions] = useState<PromotionRecord[]>([]);
  const [topProducts, setTopProducts] = useState<TopProductMetric[]>([]);

  const quickSearchRef = useRef<HTMLInputElement>(null);

  const apiRangeParam = preset === "30days" ? "30days" : "7days";

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      statsApi.getDashboard(apiRangeParam),
      axios
        .get<AdminOrderSummary[]>(`${API_BASE}/orders/admin/all`)
        .catch(() => ({ data: [] as AdminOrderSummary[] })),
      axios
        .get<PromotionRecord[]>(`${API_BASE}/promotions`)
        .catch(() => ({ data: [] as PromotionRecord[] })),
    ])
      .then(([dashRes, ordersRes, promosRes]) => {
        if (cancelled) return;
        setError("");
        setDashboardStats({
          totalRevenue: Number(dashRes.totalRevenue || 0),
          totalOrders: Number(dashRes.totalOrders || 0),
          totalCustomers: Number(dashRes.totalCustomers || 0),
          avgOrderValue: Number(dashRes.avgOrderValue || 0),
          totalProducts: Number(dashRes.totalProducts || 0),
          revenueTrend: Array.isArray(dashRes.revenueTrend)
            ? dashRes.revenueTrend
            : [],
          categoryDistribution: Array.isArray(dashRes.categoryDistribution)
            ? dashRes.categoryDistribution
            : [],
          vipCustomers: Array.isArray(dashRes.vipCustomers)
            ? dashRes.vipCustomers
            : [],
          orderStatusDistribution: Array.isArray(
            dashRes.orderStatusDistribution
          )
            ? dashRes.orderStatusDistribution
            : [],
        });
        setAllOrders(Array.isArray(ordersRes.data) ? ordersRes.data : []);
        setPromotions(Array.isArray(promosRes.data) ? promosRes.data : []);
      })
      .catch(() => {
        if (!cancelled) {
          setError("Không thể tải dữ liệu báo cáo thống kê từ máy chủ.");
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
  }, [apiRangeParam]);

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

  // Compute selected date window bounds
  const dateWindow = useMemo(() => {
    const end = new Date();
    end.setHours(23, 59, 59, 999);
    const start = new Date();

    if (preset === "today") {
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (preset === "7days") {
      start.setDate(start.getDate() - 6);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    if (preset === "30days") {
      start.setDate(start.getDate() - 29);
      start.setHours(0, 0, 0, 0);
      return { start, end };
    }
    const parsedStart = new Date(`${customStart}T00:00:00`);
    const parsedEnd = new Date(`${customEnd}T23:59:59`);
    return {
      start: Number.isNaN(parsedStart.getTime()) ? start : parsedStart,
      end: Number.isNaN(parsedEnd.getTime()) ? end : parsedEnd,
    };
  }, [preset, customStart, customEnd]);

  const filteredOrders = useMemo(() => {
    return allOrders.filter((order) => {
      if (!order.orderDate) return false;
      const d = new Date(order.orderDate);
      if (Number.isNaN(d.getTime())) return false;
      return d >= dateWindow.start && d <= dateWindow.end;
    });
  }, [allOrders, dateWindow]);

  // Fetch item-level sales breakdown for recent active orders in window
  useEffect(() => {
    let cancelled = false;
    const candidateOrders = filteredOrders
      .filter((o) => (o.status || "").toLowerCase() !== "cancel")
      .slice(0, 20);

    if (candidateOrders.length === 0) {
      Promise.resolve().then(() => {
        if (!cancelled) setTopProducts([]);
      });
      return () => {
        cancelled = true;
      };
    }

    Promise.allSettled(
      candidateOrders.map((ord) =>
        axios.get<{ items?: OrderDetailItem[] }>(
          `${API_BASE}/orders/${ord.id}`
        )
      )
    ).then((results) => {
      if (cancelled) return;
      const map = new Map<number, TopProductMetric>();

      for (const res of results) {
        if (res.status !== "fulfilled") continue;
        const items = Array.isArray(res.value.data?.items)
          ? res.value.data.items
          : [];
        for (const item of items) {
          const id = item.productId;
          const prev = map.get(id);
          const qty = Number(item.quantity || 0);
          const rev = Number(item.priceAtPurchase || 0) * qty;
          if (prev) {
            prev.sold += qty;
            prev.revenue += rev;
            if (!prev.image && item.image) prev.image = item.image;
          } else {
            map.set(id, {
              productId: id,
              name: item.productName || `Sản phẩm #${id}`,
              image: item.image || "",
              sold: qty,
              revenue: rev,
            });
          }
        }
      }

      const sorted = Array.from(map.values())
        .sort((a, b) => b.sold - a.sold || b.revenue - a.revenue)
        .slice(0, 5);
      setTopProducts(sorted);
    });

    return () => {
      cancelled = true;
    };
  }, [filteredOrders]);

  // Summary metrics derived consistently from selected range & dashboard stats
  const summaryMetrics = useMemo(() => {
    const useClientRange = preset === "today" || preset === "custom";
    const sourceOrders = filteredOrders;

    const pendingCount = sourceOrders.filter(
      (o) => (o.status || "").toLowerCase() === "pending"
    ).length;
    const deliveredCount = sourceOrders.filter(
      (o) => (o.status || "").toLowerCase() === "success"
    ).length;

    if (!useClientRange && allOrders.length === 0) {
      return {
        totalRevenue: dashboardStats.totalRevenue,
        totalOrders: dashboardStats.totalOrders,
        totalCustomers: dashboardStats.totalCustomers,
        avgOrderValue: dashboardStats.avgOrderValue,
        pendingCount:
          dashboardStats.orderStatusDistribution.find(
            (s) => s.name.toLowerCase() === "pending"
          )?.value || 0,
        deliveredCount:
          dashboardStats.orderStatusDistribution.find(
            (s) => s.name.toLowerCase() === "success"
          )?.value || 0,
      };
    }

    if (useClientRange) {
      const paidOrders = sourceOrders.filter(
        (o) => (o.paymentStatus || "").toLowerCase() === "paid"
      );
      const totalRevenue = paidOrders.reduce(
        (sum, o) => sum + Number(o.totalAmount || 0),
        0
      );
      const totalOrders = sourceOrders.length;
      const avgOrderValue =
        paidOrders.length > 0 ? totalRevenue / paidOrders.length : 0;

      return {
        totalRevenue,
        totalOrders,
        totalCustomers: dashboardStats.totalCustomers,
        avgOrderValue,
        pendingCount,
        deliveredCount,
      };
    }

    return {
      totalRevenue: dashboardStats.totalRevenue,
      totalOrders: dashboardStats.totalOrders,
      totalCustomers: dashboardStats.totalCustomers,
      avgOrderValue: dashboardStats.avgOrderValue,
      pendingCount,
      deliveredCount,
    };
  }, [preset, filteredOrders, allOrders.length, dashboardStats]);

  // Daily chart points combining revenue (Paid) + order count (all orders on that day)
  const dailyChartData = useMemo(() => {
    const start = new Date(dateWindow.start);
    const end = new Date(dateWindow.end);
    const daysDiff = Math.min(
      31,
      Math.max(
        1,
        Math.round((end.getTime() - start.getTime()) / (1000 * 60 * 60 * 24)) +
          1
      )
    );

    const revenueByIso = new Map<string, number>();
    const countByIso = new Map<string, number>();

    for (const order of filteredOrders) {
      const d = new Date(order.orderDate);
      if (Number.isNaN(d.getTime())) continue;
      const key = toIsoDate(d);
      countByIso.set(key, (countByIso.get(key) || 0) + 1);
      if ((order.paymentStatus || "").toLowerCase() === "paid") {
        revenueByIso.set(
          key,
          (revenueByIso.get(key) || 0) + Number(order.totalAmount || 0)
        );
      }
    }

    const points: { label: string; revenue: number; orders: number }[] = [];
    for (let i = 0; i < daysDiff; i += 1) {
      const cursor = new Date(start);
      cursor.setDate(start.getDate() + i);
      const key = toIsoDate(cursor);
      points.push({
        label: formatShortDay(cursor),
        revenue: revenueByIso.get(key) || 0,
        orders: countByIso.get(key) || 0,
      });
    }

    return points;
  }, [dateWindow, filteredOrders]);

  const peakRevenuePoint = useMemo(() => {
    let maxVal = 0;
    for (const p of dailyChartData) {
      if (p.revenue > maxVal) maxVal = p.revenue;
    }
    return maxVal;
  }, [dailyChartData]);

  const categoryChartData = useMemo(() => {
    const nonZero = dashboardStats.categoryDistribution.filter(
      (c) => Number(c.value) > 0
    );
    const total = nonZero.reduce((sum, c) => sum + Number(c.value), 0);
    return nonZero.map((c, idx) => ({
      name: c.name,
      value: Number(c.value),
      percent: total > 0 ? Math.round((Number(c.value) / total) * 100) : 0,
      color: DONUT_COLORS[idx % DONUT_COLORS.length],
    }));
  }, [dashboardStats.categoryDistribution]);

  const searchNormalized = normalizeSearchText(quickSearch.trim());

  const visibleTopProducts = useMemo(() => {
    if (!searchNormalized) return topProducts;
    return topProducts.filter((p) =>
      normalizeSearchText(p.name).includes(searchNormalized)
    );
  }, [topProducts, searchNormalized]);

  const visiblePromotions = useMemo(() => {
    const list = promotions.slice(0, 6);
    if (!searchNormalized) return list;
    return promotions
      .filter(
        (p) =>
          normalizeSearchText(p.code).includes(searchNormalized) ||
          normalizeSearchText(p.description || "").includes(searchNormalized)
      )
      .slice(0, 6);
  }, [promotions, searchNormalized]);

  const visibleVipCustomers = useMemo(() => {
    const list = dashboardStats.vipCustomers;
    if (!searchNormalized) return list;
    return list.filter((c) =>
      normalizeSearchText(c.name).includes(searchNormalized)
    );
  }, [dashboardStats.vipCustomers, searchNormalized]);

  const pendingOrdersBadgeCount = useMemo(
    () =>
      allOrders.filter((o) => (o.status || "").toLowerCase() === "pending")
        .length,
    [allOrders]
  );

  const handleExportReport = () => {
    const rows: (string | number)[][] = [
      ["BÁO CÁO THỐNG KÊ H&Q STORE"],
      [
        "Khoảng thời gian",
        `${formatShortDay(dateWindow.start)} - ${formatShortDay(dateWindow.end)}`,
      ],
      ["Tổng doanh thu", formatCurrency(summaryMetrics.totalRevenue)],
      ["Tổng đơn hàng", summaryMetrics.totalOrders],
      ["Khách hàng", summaryMetrics.totalCustomers],
      ["Giá trị TB đơn", formatCurrency(summaryMetrics.avgOrderValue)],
      [],
      ["Ngày", "Doanh thu (VNĐ)", "Số đơn hàng"],
      ...dailyChartData.map((d) => [d.label, d.revenue, d.orders]),
    ];

    const csv =
      "\uFEFF" + rows.map((r) => r.map(escapeCsvCell).join(",")).join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `bao-cao-thong-ke-${toIsoDate(new Date())}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success("Đã xuất báo cáo thống kê.");
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={pendingOrdersBadgeCount}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE8E3] bg-[#FAF9F6] px-5 py-4 lg:px-8">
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
                BÁO CÁO THỐNG KÊ
              </h1>
              <p className="mt-0.5 text-xs text-neutral-500">
                Quản lý và theo dõi dữ liệu
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {/* Segmented Range Pills */}
            <div className="relative flex items-center rounded-xl border border-[#EAE8E3] bg-white p-1">
              {(
                [
                  { key: "today", label: "Hôm nay" },
                  { key: "7days", label: "7 ngày qua" },
                  { key: "30days", label: "30 ngày (1 tháng)" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => {
                    setPreset(tab.key);
                    setShowCustomPopover(false);
                  }}
                  className={`cursor-pointer rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                    preset === tab.key
                      ? "bg-indigo-50 font-bold text-indigo-700"
                      : "text-neutral-500 hover:text-[#141414]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}

              <button
                type="button"
                onClick={() => {
                  setPreset("custom");
                  setShowCustomPopover((prev) => !prev);
                }}
                className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition whitespace-nowrap ${
                  preset === "custom"
                    ? "bg-indigo-50 font-bold text-indigo-700"
                    : "text-neutral-500 hover:text-[#141414]"
                }`}
              >
                Tùy chọn
                <Calendar className="h-3.5 w-3.5" />
              </button>

              {showCustomPopover && (
                <div className="absolute right-0 top-full z-40 mt-2 w-72 rounded-2xl border border-[#EAE8E3] bg-white p-4 shadow-xl">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                    CHỌN KHOẢNG NGÀY
                  </p>
                  <div className="mt-2.5 grid grid-cols-2 gap-2.5">
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-500">
                        Từ ngày
                      </label>
                      <input
                        type="date"
                        value={customStart}
                        onChange={(e) => setCustomStart(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#EAE8E3] px-2.5 py-1.5 text-xs text-[#141414] outline-none focus:border-[#141414]"
                      />
                    </div>
                    <div>
                      <label className="text-[11px] font-semibold text-neutral-500">
                        Đến ngày
                      </label>
                      <input
                        type="date"
                        value={customEnd}
                        onChange={(e) => setCustomEnd(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-[#EAE8E3] px-2.5 py-1.5 text-xs text-[#141414] outline-none focus:border-[#141414]"
                      />
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowCustomPopover(false)}
                    className="mt-3 w-full cursor-pointer rounded-xl bg-[#141414] py-2 text-xs font-bold text-white transition hover:bg-black"
                  >
                    Áp dụng
                  </button>
                </div>
              )}
            </div>

            {/* Export Button */}
            <button
              type="button"
              onClick={handleExportReport}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black"
            >
              <Upload className="h-3.5 w-3.5" />
              Xuất báo cáo
            </button>

            {/* Quick Search */}
            <div className="relative hidden xl:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                ref={quickSearchRef}
                type="text"
                value={quickSearch}
                onChange={(e) => setQuickSearch(e.target.value)}
                placeholder="Tìm nhanh..."
                className="w-44 rounded-full border border-[#EAE8E3] bg-white py-2 pl-9 pr-11 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[#EAE8E3] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-400">
                ⌘K
              </span>
            </div>

            <AdminNotificationBell
              pendingOrdersCount={pendingOrdersBadgeCount}
            />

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
            {error && (
              <div className="rounded-2xl border border-red-200 bg-red-50 px-5 py-3 text-xs font-medium text-red-700">
                {error}
              </div>
            )}

            {/* 4 KPI Summary Cards */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* Total Revenue */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Tổng doanh thu
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/70 bg-indigo-50 text-indigo-600">
                    <DollarSign className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {formatCurrency(summaryMetrics.totalRevenue)}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  DOANH THU THỰC TẾ
                </p>
              </div>

              {/* Total Orders */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Tổng đơn hàng
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-600">
                    <Box className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {summaryMetrics.totalOrders}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  {summaryMetrics.pendingCount} CHỜ DUYỆT ·{" "}
                  {summaryMetrics.deliveredCount} ĐÃ GIAO
                </p>
              </div>

              {/* Customers */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Khách hàng
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50/80 text-amber-700">
                    <Users className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {summaryMetrics.totalCustomers}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  KHÁCH HÀNG ĐĂNG KÝ
                </p>
              </div>

              {/* Avg Order Value */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Giá trị TB đơn
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-rose-200/70 bg-rose-50 text-rose-500">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {formatCurrency(summaryMetrics.avgOrderValue)}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  TRUNG BÌNH ĐƠN HÀNG
                </p>
              </div>
            </section>

            {/* Charts Row */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Revenue & Order Trend Chart */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#EAE8E3] bg-white p-6 shadow-2xs lg:col-span-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#141414]">
                      XU HƯỚNG DOANH THU &amp; ĐƠN HÀNG
                    </h2>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-neutral-400">
                      Doanh thu theo ngày ({formatShortDay(dateWindow.start)} –{" "}
                      {formatShortDay(dateWindow.end)})
                    </span>
                    {peakRevenuePoint > 0 && (
                      <span className="rounded-md bg-indigo-50 px-2 py-0.5 text-[11px] font-bold text-indigo-700">
                        Đỉnh: {(peakRevenuePoint / 1000).toFixed(1)}K VNĐ
                      </span>
                    )}
                  </div>
                </div>

                <div className="mt-4 h-64 w-full">
                  {loading ? (
                    <div className="flex h-full items-center justify-center text-xs text-neutral-400">
                      Đang tải dữ liệu biểu đồ...
                    </div>
                  ) : dailyChartData.length > 0 ? (
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart
                        data={dailyChartData}
                        margin={{ top: 10, right: 12, left: 0, bottom: 0 }}
                      >
                        <defs>
                          <linearGradient
                            id="hqRevenueFill"
                            x1="0"
                            y1="0"
                            x2="0"
                            y2="1"
                          >
                            <stop
                              offset="0%"
                              stopColor="#3B5BDB"
                              stopOpacity={0.18}
                            />
                            <stop
                              offset="100%"
                              stopColor="#3B5BDB"
                              stopOpacity={0.01}
                            />
                          </linearGradient>
                        </defs>
                        <CartesianGrid
                          stroke="#F1EFEA"
                          strokeDasharray="3 3"
                          vertical={false}
                        />
                        <XAxis
                          dataKey="label"
                          axisLine={false}
                          tickLine={false}
                          tick={{ fill: "#737373", fontSize: 11 }}
                        />
                        <YAxis yAxisId="rev" hide />
                        <YAxis yAxisId="ord" orientation="right" hide />
                        <Tooltip
                          contentStyle={{
                            borderRadius: "12px",
                            border: "1px solid #EAE8E3",
                            fontSize: "12px",
                          }}
                          formatter={(
                            value: number | string | undefined,
                            name: string | undefined
                          ) => {
                            if (name === "orders") {
                              return [`${Number(value || 0)} đơn`, "Số đơn hàng"];
                            }
                            return [
                              formatCurrency(Number(value || 0)),
                              "Doanh thu (VNĐ)",
                            ];
                          }}
                        />
                        <Bar
                          yAxisId="ord"
                          dataKey="orders"
                          fill="#D4D2CC"
                          barSize={12}
                          radius={[4, 4, 0, 0]}
                        />
                        <Area
                          yAxisId="rev"
                          type="monotone"
                          dataKey="revenue"
                          stroke="#3B5BDB"
                          strokeWidth={2.5}
                          fill="url(#hqRevenueFill)"
                          dot={{ r: 3, fill: "#3B5BDB", strokeWidth: 0 }}
                          activeDot={{ r: 5 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-neutral-400">
                      Chưa có dữ liệu doanh thu trong khoảng thời gian này.
                    </div>
                  )}
                </div>

                {/* Legend */}
                <div className="mt-3 flex items-center justify-center gap-6 text-[11px] text-neutral-500">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#3B5BDB]" />
                    Doanh thu (VNĐ)
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#D4D2CC]" />
                    Số đơn hàng ({summaryMetrics.totalOrders} đơn)
                  </span>
                </div>
              </div>

              {/* Category Distribution Donut */}
              <div className="flex flex-col justify-between rounded-2xl border border-[#EAE8E3] bg-white p-6 shadow-2xs">
                <h2 className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#141414]">
                  PHÂN BỐ DANH MỤC
                </h2>

                <div className="relative my-3 h-48 w-full">
                  {categoryChartData.length > 0 ? (
                    <>
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={categoryChartData}
                            innerRadius={52}
                            outerRadius={74}
                            dataKey="value"
                            paddingAngle={3}
                            stroke="none"
                          >
                            {categoryChartData.map((entry) => (
                              <Cell key={entry.name} fill={entry.color} />
                            ))}
                          </Pie>
                          <Tooltip
                            formatter={(value: number | string | undefined) => [
                              `${Number(value || 0)} sản phẩm`,
                              "Số lượng",
                            ]}
                          />
                        </PieChart>
                      </ResponsiveContainer>
                      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                        <span className="text-2xl font-black text-[#141414]">
                          {categoryChartData.length}
                        </span>
                        <span className="text-[11px] text-neutral-400">
                          Danh mục
                        </span>
                      </div>
                    </>
                  ) : (
                    <div className="flex h-full items-center justify-center text-xs text-neutral-400">
                      Chưa có dữ liệu danh mục
                    </div>
                  )}
                </div>

                {/* 2-Column Category Breakdown */}
                <div className="grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                  {categoryChartData.map((cat) => (
                    <div
                      key={cat.name}
                      className="flex items-center justify-between gap-1.5"
                    >
                      <span className="flex min-w-0 items-center gap-1.5 text-neutral-600">
                        <span
                          className="h-2 w-2 shrink-0 rounded-full"
                          style={{ backgroundColor: cat.color }}
                        />
                        <span className="truncate">{cat.name}</span>
                      </span>
                      <span className="font-bold text-[#141414]">
                        {cat.percent}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </section>

            {/* Bottom 3-Column Data Tables */}
            <section className="grid grid-cols-1 gap-5 lg:grid-cols-3">
              {/* Top Selling Products */}
              <div className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs">
                <div className="border-b border-[#EAE8E3] px-5 py-4">
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#141414]">
                    TOP SẢN PHẨM BÁN CHẠY
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.1em] text-neutral-400">
                        <th className="py-2.5 pl-5 pr-2">SẢN PHẨM</th>
                        <th className="py-2.5 px-2 text-right">ĐÃ BÁN</th>
                        <th className="py-2.5 pl-2 pr-5 text-right">DOANH THU</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE8E3] text-xs">
                      {visibleTopProducts.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="py-10 text-center text-neutral-400"
                          >
                            {loading
                              ? "Đang tổng hợp sản phẩm..."
                              : "Chưa có sản phẩm bán trong khoảng này."}
                          </td>
                        </tr>
                      ) : (
                        visibleTopProducts.map((prod) => (
                          <tr
                            key={prod.productId}
                            className="transition hover:bg-[#FAF9F6]/60"
                          >
                            <td className="py-3 pl-5 pr-2">
                              <div className="flex items-center gap-2.5">
                                <img
                                  src={getSafeProductImage(prod.image)}
                                  alt={prod.name}
                                  onError={handleProductImageError}
                                  className="h-8 w-8 shrink-0 rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] object-cover"
                                />
                                <span className="max-w-[140px] truncate font-bold text-[#141414]">
                                  {prod.name}
                                </span>
                              </div>
                            </td>
                            <td className="py-3 px-2 text-right font-semibold text-neutral-700">
                              {prod.sold}
                            </td>
                            <td className="py-3 pl-2 pr-5 text-right font-bold text-[#141414]">
                              {formatCurrency(prod.revenue)}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Promotion Programs Summary */}
              <div className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs">
                <div className="border-b border-[#EAE8E3] px-5 py-4">
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#141414]">
                    MÃ KHUYẾN MÃI
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.1em] text-neutral-400">
                        <th className="py-2.5 pl-5 pr-2">MÃ VOUCHER</th>
                        <th className="py-2.5 px-2 text-right">MỨC GIẢM</th>
                        <th className="py-2.5 pl-2 pr-5 text-right">
                          TRẠNG THÁI
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE8E3] text-xs">
                      {visiblePromotions.length === 0 ? (
                        <tr>
                          <td
                            colSpan={3}
                            className="py-10 text-center text-neutral-400"
                          >
                            {loading
                              ? "Đang tải mã khuyến mãi..."
                              : "Chưa có mã khuyến mãi nào."}
                          </td>
                        </tr>
                      ) : (
                        visiblePromotions.map((promo) => {
                          const meta = getPromotionRuntimeMeta(promo);
                          const isPercent =
                            (promo.discountType || "").toLowerCase() ===
                            "percentage";

                          return (
                            <tr
                              key={promo.id}
                              className="transition hover:bg-[#FAF9F6]/60"
                            >
                              <td className="py-3 pl-5 pr-2">
                                <span className="inline-block rounded-md border border-indigo-200/70 bg-indigo-50/70 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                                  {promo.code}
                                </span>
                              </td>
                              <td className="py-3 px-2 text-right font-bold text-[#141414]">
                                {isPercent
                                  ? `${Number(promo.discountValue)}%`
                                  : formatCurrency(Number(promo.discountValue))}
                              </td>
                              <td className="py-3 pl-2 pr-5 text-right">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${meta.className}`}
                                >
                                  {meta.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* VIP Customers */}
              <div className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs">
                <div className="border-b border-[#EAE8E3] px-5 py-4">
                  <h2 className="text-xs font-extrabold uppercase tracking-[0.08em] text-[#141414]">
                    KHÁCH HÀNG VIP
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left">
                    <thead>
                      <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.1em] text-neutral-400">
                        <th className="py-2.5 pl-5 pr-2">HỌ TÊN</th>
                        <th className="py-2.5 px-2 text-center">ĐƠN</th>
                        <th className="py-2.5 px-2 text-right">CHI TIÊU</th>
                        <th className="py-2.5 pl-2 pr-5 text-right">HẠNG</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#EAE8E3] text-xs">
                      {visibleVipCustomers.length === 0 ? (
                        <tr>
                          <td
                            colSpan={4}
                            className="py-10 text-center text-neutral-400"
                          >
                            {loading
                              ? "Đang tải dữ liệu khách hàng..."
                              : "Chưa có khách hàng phát sinh đơn."}
                          </td>
                        </tr>
                      ) : (
                        visibleVipCustomers.map((customer, index) => {
                          const tier = getTierBadge(Number(customer.total));
                          return (
                            <tr
                              key={`${customer.name}-${index}`}
                              className="transition hover:bg-[#FAF9F6]/60"
                            >
                              <td className="py-3 pl-5 pr-2 font-bold text-[#141414]">
                                {customer.name}
                              </td>
                              <td className="py-3 px-2 text-center font-semibold text-neutral-600">
                                {customer.orders}
                              </td>
                              <td className="py-3 px-2 text-right font-bold text-[#141414]">
                                {formatCurrency(customer.total)}
                              </td>
                              <td className="py-3 pl-2 pr-5 text-right">
                                <span
                                  className={`inline-block rounded-full px-2.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${tier.className}`}
                                >
                                  {tier.label}
                                </span>
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>
    </div>
  );
};

export default Statistics;
