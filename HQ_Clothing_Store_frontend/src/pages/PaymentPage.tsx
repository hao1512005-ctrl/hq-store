import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  Check,
  Clock,
  Copy,
  Lock,
  Mail,
  MapPin,
  Phone,
  ShoppingBag,
  User,
} from "lucide-react";
import type { CheckoutCartItem, CheckoutResponse } from "../services/api";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../utils/imageFallback";
import { calculateShippingFee } from "../utils/shipping";

type CheckoutItemWithColor = CheckoutCartItem & {
  color?: string;
};

type CopiedField = "account" | "amount" | "content" | null;

const BANK_ID = "BIDV";
const BANK_ACCOUNT = "8830382993";
const ACCOUNT_NAME = "NGUYEN THI HAO";

const PaymentPage = () => {
  const location = useLocation();
  const navigate = useNavigate();
  const [timeLeft, setTimeLeft] = useState(600);
  const [copiedField, setCopiedField] = useState<CopiedField>(null);

  const { checkoutData, totalAmount, form } =
    (location.state as {
      checkoutData: CheckoutResponse;
      totalAmount: number;
      form: {
        fullName: string;
        email: string;
        phone: string;
        address: string;
      };
    } | null) || {};

  useEffect(() => {
    if (!checkoutData) {
      navigate("/checkout");
      return;
    }

    const timer = setInterval(() => {
      setTimeLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);

    return () => {
      clearInterval(timer);
    };
  }, [checkoutData, navigate]);

  useEffect(() => {
    if (timeLeft === 0) {
      toast.warning("Thời gian thanh toán đã hết. Vui lòng thử lại!");
      navigate("/cart");
    }
  }, [timeLeft, navigate]);

  if (!checkoutData) return null;

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m < 10 ? "0" + m : m}:${s < 10 ? "0" + s : s}`;
  };

  const bookingId = checkoutData.orderCode || checkoutData.id?.toString();
  const transferContent = `${bookingId} ${form?.phone || ""}`.trim();

  const qrUrl = `https://img.vietqr.io/image/${BANK_ID}-${BANK_ACCOUNT}-compact2.png?amount=${totalAmount}&addInfo=${encodeURIComponent(
    transferContent
  )}&accountName=${encodeURIComponent(ACCOUNT_NAME)}`;

  const handleCopy = (field: Exclude<CopiedField, null>, value: string) => {
    navigator.clipboard?.writeText(value);
    setCopiedField(field);
    window.setTimeout(() => setCopiedField(null), 2000);
  };

  const handleFinish = () => {
    window.dispatchEvent(new Event("cartUpdated"));
    toast.success(
      "Cảm ơn bạn! Đơn hàng sẽ được xử lý sau khi chúng tôi xác nhận thanh toán."
    );
    navigate("/home");
  };

  const itemsSubtotal = (checkoutData.items || []).reduce(
    (sum, item) => sum + Number(item.total ?? item.price * item.quantity),
    0
  );
  const shippingFee = calculateShippingFee(itemsSubtotal);
  const discountDiff = Math.max(
    0,
    (itemsSubtotal > 0 ? itemsSubtotal + shippingFee : 0) - Number(totalAmount)
  );

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      {/* Top SSL Bar */}
      <div className="border-b border-neutral-200/70 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => navigate("/checkout")}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-700 transition hover:text-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Trở về</span>
          </button>

          <span className="inline-flex items-center gap-1.5 text-[11px] font-medium text-neutral-500">
            <Lock className="h-3.5 w-3.5 text-neutral-600" />
            <span>Thanh toán bảo mật SSL</span>
          </span>
        </div>
      </div>

      {/* Center Heading, Steps & Countdown */}
      <div className="mx-auto max-w-6xl px-4 pb-8 pt-8 text-center sm:px-6">
        <h1 className="text-3xl font-extrabold uppercase tracking-tight text-neutral-950 sm:text-4xl">
          THANH TOÁN
        </h1>

        <div className="mx-auto mt-4 flex max-w-md items-center justify-between gap-2 text-xs">
          <span className="inline-flex items-center gap-1.5 font-medium text-neutral-500">
            <Check className="h-3.5 w-3.5 text-neutral-900" />
            <span>01. Thông tin</span>
          </span>
          <span className="h-px flex-1 bg-neutral-300" />
          <span className="inline-flex items-center gap-1.5 font-bold text-neutral-950">
            <span className="h-2.5 w-2.5 rounded-full bg-neutral-950" />
            <span>02. Thanh toán</span>
          </span>
          <span className="h-px flex-1 bg-neutral-300" />
          <span className="text-neutral-400">03. Xác nhận</span>
        </div>

        <div className="mt-5 flex flex-col items-center gap-2">
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-100/80 px-4 py-1.5 text-xs font-semibold text-amber-900">
            <Clock className="h-3.5 w-3.5" />
            <span className="font-mono font-bold">{formatTime(timeLeft)}</span>
            <span className="font-normal">để hoàn tất thanh toán</span>
          </div>
          <p className="text-[11px] text-neutral-500">
            Đơn hàng sẽ tự động hủy nếu không thanh toán trong thời gian quy
            định.
          </p>
        </div>
      </div>

      {/* Main 2-Column Content */}
      <div className="mx-auto grid max-w-6xl grid-cols-1 items-start gap-7 px-4 sm:px-6 lg:grid-cols-12">
        {/* Left Column: Order Summary & Shipping Details */}
        <div className="space-y-6 lg:col-span-6">
          <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
            <h2 className="border-b border-neutral-100 pb-3.5 text-sm font-extrabold uppercase tracking-wide text-neutral-950">
              THÔNG TIN ĐƠN HÀNG
            </h2>

            <div className="mt-4 flex items-center justify-between text-xs">
              <span className="text-neutral-500">Mã đơn hàng</span>
              <span className="font-mono font-bold text-neutral-950">
                {bookingId}
              </span>
            </div>

            <div className="mt-4 divide-y divide-neutral-100 border-y border-neutral-100">
              {checkoutData.items.map((item: CheckoutItemWithColor) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3.5 py-3.5"
                >
                  <div className="flex min-w-0 items-center gap-3.5">
                    <img
                      src={getSafeProductImage(item.image)}
                      referrerPolicy="no-referrer"
                      onError={handleProductImageError}
                      alt={item.productName}
                      className="h-16 w-14 shrink-0 rounded-lg border border-neutral-100 bg-[#F3F2EE] object-cover"
                    />
                    <div className="min-w-0">
                      <h3 className="truncate text-xs font-bold text-neutral-950 sm:text-sm">
                        {item.productName}
                      </h3>
                      <p className="mt-1 text-[11px] text-neutral-500">
                        {item.size ? `Size: ${item.size}` : null}
                        {item.size && item.color ? " • " : ""}
                        {item.color ? `Màu: ${item.color}` : null}
                        {item.size || item.color ? " • " : ""}
                        SL: {item.quantity}
                      </p>
                    </div>
                  </div>
                  <p className="shrink-0 text-xs font-bold text-neutral-950 sm:text-sm">
                    {Number(item.total).toLocaleString("vi-VN")}đ
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-4 space-y-2 text-xs text-neutral-600">
              <div className="flex items-center justify-between">
                <span>Tạm tính</span>
                <span className="font-semibold text-neutral-950">
                  {(itemsSubtotal > 0 ? itemsSubtotal : totalAmount).toLocaleString(
                    "vi-VN"
                  )}
                  đ
                </span>
              </div>
              {discountDiff > 0 && (
                <div className="flex items-center justify-between text-emerald-700">
                  <span>Giảm giá</span>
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

            <div className="mt-4 flex items-baseline justify-between border-t border-neutral-200 pt-4">
              <span className="text-sm font-bold text-neutral-950">
                Tổng thanh toán
              </span>
              <span className="text-xl font-extrabold tracking-tight text-neutral-950">
                {Number(totalAmount).toLocaleString("vi-VN")}đ
              </span>
            </div>
          </section>

          <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
            <h2 className="border-b border-neutral-100 pb-3.5 text-sm font-extrabold uppercase tracking-wide text-neutral-950">
              THÔNG TIN NHẬN HÀNG
            </h2>

            <div className="mt-4 space-y-3.5 text-xs">
              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 text-neutral-500">
                  <User className="h-3.5 w-3.5" />
                  <span>Người nhận</span>
                </span>
                <span className="text-right font-semibold text-neutral-950">
                  {form?.fullName}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 text-neutral-500">
                  <Phone className="h-3.5 w-3.5" />
                  <span>Số điện thoại</span>
                </span>
                <span className="text-right font-semibold text-neutral-950">
                  {form?.phone}
                </span>
              </div>

              <div className="flex items-center justify-between gap-4">
                <span className="inline-flex items-center gap-2 text-neutral-500">
                  <Mail className="h-3.5 w-3.5" />
                  <span>Email</span>
                </span>
                <span className="text-right font-semibold text-neutral-950">
                  {form?.email}
                </span>
              </div>

              <div className="flex items-start justify-between gap-4">
                <span className="inline-flex shrink-0 items-center gap-2 text-neutral-500">
                  <MapPin className="h-3.5 w-3.5" />
                  <span>Địa chỉ</span>
                </span>
                <span className="text-right font-semibold leading-relaxed text-neutral-950">
                  {form?.address}
                </span>
              </div>
            </div>
          </section>
        </div>

        {/* Right Column: VietQR & Bank Transfer Details */}
        <div className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs lg:col-span-6">
          <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
            QUÉT MÃ QR ĐỂ THANH TOÁN
          </h2>

          <div className="my-6 flex justify-center">
            <div className="inline-block rounded-2xl border border-neutral-200 bg-white p-3 shadow-xs">
              <img
                src={qrUrl}
                alt="QR Code Thanh Toán BIDV"
                className="h-64 w-64 object-contain sm:h-72 sm:w-72"
              />
            </div>
          </div>

          <div className="space-y-3 rounded-xl border border-neutral-200/80 bg-[#FAF9F6] p-5 text-xs">
            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500">Ngân hàng</span>
              <span className="font-bold text-neutral-950">
                {BANK_ID} (TMCP Đầu tư &amp; Phát triển VN)
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500">Số tài khoản</span>
              <div className="flex items-center gap-2">
                <span className="font-mono text-sm font-bold text-neutral-950">
                  {BANK_ACCOUNT}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy("account", BANK_ACCOUNT)}
                  aria-label="Sao chép số tài khoản"
                  title="Sao chép số tài khoản"
                  className="rounded p-1 text-neutral-500 transition hover:bg-neutral-200/70 hover:text-black"
                >
                  {copiedField === "account" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500">Chủ tài khoản</span>
              <span className="font-bold uppercase text-neutral-950">
                {ACCOUNT_NAME}
              </span>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-neutral-500">Số tiền</span>
              <div className="flex items-center gap-2">
                <span className="font-bold text-neutral-950">
                  {Number(totalAmount).toLocaleString("vi-VN")} VNĐ
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy("amount", String(totalAmount))}
                  aria-label="Sao chép số tiền"
                  title="Sao chép số tiền"
                  className="rounded p-1 text-neutral-500 transition hover:bg-neutral-200/70 hover:text-black"
                >
                  {copiedField === "amount" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 border-t border-neutral-200 pt-3">
              <span className="whitespace-nowrap text-neutral-500">
                Nội dung CK
              </span>
              <div className="flex items-center gap-2 text-right">
                <span className="font-mono font-bold text-neutral-950">
                  {transferContent}
                </span>
                <button
                  type="button"
                  onClick={() => handleCopy("content", transferContent)}
                  aria-label="Sao chép nội dung chuyển khoản"
                  title="Sao chép nội dung chuyển khoản"
                  className="rounded p-1 text-neutral-500 transition hover:bg-neutral-200/70 hover:text-black"
                >
                  {copiedField === "content" ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>
            </div>
          </div>

          <button
            type="button"
            onClick={handleFinish}
            className="mt-6 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-neutral-950 py-3.5 text-xs font-bold uppercase tracking-[0.16em] text-white transition hover:bg-neutral-800"
          >
            <ShoppingBag className="h-4 w-4" />
            <span>TÔI ĐÃ THANH TOÁN</span>
          </button>

          <p className="mt-3 text-center text-[11px] text-neutral-500">
            Hệ thống sẽ tự động xác nhận sau 1–3 phút
          </p>
        </div>
      </div>
    </div>
  );
};

export default PaymentPage;
