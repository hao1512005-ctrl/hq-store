import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  ArrowRight,
  Banknote,
  ChevronDown,
  CreditCard,
  Landmark,
  Lock,
  QrCode,
  RefreshCw,
  Truck,
  Users,
  Zap,
} from "lucide-react";
import { PromoSelectionModal } from "../components/PromoSelectionModal";
import {
  API_BASE,
  type CheckoutCartItem,
  type CheckoutResponse,
  type PromotionItem,
  type PromotionValidationResult,
  promotionsApi,
} from "../services/api";
import { checkoutController } from "../services/controller";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../utils/imageFallback";
import { calculateShippingFee } from "../utils/shipping";

const CITIES = [
  "Hà Nội",
  "TP. Hồ Chí Minh",
  "Đà Nẵng",
  "Hải Phòng",
  "Cần Thơ",
  "Bình Dương",
  "Đồng Nai",
  "Khánh Hòa",
];

const CheckoutPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as {
    items?: CheckoutCartItem[];
    promo?: PromotionValidationResult | null;
    total?: number;
  } | null;

  const selectedItems = useMemo(
    () => locationState?.items || [],
    [locationState?.items]
  );
  const promoFromCart = locationState?.promo || null;
  const totalFromCart = locationState?.total || 0;

  const checkoutData = useMemo<CheckoutResponse | null>(() => {
    if (!selectedItems.length) return null;
    return {
      id: 0,
      orderCode: "",
      cartId: 0,
      items: selectedItems,
      user: {
        fullName: "",
        email: "",
        phone: "",
        address: "",
      },
    };
  }, [selectedItems]);

  const [form, setForm] = useState({
    fullName: "",
    email: "",
    phone: "",
    address: "",
  });
  const [city, setCity] = useState<string>("Hà Nội");
  const [promoCode, setPromoCode] = useState(promoFromCart?.code || "");
  const [promoMessage, setPromoMessage] = useState(
    promoFromCart ? `Mã ${promoFromCart.code} đã được áp dụng.` : ""
  );
  const [promoResult, setPromoResult] =
    useState<PromotionValidationResult | null>(promoFromCart);
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [paymentMethod, setPaymentMethod] = useState<"bank" | "vnpay" | "cod">(
    "bank"
  );
  const [isSubmitting, setIsSubmitting] = useState(false);

  const userId = Number(sessionStorage.getItem("userId"));

  useEffect(() => {
    if (!userId) {
      navigate("/auth");
      return;
    }
    if (!selectedItems || selectedItems.length === 0) {
      navigate("/cart");
      return;
    }

    let cancelled = false;
    promotionsApi
      .getAll()
      .then((data) => {
        if (!cancelled) {
          setPromotions(data);
        }
      })
      .catch((err) => {
        console.error("Lỗi lấy danh sách mã giảm giá:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, selectedItems, userId]);

  const totalPrice = totalFromCart;

  const discountAmount = useMemo(() => {
    if (!promoResult) return 0;
    if (promoResult.discountType === "Percentage") {
      return Math.round((totalPrice * promoResult.discountValue) / 100);
    }
    return Math.min(promoResult.discountValue, totalPrice);
  }, [promoResult, totalPrice]);

  const shippingCost = calculateShippingFee(totalPrice);
  const taxAmount = 0;
  const totalAfterDiscount =
    Math.max(0, totalPrice - discountAmount) + shippingCost + taxAmount;

  const totalItemsCount = useMemo(
    () =>
      selectedItems.reduce((sum, item) => sum + Number(item.quantity || 0), 0),
    [selectedItems]
  );

  const handleChange = (field: string, value: string) => {
    setForm((prev) => ({ ...prev, [field]: value }));
  };

  const handleApplyPromo = async () => {
    if (!promoCode.trim()) {
      setPromoMessage("Vui lòng nhập mã giảm giá.");
      return;
    }

    try {
      const result = await promotionsApi.validateCode(promoCode.trim());
      setPromoResult(result);
      setPromoMessage(`Áp dụng mã ${result.code} thành công!`);
      sessionStorage.setItem("selectedPromo", JSON.stringify(result));
    } catch (err) {
      setPromoResult(null);
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { message?: string } | undefined)?.message
        : undefined;
      setPromoMessage(message || "Mã giảm giá không hợp lệ hoặc đã hết hạn.");
      sessionStorage.removeItem("selectedPromo");
    }
  };

  const handleSelectPromo = async (promo: PromotionItem) => {
    setPromoCode(promo.code);
    setShowPromoModal(false);
    try {
      const result = await promotionsApi.validateCode(promo.code);
      setPromoResult(result);
      setPromoMessage(`Áp dụng mã ${result.code} thành công!`);
      sessionStorage.setItem("selectedPromo", JSON.stringify(result));
    } catch (err) {
      setPromoResult(null);
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { message?: string } | undefined)?.message
        : undefined;
      setPromoMessage(message || "Mã giảm giá không hợp lệ hoặc đã hết hạn.");
      sessionStorage.removeItem("selectedPromo");
    }
  };

  const clearPromo = () => {
    setPromoCode("");
    setPromoResult(null);
    setPromoMessage("");
    sessionStorage.removeItem("selectedPromo");
  };

  const handlePlaceOrder = async () => {
    if (isSubmitting) return;

    if (!checkoutData || checkoutData.items.length === 0) {
      toast.warning("Không có sản phẩm nào để thanh toán.");
      return;
    }

    const validation = checkoutController.validateCheckout(form);
    if (!validation.success) {
      toast.warning(validation.message);
      return;
    }

    const trimmedAddress = form.address.trim();
    const formattedAddress =
      city && !trimmedAddress.toLowerCase().includes(city.toLowerCase())
        ? `${trimmedAddress}, ${city}`
        : trimmedAddress;

    setIsSubmitting(true);
    try {
      const mappedPaymentMethod =
        paymentMethod === "bank"
          ? "QR"
          : paymentMethod === "vnpay"
            ? "VNPay"
            : "COD";

      const orderPayload = {
        userId,
        fullName: form.fullName,
        email: form.email,
        phone: form.phone,
        address: formattedAddress,
        totalAmount: totalAfterDiscount,
        promoCode: promoResult?.code || null,
        paymentMethod: mappedPaymentMethod,
        items: checkoutData.items.map((item) => ({
          variantId: item.variantId,
          quantity: item.quantity,
          priceAtPurchase: item.price,
        })),
      };

      const response = await axios.post(
        `${API_BASE}/orders/create`,
        orderPayload
      );
      const savedOrder = response.data;
      const authoritativeTotal = savedOrder.totalAmount ?? totalAfterDiscount;
      sessionStorage.removeItem("selectedPromo");
      window.dispatchEvent(new Event("cartUpdated"));

      if (paymentMethod === "vnpay") {
        const paymentRes = await axios.post(
          `${API_BASE}/payment/create-payment`,
          {
            orderId: savedOrder.id || savedOrder.Id || savedOrder.orderId,
            amount: authoritativeTotal,
          }
        );
        window.location.href = paymentRes.data.url;
      } else if (paymentMethod === "bank") {
        navigate("/payment", {
          state: {
            checkoutData: {
              ...checkoutData,
              orderCode: savedOrder.orderCode,
              id: savedOrder.id,
            },
            totalAmount: authoritativeTotal,
            form: {
              ...form,
              address: formattedAddress,
            },
          },
        });
      } else {
        toast.success(
          `Đã tạo đơn hàng #${savedOrder.orderCode} thành công!`
        );
        navigate("/home");
      }
    } catch (error) {
      console.error("Lỗi tạo đơn hàng:", error);
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.error(message || "Không thể tạo đơn hàng. Vui lòng thử lại sau!");
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!checkoutData) {
    return (
      <div className="min-h-screen bg-[#FAF9F6] px-4 py-16">
        <div className="mx-auto max-w-2xl rounded-2xl border border-neutral-200 bg-white p-10 text-center shadow-2xs">
          <p className="text-base text-neutral-700">
            Không tìm thấy thông tin đặt hàng. Vui lòng kiểm tra lại giỏ hàng.
          </p>
          <button
            type="button"
            onClick={() => navigate("/cart")}
            className="mt-6 rounded-full bg-neutral-950 px-7 py-3 text-xs font-bold uppercase tracking-[0.16em] text-white transition hover:bg-neutral-800"
          >
            Quay lại giỏ hàng
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-12 lg:px-10">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Customer Info & Payment Methods */}
          <div className="space-y-8 lg:col-span-7">
            {/* Header & 3-Step Indicator */}
            <header className="space-y-4">
              <h1 className="text-3xl font-extrabold uppercase tracking-tight text-neutral-950 sm:text-4xl">
                THANH TOÁN
              </h1>

              <div className="flex items-center gap-3 text-xs">
                <div className="flex items-center gap-2 font-semibold text-neutral-950">
                  <span>01. Thông tin</span>
                  <span className="h-2 w-2 rounded-full bg-neutral-950" />
                </div>
                <span className="h-px flex-1 bg-neutral-300" />
                <div className="text-neutral-500">02. Thanh toán</div>
                <span className="h-px flex-1 bg-neutral-300" />
                <div className="text-neutral-400">03. Xác nhận</div>
              </div>
            </header>

            {/* Step 01: Shipping Information */}
            <section className="space-y-5">
              <div className="flex items-center gap-2.5 text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                <Users className="h-4 w-4 text-neutral-700" />
                <h2>01 / THÔNG TIN GIAO HÀNG</h2>
              </div>

              <div className="grid grid-cols-1 gap-x-8 gap-y-6 sm:grid-cols-2">
                <label className="block">
                  <span className="text-xs font-semibold text-neutral-800">
                    Họ và tên <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="text"
                    value={form.fullName}
                    onChange={(event) =>
                      handleChange("fullName", event.target.value)
                    }
                    placeholder="Nguyễn Văn A"
                    className="mt-1.5 w-full border-b border-neutral-300 bg-transparent pb-2 text-sm text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-950"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-neutral-800">
                    Email <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="email"
                    value={form.email}
                    onChange={(event) =>
                      handleChange("email", event.target.value)
                    }
                    placeholder="nguyenvana@gmail.com"
                    className="mt-1.5 w-full border-b border-neutral-300 bg-transparent pb-2 text-sm text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-950"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-neutral-800">
                    Số điện thoại <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="tel"
                    value={form.phone}
                    onChange={(event) =>
                      handleChange("phone", event.target.value)
                    }
                    placeholder="0901 234 567"
                    className="mt-1.5 w-full border-b border-neutral-300 bg-transparent pb-2 text-sm text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-950"
                  />
                </label>

                <label className="block">
                  <span className="text-xs font-semibold text-neutral-800">
                    Tỉnh / Thành phố <span className="text-red-500">*</span>
                  </span>
                  <div className="relative mt-1.5">
                    <select
                      value={city}
                      onChange={(event) => setCity(event.target.value)}
                      className="w-full appearance-none border-b border-neutral-300 bg-transparent pb-2 pr-6 text-sm text-neutral-950 outline-none transition focus:border-neutral-950"
                    >
                      {CITIES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-0 top-1 h-4 w-4 text-neutral-500" />
                  </div>
                </label>

                <label className="block sm:col-span-2">
                  <span className="text-xs font-semibold text-neutral-800">
                    Địa chỉ giao hàng <span className="text-red-500">*</span>
                  </span>
                  <input
                    type="text"
                    value={form.address}
                    onChange={(event) =>
                      handleChange("address", event.target.value)
                    }
                    placeholder="Số 120 Phố Huế, Hai Bà Trưng"
                    className="mt-1.5 w-full border-b border-neutral-300 bg-transparent pb-2 text-sm text-neutral-950 outline-none transition placeholder:text-neutral-400 focus:border-neutral-950"
                  />
                </label>
              </div>
            </section>

            {/* Step 02: Payment Method */}
            <section className="space-y-4 pt-2">
              <div className="flex items-center gap-2.5 text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                <CreditCard className="h-4 w-4 text-neutral-700" />
                <h2>02 / PHƯƠNG THỨC THANH TOÁN</h2>
              </div>

              <div className="space-y-3">
                {/* QR Bank Transfer */}
                <label
                  className={`flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-white p-4 transition ${
                    paymentMethod === "bank"
                      ? "border-2 border-neutral-950 shadow-xs"
                      : "border border-neutral-200 hover:border-neutral-400"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="bank"
                      checked={paymentMethod === "bank"}
                      onChange={() => setPaymentMethod("bank")}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        paymentMethod === "bank"
                          ? "border-neutral-950"
                          : "border-neutral-300"
                      }`}
                    >
                      {paymentMethod === "bank" && (
                        <span className="h-2 w-2 rounded-full bg-neutral-950" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-neutral-950">
                        Chuyển khoản ngân hàng (Mã QR)
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        Quét mã QR trực tiếp qua ứng dụng ngân hàng
                      </p>
                    </div>
                  </div>

                  <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md border border-neutral-200 bg-[#FAF9F6] text-neutral-700">
                      <QrCode className="h-3.5 w-3.5" />
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-md border border-neutral-200 bg-[#FAF9F6] text-neutral-700">
                      <Landmark className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </label>

                {/* VNPay */}
                <label
                  className={`flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-white p-4 transition ${
                    paymentMethod === "vnpay"
                      ? "border-2 border-neutral-950 shadow-xs"
                      : "border border-neutral-200 hover:border-neutral-400"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="vnpay"
                      checked={paymentMethod === "vnpay"}
                      onChange={() => setPaymentMethod("vnpay")}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        paymentMethod === "vnpay"
                          ? "border-neutral-950"
                          : "border-neutral-300"
                      }`}
                    >
                      {paymentMethod === "vnpay" && (
                        <span className="h-2 w-2 rounded-full bg-neutral-950" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-neutral-950">
                        Thanh toán VNPay
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        Hỗ trợ ATM, Visa, Mastercard, JCB...
                      </p>
                    </div>
                  </div>

                  <span className="hidden shrink-0 rounded-md border border-neutral-200 bg-[#FAF9F6] px-2.5 py-1 text-[10px] font-black tracking-wider text-blue-700 sm:inline-flex">
                    VNPAY
                  </span>
                </label>

                {/* COD */}
                <label
                  className={`flex cursor-pointer items-center justify-between gap-4 rounded-xl bg-white p-4 transition ${
                    paymentMethod === "cod"
                      ? "border-2 border-neutral-950 shadow-xs"
                      : "border border-neutral-200 hover:border-neutral-400"
                  }`}
                >
                  <div className="flex items-center gap-3.5">
                    <input
                      type="radio"
                      name="paymentMethod"
                      value="cod"
                      checked={paymentMethod === "cod"}
                      onChange={() => setPaymentMethod("cod")}
                      className="sr-only"
                    />
                    <span
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                        paymentMethod === "cod"
                          ? "border-neutral-950"
                          : "border-neutral-300"
                      }`}
                    >
                      {paymentMethod === "cod" && (
                        <span className="h-2 w-2 rounded-full bg-neutral-950" />
                      )}
                    </span>
                    <div>
                      <p className="text-sm font-bold text-neutral-950">
                        Thanh toán khi nhận hàng (COD)
                      </p>
                      <p className="mt-0.5 text-xs text-neutral-500">
                        Thanh toán trực tiếp khi nhận hàng
                      </p>
                    </div>
                  </div>

                  <div className="hidden shrink-0 items-center gap-1.5 sm:flex">
                    <span className="flex h-7 w-7 items-center justify-center rounded-md border border-neutral-200 bg-[#FAF9F6] text-neutral-700">
                      <Banknote className="h-3.5 w-3.5" />
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-md border border-neutral-200 bg-[#FAF9F6] text-neutral-700">
                      <Truck className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </label>
              </div>
            </section>
          </div>

          {/* Right Column: Order Summary */}
          <aside className="lg:col-span-5">
            <div className="sticky top-6 space-y-5 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-xs">
              <div className="flex items-baseline justify-between gap-2">
                <h2 className="text-base font-extrabold uppercase tracking-tight text-neutral-950">
                  TÓM TẮT ĐƠN HÀNG
                </h2>
                <span className="text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  {String(totalItemsCount).padStart(2, "0")} SẢN PHẨM
                </span>
              </div>

              {/* Order Line Items */}
              <div className="max-h-64 space-y-2.5 overflow-y-auto pr-1">
                {checkoutData.items.map((item: CheckoutCartItem) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-3 rounded-xl border border-neutral-200/80 bg-[#FAF9F6]/60 p-2.5"
                  >
                    <div className="flex min-w-0 items-center gap-3">
                      <img
                        src={getSafeProductImage(item.image)}
                        referrerPolicy="no-referrer"
                        onError={handleProductImageError}
                        alt={item.productName}
                        className="h-14 w-12 shrink-0 rounded-lg bg-white object-cover"
                      />
                      <div className="min-w-0">
                        <p className="line-clamp-2 text-xs font-bold text-neutral-950">
                          {item.productName}
                        </p>
                        <p className="mt-0.5 text-[11px] text-neutral-500">
                          Size: {item.size} • SL: {item.quantity}
                        </p>
                      </div>
                    </div>

                    <p className="shrink-0 text-xs font-bold text-neutral-950">
                      {item.total.toLocaleString("vi-VN")}đ
                    </p>
                  </div>
                ))}
              </div>

              {/* Promo Code Box */}
              <div className="space-y-2.5 border-y border-neutral-100 py-4">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-semibold text-neutral-800">
                    Mã giảm giá
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowPromoModal(true)}
                    className="inline-flex items-center gap-1 font-medium text-neutral-600 transition hover:text-black"
                  >
                    <span>Chọn mã</span>
                    <ChevronDown className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-center rounded-xl border border-neutral-200 bg-white p-1 focus-within:border-neutral-950">
                  <input
                    type="text"
                    value={promoCode}
                    onChange={(event) => setPromoCode(event.target.value)}
                    placeholder="Nhập mã"
                    className="w-full bg-transparent px-3 py-1.5 text-xs font-medium text-neutral-900 outline-none placeholder:text-neutral-400"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="shrink-0 rounded-lg bg-neutral-950 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800"
                  >
                    ÁP DỤNG
                  </button>
                </div>

                {promoResult && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                    <span className="font-medium">
                      ✓ Đã áp dụng: <strong>{promoResult.code}</strong>
                      {discountAmount > 0
                        ? ` (-${discountAmount.toLocaleString("vi-VN")}đ)`
                        : ""}
                    </span>
                    <button
                      type="button"
                      onClick={clearPromo}
                      className="font-medium text-neutral-600 underline underline-offset-2 hover:text-black"
                    >
                      Xóa
                    </button>
                  </div>
                )}

                {promoMessage && !promoResult && (
                  <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                    {promoMessage}
                  </p>
                )}
              </div>

              {/* Price Totals */}
              <div className="space-y-2 text-xs text-neutral-600">
                <div className="flex items-center justify-between">
                  <span>Tạm tính</span>
                  <span className="font-semibold text-neutral-950">
                    {totalPrice.toLocaleString("vi-VN")}đ
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span>Phí vận chuyển</span>
                  <span
                    className={`font-semibold ${
                      shippingCost === 0 ? "text-emerald-700" : "text-neutral-950"
                    }`}
                  >
                    {shippingCost === 0
                      ? "Miễn phí"
                      : `${shippingCost.toLocaleString("vi-VN")}đ`}
                  </span>
                </div>
                <p className="text-[11px] text-neutral-400">
                  Miễn phí đơn từ 500.000đ • Dưới 500.000đ đồng giá 30.000đ toàn quốc
                </p>
                {discountAmount > 0 && promoResult && (
                  <div className="flex items-center justify-between text-emerald-700">
                    <span>Giảm giá (Mã {promoResult.code})</span>
                    <span className="font-semibold">
                      -{discountAmount.toLocaleString("vi-VN")}đ
                    </span>
                  </div>
                )}
              </div>

              <div className="flex items-baseline justify-between border-t border-neutral-200 pt-4">
                <span className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                  TỔNG CỘNG
                </span>
                <span className="text-2xl font-extrabold tracking-tight text-neutral-950">
                  {totalAfterDiscount.toLocaleString("vi-VN")}đ
                </span>
              </div>

              {/* Action Buttons */}
              <div className="space-y-3 pt-1">
                <button
                  type="button"
                  onClick={handlePlaceOrder}
                  disabled={isSubmitting}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3.5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-60"
                >
                  <span>
                    {isSubmitting ? "ĐANG XỬ LÝ..." : "HOÀN TẤT THANH TOÁN"}
                  </span>
                  {!isSubmitting && <ArrowRight className="h-3.5 w-3.5" />}
                </button>

                <button
                  type="button"
                  onClick={() => navigate("/cart")}
                  className="block w-full py-1.5 text-center text-xs font-semibold text-neutral-700 transition hover:text-black"
                >
                  Quay lại giỏ hàng
                </button>
              </div>

              {/* Footer Trust Strip */}
              <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1.5 border-t border-neutral-100 pt-3 text-[11px] text-neutral-400">
                <span className="inline-flex items-center gap-1">
                  <Lock className="h-3 w-3" />
                  Bảo mật 256-bit
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <RefreshCw className="h-3 w-3" />
                  Đổi trả 7 ngày
                </span>
                <span>•</span>
                <span className="inline-flex items-center gap-1">
                  <Zap className="h-3 w-3" />
                  Giao hàng hỏa tốc
                </span>
              </div>
            </div>
          </aside>
        </div>
      </div>

      <PromoSelectionModal
        isOpen={showPromoModal}
        onClose={() => setShowPromoModal(false)}
        promotions={promotions}
        onSelectPromo={handleSelectPromo}
      />
    </div>
  );
};

export default CheckoutPage;
