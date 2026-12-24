import React, { useEffect, useMemo, useState } from "react";
import axios from "axios";
import { toast } from "react-toastify";
import { confirmDialog } from "../utils/notify";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  Clock,
  CreditCard,
  Package,
  Truck,
  XCircle,
} from "lucide-react";
import { Link, useNavigate } from "react-router-dom";
import { API_BASE } from "../services/api";
import type { Order, OrderItemSummary } from "../components/OrderModal";
import {
  canCustomerPayOrder,
  extractApiErrorMessage,
  getPaymentStatusMeta,
} from "../utils/paymentStatus";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../utils/imageFallback";

type OrderTabKey =
  | "all"
  | "awaiting_payment"
  | "processing"
  | "shipping"
  | "completed"
  | "canceled";

function formatOrderDateTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  const hours = String(date.getHours()).padStart(2, "0");
  const minutes = String(date.getMinutes()).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const year = date.getFullYear();
  return `${hours}:${minutes}, ${day}/${month}/${year}`;
}

const OrderHistoryPage: React.FC = () => {
  const userId = sessionStorage.getItem("userId");
  const [orders, setOrders] = useState<Order[]>([]);
  const [orderDetailsById, setOrderDetailsById] = useState<
    Record<number, Order>
  >({});
  const [activeTab, setActiveTab] = useState<OrderTabKey>("all");
  const [loading, setLoading] = useState<boolean>(() => Boolean(userId));
  const [error, setError] = useState<string>(() =>
    userId ? "" : "Vui lòng đăng nhập để xem đơn hàng."
  );
  const navigate = useNavigate();

  useEffect(() => {
    if (!userId) return;
    let cancelled = false;

    axios
      .get<Order[]>(`${API_BASE}/orders/user/${userId}`)
      .then((response) => {
        if (cancelled) return;
        const sortedOrders = [...response.data].sort(
          (a: Order, b: Order) =>
            new Date(b.orderDate).getTime() - new Date(a.orderDate).getTime()
        );
        setOrders(sortedOrders);

        const previewTargets = sortedOrders.slice(0, 20);
        Promise.allSettled(
          previewTargets.map((o) => axios.get<Order>(`${API_BASE}/orders/${o.id}`))
        ).then((results) => {
          if (cancelled) return;
          const map: Record<number, Order> = {};
          results.forEach((result) => {
            if (result.status === "fulfilled" && result.value.data?.id) {
              map[result.value.data.id] = result.value.data;
            }
          });
          setOrderDetailsById(map);
        });
      })
      .catch(() => {
        if (!cancelled) {
          setError("Có lỗi xảy ra khi tải danh sách đơn hàng.");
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
  }, [userId]);

  const getStatusInfo = (order: Order) => {
    if (canCustomerPayOrder(order)) {
      return {
        label: "CHỜ THANH TOÁN (CHỜ XỬ LÝ)",
        color: "border-amber-200 bg-amber-100/80 text-amber-800",
        icon: Clock,
      };
    }

    switch (order.status) {
      case "Pending":
        return {
          label: "CHỜ XỬ LÝ",
          color: "border-yellow-200 bg-yellow-100 text-yellow-800",
          icon: Clock,
        };
      case "Shipping":
        return {
          label: "ĐANG GIAO",
          color: "border-sky-200 bg-sky-100 text-sky-800",
          icon: Truck,
        };
      case "Success":
        return {
          label: "ĐÃ HOÀN THÀNH",
          color: "border-emerald-200 bg-emerald-100 text-emerald-800",
          icon: CheckCircle,
        };
      case "Cancel":
        return {
          label: "ĐÃ HỦY",
          color: "border-red-200 bg-red-100 text-red-700",
          icon: XCircle,
        };
      default:
        return {
          label: order.status.toUpperCase(),
          color: "border-neutral-200 bg-neutral-100 text-neutral-700",
          icon: Package,
        };
    }
  };

  const tabCounts = useMemo(() => {
    let awaitingPayment = 0;
    let processing = 0;
    let shipping = 0;
    let completed = 0;
    let canceled = 0;

    for (const order of orders) {
      if (canCustomerPayOrder(order)) {
        awaitingPayment += 1;
      } else if (order.status === "Pending") {
        processing += 1;
      } else if (order.status === "Shipping") {
        shipping += 1;
      } else if (order.status === "Success") {
        completed += 1;
      } else if (order.status === "Cancel") {
        canceled += 1;
      }
    }

    return {
      all: orders.length,
      awaiting_payment: awaitingPayment,
      processing,
      shipping,
      completed,
      canceled,
    };
  }, [orders]);

  const filteredOrders = useMemo(() => {
    switch (activeTab) {
      case "awaiting_payment":
        return orders.filter((order) => canCustomerPayOrder(order));
      case "processing":
        return orders.filter(
          (order) => order.status === "Pending" && !canCustomerPayOrder(order)
        );
      case "shipping":
        return orders.filter((order) => order.status === "Shipping");
      case "completed":
        return orders.filter((order) => order.status === "Success");
      case "canceled":
        return orders.filter((order) => order.status === "Cancel");
      case "all":
      default:
        return orders;
    }
  }, [activeTab, orders]);

  const handlePayNow = async (order: Order) => {
    try {
      if (order.paymentMethod?.toUpperCase() === "VNPAY") {
        const paymentRes = await axios.post<{ url: string }>(
          `${API_BASE}/payment/create-payment`,
          {
            orderId: order.id,
          }
        );
        window.location.assign(paymentRes.data.url);
        return;
      }

      const cached = orderDetailsById[order.id];
      const fullOrder = cached?.items?.length
        ? cached
        : (await axios.get<Order>(`${API_BASE}/orders/${order.id}`)).data;

      navigate("/payment", {
        state: {
          checkoutData: {
            id: fullOrder.id,
            orderCode: fullOrder.orderCode,
            cartId: 0,
            items: (fullOrder.items || fullOrder.orderDetails || []).map(
              (item: OrderItemSummary) => ({
                id: item.id || 0,
                variantId: item.variantId || 0,
                productId: item.productId || 0,
                productName:
                  item.productName || item.product?.name || "Sản phẩm",
                size: item.size || "",
                color: item.color || "",
                price: item.priceAtPurchase || item.price || 0,
                quantity: item.quantity || 1,
                total:
                  (item.priceAtPurchase || item.price || 0) *
                  (item.quantity || 1),
                image: item.image || "",
              })
            ),
          },
          totalAmount: fullOrder.totalAmount,
          form: {
            fullName: fullOrder.fullName,
            email: fullOrder.email,
            phone: fullOrder.phone,
            address: fullOrder.address,
          },
        },
      });
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, "Không thể tải thông tin thanh toán"));
    }
  };

  const handleCancelOrder = async (orderId: number) => {
    const confirmed = await confirmDialog({
      title: "Hủy đơn hàng",
      message: "Bạn có chắc chắn muốn hủy đơn hàng này không?",
      confirmText: "Xác nhận hủy",
      cancelText: "Giữ lại",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await axios.put(`${API_BASE}/orders/${orderId}/cancel`);
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: "Cancel" } : o))
      );
      toast.success("Đã hủy đơn hàng thành công!");
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, "Không thể hủy đơn hàng."));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6]">
        <div className="animate-pulse text-xs font-bold uppercase tracking-[0.25em] text-neutral-400">
          Đang tải danh sách đơn hàng...
        </div>
      </div>
    );
  }

  const tabs: { key: OrderTabKey; label: string; count: number }[] = [
    { key: "all", label: "TẤT CẢ", count: tabCounts.all },
    {
      key: "awaiting_payment",
      label: "CHỜ THANH TOÁN",
      count: tabCounts.awaiting_payment,
    },
    { key: "processing", label: "ĐANG XỬ LÝ", count: tabCounts.processing },
    { key: "shipping", label: "ĐANG GIAO", count: tabCounts.shipping },
    { key: "completed", label: "ĐÃ HOÀN THÀNH", count: tabCounts.completed },
    ...(tabCounts.canceled > 0
      ? [{ key: "canceled" as const, label: "ĐÃ HỦY", count: tabCounts.canceled }]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-10 lg:px-10">
        {/* Top Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex items-center gap-2 text-xs text-neutral-500"
        >
          <button
            type="button"
            onClick={() => navigate("/profile")}
            className="inline-flex items-center gap-1.5 font-medium text-neutral-700 transition hover:text-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Quay lại tài khoản</span>
          </button>
          <span>/</span>
          <span className="font-medium text-neutral-900">Lịch sử đơn hàng</span>
        </nav>

        {/* Page Title */}
        <header className="mb-6 space-y-1.5">
          <h1 className="text-3xl font-extrabold uppercase tracking-tight text-neutral-950 sm:text-4xl">
            LỊCH SỬ ĐƠN HÀNG
          </h1>
          <p className="text-sm text-neutral-600">
            Theo dõi, thanh toán và quản lý các đơn hàng của bạn.
          </p>
        </header>

        {/* Filter Tabs */}
        {!error && orders.length > 0 && (
          <div className="mb-6 flex flex-wrap gap-2">
            {tabs.map((tab) => {
              const active = activeTab === tab.key;
              return (
                <button
                  key={tab.key}
                  type="button"
                  onClick={() => setActiveTab(tab.key)}
                  className={`rounded-full px-4 py-2 text-[11px] font-bold uppercase tracking-[0.06em] transition ${
                    active
                      ? "bg-neutral-950 text-white shadow-xs"
                      : "border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-900 hover:text-black"
                  }`}
                >
                  {tab.label} ({tab.count})
                </button>
              );
            })}
          </div>
        )}

        {error ? (
          <div className="rounded-2xl border border-red-200 bg-white p-10 text-center text-sm font-medium text-red-600 shadow-2xs">
            <p>{error}</p>
            <Link
              to="/auth"
              className="mt-4 inline-flex rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white"
            >
              Đăng nhập ngay
            </Link>
          </div>
        ) : orders.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center shadow-2xs">
            <Package className="mx-auto mb-3 h-10 w-10 text-neutral-300" />
            <p className="text-sm text-neutral-600">Bạn chưa có đơn hàng nào.</p>
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="mt-5 rounded-full bg-neutral-950 px-8 py-3 text-xs font-bold uppercase tracking-[0.14em] text-white transition hover:bg-neutral-800"
            >
              Mua sắm ngay
            </button>
          </div>
        ) : filteredOrders.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white p-12 text-center shadow-2xs">
            <p className="text-sm text-neutral-500">
              Không có đơn hàng nào trong trạng thái này.
            </p>
            <button
              type="button"
              onClick={() => setActiveTab("all")}
              className="mt-4 rounded-full border border-neutral-300 px-5 py-2 text-xs font-semibold text-neutral-800 hover:border-neutral-950"
            >
              Xem tất cả đơn hàng
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            {filteredOrders.map((order) => {
              const statusInfo = getStatusInfo(order);
              const StatusIcon = statusInfo.icon;
              const paymentMeta = getPaymentStatusMeta(order.paymentStatus);
              const showPayButton = canCustomerPayOrder(order);
              const detail = orderDetailsById[order.id];
              const items = detail?.items || detail?.orderDetails || [];
              const firstItem = items[0];
              const extraItemsCount = Math.max(0, items.length - 1);

              return (
                <article
                  key={order.id}
                  className="overflow-hidden rounded-2xl border border-neutral-200/90 bg-white shadow-2xs transition hover:shadow-md"
                >
                  {/* Card Top Bar */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-100 px-5 py-3.5">
                    <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                      <span className="font-extrabold uppercase tracking-wide text-neutral-950">
                        ĐƠN HÀNG #{order.orderCode}
                      </span>
                      <span className="text-neutral-300">•</span>
                      <span className="text-neutral-500">
                        Đặt lúc: {formatOrderDateTime(order.orderDate)}
                      </span>
                    </div>

                    <span
                      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[10px] font-bold uppercase tracking-wider ${statusInfo.color}`}
                    >
                      <StatusIcon className="h-3.5 w-3.5" />
                      <span>{statusInfo.label}</span>
                    </span>
                  </div>

                  {/* Card Main Content */}
                  <div className="flex flex-col justify-between gap-4 px-5 py-4 sm:flex-row sm:items-center">
                    <div className="flex min-w-0 items-center gap-4">
                      {firstItem ? (
                        <img
                          src={getSafeProductImage(firstItem.image)}
                          referrerPolicy="no-referrer"
                          onError={handleProductImageError}
                          alt={
                            firstItem.productName ||
                            firstItem.product?.name ||
                            order.orderCode
                          }
                          className="h-20 w-16 shrink-0 rounded-xl border border-neutral-100 bg-[#F3F2EE] object-cover"
                        />
                      ) : (
                        <div className="flex h-20 w-16 shrink-0 items-center justify-center rounded-xl border border-neutral-100 bg-[#F3F2EE] text-neutral-400">
                          <Package className="h-6 w-6" />
                        </div>
                      )}

                      <div className="min-w-0 space-y-1.5">
                        <h2 className="truncate text-sm font-bold text-neutral-950 sm:text-base">
                          {firstItem
                            ? firstItem.productName ||
                              firstItem.product?.name ||
                              `Đơn hàng #${order.orderCode}`
                            : `Đơn hàng #${order.orderCode}`}
                          {extraItemsCount > 0 && (
                            <span className="ml-1.5 text-xs font-medium text-neutral-500">
                              (+{extraItemsCount} sản phẩm khác)
                            </span>
                          )}
                        </h2>

                        {firstItem && (
                          <p className="text-xs text-neutral-500">
                            {firstItem.size ? `Size: ${firstItem.size}` : null}
                            {firstItem.size ? " • " : ""}
                            Số lượng: {firstItem.quantity ?? 1}
                            {firstItem.color
                              ? ` • Màu: ${firstItem.color}`
                              : ""}
                          </p>
                        )}

                        <div className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-[#FAF9F6] px-2.5 py-1 text-[11px] font-medium text-neutral-700">
                          <CreditCard className="h-3.5 w-3.5 text-neutral-500" />
                          <span className="font-semibold text-neutral-900">
                            {order.paymentMethod || "COD"}
                          </span>
                          <span className="text-neutral-400">—</span>
                          <span
                            className={`rounded px-1.5 py-0.5 text-[10px] font-semibold ${paymentMeta.colorClass}`}
                          >
                            {paymentMeta.label}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Right Price & Action Controls */}
                    <div className="flex flex-col items-start gap-3 border-t border-neutral-100 pt-3 sm:items-end sm:border-t-0 sm:pt-0">
                      <p className="text-xs text-neutral-500">
                        Tổng tiền:{" "}
                        <span className="ml-1 text-lg font-extrabold tracking-tight text-neutral-950">
                          {Number(order.totalAmount).toLocaleString("vi-VN")}đ
                        </span>
                      </p>

                      <div className="flex flex-wrap items-center gap-2.5">
                        {order.status === "Pending" && (
                          <button
                            type="button"
                            onClick={() => handleCancelOrder(order.id)}
                            className="px-2 py-1.5 text-xs font-medium text-neutral-500 transition hover:text-red-600"
                          >
                            Hủy đơn
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() =>
                            navigate(`/orders-history/${order.id}`, {
                              state: { order: detail || order },
                            })
                          }
                          className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 py-1.5 text-xs font-semibold text-neutral-900 transition hover:border-neutral-950"
                        >
                          <span>Xem chi tiết</span>
                          <ArrowRight className="h-3 w-3" />
                        </button>

                        {showPayButton && (
                          <button
                            type="button"
                            onClick={() => handlePayNow(order)}
                            className="rounded-full bg-neutral-950 px-5 py-2 text-[11px] font-bold uppercase tracking-[0.08em] text-white transition hover:bg-neutral-800"
                          >
                            {order.paymentMethod?.toUpperCase() === "VNPAY"
                              ? "THANH TOÁN VNPAY"
                              : "THANH TOÁN QR"}
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default OrderHistoryPage;
