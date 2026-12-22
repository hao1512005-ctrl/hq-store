import { useState } from "react";
import { CheckCircle2, CreditCard, MapPin, Package, Phone, User, X } from "lucide-react";
import { toast } from "react-toastify";
import axios from "axios";
import { API_BASE } from "../services/api";
import { confirmDialog } from "../utils/notify";
import { getSafeProductImage, handleProductImageError } from "../utils/imageFallback";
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
}

interface OrderStatusUpdateModalProps {
  isOpen: boolean;
  onClose: () => void;
  order: Order | null;
  onOrderUpdated?: (updatedOrder: Order) => void;
}

function getStatusBadge(status: string): { label: string; className: string } {
  const normalized = (status || "").toLowerCase();
  if (normalized === "success" || normalized === "completed") {
    return {
      label: "Hoàn thành",
      className: "border border-emerald-200 bg-emerald-50 text-emerald-700",
    };
  }
  if (normalized === "shipping") {
    return {
      label: "Đang giao",
      className: "border border-sky-200 bg-sky-50 text-sky-700",
    };
  }
  if (normalized === "pending") {
    return {
      label: "Chờ xử lý",
      className: "border border-amber-200 bg-amber-50 text-amber-700",
    };
  }
  return {
    label: "Đã hủy",
    className: "border border-red-200 bg-red-50 text-red-700",
  };
}

function formatCurrency(amount: number): string {
  return `${Number(amount || 0).toLocaleString("vi-VN")}đ`;
}

function formatDateTime(dateString?: string): string {
  if (!dateString) return "—";
  const date = new Date(dateString);
  if (Number.isNaN(date.getTime())) return dateString;
  return date.toLocaleString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

const OrderDetailModal = ({
  isOpen,
  onClose,
  order,
  onPayNow,
  isAdmin,
  onOrderReloaded,
}: OrderDetailModalProps) => {
  const [isConfirmingCod, setIsConfirmingCod] = useState(false);

  if (!isOpen || !order) return null;

  const adminFlag = isAdmin ?? isCurrentUserAdmin();
  const paymentMeta = getPaymentStatusMeta(order.paymentStatus);
  const showConfirmCodButton = canConfirmCodPayment(order, adminFlag);
  const statusMeta = getStatusBadge(order.status);
  const lineItems = order.items || order.orderDetails || [];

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
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] text-[#141414]">
              <Package className="h-4 w-4" />
            </span>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-400">
                CHI TIẾT ĐƠN HÀNG
              </p>
              <h3 className="font-mono text-base font-extrabold text-[#141414]">
                #{order.orderCode}
              </h3>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết đơn hàng"
            className="cursor-pointer rounded-full p-2 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Body */}
        <div className="max-h-[75vh] space-y-5 overflow-y-auto p-6">
          {/* Status & Total Summary */}
          <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-4">
            <div>
              <p className="text-[11px] text-neutral-500">
                Đặt lúc: {formatDateTime(order.orderDate)}
              </p>
              <p className="mt-1 text-xl font-extrabold text-[#141414]">
                {formatCurrency(order.totalAmount)}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full px-3 py-1 text-xs font-bold ${statusMeta.className}`}
              >
                {statusMeta.label}
              </span>
              <span
                className={`rounded-full border px-3 py-1 text-xs font-bold ${paymentMeta.colorClass}`}
              >
                {paymentMeta.label}
              </span>
            </div>
          </div>

          {/* Customer & Shipping Info */}
          <div className="grid grid-cols-1 gap-3 text-xs sm:grid-cols-2">
            <div className="space-y-2 rounded-xl border border-[#EAE8E3] bg-white p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                KHÁCH HÀNG &amp; GIAO HÀNG
              </p>
              <p className="flex items-center gap-2 font-bold text-[#141414]">
                <User className="h-3.5 w-3.5 text-neutral-400" />
                <span>{order.fullName}</span>
              </p>
              <p className="flex items-center gap-2 text-neutral-600">
                <Phone className="h-3.5 w-3.5 text-neutral-400" />
                <span>{order.phone} • {order.email}</span>
              </p>
              <p className="flex items-start gap-2 text-neutral-600">
                <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-neutral-400" />
                <span>{order.address}</span>
              </p>
            </div>

            <div className="space-y-2 rounded-xl border border-[#EAE8E3] bg-white p-4">
              <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                THANH TOÁN
              </p>
              <p className="flex items-center gap-2 font-bold text-[#141414]">
                <CreditCard className="h-3.5 w-3.5 text-neutral-400" />
                <span>{order.paymentMethod || "COD"}</span>
              </p>
              {order.paymentDate && (
                <p className="flex items-center gap-2 text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Thanh toán lúc: {formatDateTime(order.paymentDate)}</span>
                </p>
              )}
            </div>
          </div>

          {/* Line Items */}
          {lineItems.length > 0 && (
            <div className="space-y-2.5">
              <p className="text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-400">
                SẢN PHẨM TRONG ĐƠN ({lineItems.length})
              </p>
              <div className="max-h-52 divide-y divide-[#EAE8E3] overflow-y-auto rounded-xl border border-[#EAE8E3] bg-white">
                {lineItems.map((item, idx) => (
                  <div
                    key={item.id ?? idx}
                    className="flex items-center justify-between gap-3 p-3"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={getSafeProductImage(item.image)}
                        onError={handleProductImageError}
                        alt={item.productName || item.product?.name || "Sản phẩm"}
                        className="h-12 w-10 shrink-0 rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] object-cover"
                      />
                      <div className="min-w-0">
                        <p className="truncate text-xs font-bold text-[#141414]">
                          {item.productName || item.product?.name || "Sản phẩm"}
                        </p>
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          {item.color ? `Màu: ${item.color} • ` : ""}
                          {item.size ? `Size: ${item.size} • ` : ""}
                          SL: {item.quantity ?? 1}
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
            </div>
          )}
        </div>

        {/* Footer Actions */}
        <div className="flex flex-wrap items-center justify-end gap-2.5 border-t border-[#EAE8E3] bg-[#FAF9F6] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            disabled={isConfirmingCod}
            className="cursor-pointer rounded-full border border-[#EAE8E3] bg-white px-5 py-2 text-xs font-bold text-neutral-700 transition hover:border-[#141414] disabled:opacity-50"
          >
            Đóng
          </button>
          {showConfirmCodButton && (
            <button
              type="button"
              onClick={handleConfirmCod}
              disabled={isConfirmingCod}
              className="cursor-pointer rounded-full bg-emerald-600 px-5 py-2 text-xs font-bold text-white transition hover:bg-emerald-700 disabled:opacity-50"
            >
              {isConfirmingCod ? "Đang xác nhận..." : "Xác nhận đã thu tiền COD"}
            </button>
          )}
          {onPayNow && order.status === "Pending" && (
            <button
              type="button"
              onClick={() => onPayNow(order)}
              className="cursor-pointer rounded-full bg-[#141414] px-5 py-2 text-xs font-bold text-white transition hover:bg-black"
            >
              Thanh toán ngay
            </button>
          )}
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
    onClose();
  };

  if (!isOpen || !order) return null;

  const currentMeta = getStatusBadge(order.status);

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
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-400">
              CẬP NHẬT TRẠNG THÁI
            </p>
            <h3 className="font-mono text-base font-extrabold text-[#141414]">
              #{order.orderCode}
            </h3>
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="cursor-pointer rounded-full p-1.5 text-neutral-400 hover:bg-neutral-100 hover:text-[#141414]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-6">
          <div className="flex items-center justify-between rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-4 py-3 text-xs">
            <span className="text-neutral-500">Trạng thái hiện tại</span>
            <span
              className={`rounded-full px-2.5 py-0.5 font-bold ${currentMeta.className}`}
            >
              {currentMeta.label}
            </span>
          </div>

          <div>
            <label className="block text-xs font-bold text-neutral-700">
              Trạng thái mới
            </label>
            <select
              value={newStatus}
              onChange={(e) => setNewStatus(e.target.value)}
              className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-3.5 py-2.5 text-sm font-medium text-[#141414] outline-none focus:border-[#141414] focus:bg-white"
            >
              <option value="">-- Chọn trạng thái --</option>
              <option value="Pending">Chờ xử lý</option>
              <option value="Shipping">Đang giao hàng</option>
              <option value="Success">Hoàn thành</option>
              <option value="Cancel">Đã hủy</option>
            </select>
          </div>
        </div>

        <div className="flex items-center justify-end gap-2.5 border-t border-[#EAE8E3] bg-[#FAF9F6] px-6 py-4">
          <button
            type="button"
            onClick={handleClose}
            disabled={isUpdating}
            className="cursor-pointer rounded-full border border-[#EAE8E3] bg-white px-5 py-2 text-xs font-bold text-neutral-700 hover:border-[#141414] disabled:opacity-50"
          >
            Hủy
          </button>
          <button
            type="button"
            onClick={handleUpdateStatus}
            disabled={isUpdating}
            className="cursor-pointer rounded-full bg-[#141414] px-6 py-2 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50"
          >
            {isUpdating ? "Đang cập nhật..." : "Cập nhật"}
          </button>
        </div>
      </div>
    </div>
  );
};

export { OrderDetailModal, OrderStatusUpdateModal };
