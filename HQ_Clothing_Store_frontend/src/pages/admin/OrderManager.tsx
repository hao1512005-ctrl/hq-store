import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  Bell,
  Check,
  ChevronLeft,
  ChevronRight,
  Clock,
  DollarSign,
  Download,
  Eye,
  Menu,
  Package,
  Pencil,
  Search,
  SlidersHorizontal,
  Truck,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import {
  OrderDetailModal,
  OrderStatusUpdateModal,
  type Order,
} from "../../components/OrderModal";
import { API_BASE } from "../../services/api";
import { getSafeProductImage, handleProductImageError } from "../../utils/imageFallback";
import { getPaymentStatusMeta } from "../../utils/paymentStatus";

const ITEMS_PER_PAGE = 6;

type StatusTabKey = "all" | "Pending" | "Shipping" | "Success" | "Cancel";
type PaymentMethodFilter = "all" | "COD" | "QR" | "VNPay";
type PaymentStatusFilter = "all" | "Paid" | "Unpaid" | "NeedsReconciliation";

function getStatusPill(status: string): { label: string; className: string } {
  const normalized = (status || "").toLowerCase();
  if (normalized === "success" || normalized === "completed") {
    return {
      label: "Hoàn thành",
      className: "border border-emerald-200/80 bg-emerald-50 text-emerald-700",
    };
  }
  if (normalized === "shipping") {
    return {
      label: "Đang giao",
      className: "border border-sky-200/80 bg-sky-50 text-sky-700",
    };
  }
  if (normalized === "pending") {
    return {
      label: "Chờ xử lý",
      className: "border border-amber-200/80 bg-amber-50 text-amber-700",
    };
  }
  return {
    label: "Đã hủy",
    className: "border border-red-200/80 bg-red-50 text-red-700",
  };
}

function getPaymentMethodLabel(method?: string): string {
  const normalized = (method || "COD").trim().toUpperCase();
  if (normalized === "QR" || normalized === "BANK" || normalized === "CASSO") {
    return "VietQR";
  }
  if (normalized === "VNPAY") return "VNPay";
  return "COD (Tiền mặt)";
}

function formatTimeAndDate(dateString?: string): { time: string; date: string } {
  if (!dateString) return { time: "", date: "—" };
  const d = new Date(dateString);
  if (Number.isNaN(d.getTime())) return { time: "", date: dateString };
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const yyyy = d.getFullYear();
  return { time: `${hh}:${mm}`, date: `${dd}/${month}/${yyyy}` };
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

const OrderManager = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderDetailsById, setOrderDetailsById] = useState<Record<number, Order>>(
    {}
  );
  const [loading, setLoading] = useState(true);

  const [searchTerm, setSearchTerm] = useState("");
  const [filterStatus, setFilterStatus] = useState<StatusTabKey>("all");
  const [paymentMethodFilter, setPaymentMethodFilter] =
    useState<PaymentMethodFilter>("all");
  const [paymentStatusFilter, setPaymentStatusFilter] =
    useState<PaymentStatusFilter>("all");
  const [showFilterPanel, setShowFilterPanel] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [isDetailModalOpen, setIsDetailModalOpen] = useState(false);
  const [isStatusModalOpen, setIsStatusModalOpen] = useState(false);

  const quickSearchRef = useRef<HTMLInputElement>(null);

  const fetchOrders = async () => {
    setLoading(true);
    try {
      const response = await axios.get<Order[]>(`${API_BASE}/orders/admin/all`);
      setOrders(Array.isArray(response.data) ? response.data : []);
    } catch (error) {
      console.error("Lỗi khi tải đơn hàng:", error);
      toast.error("Không thể tải danh sách đơn hàng");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    axios
      .get<Order[]>(`${API_BASE}/orders/admin/all`)
      .then((response) => {
        if (!cancelled) {
          setOrders(Array.isArray(response.data) ? response.data : []);
        }
      })
      .catch((err) => {
        console.error("Lỗi khi tải đơn hàng:", err);
        if (!cancelled) {
          toast.error("Không thể tải danh sách đơn hàng");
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

  const statusCounts = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    let pending = 0;
    let shipping = 0;
    let success = 0;
    let cancel = 0;
    let revenue = 0;
    let todayCount = 0;

    for (const o of orders) {
      const st = (o.status || "").toLowerCase();
      if (st === "pending") pending += 1;
      else if (st === "shipping") shipping += 1;
      else if (st === "success" || st === "completed") success += 1;
      else if (st === "cancel") cancel += 1;

      if ((o.paymentStatus || "").toLowerCase() === "paid") {
        revenue += Number(o.totalAmount || 0);
      }

      if (o.orderDate) {
        const d = new Date(o.orderDate);
        if (!Number.isNaN(d.getTime())) {
          d.setHours(0, 0, 0, 0);
          if (d.getTime() === today.getTime()) todayCount += 1;
        }
      }
    }

    const growthPct =
      orders.length > 0 && todayCount > 0
        ? `+${Math.max(1, Math.round((todayCount / orders.length) * 100))}%`
        : "0%";

    return {
      all: orders.length,
      pending,
      shipping,
      success,
      cancel,
      revenue,
      growthPct,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    const sorted = [...orders].sort(
      (a, b) => new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime()
    );

    return sorted.filter((o) => {
      if (
        filterStatus !== "all" &&
        (o.status || "").toLowerCase() !== filterStatus.toLowerCase()
      ) {
        return false;
      }

      if (paymentMethodFilter !== "all") {
        const normalizedMethod = (o.paymentMethod || "COD").toUpperCase();
        if (paymentMethodFilter === "QR") {
          if (
            normalizedMethod !== "QR" &&
            normalizedMethod !== "BANK" &&
            normalizedMethod !== "CASSO"
          ) {
            return false;
          }
        } else if (normalizedMethod !== paymentMethodFilter.toUpperCase()) {
          return false;
        }
      }

      if (
        paymentStatusFilter !== "all" &&
        (o.paymentStatus || "Unpaid").toLowerCase() !==
          paymentStatusFilter.toLowerCase()
      ) {
        return false;
      }

      if (query) {
        const matchesCode = (o.orderCode || "").toLowerCase().includes(query);
        const matchesName = (o.fullName || "").toLowerCase().includes(query);
        const matchesEmail = (o.email || "").toLowerCase().includes(query);
        const matchesPhone = (o.phone || "").toLowerCase().includes(query);
        if (!matchesCode && !matchesName && !matchesEmail && !matchesPhone) {
          return false;
        }
      }
      return true;
    });
  }, [
    orders,
    searchTerm,
    filterStatus,
    paymentMethodFilter,
    paymentStatusFilter,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredOrders.length / ITEMS_PER_PAGE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedOrders = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredOrders.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredOrders, safeCurrentPage]);

  // Lazily load item preview thumbnails for visible orders
  useEffect(() => {
    const missingIds = paginatedOrders
      .map((o) => o.id)
      .filter((id) => !orderDetailsById[id]);
    if (missingIds.length === 0) return;

    let cancelled = false;
    Promise.allSettled(
      missingIds.map((id) => axios.get<Order>(`${API_BASE}/orders/${id}`))
    ).then((results) => {
      if (cancelled) return;
      const additions: Record<number, Order> = {};
      results.forEach((result) => {
        if (result.status === "fulfilled" && result.value.data?.id) {
          additions[result.value.data.id] = result.value.data;
        }
      });
      if (Object.keys(additions).length > 0) {
        setOrderDetailsById((prev) => ({ ...prev, ...additions }));
      }
    });

    return () => {
      cancelled = true;
    };
  }, [paginatedOrders, orderDetailsById]);

  const handleViewDetails = async (order: Order) => {
    const cached = orderDetailsById[order.id];
    if (cached) {
      setSelectedOrder(cached);
      setIsDetailModalOpen(true);
      return;
    }
    try {
      const res = await axios.get<Order>(`${API_BASE}/orders/${order.id}`);
      setOrderDetailsById((prev) => ({ ...prev, [order.id]: res.data }));
      setSelectedOrder(res.data);
      setIsDetailModalOpen(true);
    } catch {
      toast.error("Không thể tải chi tiết đơn hàng");
    }
  };

  const handleEditStatus = (order: Order) => {
    setSelectedOrder(order);
    setIsStatusModalOpen(true);
  };

  const closeModals = () => {
    setIsDetailModalOpen(false);
    setIsStatusModalOpen(false);
    setSelectedOrder(null);
  };

  const handleOrderUpdated = (updatedOrder: Order) => {
    setOrders((prev) =>
      prev.map((o) => (o.id === updatedOrder.id ? updatedOrder : o))
    );
    setOrderDetailsById((prev) =>
      prev[updatedOrder.id]
        ? { ...prev, [updatedOrder.id]: { ...prev[updatedOrder.id], status: updatedOrder.status } }
        : prev
    );
    closeModals();
  };

  const handleOrderReloaded = async (reloadedOrder: Order) => {
    setSelectedOrder(reloadedOrder);
    setOrderDetailsById((prev) => ({
      ...prev,
      [reloadedOrder.id]: reloadedOrder,
    }));
    await fetchOrders();
  };

  const handleExportReport = () => {
    if (filteredOrders.length === 0) {
      toast.info("Không có đơn hàng nào để xuất báo cáo.");
      return;
    }
    const headers = [
      "MaDon",
      "KhachHang",
      "SoDienThoai",
      "Email",
      "TongTien",
      "PhuongThuc",
      "ThanhToan",
      "TrangThai",
      "NgayDat",
    ];
    const rows = filteredOrders.map((o) => [
      `#${o.orderCode}`,
      `"${(o.fullName || "").replace(/"/g, '""')}"`,
      `"${(o.phone || "").replace(/"/g, '""')}"`,
      `"${(o.email || "").replace(/"/g, '""')}"`,
      String(o.totalAmount),
      getPaymentMethodLabel(o.paymentMethod),
      getPaymentStatusMeta(o.paymentStatus).label,
      getStatusPill(o.status).label,
      formatTimeAndDate(o.orderDate).date,
    ]);
    const csvContent =
      "\uFEFF" +
      [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "hq-store-orders.csv";
    link.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất báo cáo ${filteredOrders.length} đơn hàng.`);
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);
  const rangeStart =
    filteredOrders.length === 0
      ? 0
      : (safeCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * ITEMS_PER_PAGE,
    filteredOrders.length
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={statusCounts.pending}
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
                QUẢN LÝ ĐƠN HÀNG
              </h1>
              <p className="text-xs text-neutral-500">
                Xem, xử lý và theo dõi đơn hàng từ khách hàng H&amp;Q Store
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
                placeholder="Tìm kiếm nhanh đơn hàng..."
                className="w-32 bg-transparent text-xs text-[#141414] outline-none placeholder:text-neutral-400 sm:w-48"
              />
              <span className="hidden rounded border border-[#EAE8E3] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-400 sm:inline">
                ⌘K
              </span>
            </div>

            <button
              type="button"
              onClick={() => {
                setFilterStatus("Pending");
                setCurrentPage(1);
              }}
              title="Lọc đơn hàng chờ xử lý"
              aria-label="Lọc đơn hàng chờ xử lý"
              className="relative inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-neutral-700 transition hover:border-[#141414]"
            >
              <Bell className="h-4 w-4" />
              {statusCounts.pending > 0 && (
                <span className="absolute right-2 top-2 h-2 w-2 rounded-full bg-amber-500" />
              )}
            </button>

            <button
              type="button"
              onClick={() => navigate("/profile")}
              title="Tài khoản quản trị"
              className="inline-flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-[#FAF9F6] border border-[#EAE8E3] text-xs font-bold text-[#141414] transition hover:border-[#141414]"
            >
              {adminInitial}
            </button>
          </div>
        </header>

        {/* Main Content */}
        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8">
          <div className="mx-auto max-w-[1440px] space-y-5">
            {/* Row 1: 5 KPI Cards */}
            <section className="grid grid-cols-2 gap-4 lg:grid-cols-5">
              {/* Total Orders */}
              <button
                type="button"
                onClick={() => {
                  setFilterStatus("all");
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border bg-white p-5 text-left shadow-2xs transition ${
                  filterStatus === "all"
                    ? "border-[#141414]"
                    : "border-[#EAE8E3] hover:border-neutral-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-600">
                    Tất cả đơn hàng
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] text-neutral-600">
                    <Package className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold text-[#141414]">
                    {loading ? "..." : statusCounts.all}
                  </span>
                  <span className="text-[11px] font-semibold text-neutral-600">
                    {statusCounts.growthPct}
                  </span>
                </div>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  TỔNG ĐƠN HÀNG
                </p>
              </button>

              {/* Pending Orders */}
              <button
                type="button"
                onClick={() => {
                  setFilterStatus("Pending");
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border bg-white p-5 text-left shadow-2xs transition ${
                  filterStatus === "Pending"
                    ? "border-amber-500"
                    : "border-[#EAE8E3] hover:border-amber-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-600">
                    Chờ xử lý
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-600">
                    <Clock className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold text-amber-700">
                    {loading ? "..." : statusCounts.pending}
                  </span>
                  <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                    Cần duyệt
                  </span>
                </div>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  CHỜ XỬ LÝ
                </p>
              </button>

              {/* Shipping */}
              <button
                type="button"
                onClick={() => {
                  setFilterStatus("Shipping");
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border bg-white p-5 text-left shadow-2xs transition ${
                  filterStatus === "Shipping"
                    ? "border-sky-500"
                    : "border-[#EAE8E3] hover:border-sky-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-600">
                    Đang giao
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] text-neutral-600">
                    <Truck className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold text-[#141414]">
                    {loading ? "..." : statusCounts.shipping}
                  </span>
                  <span className="rounded-full border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-0.5 text-[10px] font-semibold text-neutral-600">
                    {statusCounts.shipping} đơn
                  </span>
                </div>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  ĐANG VẬN CHUYỂN
                </p>
              </button>

              {/* Success */}
              <button
                type="button"
                onClick={() => {
                  setFilterStatus("Success");
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border bg-white p-5 text-left shadow-2xs transition ${
                  filterStatus === "Success"
                    ? "border-emerald-500"
                    : "border-[#EAE8E3] hover:border-emerald-300"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-600">
                    Hoàn thành
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50 text-emerald-600">
                    <Check className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-2xl font-extrabold text-[#141414]">
                    {loading ? "..." : statusCounts.success}
                  </span>
                  <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[10px] font-bold text-emerald-700">
                    Đã giao
                  </span>
                </div>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  ĐÃ HOÀN THÀNH
                </p>
              </button>

              {/* Revenue */}
              <div className="col-span-2 rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs lg:col-span-1">
                <div className="flex items-start justify-between gap-2">
                  <span className="text-xs font-semibold text-neutral-600">
                    Doanh thu
                  </span>
                  <span className="flex h-7 w-7 items-center justify-center rounded-lg border border-amber-200 bg-amber-50 text-amber-700">
                    <DollarSign className="h-3.5 w-3.5" />
                  </span>
                </div>
                <div className="mt-3">
                  <span className="text-2xl font-extrabold tracking-tight text-[#141414]">
                    {loading
                      ? "..."
                      : `${statusCounts.revenue.toLocaleString("vi-VN")}đ`}
                  </span>
                </div>
                <p className="mt-1 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                  DOANH THU ĐÃ DUYỆT
                </p>
              </div>
            </section>

            {/* Row 2: Orders Table Workspace */}
            <section className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs">
              {/* Tabs Row */}
              <div className="border-b border-[#EAE8E3] px-5 py-3.5">
                <div className="inline-flex flex-wrap gap-1 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-1 text-xs">
                  {(
                    [
                      { key: "all", label: `Tất cả (${statusCounts.all})` },
                      {
                        key: "Pending",
                        label: `Chờ xử lý (${statusCounts.pending})`,
                      },
                      {
                        key: "Shipping",
                        label: `Đang giao (${statusCounts.shipping})`,
                      },
                      {
                        key: "Success",
                        label: `Hoàn thành (${statusCounts.success})`,
                      },
                      {
                        key: "Cancel",
                        label: `Đã hủy (${statusCounts.cancel})`,
                      },
                    ] as const
                  ).map((tab) => {
                    const active = filterStatus === tab.key;
                    return (
                      <button
                        key={tab.key}
                        type="button"
                        onClick={() => {
                          setFilterStatus(tab.key);
                          setCurrentPage(1);
                        }}
                        className={`cursor-pointer rounded-lg px-3.5 py-1.5 font-semibold transition ${
                          active
                            ? "bg-white text-[#141414] shadow-2xs"
                            : "text-neutral-500 hover:text-[#141414]"
                        }`}
                      >
                        {tab.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Search & Toolbar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE8E3] px-5 py-3.5">
                <div className="relative min-w-[240px] flex-1 max-w-md">
                  <Search className="absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm theo mã đơn, khách hàng, số điện thoại..."
                    className="w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-9 pr-3 text-xs text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2.5">
                  <div className="relative">
                    <button
                      type="button"
                      onClick={() => setShowFilterPanel((prev) => !prev)}
                      className={`inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-4 py-2 text-xs font-semibold transition ${
                        paymentMethodFilter !== "all" ||
                        paymentStatusFilter !== "all"
                          ? "border-[#141414] bg-[#141414] text-white"
                          : "border-[#EAE8E3] bg-white text-neutral-700 hover:border-[#141414]"
                      }`}
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>Lọc nâng cao</span>
                    </button>

                    {showFilterPanel && (
                      <div className="absolute right-0 top-full z-30 mt-2 w-64 rounded-xl border border-[#EAE8E3] bg-white p-4 shadow-xl">
                        <div className="space-y-3">
                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              Phương thức thanh toán
                            </label>
                            <select
                              value={paymentMethodFilter}
                              onChange={(e) => {
                                setPaymentMethodFilter(
                                  e.target.value as PaymentMethodFilter
                                );
                                setCurrentPage(1);
                              }}
                              className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none"
                            >
                              <option value="all">Tất cả phương thức</option>
                              <option value="COD">COD (Tiền mặt)</option>
                              <option value="QR">VietQR (Chuyển khoản)</option>
                              <option value="VNPay">VNPay</option>
                            </select>
                          </div>

                          <div>
                            <label className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                              Trạng thái thanh toán
                            </label>
                            <select
                              value={paymentStatusFilter}
                              onChange={(e) => {
                                setPaymentStatusFilter(
                                  e.target.value as PaymentStatusFilter
                                );
                                setCurrentPage(1);
                              }}
                              className="mt-1 w-full rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none"
                            >
                              <option value="all">Tất cả</option>
                              <option value="Paid">Đã thanh toán</option>
                              <option value="Unpaid">Chưa thanh toán</option>
                              <option value="NeedsReconciliation">
                                Cần đối soát
                              </option>
                            </select>
                          </div>

                          <div className="flex items-center justify-between pt-1">
                            <button
                              type="button"
                              onClick={() => {
                                setPaymentMethodFilter("all");
                                setPaymentStatusFilter("all");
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

                  <button
                    type="button"
                    onClick={handleExportReport}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-[#EAE8E3] bg-white px-4 py-2 text-xs font-semibold text-neutral-700 transition hover:border-[#141414]"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Xuất báo cáo</span>
                  </button>
                </div>
              </div>

              {/* Orders Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[960px] text-left">
                  <thead>
                    <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                      <th className="py-3 pl-5 pr-3">MÃ ĐƠN</th>
                      <th className="py-3 px-3">KHÁCH HÀNG</th>
                      <th className="py-3 px-3">SẢN PHẨM</th>
                      <th className="py-3 px-3">TỔNG TIỀN</th>
                      <th className="py-3 px-3">THANH TOÁN</th>
                      <th className="py-3 px-3">TRẠNG THÁI</th>
                      <th className="py-3 px-3">NGÀY ĐẶT</th>
                      <th className="py-3 pl-3 pr-5 text-right">THAO TÁC</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#EAE8E3] text-xs">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-14 text-center text-neutral-400"
                        >
                          Đang tải danh sách đơn hàng...
                        </td>
                      </tr>
                    ) : paginatedOrders.length === 0 ? (
                      <tr>
                        <td
                          colSpan={8}
                          className="py-14 text-center text-neutral-400"
                        >
                          Không tìm thấy đơn hàng phù hợp.
                        </td>
                      </tr>
                    ) : (
                      paginatedOrders.map((order) => {
                        const detail = orderDetailsById[order.id];
                        const items = detail?.items || detail?.orderDetails || [];
                        const firstItem = items[0];
                        const extraItems = Math.max(0, items.length - 1);
                        const paymentMeta = getPaymentStatusMeta(
                          order.paymentStatus
                        );
                        const statusPill = getStatusPill(order.status);
                        const timeDate = formatTimeAndDate(order.orderDate);

                        return (
                          <tr
                            key={order.id}
                            className="transition hover:bg-[#FAF9F6]/60"
                          >
                            <td className="py-4 pl-5 pr-3 font-mono text-xs font-bold text-[#141414]">
                              #{order.orderCode}
                            </td>

                            <td className="py-4 px-3">
                              <p className="font-bold text-[#141414]">
                                {order.fullName}
                              </p>
                              <p className="mt-0.5 text-[11px] text-neutral-500">
                                {order.phone} • {order.email}
                              </p>
                            </td>

                            <td className="py-4 px-3">
                              {firstItem ? (
                                <div className="flex items-center gap-2.5">
                                  <img
                                    src={getSafeProductImage(firstItem.image)}
                                    onError={handleProductImageError}
                                    alt={
                                      firstItem.productName ||
                                      firstItem.product?.name ||
                                      order.orderCode
                                    }
                                    className="h-10 w-9 shrink-0 rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] object-cover"
                                  />
                                  <div className="min-w-0 max-w-[190px]">
                                    <p className="truncate font-bold text-[#141414]">
                                      {firstItem.productName ||
                                        firstItem.product?.name ||
                                        "Sản phẩm"}
                                    </p>
                                    <p className="mt-0.5 truncate text-[11px] text-neutral-500">
                                      {firstItem.size
                                        ? `Size ${firstItem.size} • `
                                        : ""}
                                      SL: {firstItem.quantity ?? 1}
                                      {extraItems > 0
                                        ? ` (+${extraItems} sp)`
                                        : ""}
                                    </p>
                                  </div>
                                </div>
                              ) : (
                                <span className="text-[11px] text-neutral-400">
                                  Xem chi tiết đơn
                                </span>
                              )}
                            </td>

                            <td className="py-4 px-3 font-extrabold text-[#141414]">
                              {Number(order.totalAmount || 0).toLocaleString(
                                "vi-VN"
                              )}
                              đ
                            </td>

                            <td className="py-4 px-3">
                              <p className="font-semibold text-[#141414]">
                                {getPaymentMethodLabel(order.paymentMethod)}
                              </p>
                              <span
                                className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[10px] font-bold whitespace-nowrap ${paymentMeta.colorClass}`}
                              >
                                {paymentMeta.label}
                              </span>
                            </td>

                            <td className="py-4 px-3">
                              <span
                                className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold whitespace-nowrap ${statusPill.className}`}
                              >
                                {statusPill.label}
                              </span>
                            </td>

                            <td className="py-4 px-3 text-[11px] text-neutral-600">
                              <p>{timeDate.time ? `${timeDate.time} •` : ""}</p>
                              <p>{timeDate.date}</p>
                            </td>

                            <td className="py-4 pl-3 pr-5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => handleViewDetails(order)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EAE8E3] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#141414] transition hover:border-[#141414]"
                                >
                                  <Eye className="h-3 w-3" />
                                  <span>Chi tiết</span>
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleEditStatus(order)}
                                  className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#EAE8E3] bg-white px-3 py-1.5 text-[11px] font-semibold text-[#141414] transition hover:border-[#141414]"
                                >
                                  <Pencil className="h-3 w-3" />
                                  <span>Sửa</span>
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
                  Hiển thị {rangeStart}–{rangeEnd} trong {filteredOrders.length}{" "}
                  đơn hàng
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

      <OrderDetailModal
        isOpen={isDetailModalOpen}
        onClose={closeModals}
        order={selectedOrder}
        onOrderReloaded={handleOrderReloaded}
      />

      <OrderStatusUpdateModal
        isOpen={isStatusModalOpen}
        onClose={closeModals}
        order={selectedOrder}
        onOrderUpdated={handleOrderUpdated}
      />
    </div>
  );
};

export default OrderManager;
