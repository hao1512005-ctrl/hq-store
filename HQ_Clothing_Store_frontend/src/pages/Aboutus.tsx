import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Calendar,
  CheckCircle2,
  Clock,
  ExternalLink,
  Leaf,
  MapPin,
  Navigation,
  Phone,
  Scissors,
  Users,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import {
  HQ_STORE_LOCATIONS,
  type StoreLocation,
  getAppleMapsDirectionsUrl,
  getGoogleMapsDirectionsUrl,
  getStoreDirectionsUrl,
  getStoreMapEmbedUrl,
  getStoreMapViewUrl,
} from "../utils/storeDirections";
import { handleProductImageError } from "../utils/imageFallback";

const PHILOSOPHY_PILLARS = [
  {
    code: "01 / TRIẾT LÝ THIẾT KẾ",
    description:
      "Ít hơn nhưng tốt hơn. Chú trọng cấu trúc phom dáng, tối giản và tính ứng dụng dài lâu.",
    icon: Scissors,
  },
  {
    code: "02 / SẢN PHẨM BỀN VỮNG",
    description:
      "100% chất liệu tự nhiên, linen, wool-like và cotton cao cấp qua kiểm định nghiêm ngặt.",
    icon: Leaf,
  },
  {
    code: "03 / TRẢI NGHIỆM ĐỘC QUYỀN",
    description:
      "Tư vấn phong cách cá nhân (Personal Styling), sửa đồ miễn phí & giao hàng nhanh 2H.",
    icon: Users,
  },
];

interface StoreAppointment {
  code: string;
  storeId: string;
  storeName: string;
  storeAddress: string;
  service: string;
  date: string;
  timeSlot: string;
  fullName: string;
  phone: string;
  note: string;
  createdAt: string;
}

const APPOINTMENTS_STORAGE_KEY = "hq_store_appointments";

const STYLING_SERVICES = [
  "Tư vấn phối đồ cá nhân (Personal Styling)",
  "Thử đồ & lấy số đo chuẩn (Tailoring)",
  "Chỉnh sửa phom dáng / cắt gấu miễn phí",
];

const TIME_SLOTS = [
  "09:30 - 11:00",
  "11:00 - 14:00",
  "14:00 - 17:30",
  "18:00 - 20:30",
];

function getTodayIsoDate(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function readPrefilledCustomer(): { fullName: string; phone: string } {
  const raw = sessionStorage.getItem("auth");
  if (!raw) return { fullName: "", phone: "" };
  try {
    const parsed = JSON.parse(raw) as {
      user?: { fullName?: string; full_name?: string; phone?: string; Phone?: string };
    };
    return {
      fullName: parsed.user?.fullName || parsed.user?.full_name || "",
      phone: parsed.user?.phone || parsed.user?.Phone || "",
    };
  } catch {
    return { fullName: "", phone: "" };
  }
}

function readSavedAppointments(): StoreAppointment[] {
  const raw = localStorage.getItem(APPOINTMENTS_STORAGE_KEY);
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? (parsed as StoreAppointment[]) : [];
  } catch {
    return [];
  }
}

const AboutUsPage = () => {
  const navigate = useNavigate();
  const [selectedMapStore, setSelectedMapStore] =
    useState<StoreLocation | null>(null);

  const [showBookingModal, setShowBookingModal] = useState(false);
  const [todayIso] = useState<string>(getTodayIsoDate);
  const [prefilledCustomer] = useState(readPrefilledCustomer);
  const [bookingStoreId, setBookingStoreId] = useState<string>(
    HQ_STORE_LOCATIONS[0].id
  );
  const [bookingService, setBookingService] = useState<string>(
    STYLING_SERVICES[0]
  );
  const [bookingDate, setBookingDate] = useState<string>(getTodayIsoDate);
  const [bookingSlot, setBookingSlot] = useState<string>(TIME_SLOTS[0]);
  const [bookingName, setBookingName] = useState<string>(
    prefilledCustomer.fullName
  );
  const [bookingPhone, setBookingPhone] = useState<string>(
    prefilledCustomer.phone
  );
  const [bookingNote, setBookingNote] = useState<string>("");
  const [bookingError, setBookingError] = useState<string>("");
  const [confirmedAppointment, setConfirmedAppointment] =
    useState<StoreAppointment | null>(null);
  const [savedAppointments, setSavedAppointments] = useState<
    StoreAppointment[]
  >(readSavedAppointments);

  const handleOpenBookingModal = () => {
    setBookingError("");
    setShowBookingModal(true);
  };

  const handleBookingSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedName = bookingName.trim();
    const trimmedPhone = bookingPhone.trim().replace(/\s+/g, "");

    if (trimmedName.length < 2) {
      setBookingError("Vui lòng nhập họ và tên hợp lệ.");
      return;
    }
    if (!/^(0|\+84)[0-9]{9}$/.test(trimmedPhone)) {
      setBookingError("Số điện thoại không hợp lệ (ví dụ: 0901234567).");
      return;
    }
    if (!bookingDate || bookingDate < todayIso) {
      setBookingError("Vui lòng chọn ngày hẹn từ hôm nay trở đi.");
      return;
    }

    const store =
      HQ_STORE_LOCATIONS.find((item) => item.id === bookingStoreId) ??
      HQ_STORE_LOCATIONS[0];

    const newAppointment: StoreAppointment = {
      code: `ST-${String(Date.now()).slice(-6)}`,
      storeId: store.id,
      storeName: store.name,
      storeAddress: store.address,
      service: bookingService,
      date: bookingDate,
      timeSlot: bookingSlot,
      fullName: trimmedName,
      phone: trimmedPhone,
      note: bookingNote.trim(),
      createdAt: new Date().toISOString(),
    };

    const nextList = [newAppointment, ...savedAppointments].slice(0, 10);
    localStorage.setItem(APPOINTMENTS_STORAGE_KEY, JSON.stringify(nextList));
    setSavedAppointments(nextList);
    setConfirmedAppointment(newAppointment);
    setBookingError("");
    toast.success(`Đã đặt lịch hẹn tại ${store.name}!`);
  };

  const scrollToPhilosophy = () => {
    const el = document.getElementById("brand-philosophy");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="bg-[#FAF9F6] text-neutral-900">
      {/* Editorial Brand Hero */}
      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14 lg:px-10">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Story Column */}
          <div className="space-y-6 lg:col-span-6">
            <div className="inline-flex items-center gap-2 text-[11px] font-semibold uppercase tracking-[0.2em] text-neutral-600">
              <span className="h-1.5 w-1.5 rounded-full bg-neutral-900" />
              <span>GIỚI THIỆU / TRIẾT LÝ THƯƠNG HIỆU</span>
            </div>

            <h1 className="font-serif text-4xl font-semibold uppercase leading-[1.08] tracking-tight text-neutral-950 sm:text-5xl">
              <span className="block">H&amp;Q STORE</span>
              <span className="block">BEYOND MINIMALISM.</span>
              <span className="block">TINH GIẢN • VƯỢT THỜI GIAN</span>
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-neutral-700 sm:text-lg">
              Cốt lõi của H&amp;Q là tư duy thiết kế tinh gọn, tập trung vào cấu
              trúc phom dáng, tính bền vững và trải nghiệm thực tế.
            </p>

            <p className="max-w-xl text-sm leading-relaxed text-neutral-600">
              Khởi đầu từ Hà Nội, chúng tôi kiến tạo một ngôn ngữ thời trang
              đương đại, loại bỏ những chi tiết rườm rà để tôn vinh chất liệu
              cao cấp và tay nghề thủ công bản địa. Mỗi sản phẩm là sự kết hợp
              giữa sự phóng khoáng và chuẩn mực may đo.
            </p>

            <div className="flex flex-wrap gap-x-5 gap-y-2 pt-1 font-mono text-[11px] uppercase tracking-[0.14em] text-neutral-600">
              <span>[ EST. 2020 ]</span>
              <span>[ 10+ CHI NHÁNH ]</span>
              <span>[ 100% PREMIUM FABRICS ]</span>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2">
              <button
                type="button"
                onClick={() => navigate("/products")}
                className="inline-flex items-center gap-2.5 rounded-full bg-neutral-950 px-6 py-3 text-xs font-semibold uppercase tracking-[0.14em] text-white transition hover:bg-neutral-800"
              >
                <span>XEM BỘ SƯU TẬP</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>

              <button
                type="button"
                onClick={scrollToPhilosophy}
                className="inline-flex items-center gap-2 px-2 py-2.5 text-sm font-medium text-neutral-800 transition hover:text-black"
              >
                <span>Khám phá câu chuyện</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Right Layered Showroom Visual */}
          <div className="lg:col-span-6">
            <div className="relative mx-auto max-w-xl pb-6 pr-4 sm:pr-10">
              <div className="w-[88%] overflow-hidden rounded-2xl bg-neutral-200 shadow-lg">
                <img
                  src="/design-1.jpg"
                  alt="H&Q Store Lookbook trong không gian showroom"
                  onError={handleProductImageError}
                  className="aspect-[4/4.2] w-full object-cover"
                />
              </div>

              {/* Top Floating Card */}
              <div className="absolute right-0 top-5 w-40 rounded-xl border border-black/5 bg-white p-2 shadow-xl sm:w-52">
                <div className="overflow-hidden rounded-lg bg-neutral-100">
                  <img
                    src="/design-2.jpg"
                    alt="Chi tiết chất liệu thủ công Atelier H&Q"
                    onError={handleProductImageError}
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
                <p className="mt-2 px-1 font-mono text-[10px] font-medium uppercase tracking-[0.12em] text-neutral-700">
                  ATELIER / HANDCRAFT
                </p>
              </div>

              {/* Bottom Floating Card */}
              <div className="absolute bottom-0 right-0 w-52 rounded-xl border border-black/5 bg-white p-2 shadow-xl sm:w-64">
                <div className="overflow-hidden rounded-lg bg-neutral-100">
                  <img
                    src="/design-4.jpg"
                    alt="H&Q Flagship 120 Phố Huế, Hà Nội"
                    onError={handleProductImageError}
                    className="aspect-[16/9] w-full object-cover"
                  />
                </div>
                <p className="mt-2 px-1 font-mono text-[10px] font-medium uppercase tracking-[0.1em] text-neutral-700">
                  H&amp;Q FLAGSHIP • 120 PHỐ HUẾ, HÀ NỘI
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three-Column Philosophy Strip */}
      <section
        id="brand-philosophy"
        className="border-y border-neutral-200 bg-white py-8 md:py-10"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
          <div className="grid grid-cols-1 divide-y divide-neutral-200 md:grid-cols-3 md:divide-x md:divide-y-0">
            {PHILOSOPHY_PILLARS.map((pillar, index) => {
              const Icon = pillar.icon;
              return (
                <div
                  key={pillar.code}
                  className={`flex items-start gap-4 py-5 md:py-1 ${
                    index === 0
                      ? "md:pr-8"
                      : index === 1
                        ? "md:px-8"
                        : "md:pl-8"
                  }`}
                >
                  <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-[#FAF9F6] text-neutral-800">
                    <Icon className="h-4 w-4" />
                  </div>
                  <div className="space-y-1.5">
                    <h2 className="text-xs font-bold uppercase tracking-[0.12em] text-neutral-900">
                      {pillar.code}
                    </h2>
                    <p className="text-xs leading-relaxed text-neutral-600">
                      {pillar.description}
                    </p>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Store System & Interactive Map / Directions */}
      <section
        id="store-system"
        className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-14 lg:px-10"
      >
        <div className="mb-8 flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div>
            <h2 className="text-2xl font-bold uppercase tracking-tight text-neutral-950 sm:text-3xl">
              HỆ THỐNG CỬA HÀNG
            </h2>
            <p className="mt-1.5 text-sm text-neutral-600">
              Ghé thăm không gian mua sắm trải nghiệm thực tế của H&amp;Q Store
              • Nhấn &ldquo;CHỈ ĐƯỜNG&rdquo; để mở Google Maps
            </p>
          </div>
          <button
            type="button"
            onClick={handleOpenBookingModal}
            className="self-start rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-medium text-neutral-800 transition hover:border-neutral-900 hover:text-black sm:self-auto"
          >
            Đặt lịch tư vấn tại Store →
          </button>
        </div>

        <div className="grid grid-cols-1 gap-5 md:grid-cols-3">
          {HQ_STORE_LOCATIONS.map((store) => (
            <article
              key={store.id}
              className="flex flex-col gap-3.5 rounded-2xl border border-neutral-200/90 bg-white p-3.5 shadow-sm transition hover:shadow-md sm:flex-row"
            >
              <div className="h-44 w-full shrink-0 overflow-hidden rounded-xl bg-neutral-100 sm:h-auto sm:w-28 md:w-32">
                <img
                  src={store.image}
                  alt={store.name}
                  onError={(event) => {
                    if (
                      event.currentTarget.dataset.storeFallback !== "applied"
                    ) {
                      event.currentTarget.dataset.storeFallback = "applied";
                      event.currentTarget.src = store.fallbackImage;
                      return;
                    }
                    handleProductImageError(event);
                  }}
                  className="h-full w-full object-cover"
                />
              </div>

              <div className="flex min-w-0 flex-1 flex-col justify-between gap-3">
                <div className="space-y-1.5">
                  <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-950">
                    {store.name}
                  </h3>
                  <p className="text-xs leading-relaxed text-neutral-600">
                    {store.category} — {store.address}
                  </p>
                  <p className="text-[11px] text-neutral-500">
                    Hotline: {store.hotline} • Giờ mở cửa: {store.hours}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <a
                    href={getStoreDirectionsUrl(store)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-3.5 py-2 text-[10px] font-semibold uppercase tracking-[0.08em] text-white transition hover:bg-neutral-800"
                    title="Tự động mở ứng dụng bản đồ trên điện thoại hoặc tab Google Maps mới trên máy tính"
                  >
                    <MapPin className="h-3 w-3" />
                    <span>CHỈ ĐƯỜNG (MAPS)</span>
                    <ArrowRight className="h-3 w-3" />
                  </a>

                  <button
                    type="button"
                    onClick={() => setSelectedMapStore(store)}
                    className="inline-flex items-center gap-1 rounded-full border border-neutral-300 bg-white px-3 py-2 text-[11px] font-medium text-neutral-800 transition hover:border-neutral-900 hover:text-black"
                  >
                    <span>Xem bản đồ</span>
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* Visual Map Preview Modal */}
      {selectedMapStore && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setSelectedMapStore(null)}
        >
          <div
            className="w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-6 py-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500">
                  {selectedMapStore.category} • H&amp;Q STORE
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-neutral-950">
                  {selectedMapStore.name}
                </h3>
                <p className="mt-1 flex items-center gap-1.5 text-xs text-neutral-600">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-800" />
                  <span>{selectedMapStore.address}</span>
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedMapStore(null)}
                aria-label="Đóng bản đồ"
                className="rounded-full p-2 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="relative h-72 w-full bg-neutral-100 sm:h-96">
              <iframe
                title={`Bản đồ ${selectedMapStore.name}`}
                src={getStoreMapEmbedUrl(selectedMapStore)}
                className="h-full w-full border-0"
                loading="lazy"
                referrerPolicy="no-referrer-when-downgrade"
                allowFullScreen
              />
            </div>

            <div className="flex flex-col justify-between gap-4 border-t border-neutral-200 bg-[#FAF9F6] px-6 py-4 sm:flex-row sm:items-center">
              <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-600">
                <span className="inline-flex items-center gap-1.5">
                  <Phone className="h-3.5 w-3.5" />
                  {selectedMapStore.hotline}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <Clock className="h-3.5 w-3.5" />
                  {selectedMapStore.hours}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                <a
                  href={getGoogleMapsDirectionsUrl(selectedMapStore)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-4 py-2 text-xs font-semibold text-white transition hover:bg-neutral-800"
                >
                  <Navigation className="h-3.5 w-3.5" />
                  <span>Chỉ đường Google Maps</span>
                </a>

                <a
                  href={getStoreMapViewUrl(selectedMapStore)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-medium text-neutral-800 transition hover:border-neutral-900"
                >
                  <span>Mở tab mới</span>
                  <ExternalLink className="h-3 w-3" />
                </a>

                <a
                  href={getAppleMapsDirectionsUrl(selectedMapStore)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 rounded-full border border-neutral-300 bg-white px-3.5 py-2 text-xs font-medium text-neutral-700 transition hover:border-neutral-900 sm:hidden"
                >
                  <span>Apple Maps</span>
                </a>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Store Styling Appointment Modal */}
      {showBookingModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShowBookingModal(false)}
        >
          <div
            className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4 border-b border-neutral-200 px-6 py-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500">
                  H&amp;Q PERSONAL STYLING
                </p>
                <h3 className="mt-0.5 text-lg font-bold text-neutral-950">
                  Đặt lịch tư vấn tại Store
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowBookingModal(false)}
                aria-label="Đóng biểu mẫu đặt lịch"
                className="rounded-full p-2 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {confirmedAppointment ? (
              <div className="space-y-5 p-6">
                <div className="flex items-start gap-3 rounded-xl border border-emerald-200 bg-emerald-50/70 p-4">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
                  <div className="space-y-1 text-xs">
                    <p className="text-sm font-bold text-neutral-950">
                      Đã giữ lịch hẹn thành công!
                    </p>
                    <p className="text-neutral-700">
                      Mã lịch hẹn:{" "}
                      <strong className="font-mono">
                        {confirmedAppointment.code}
                      </strong>
                    </p>
                  </div>
                </div>

                <div className="space-y-2.5 rounded-xl border border-neutral-200 bg-[#FAF9F6] p-4 text-xs">
                  <div className="flex justify-between gap-4">
                    <span className="text-neutral-500">Chi nhánh</span>
                    <span className="text-right font-bold text-neutral-950">
                      {confirmedAppointment.storeName}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-neutral-500">Địa chỉ</span>
                    <span className="text-right text-neutral-800">
                      {confirmedAppointment.storeAddress}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-neutral-500">Dịch vụ</span>
                    <span className="text-right font-medium text-neutral-900">
                      {confirmedAppointment.service}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-neutral-500">Thời gian</span>
                    <span className="text-right font-semibold text-neutral-950">
                      {confirmedAppointment.timeSlot} •{" "}
                      {new Date(
                        confirmedAppointment.date
                      ).toLocaleDateString("vi-VN")}
                    </span>
                  </div>
                  <div className="flex justify-between gap-4">
                    <span className="text-neutral-500">Khách hàng</span>
                    <span className="text-right font-semibold text-neutral-950">
                      {confirmedAppointment.fullName} —{" "}
                      {confirmedAppointment.phone}
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3">
                  <a
                    href={getStoreDirectionsUrl(
                      HQ_STORE_LOCATIONS.find(
                        (s) => s.id === confirmedAppointment.storeId
                      ) ?? HQ_STORE_LOCATIONS[0]
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Chỉ đường tới chi nhánh</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </a>

                  <button
                    type="button"
                    onClick={() => setConfirmedAppointment(null)}
                    className="rounded-full border border-neutral-300 px-4 py-2 text-xs font-semibold text-neutral-800 transition hover:border-neutral-950"
                  >
                    Đặt thêm lịch khác
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleBookingSubmit} className="space-y-4 p-6">
                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-800">
                    Chọn cửa hàng H&amp;Q Store
                  </label>
                  <select
                    value={bookingStoreId}
                    onChange={(event) => setBookingStoreId(event.target.value)}
                    className="w-full rounded-xl border border-neutral-300 bg-[#FAF9F6] px-3.5 py-2.5 text-xs font-medium text-neutral-950 outline-none focus:border-neutral-950 focus:bg-white"
                  >
                    {HQ_STORE_LOCATIONS.map((store) => (
                      <option key={store.id} value={store.id}>
                        {store.name} — {store.address}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-800">
                    Dịch vụ mong muốn
                  </label>
                  <select
                    value={bookingService}
                    onChange={(event) => setBookingService(event.target.value)}
                    className="w-full rounded-xl border border-neutral-300 bg-[#FAF9F6] px-3.5 py-2.5 text-xs font-medium text-neutral-950 outline-none focus:border-neutral-950 focus:bg-white"
                  >
                    {STYLING_SERVICES.map((service) => (
                      <option key={service} value={service}>
                        {service}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-neutral-800">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>Ngày hẹn</span>
                    </label>
                    <input
                      type="date"
                      min={todayIso}
                      value={bookingDate}
                      onChange={(event) => setBookingDate(event.target.value)}
                      required
                      className="w-full rounded-xl border border-neutral-300 bg-[#FAF9F6] px-3.5 py-2.5 text-xs font-medium text-neutral-950 outline-none focus:border-neutral-950 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-neutral-800">
                      <Clock className="h-3.5 w-3.5" />
                      <span>Khung giờ</span>
                    </label>
                    <select
                      value={bookingSlot}
                      onChange={(event) => setBookingSlot(event.target.value)}
                      className="w-full rounded-xl border border-neutral-300 bg-[#FAF9F6] px-3.5 py-2.5 text-xs font-medium text-neutral-950 outline-none focus:border-neutral-950 focus:bg-white"
                    >
                      {TIME_SLOTS.map((slot) => (
                        <option key={slot} value={slot}>
                          {slot}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-neutral-800">
                      Họ và tên <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={bookingName}
                      onChange={(event) => setBookingName(event.target.value)}
                      placeholder="Nguyễn Văn A"
                      required
                      className="w-full rounded-xl border border-neutral-300 bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-neutral-950 outline-none focus:border-neutral-950 focus:bg-white"
                    />
                  </div>

                  <div>
                    <label className="mb-1.5 block text-xs font-semibold text-neutral-800">
                      Số điện thoại <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="tel"
                      value={bookingPhone}
                      onChange={(event) => setBookingPhone(event.target.value)}
                      placeholder="0901234567"
                      required
                      className="w-full rounded-xl border border-neutral-300 bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-neutral-950 outline-none focus:border-neutral-950 focus:bg-white"
                    />
                  </div>
                </div>

                <div>
                  <label className="mb-1.5 block text-xs font-semibold text-neutral-800">
                    Ghi chú phong cách / kích cỡ (không bắt buộc)
                  </label>
                  <textarea
                    rows={2}
                    value={bookingNote}
                    onChange={(event) => setBookingNote(event.target.value)}
                    placeholder="Ví dụ: Cần tư vấn áo Blazer size M cho sự kiện cuối tuần..."
                    className="w-full rounded-xl border border-neutral-300 bg-[#FAF9F6] px-3.5 py-2 text-xs text-neutral-950 outline-none focus:border-neutral-950 focus:bg-white"
                  />
                </div>

                {bookingError && (
                  <p className="rounded-lg bg-red-50 px-3 py-2 text-xs font-medium text-red-600">
                    {bookingError}
                  </p>
                )}

                {savedAppointments.length > 0 && (
                  <p className="text-[11px] text-neutral-500">
                    Lịch hẹn gần nhất đã lưu:{" "}
                    <strong className="font-mono text-neutral-800">
                      {savedAppointments[0].code}
                    </strong>{" "}
                    ({savedAppointments[0].storeName} •{" "}
                    {savedAppointments[0].timeSlot})
                  </p>
                )}

                <div className="flex items-center justify-end gap-3 pt-2">
                  <button
                    type="button"
                    onClick={() => setShowBookingModal(false)}
                    className="rounded-full border border-neutral-300 px-5 py-2.5 text-xs font-medium text-neutral-700 hover:border-neutral-950"
                  >
                    Hủy
                  </button>
                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.1em] text-white transition hover:bg-neutral-800"
                  >
                    <span>Xác nhận đặt lịch</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default AboutUsPage;
