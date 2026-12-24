import { useEffect, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  ArrowUpRight,
  Check,
  CheckCircle,
  Clock,
  CreditCard,
  MapPin,
  Package,
  Phone,
  Truck,
  User,
  XCircle,
} from "lucide-react";
import axios from "axios";
import { toast } from "react-toastify";
import { confirmDialog } from "../utils/notify";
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
import { calculateShippingFee } from "../utils/shipping";

function formatDetailDateTime(dateString: string): string {
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  const dd = String(date.getDate()).padStart(2, "0");
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const yyyy = date.getFullYear();
  return `${hh}:${mm}:${ss} • ${dd}/${month}/${yyyy}`;
}

function getPaymentMethodDisplay(method?: string): string {
  const normalized = (method || "COD").trim().toUpperCase();
  if (normalized === "VNPAY") return "VNPay (Cổng thanh toán)";
  if (normalized === "QR" || normalized === "BANK" || normalized === "CASSO") {
    return "Chuyển khoản ngân hàng (Mã QR)";
  }
  return "Thanh toán khi nhận hàng (COD)";
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const navigate = useNavigate();

  const [order, setOrder] = useState<Order | null>(null);
  const [loadedOrderId, setLoadedOrderId] = useState<string | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    axios
      .get<Order>(`${API_BASE}/orders/${id}`)
      .then((res) => {
        if (!cancelled) {
          setOrder(res.data);
          setError("");
        }
      })
      .catch(() => {
        if (!cancelled) {
          setError("Lỗi tải thông tin đơn hàng");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedOrderId(id);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const loading = Boolean(id && loadedOrderId !== id);

  const getStatusInfo = (target: Order) => {
    if (canCustomerPayOrder(target)) {
      return {
        label: "CHỜ XỬ LÝ (CHỜ THANH TOÁN)",
        color: "border-amber-200 bg-amber-100/80 text-amber-800",
        icon: Clock,
      };
    }

    switch (target.status) {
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
          label: "HOÀN THÀNH",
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
          label: target.status.toUpperCase(),
          color: "border-neutral-200 bg-neutral-100 text-neutral-700",
          icon: Package,
        };
    }
  };

  const handlePayNow = async () => {
    if (!order) return;
    if (order.paymentMethod?.toUpperCase() === "VNPAY") {
      try {
        const paymentRes = await axios.post<{ url: string }>(
          `${API_BASE}/payment/create-payment`,
          {
            orderId: order.id,
          }
        );
        window.location.assign(paymentRes.data.url);
      } catch (err: unknown) {
        toast.error(
          extractApiErrorMessage(err, "Không thể khởi tạo thanh toán VNPay.")
        );
      }
      return;
    }

    navigate("/payment", {
      state: {
        checkoutData: {
          id: order.id,
          orderCode: order.orderCode,
          cartId: 0,
          items: (order.items || order.orderDetails || []).map(
            (item: OrderItemSummary) => ({
              id: item.id || 0,
              variantId: item.variantId || 0,
              productId: item.productId || 0,
              productName: item.productName || item.product?.name || "Sản phẩm",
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
        totalAmount: order.totalAmount,
        form: {
          fullName: order.fullName,
          email: order.email,
          phone: order.phone,
          address: order.address,
        },
      },
    });
  };

  const handleCancelOrder = async () => {
    if (!order) return;
    const confirmed = await confirmDialog({
      title: "Hủy đơn hàng",
      message: "Bạn có chắc chắn muốn hủy đơn hàng này không?",
      confirmText: "Xác nhận hủy",
      cancelText: "Giữ lại",
      variant: "danger",
    });
    if (!confirmed) return;
    try {
      await axios.put(`${API_BASE}/orders/${order.id}/cancel`);
      setOrder({ ...order, status: "Cancel" });
      toast.success("Đã hủy đơn hàng thành công!");
    } catch (err: unknown) {
      toast.error(extractApiErrorMessage(err, "Không thể hủy đơn hàng."));
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] text-xs font-bold uppercase tracking-[0.25em] text-neutral-400">
        <span className="animate-pulse">Đang tải chi tiết đơn hàng...</span>
      </div>
    );
  }

  if (error || !order) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#FAF9F6] px-4">
        <div className="text-lg font-bold uppercase tracking-[0.16em] text-red-600">
          {error || "Không tìm thấy đơn hàng"}
        </div>
        <button
          type="button"
          onClick={() => navigate("/orders-history")}
          className="rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
        >
          Quay lại lịch sử đơn hàng
        </button>
      </div>
    );
  }

  const items = order.items || order.orderDetails || [];
  const statusInfo = getStatusInfo(order);
  const StatusIcon = statusInfo.icon;
  const paymentMeta = getPaymentStatusMeta(order.paymentStatus);
  const showPayButton = canCustomerPayOrder(order);

  const itemsSubtotal = items.reduce(
    (sum, item) =>
      sum +
      Number(item.priceAtPurchase ?? item.price ?? 0) *
        Number(item.quantity ?? 1),
    0
  );
  const totalQuantity = items.reduce(
    (sum, item) => sum + Number(item.quantity ?? 1),
    0
  );
  const subtotalDisplay =
    itemsSubtotal > 0 ? itemsSubtotal : Number(order.totalAmount);
  const shippingFee =
    Number(order.totalAmount) === itemsSubtotal && itemsSubtotal < 500_000
      ? 0
      : calculateShippingFee(itemsSubtotal);
  const discountDiff = Math.max(
    0,
    (itemsSubtotal > 0 ? itemsSubtotal + shippingFee : 0) - Number(order.totalAmount)
  );

  // Compute current active progress index for the 5-step tracker
  const isWaitingForPayment = showPayButton;
  const activeStepIndex =
    order.status === "Success"
      ? 4
      : order.status === "Shipping"
        ? 3
        : isWaitingForPayment
          ? 1
          : 2;

  const progressSteps = [
    { key: "placed", label: "Đã đặt hàng" },
    { key: "payment", label: "Chờ thanh toán" },
    { key: "processing", label: "Đang xử lý" },
    { key: "shipping", label: "Đang giao" },
    { key: "done", label: "Hoàn thành" },
  ];

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-10 lg:px-10">
        {/* Top Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex flex-wrap items-center gap-2 text-xs text-neutral-500"
        >
          <button
            type="button"
            onClick={() => navigate("/orders-history")}
            className="inline-flex items-center gap-1.5 font-medium text-neutral-700 transition hover:text-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Trở lại lịch sử đơn hàng</span>
          </button>
          <span>/</span>
          <span className="font-medium text-neutral-900">
            Chi tiết đơn hàng #{order.orderCode}
          </span>
        </nav>

        {/* Title & Status Badge */}
        <header className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
          <div className="space-y-1.5">
            <h1 className="text-3xl font-extrabold uppercase tracking-tight text-neutral-950 sm:text-4xl">
              CHI TIẾT ĐƠN HÀNG
            </h1>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-neutral-500">
              <span>
                Mã đơn:{" "}
                <strong className="font-bold text-neutral-950">
                  #{order.orderCode}
                </strong>
              </span>
              <span>Đặt lúc: {formatDetailDateTime(order.orderDate)}</span>
            </div>
          </div>

          <span
            className={`inline-flex w-fit items-center gap-1.5 rounded-full border px-3.5 py-1.5 text-[11px] font-bold uppercase tracking-wider ${statusInfo.color}`}
          >
            <StatusIcon className="h-3.5 w-3.5" />
            <span>{statusInfo.label}</span>
          </span>
        </header>

        {/* 5-Step Progress Tracker */}
        {order.status === "Cancel" ? (
          <div className="mb-8 flex items-center gap-3 rounded-2xl border border-red-200 bg-red-50/70 px-5 py-4 text-xs font-medium text-red-700">
            <XCircle className="h-4 w-4 shrink-0" />
            <span>Đơn hàng này đã bị hủy.</span>
          </div>
        ) : (
          <div className="mb-8 overflow-x-auto pb-2">
            <div className="flex min-w-[520px] items-center justify-between">
              {progressSteps.map((step, index) => {
                const isDone =
                  index < activeStepIndex ||
                  (order.status === "Success" && index === 4);
                const isCurrent =
                  index === activeStepIndex && order.status !== "Success";

                return (
                  <div
                    key={step.key}
                    className="flex flex-1 items-center last:flex-none"
                  >
                    <div className="flex flex-col items-center gap-2">
                      {isDone ? (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full bg-neutral-950 text-white">
                          <Check className="h-3.5 w-3.5" />
                        </span>
                      ) : isCurrent ? (
                        <span className="flex h-6 w-6 items-center justify-center rounded-full border-4 border-amber-100 bg-amber-600/20">
                          <span className="h-2.5 w-2.5 rounded-full bg-neutral-950" />
                        </span>
                      ) : (
                        <span className="h-5 w-5 rounded border border-neutral-300 bg-white" />
                      )}

                      <span
                        className={`whitespace-nowrap text-[11px] ${
                          isDone || isCurrent
                            ? "font-bold text-neutral-950"
                            : "font-medium text-neutral-400"
                        }`}
                      >
                        {step.label}
                      </span>
                    </div>

                    {index < progressSteps.length - 1 && (
                      <div
                        className={`mx-2 mb-6 h-px flex-1 ${
                          index < activeStepIndex
                            ? "bg-neutral-950"
                            : "bg-neutral-200"
                        }`}
                      />
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* Main 2-Column Layout */}
        <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
          {/* Left Column */}
          <div className="space-y-5 lg:col-span-8">
            {/* Items in Order */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="border-b border-neutral-100 pb-3.5 text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                SẢN PHẨM TRONG ĐƠN ({String(items.length).padStart(2, "0")})
              </h2>

              <div className="divide-y divide-neutral-100">
                {items.map((item: OrderItemSummary, index: number) => {
                  const unitPrice = Number(
                    item.priceAtPurchase ?? item.price ?? 0
                  );
                  const qty = Number(item.quantity ?? 1);
                  const productName =
                    item.productName || item.product?.name || "Sản phẩm";

                  return (
                    <div
                      key={item.id ?? index}
                      className="flex flex-col justify-between gap-4 py-4 first:pt-4 last:pb-0 sm:flex-row sm:items-center"
                    >
                      <div className="flex min-w-0 items-center gap-4">
                        <div className="h-20 w-16 shrink-0 overflow-hidden rounded-xl border border-neutral-100 bg-[#F3F2EE]">
                          <img
                            src={getSafeProductImage(item.image)}
                            referrerPolicy="no-referrer"
                            onError={handleProductImageError}
                            alt={productName}
                            className="h-full w-full object-cover"
                          />
                        </div>

                        <div className="min-w-0 space-y-1">
                          <h3 className="line-clamp-2 text-sm font-bold text-neutral-950">
                            {productName}
                          </h3>
                          <p className="text-xs text-neutral-500">
                            {item.color ? `Màu: ${item.color}` : null}
                            {item.color && item.size ? " • " : ""}
                            {item.size ? `Size: ${item.size}` : null}
                            {item.color || item.size ? " • " : ""}
                            Số lượng: {qty}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-2 sm:flex-col sm:items-end">
                        <p className="text-sm font-bold text-neutral-950">
                          {unitPrice.toLocaleString("vi-VN")}đ
                        </p>
                        <span className="rounded border border-neutral-200 bg-[#FAF9F6] px-2 py-0.5 text-[11px] font-semibold text-neutral-600">
                          x{qty}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>

            {/* Shipping Info */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <div className="mb-4 flex items-center gap-2 border-b border-neutral-100 pb-3.5">
                <Truck className="h-4 w-4 text-neutral-700" />
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                  THÔNG TIN GIAO HÀNG
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div className="flex items-start gap-3">
                  <User className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400">
                      Người nhận
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-neutral-950">
                      {order.fullName}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Phone className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400">
                      Số điện thoại
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-neutral-950">
                      {order.phone}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400">
                      Địa chỉ giao hàng
                    </p>
                    <p className="mt-0.5 text-sm font-medium leading-relaxed text-neutral-950">
                      {order.address}
                    </p>
                  </div>
                </div>

                <div className="flex items-start gap-3">
                  <Truck className="mt-0.5 h-4 w-4 shrink-0 text-neutral-400" />
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400">
                      Phương thức
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-neutral-950">
                      {shippingFee === 0
                        ? "Giao hàng tiêu chuẩn (Miễn phí)"
                        : "Giao hàng tiêu chuẩn (Đồng giá 30.000đ)"}
                    </p>
                  </div>
                </div>
              </div>
            </section>

            {/* Payment Info */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <div className="mb-4 flex items-center gap-2 border-b border-neutral-100 pb-3.5">
                <CreditCard className="h-4 w-4 text-neutral-700" />
                <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                  THÔNG TIN THANH TOÁN
                </h2>
              </div>

              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                <div>
                  <p className="text-[11px] font-medium text-neutral-400">
                    Phương thức thanh toán
                  </p>
                  <p className="mt-1 text-sm font-semibold text-neutral-950">
                    {getPaymentMethodDisplay(order.paymentMethod)}
                  </p>
                </div>

                <div>
                  <p className="text-[11px] font-medium text-neutral-400">
                    Trạng thái thanh toán
                  </p>
                  <span
                    className={`mt-1 inline-flex rounded-md border px-2.5 py-1 text-xs font-semibold ${paymentMeta.colorClass}`}
                  >
                    {paymentMeta.label}
                  </span>
                </div>

                {order.paymentDate && (
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400">
                      Thời gian thanh toán
                    </p>
                    <p className="mt-1 text-xs font-medium text-neutral-700">
                      {formatDetailDateTime(order.paymentDate)}
                    </p>
                  </div>
                )}
              </div>
            </section>
          </div>

          {/* Right Column: Order Summary */}
          <aside className="lg:sticky lg:top-6 lg:col-span-4">
            <div className="space-y-5 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-xs">
              <div>
                <h2 className="text-base font-extrabold uppercase tracking-tight text-neutral-950">
                  TỔNG ĐƠN HÀNG
                </h2>
                <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
                  H&amp;Q ORDER SUMMARY
                </p>
              </div>

              <div className="space-y-2.5 text-xs text-neutral-600">
                <div className="flex items-center justify-between">
                  <span>
                    Tạm tính ({String(totalQuantity).padStart(2, "0")} sản phẩm)
                  </span>
                  <span className="font-semibold text-neutral-950">
                    {subtotalDisplay.toLocaleString("vi-VN")}đ
                  </span>
                </div>

                {discountDiff > 0 && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span>Giảm giá ưu đãi</span>
                    <span className="font-semibold">
                      -{discountDiff.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                )}

                <div className="flex items-center justify-between">
                  <span>Phí vận chuyển</span>
                  <span
                    className={`font-semibold ${
                      shippingFee === 0 ? "text-emerald-700" : "text-neutral-950"
                    }`}
                  >
                    {shippingFee === 0
                      ? "Miễn phí (0đ)"
                      : `${shippingFee.toLocaleString("vi-VN")}đ`}
                  </span>
                </div>
              </div>

              <div className="flex items-baseline justify-between border-t border-neutral-200 pt-4">
                <span className="text-sm font-bold text-neutral-950">
                  Tổng thanh toán
                </span>
                <span className="text-2xl font-extrabold tracking-tight text-neutral-950">
                  {Number(order.totalAmount).toLocaleString("vi-VN")}đ
                </span>
              </div>

              {(showPayButton || order.status === "Pending") && (
                <div className="space-y-2.5 pt-1">
                  {showPayButton && (
                    <button
                      type="button"
                      onClick={handlePayNow}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3.5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
                    >
                      <span>
                        {order.paymentMethod?.toUpperCase() === "VNPAY"
                          ? "THANH TOÁN VNPAY"
                          : "THANH TOÁN QR"}
                      </span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  )}

                  {order.status === "Pending" && (
                    <button
                      type="button"
                      onClick={handleCancelOrder}
                      className="w-full rounded-full border border-neutral-300 bg-white py-3 text-xs font-bold uppercase tracking-[0.12em] text-neutral-800 transition hover:border-red-600 hover:text-red-600"
                    >
                      HỦY ĐƠN HÀNG
                    </button>
                  )}
                </div>
              )}

              <div className="space-y-1.5 border-t border-neutral-100 pt-3 text-center text-[11px] text-neutral-500">
                <p>
                  Cần hỗ trợ?{" "}
                  <Link
                    to="/faq"
                    className="inline-flex items-center gap-0.5 font-semibold text-neutral-900 underline underline-offset-2 hover:text-black"
                  >
                    <span>Liên hệ bộ phận CSKH</span>
                    <ArrowUpRight className="h-3 w-3" />
                  </Link>
                </p>
                <p className="text-[10px] text-neutral-400">
                  • Đổi trả trong 7 ngày • Hỗ trợ 24/7
                </p>
              </div>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
}
