import { CheckCircle, Mail, MapPin, Phone, User, X, XCircle } from "lucide-react";

export interface CustomerModalCustomer {
  id: number;
  fullName: string;
  email: string;
  phone?: string;
  address?: string;
  status: boolean;
  tier?: "Vàng" | "Bạc" | "Thành viên";
}

export interface CustomerModalOrderSummary {
  id: number;
  orderCode: string;
  totalAmount: number;
  status: string;
  orderDate: string;
}

interface CustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  customer: CustomerModalCustomer | null;
  orders: CustomerModalOrderSummary[];
}

function formatStatusLabel(status: string): { label: string; badgeClass: string } {
  const normalized = (status || "").toLowerCase();
  if (normalized === "success" || normalized === "completed") {
    return {
      label: "Hoàn thành",
      badgeClass: "border border-emerald-200 bg-emerald-50 text-emerald-700",
    };
  }
  if (normalized === "shipping") {
    return {
      label: "Đang giao",
      badgeClass: "border border-sky-200 bg-sky-50 text-sky-700",
    };
  }
  if (normalized === "pending") {
    return {
      label: "Chờ xử lý",
      badgeClass: "border border-amber-200 bg-amber-50 text-amber-700",
    };
  }
  return {
    label: "Đã hủy",
    badgeClass: "border border-red-200 bg-red-50 text-red-700",
  };
}

const CustomerModal = ({ isOpen, onClose, customer, orders }: CustomerModalProps) => {
  if (!isOpen || !customer) return null;

  const totalSpent = orders
    .filter((o) => (o.status || "").toLowerCase() !== "cancel")
    .reduce((sum, o) => sum + Number(o.totalAmount || 0), 0);

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-[#EAE8E3] bg-[#FFFFFF] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-neutral-400">
              HỒ SƠ KHÁCH HÀNG • #KH{String(customer.id).padStart(3, "0")}
            </p>
            <h2 className="mt-0.5 text-lg font-extrabold tracking-tight text-[#141414]">
              {customer.fullName}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết khách hàng"
            className="cursor-pointer rounded-full p-2 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[75vh] space-y-6 overflow-y-auto p-6">
          {/* Top Profile Card */}
          <div className="flex flex-col gap-5 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-4">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-600">
                <User className="h-7 w-7" />
              </div>
              <div className="space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="text-base font-bold text-[#141414]">
                    {customer.fullName}
                  </h3>
                  {customer.tier && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-bold text-amber-700">
                      Hạng {customer.tier}
                    </span>
                  )}
                </div>
                <p className="text-xs text-neutral-500">
                  Tổng chi tiêu:{" "}
                  <strong className="font-bold text-[#141414]">
                    {totalSpent.toLocaleString("vi-VN")}đ
                  </strong>{" "}
                  • {orders.length} đơn hàng
                </p>
              </div>
            </div>

            <div>
              {customer.status ? (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-[11px] font-bold text-emerald-700">
                  <CheckCircle className="h-3.5 w-3.5" />
                  Hoạt động
                </span>
              ) : (
                <span className="inline-flex items-center gap-1.5 rounded-full border border-red-200 bg-red-50 px-3 py-1 text-[11px] font-bold text-red-700">
                  <XCircle className="h-3.5 w-3.5" />
                  Bị khóa
                </span>
              )}
            </div>
          </div>

          {/* Contact Info */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <div className="rounded-xl border border-[#EAE8E3] bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                <Phone className="h-3 w-3" /> Điện thoại
              </p>
              <p className="mt-1.5 text-xs font-semibold text-[#141414]">
                {customer.phone || "Chưa cung cấp"}
              </p>
            </div>
            <div className="rounded-xl border border-[#EAE8E3] bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                <Mail className="h-3 w-3" /> Email
              </p>
              <p className="mt-1.5 truncate text-xs font-semibold text-[#141414]">
                {customer.email}
              </p>
            </div>
            <div className="rounded-xl border border-[#EAE8E3] bg-white p-3.5">
              <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                <MapPin className="h-3 w-3" /> Địa chỉ
              </p>
              <p className="mt-1.5 line-clamp-2 text-xs font-semibold text-[#141414]">
                {customer.address || "Chưa cung cấp"}
              </p>
            </div>
          </div>

          {/* Full Order History */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-xs font-bold uppercase tracking-[0.14em] text-neutral-500">
                LỊCH SỬ GIAO DỊCH ({orders.length} ĐƠN)
              </h4>
            </div>

            {orders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#EAE8E3] bg-[#FAF9F6] py-8 text-center text-xs text-neutral-400">
                Khách hàng này chưa phát sinh đơn hàng nào.
              </div>
            ) : (
              <div className="max-h-60 divide-y divide-[#EAE8E3] overflow-y-auto rounded-xl border border-[#EAE8E3] bg-white">
                {orders.map((order) => {
                  const statusMeta = formatStatusLabel(order.status);
                  return (
                    <div
                      key={order.id}
                      className="flex items-center justify-between gap-3 px-4 py-3"
                    >
                      <div>
                        <p className="font-mono text-xs font-bold text-[#141414]">
                          #{order.orderCode}
                        </p>
                        <p className="mt-0.5 text-[11px] text-neutral-400">
                          {new Date(order.orderDate).toLocaleDateString("vi-VN")}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span className="text-xs font-extrabold text-[#141414]">
                          {Number(order.totalAmount || 0).toLocaleString("vi-VN")}đ
                        </span>
                        <span
                          className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold ${statusMeta.badgeClass}`}
                        >
                          {statusMeta.label}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex justify-end border-t border-[#EAE8E3] bg-[#FAF9F6] px-6 py-4">
          <button
            type="button"
            onClick={onClose}
            className="cursor-pointer rounded-full bg-[#141414] px-7 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-black"
          >
            Đóng
          </button>
        </div>
      </div>
    </div>
  );
};

export default CustomerModal;
