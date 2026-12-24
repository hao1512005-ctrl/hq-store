import { useState } from "react";
import {
  Check,
  ChevronDown,
  Package,
  RefreshCw,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import axios from "axios";
import { API_BASE } from "../services/api";
import { confirmDialog } from "../utils/notify";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../utils/imageFallback";
import { calculateShippingFee } from "../utils/shipping";
import {
  canConfirmCodPayment,
  executeConfirmCodPayment,
  extractApiErrorMessage,
  getPaymentStatusMeta,
  isCurrentUserAdmin,
} from "../utils/paymentStatus";

export interface OrderItemSummary {
  id?: number;
  variantId?: number;
  productId?: number;
  productName?: string;
  product?: { name?: string };
  size?: string;
  color?: string;
  priceAtPurchase?: number;
  price?: number;
  quantity?: number;
  image?: string;
}

export interface Order {
  id: number;
  userId?: number;
  orderCode: string;
  fullName: string;
  email: string;
  phone: string;
  address: string;
  totalAmount: number;
  status: string;
  paymentMethod?: string;
  paymentStatus?: string;
  orderDate: string;
  paymentDate?: string;
  items?: OrderItemSummary[];
  orderDetails?: OrderItemSummary[];
}

interface OrderDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onPayNow?: (order: Order) => void;
  isAdmin?: boolean;
  onOrderReloaded?: (order: Order) => void;
  onOpenStatusUpdate?: (order: Order) => void;
}

interface OrderStatusUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onOrderUpdated?: (updatedOrder: Order) => void;
}

const STATUS_OPTIONS = [
  { value: "Pending", label: "Chờ xử lý", dotClass: "bg-amber-400" },
  { value: "Shipping", label: "Đang giao", dotClass: "bg-blue-500" },
  { value: "Success", label: "Hoàn thành", dotClass: "bg-emerald-500" },
  { value: "Cancel", label: "Đã hủy", dotClass: "bg-red-500" },
] as const;

function getStatusBadge(status: string): { label: string; className: string } {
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

function getPaymentMethodDisplay(method?: string): string {
  const normalized = (method || "COD").trim().toUpperCase();
  if (normalized === "QR" || normalized === "BANK" || normalized === "CASSO") {
    return "QR (VietQR)";
  }
  if (normalized === "VNPAY") return "VNPay";
  return "COD (Tiền mặt)";
}

function formatCurrency(amount: number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")}đ`;
}

  function formatOrderPlacedDate(dateString?: string): string {
    if (!dateString) return "—";
    const date = new Date(dateString);
    if (Number.isNaN(date.getTime())) return dateString;
    const hh = String(date.getHours()).padStart(2, "0");
    const mm = String(date.getMinutes()).padStart(2, "0");
    const dd = String(date.getDate()).padStart(2, "0");
    const month = String(date.getMonth() + 1).padStart(2, "0");
    const yyyy = date.getFullYear();
    return `${hh}:${mm} • ${dd}/${month}/${yyyy}`;
  }

  const OrderDetailModal = ({
    isOpen,
    onClose,
    order,
    onPayNow,
    isAdmin,
    onOrderReloaded,
    onOpenStatusUpdate,
  }: OrderDetailModalProps) => {
    const [isConfirmingCod, setIsConfirmingCod] = useState(false);

    if (!isOpen || !order) return null;

    const adminFlag = isAdmin ?? isCurrentUserAdmin();
    const paymentMeta = getPaymentStatusMeta(order.paymentStatus);
    const showConfirmCodButton = canConfirmCodPayment(order, adminFlag);
    const statusMeta = getStatusBadge(order.status);
    const lineItems = order.items || order.orderDetails || [];

    const itemsSubtotal = lineItems.reduce(
      (sum, item) =>
        sum +
        Number(item.priceAtPurchase ?? item.price ?? 0) *
        Number(item.quantity ?? 1),
      0
    );
    const shippingFee =
      Number(order.totalAmount) === itemsSubtotal && itemsSubtotal < 500_000
        ? 0
        : calculateShippingFee(itemsSubtotal);
    const discountDiff = Math.max(
      0,
      (itemsSubtotal > 0 ? itemsSubtotal + shippingFee : 0) -
      Number(order.totalAmount)
    );

    const handleConfirmCod = async () => {
      await executeConfirmCodPayment<Order>({
        order,
        isAdmin: adminFlag,
        inFlight: isConfirmingCod,
        setInFlight: setIsConfirmingCod,
        confirmAction: (message) =>
          confirmDialog({
            title: "Xác nhận thanh toán COD",
            message,
            confirmText: "Xác nhận đã thu",
            cancelText: "Đóng",
          }),
        confirmCodApi: async (orderId) => {
          await axios.put(`${API_BASE}/orders/${orderId}/confirm-cod-payment`);
        },
        reloadOrderApi: async (orderId) => {
          const res = await axios.get<Order>(`${API_BASE}/orders/${orderId}`);
          return res.data;
        },
        onSuccess: (reloadedOrder) => {
          toast.success("Xác nhận đã thu tiền COD thành công");
          if (onOrderReloaded) {
            onOrderReloaded(reloadedOrder);
          }
        },
        onError: (message) => {
          toast.error(message);
        },
      });
    };

    return (
      <div
        role="dialog"
        aria-modal="true"
        className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
        onClick={onClose}
      >
        <div
          className="w-full max-w-xl overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
          onClick={(e) => e.stopPropagation()}
        >
          {/* Header */}
          <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
                <div className="flex flex-wrap items-center gap-2.5">
                  <Package className="h-4 w-4 text-[#141414]" />
                  <h3 className="text-sm font-extrabold text-[#141414]">
                    Chi tiết đơn hàng
                  </h3>
                  <span className="rounded-full border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-0.5 font-mono text-[11px] font-semibold text-neutral-600">
                    #{order.orderCode}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  aria-label="Đóng chi tiết đơn hàng"
                  className="cursor-pointer rounded-full p-1.5 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
                >
                  <X className="h-4 w-4" />
                </button>
            </div>

            {/* Body */}
                  <div className="max-h-[75vh] space-y-5 overflow-y-auto px-6 py-5">
                    {/* Top Highlight Box */}
                    <div className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-5 py-4">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-neutral-500">
                        <span>Mã đơn hàng</span>
                        <span>Ngày đặt: {formatOrderPlacedDate(order.orderDate)}</span>
                      </div>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-2">
                          <span className="font-mono text-xl font-extrabold tracking-tight text-[#141414]">
                            {order.orderCode}
                          </span>
                          <span
                            className={`rounded-full px-3 py-0.5 text-[11px] font-bold ${statusMeta.className}`}
                          >
                            {statusMeta.label}
                          </span>
                        </div>
                      </div>

                            {/* 2-Column Metadata */}
                            <div className="grid grid-cols-1 gap-x-8 gap-y-4 text-xs sm:grid-cols-2">
                              <div>
                                <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                                  KHÁCH HÀNG
                                </p>
                                  <p className="mt-1 font-bold text-[#141414]">
                                    {order.fullName}{" "}
                                    <span className="font-normal text-neutral-500">
                                      • {order.email}
                                    </span>
                                  </p>
                                  </div>

                                  <div>
                                    <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                                      PHƯƠNG THỨC THANH TOÁN
                                    </p>
                                      <p className="mt-1 font-bold text-[#141414]">
                                        {getPaymentMethodDisplay(order.paymentMethod)}
                                      </p>
                                  </div>

                                      <div>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                                          SỐ ĐIỆN THOẠI
                                        </p>
                                          <p className="mt-1 font-bold text-[#141414]">{order.phone}</p>
                                      </div>

                                      <div>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                                          TRẠNG THÁI THANH TOÁN
                                        </p>
                                        <span
                                          className={`mt-1 inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${paymentMeta.colorClass}`}
                                        >
                                          {paymentMeta.label}
                                        </span>
                                      </div>

                                      <div>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                                          ĐỊA CHỈ GIAO HÀNG
                                        </p>
                                        <p className="mt-1 font-bold text-[#141414]">{order.address}</p>
                                      </div>

                                      <div>
                                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                                          TỔNG TIỀN
                                        </p>
                                        <p className="mt-1 text-base font-extrabold text-[#141414]">
                                          {formatCurrency(order.totalAmount)}
                                        </p>
                                      </div>
                                  </div>

                                  {order.paymentDate && (
                                    <p className="text-[11px] text-emerald-700">
                                      Đã thanh toán lúc: {formatOrderPlacedDate(order.paymentDate)}
                                    </p>
                                  )}

                                  {/* Line Items */}
                                  {lineItems.length > 0 && (
                                    <div className="space-y-2.5">
                                        <p className="text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                                          SẢN PHẨM TRONG ĐƠN
                                        </p>
                                                  <div className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6]/60 p-3.5">
                                                    <div className="max-h-48 divide-y divide-[#EAE8E3] overflow-y-auto">
                                                      {lineItems.map((item, idx) => (
                    <div
                      key={item.id ?? idx}
                      className="flex items-center justify-between gap-3 py-2.5 first:pt-0 last:pb-0"
                    >
                      <div className="flex min-w-0 items-center gap-3">
                        <img
                          src={getSafeProductImage(item.image)}
                          referrerPolicy="no-referrer"
                          onError={handleProductImageError}
                          alt={
                            item.productName ||
                            item.product?.name ||
                            "Sản phẩm"
                          }
                          className="h-12 w-10 shrink-0 rounded-lg border border-[#EAE8E3] bg-white object-cover"
                        />
                        <div className="min-w-0">
                          <p className="truncate text-xs font-bold text-[#141414]">
                            {item.productName ||
                              item.product?.name ||
                              "Sản phẩm"}
                          </p>
                          <p className="mt-0.5 text-[11px] text-neutral-500">
                            {item.color ? `Màu: ${item.color} • ` : ""}
                            {item.size ? `Size: ${item.size} • ` : ""}
                            Số lượng: x{item.quantity ?? 1}
                          </p>
                        </div>
                      </div>
                      <span className="shrink-0 text-xs font-extrabold text-[#141414]">
                        {formatCurrency(
                          (item.priceAtPurchase || item.price || 0) *
                            (item.quantity || 1)
                        )}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Subtotal / Voucher / Shipping / Total Summary Strip */ }
                                                        < div className = "mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[#EAE8E3] pt-2.5 text-[11px] text-neutral-500" >
                                                        { discountDiff > 0 && (
                                                          <span>
                                                            Giảm giá voucher:{" "}
                                                            <strong className="text-neutral-800">
                                                              -{formatCurrency(discountDiff)}
                                                            </strong>
                                                          </span>
                  )}
                                                    {shippingFee > 0 && (
                                                      <span>
                                                        Phí vận chuyển:{" "}
                                                        <strong className="text-neutral-800">
                                                          {formatCurrency(shippingFee)}
                                                        </strong>
                                                      </span>
                                                    )}
                                                    <span>
                                                      Tổng thanh toán:{" "}
                                                      <strong className="text-[#141414]">
                                                        {formatCurrency(order.totalAmount)}
                                                      </strong>
                                                    </span>
                                                  </div>
                                                </div>
                                              </div>
          )}
                                            </div>

        {/* Footer Actions */ }
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EAE8E3] bg-white px-6 py-4">
          {showConfirmCodButton && (
            <button
              type="button"
              onClick={handleConfirmCod}
              disabled={isConfirmingCod}
              className="mr-auto cursor-pointer rounded-xl bg-emerald-600 px-4 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {isConfirmingCod ? "Đang xác nhận..." : "Xác nhận đã thu tiền COD"}
            </button>
          )}

          {onPayNow && order.status === "Pending" && (
            <button
              type="button"
              onClick={() => onPayNow(order)}
              className="cursor-pointer rounded-xl border border-[#141414] bg-white px-4 py-2 text-xs font-bold text-[#141414] transition hover:bg-[#FAF9F6]"
            >
              Thanh toán ngay
            </button>
          )}

          {onOpenStatusUpdate && (
            <button
              type="button"
              onClick={() => onOpenStatusUpdate(order)}
              disabled={isConfirmingCod}
              className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#EAE8E3] bg-white px-4 py-2 text-xs font-bold text-[#141414] transition hover:border-[#141414] disabled:opacity-50"
            >
              <span>Cập nhật trạng thái</span>
              <ChevronDown className="h-3.5 w-3.5 text-neutral-500" />
            </button>
          )}

          <button
            type="button"
            onClick={onClose}
            disabled={isConfirmingCod}
            className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50"
          >
            Đóng
          </button>
        </div>
      </div>
                                    </div>
                                  );
};

                                  const OrderStatusUpdateModal = ({
                                    isOpen,
                                    onClose,
                                    order,
                                    onOrderUpdated,
}: OrderStatusUpdateModalProps) => {
  const [newStatus, setNewStatus] = useState("");
                                  const [note, setNote] = useState("");
                                  const [isSelectOpen, setIsSelectOpen] = useState(false);
                                  const [isUpdating, setIsUpdating] = useState(false);

  const handleUpdateStatus = async () => {
    if (!order || !newStatus) {
                                    toast.warning("Vui lòng chọn trạng thái mới");
                                  return;
    }

                                  setIsUpdating(true);
                                  try {
                                    await axios.put(`${API_BASE}/orders/${order.id}/status`, {
                                      status: newStatus,
                                    });
                                  toast.success("Cập nhật trạng thái thành công");
                                  if (onOrderUpdated) {
                                    onOrderUpdated({ ...order, status: newStatus });
      }
                                  setNewStatus("");
                                  setNote("");
                                  setIsSelectOpen(false);
                                  onClose();
    } catch (error: unknown) {
                                    console.error("Lỗi khi cập nhật trạng thái", error);
                                  toast.error(
                                  extractApiErrorMessage(error, "Không thể cập nhật trạng thái đơn hàng")
                                  );
    } finally {
                                    setIsUpdating(false);
    }
  };

  const handleClose = () => {
                                    setNewStatus("");
                                  setNote("");
                                  setIsSelectOpen(false);
                                  onClose();
  };

                                  if (!isOpen || !order) return null;

                                  const currentMeta = getStatusBadge(order.status);
  const selectedOption = STATUS_OPTIONS.find((opt) => opt.value === newStatus);

                                  return (
                                  <div
                                    role="dialog"
                                    aria-modal="true"
                                    className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
                                    onClick={handleClose}
                                  >
                                    <div
                                      className="w-full max-w-md overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
                                      onClick={(e) => e.stopPropagation()}
                                    >
                                      {/* Header */}
                                      <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
                                            <div className="flex items-center gap-2.5">
                                              <RefreshCw className="h-4 w-4 text-[#141414]" />
                                              <h3 className="text-sm font-extrabold text-[#141414]">
                                                Cập nhật trạng thái
                                              </h3>
                                            </div>
                                            <button
                                              type="button"
                                              onClick={handleClose}
                                              aria-label="Đóng hộp thoại cập nhật trạng thái"
                                              className="cursor-pointer rounded-full p-1.5 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
                                            >
                                              <X className="h-4 w-4" />
                                            </button>
                                        </div>

                                            {/* Body */}
                                            <div className="space-y-4 px-6 py-5">
                                              {/* Order Info Bar */}
                                              <div>
                                                <p className="mb-1.5 text-xs font-bold text-[#141414]">Đơn hàng</p>
                                                <div className="flex items-center justify-between rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-4 py-2.5 text-xs">
                                                  <span className="font-mono font-bold text-[#141414]">
                                                    {order.orderCode}
                                                  </span>
                                                  <span className="text-neutral-500">
                                                    Hiện tại:{" "}
                                                    <strong className="font-semibold text-[#141414]">
                                                      {currentMeta.label}
                                                    </strong>
                                                  </span>
                                                </div>
                                              </div>

                                                  {/* Custom Styled Status Select */}
                                                  <div className="relative">
                                                    <label className="mb-1.5 block text-xs font-bold text-[#141414]">
                                                      Trạng thái mới
                                                    </label>
            <button
                                                      type="button"
                                                      onClick={() => setIsSelectOpen((prev) => !prev)}
                                                      className="flex w-full cursor-pointer items-center justify-between rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs font-medium text-[#141414] outline-none transition hover:border-neutral-400 focus:border-[#141414]"
                                                    >
                                                    <span className="flex items-center gap-2">
                                                      {selectedOption ? (
                                                        <>
                                                          <span
                                                            className={`h-2 w-2 rounded-full ${selectedOption.dotClass}`}
                                                          />
                                                          <span className="font-semibold text-[#141414]">
                                                            {selectedOption.label}
                                                          </span>
                                                        </>
                                                      ) : (
                                                        <span className="text-neutral-500">
                                                          -- Chọn trạng thái mới --
                                                        </span>
                                                      )}
                                                    </span>
                                                    <ChevronDown
                                                      className={`h-4 w-4 text-neutral-400 transition-transform ${isSelectOpen ? "rotate-180" : ""
                                                        }`}
                                                    />
                                                  </button>

                                                  {isSelectOpen && (
                                                    <div className="mt-1.5 overflow-hidden rounded-xl border border-[#EAE8E3] bg-white py-1 shadow-lg">
                                                      {STATUS_OPTIONS.map((option) => {
                                                        const isSelected = newStatus === option.value;
                                                        return (
                                                          <button
                                                            key={option.value}
                                                            type="button"
                                                            onClick={() => {
                                                              setNewStatus(option.value);
                                                              setIsSelectOpen(false);
                                                            }}
                                                            className={`flex w-full cursor-pointer items-center justify-between px-3.5 py-2.5 text-left text-xs transition ${isSelected
                                                                ? "bg-[#FAF9F6] font-bold text-[#141414]"
                                                                : "font-medium text-neutral-700 hover:bg-[#FAF9F6]"
                                                              }`}
                                                          >
                                                            <span className="flex items-center gap-2.5">
                                                              {isSelected ? (
                                                                <Check className="h-3.5 w-3.5 text-[#141414]" />
                                                              ) : (
                                                                <span
                                                                  className={`ml-1 mr-0.5 h-2 w-2 rounded-full ${option.dotClass}`}
                                                                />
                                                              )}
                                                              <span>{option.label}</span>
                                                            </span>
                                                          </button>
                                                        );
                                                      })}
                                                    </div>
                                                  )}
                                              </div>

                                              {/* Optional Note */}
                                              <div>
                                                <textarea
                                                  rows={3}
                                                  value={note}
                                                  onChange={(e) => setNote(e.target.value)}
                                                  placeholder="Ghi chú cập nhật (không bắt buộc)..."
                                                  className="w-full resize-none rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs text-[#141414] outline-none placeholder:text-neutral-400 focus:border-[#141414]"
                                                />
                                              </div>
                                            </div>

                                              {/* Footer */}
                                              <div className="flex items-center justify-end gap-2.5 border-t border-[#EAE8E3] bg-white px-6 py-4">
                                                <button
                                                  type="button"
                                                  onClick={handleClose}
                                                  disabled={isUpdating}
                                                  className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2 text-xs font-bold text-[#141414] transition hover:border-[#141414] disabled:opacity-50"
                                                >
                                                  Hủy
                                                </button>
                                                <button
                                                  type="button"
                                                  onClick={handleUpdateStatus}
                                                  disabled={isUpdating}
                                                  className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50"
                                                >
                                                  {isUpdating ? "Đang cập nhật..." : "Cập nhật trạng thái"}
                                                </button>
                                              </div>
                                            </div>
                                          </div>
                                          );
};

                                          export {OrderDetailModal, OrderStatusUpdateModal};
