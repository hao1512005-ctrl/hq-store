import { useNavigate, Link } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Calendar,
  Clock,
  Info,
  Layers,
  Mail,
  MapPin,
  PackageCheck,
  Phone,
  ShieldCheck,
} from "lucide-react";

const RETURN_CONDITIONS = [
  {
    title: "Hàng không đúng chủng loại, mẫu mã",
    desc: "Sản phẩm giao không đúng mẫu mã, màu sắc, chủng loại trong đơn hàng đã đặt hoặc mô tả trên website.",
    icon: PackageCheck,
  },
  {
    title: "Không đủ số lượng, không đúng bộ",
    desc: "Sản phẩm bị thiếu số lượng, thiếu phụ kiện hoặc quà tặng kèm theo hóa đơn đặt hàng.",
    icon: Layers,
  },
  {
    title: "Tình trạng bên ngoài bị ảnh hưởng",
    desc: "Sản phẩm bị lỗi do vận chuyển (rách bao bì, bong tróc, trầy xước, bể vỡ...).",
    icon: AlertTriangle,
  },
];

const TIME_AND_LOCATION_RULES = [
  {
    metric: "48h",
    title: "Thời gian thông báo đổi trả",
    desc: "Trong vòng 48h kể từ khi nhận hàng đối với trường hợp sản phẩm thiếu phụ kiện, quà tặng hoặc bể vỡ.",
    icon: Clock,
  },
  {
    metric: "14 ngày",
    title: "Thời gian gửi chuyển trả sản phẩm",
    desc: "Trong vòng 14 ngày kể từ ngày nhận hàng từ đơn vị vận chuyển.",
    icon: Calendar,
  },
  {
    metric: "Địa điểm",
    title: "Địa điểm nhận đổi trả sản phẩm",
    desc: "Khách hàng có thể mang hàng trực tiếp đến bất kỳ văn phòng/cửa hàng H&Q Store trên toàn quốc hoặc gửi chuyển phát qua bưu điện.",
    icon: MapPin,
  },
];

const RETURN_STEPS = [
  {
    step: "1. Kiểm tra sản phẩm",
    desc: "Đảm bảo nguyên tem mác, hóa đơn",
  },
  {
    step: "2. Liên hệ H&Q Store",
    desc: "Qua hotline hoặc mang trực tiếp tới cửa hàng",
  },
  {
    step: "3. Đổi mới hoặc Hoàn tiền",
    desc: "Xử lý nhanh chóng trong vòng 24h",
  },
];

const RefundPolicy = () => {
  const navigate = useNavigate();

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 md:py-10 lg:px-10">
        {/* Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-4 flex items-center gap-1.5 text-xs text-neutral-500"
        >
          <Link to="/" className="transition hover:text-neutral-950">
            Trang chủ
          </Link>
          <span>/</span>
          <Link to="/contact" className="transition hover:text-neutral-950">
            Hỗ trợ
          </Link>
          <span>/</span>
          <span className="font-medium text-neutral-900">
            Chính sách đổi trả &amp; bảo hành
          </span>
        </nav>

        {/* Header */}
        <header className="mb-8 space-y-2">
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-3xl font-semibold uppercase tracking-tight text-neutral-950 sm:text-4xl">
              CHÍNH SÁCH ĐỔI TRẢ &amp; BẢO HÀNH
            </h1>
            <ShieldCheck className="h-6 w-6 shrink-0 text-neutral-800" />
          </div>
          <p className="max-w-2xl text-sm text-neutral-600">
            Chính sách hỗ trợ khách hàng đổi trả hàng hóa, hoàn tiền và bảo hành
            sản phẩm tại hệ thống H&amp;Q Store.
          </p>
        </header>

        {/* 2-Column Content */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Main Left Column */}
          <div className="space-y-6 lg:col-span-8">
            {/* 01 / Điều kiện đổi trả */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                01 / ĐIỀU KIỆN ĐỔI TRẢ
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                Quý Khách hàng cần kiểm tra tình trạng hàng hóa và có thể đổi
                hàng / trả lại hàng ngay tại thời điểm giao nhận trong những
                trường hợp sau:
              </p>

              <div className="mt-4 space-y-3">
                {RETURN_CONDITIONS.map((item) => {
                  const Icon = item.icon;
                  return (
                    <div
                      key={item.title}
                      className="flex items-start gap-3.5 rounded-xl border border-neutral-200/80 bg-[#FAF9F6]/40 p-4"
                    >
                      <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-neutral-200 bg-white text-neutral-800">
                        <Icon className="h-4 w-4" />
                      </span>
                      <div>
                        <h3 className="text-xs font-bold text-neutral-950 sm:text-sm">
                          {item.title}
                        </h3>
                        <p className="mt-0.5 text-xs leading-relaxed text-neutral-600">
                          {item.desc}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-4 text-xs leading-relaxed text-amber-900">
                <Info className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" />
                <p>
                  <strong>Lưu ý:</strong> Quý Khách hàng có trách nhiệm cung cấp
                  hình ảnh, video hoặc giấy tờ liên quan chứng minh sự thiếu sót
                  trên để hoàn tất việc đổi trả nhanh chóng.
                </p>
              </div>
            </section>

            {/* 02 / Quy định thời gian & địa điểm */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                02 / QUY ĐỊNH THỜI GIAN &amp; ĐỊA ĐIỂM
              </h2>

              <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-3">
                {TIME_AND_LOCATION_RULES.map((rule) => {
                  const Icon = rule.icon;
                  return (
                    <div
                      key={rule.title}
                      className="rounded-xl border border-neutral-200/80 bg-[#FAF9F6]/60 p-4"
                    >
                      <div className="flex items-center gap-2 text-neutral-950">
                        <Icon className="h-4 w-4 text-neutral-700" />
                        <span className="text-base font-extrabold">
                          {rule.metric}
                        </span>
                      </div>
                      <h3 className="mt-2 text-xs font-bold text-neutral-950">
                        {rule.title}
                      </h3>
                      <p className="mt-1 text-[11px] leading-relaxed text-neutral-600">
                        {rule.desc}
                      </p>
                    </div>
                  );
                })}
              </div>
            </section>
          </div>

          {/* Right Sticky Sidebar */}
          <aside className="space-y-5 lg:sticky lg:top-6 lg:col-span-4">
            {/* 3-Step Return Process */}
            <div className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                QUY TRÌNH ĐỔI TRẢ 3 BƯỚC
              </h2>

              <div className="mt-4 space-y-4">
                {RETURN_STEPS.map((item) => (
                  <div key={item.step} className="space-y-0.5">
                    <p className="text-xs font-bold text-neutral-950">
                      {item.step}
                    </p>
                    <p className="text-[11px] text-neutral-500">{item.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Customer Care Box */}
            <div className="rounded-2xl border border-neutral-200/90 bg-[#F4F3EE] p-6 shadow-2xs">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                TRUNG TÂM CHĂM SÓC KHÁCH HÀNG
              </h2>

              <div className="mt-4 space-y-3 text-xs">
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-800">
                    <Phone className="h-3.5 w-3.5" />
                  </span>
                  <div>
                    <p className="font-bold text-neutral-950">
                      Hotline CSKH: 1900 6088
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      08:30 – 21:30 hàng ngày
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-white text-neutral-800">
                    <Mail className="h-3.5 w-3.5" />
                  </span>
                  <p className="font-bold text-neutral-950">
                    Email: cskh@hqstore.vn
                  </p>
                </div>
              </div>

              <p className="mt-4 text-[11px] leading-relaxed text-neutral-500">
                Mọi ý kiến đóng góp, khiếu nại về chất lượng sản phẩm sẽ được
                tiếp nhận và xử lý tận tâm bởi đội ngũ H&amp;Q.
              </p>

              <button
                type="button"
                onClick={() => navigate("/contact")}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
              >
                <span>LIÊN HỆ HỖ TRỢ</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default RefundPolicy;
