import { useState } from "react";
import { Link } from "react-router-dom";
import { Check, Lock, Mail, MapPin, Phone, ShieldCheck } from "lucide-react";

const TOC_ITEMS = [
  { id: "section-1", label: "1. Giới thiệu & Phạm vi áp dụng" },
  { id: "section-2", label: "2. Khi nào thu thập dữ liệu cá nhân?" },
  { id: "section-3", label: "3. Mục đích thu thập & sử dụng" },
  { id: "section-4", label: "4. Phương thức bảo vệ dữ liệu" },
  { id: "section-5", label: "5. Quyền và nghĩa vụ người dùng" },
  { id: "section-6", label: "6. Liên hệ với H&Q Store" },
] as const;

const COLLECTION_CASES = [
  "Khi bạn đăng ký tài khoản và sử dụng dịch vụ tại H&Q Store.",
  "Khi bạn đặt hàng, thanh toán trực tuyến hoặc gửi biểu mẫu giao dịch.",
  "Khi bạn tương tác với bộ phận Chăm sóc khách hàng (hotline, email, chat).",
  "Khi bạn tham gia các chương trình ưu đãi, khảo sát hoặc sự kiện của H&Q Store.",
  "Khi bạn liên kết tài khoản mua sắm hoặc cung cấp thông tin liên hệ qua các nền tảng đối tác.",
];

const USAGE_PURPOSES = [
  "Xử lý, xác nhận đơn hàng, giao nhận và hỗ trợ đổi trả/bảo hành sản phẩm.",
  "Xác thực tài khoản người dùng và ngăn chặn hành vi truy cập trái phép hoặc gian lận giao dịch.",
  "Cập nhật thông báo trạng thái đơn hàng, hóa đơn điện tử và ưu đãi thành viên khi bạn đồng ý.",
  "Cải thiện trải nghiệm mua sắm, tối ưu hóa chất lượng sản phẩm và dịch vụ chăm sóc khách hàng.",
];

const PrivacyPolicy = () => {
  const [activeSection, setActiveSection] = useState<string>("section-1");

  const handleTocClick = (id: string) => {
    setActiveSection(id);
    const el = document.getElementById(id);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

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
          <span className="font-medium text-neutral-900">Chính sách bảo mật</span>
        </nav>

        {/* Header */}
        <header className="mb-8 space-y-2.5">
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-3xl font-semibold uppercase tracking-tight text-neutral-950 sm:text-4xl">
              CHÍNH SÁCH BẢO MẬT
            </h1>
            <Lock className="h-6 w-6 shrink-0 text-neutral-800" />
          </div>

          <p className="text-xs text-neutral-500">
            Cập nhật ngày 26/06/2023 • Hiệu lực từ ngày 03/07/2023 • Thời gian
            đọc: 6 phút
          </p>

          <p className="max-w-3xl text-sm text-neutral-700">
            Tại H&amp;Q Store, chúng tôi cam kết bảo vệ tuyệt đối dữ liệu cá
            nhân và quyền riêng tư của bạn theo đúng quy định pháp luật Việt
            Nam.
          </p>
        </header>

        {/* 2-Column TOC + Policy Sections */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Sticky Sidebar */}
          <aside className="space-y-5 lg:sticky lg:top-6 lg:col-span-4">
            <div className="rounded-2xl border border-neutral-200/90 bg-white p-5 shadow-2xs">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                MỤC LỤC CHÍNH SÁCH
              </h2>

              <nav className="mt-4 space-y-1.5 text-xs">
                {TOC_ITEMS.map((item) => {
                  const isActive = activeSection === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleTocClick(item.id)}
                      className={`flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left transition ${
                        isActive
                          ? "bg-[#FAF9F6] font-bold text-neutral-950"
                          : "font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                      }`}
                    >
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          isActive
                            ? "bg-neutral-950"
                            : "border border-neutral-300 bg-white"
                        }`}
                      />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>

            <div className="rounded-2xl border border-neutral-200/90 bg-[#F4F3EE] p-5 shadow-2xs">
              <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide text-neutral-950">
                <Lock className="h-3.5 w-3.5" />
                <span>CẦN HỖ TRỢ VỀ QUYỀN RIÊNG TƯ?</span>
              </div>

              <div className="mt-3 space-y-1.5 text-xs text-neutral-800">
                <p>
                  Email:{" "}
                  <strong className="font-bold">cskh@hqstore.vn</strong>
                </p>
                <p>
                  Hotline: <strong className="font-bold">1900 6088</strong>
                </p>
              </div>

              <p className="mt-3 text-[11px] leading-relaxed text-neutral-500">
                Chúng tôi phản hồi yêu cầu về dữ liệu trong vòng 24 - 48h.
              </p>
            </div>
          </aside>

          {/* Right Main Policy Content */}
          <div className="space-y-5 lg:col-span-8">
            {/* Section 1 */}
            <section
              id="section-1"
              className="scroll-mt-6 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                1. GIỚI THIỆU &amp; PHẠM VI ÁP DỤNG
              </h2>
              <div className="mt-3 space-y-3 text-xs leading-relaxed text-neutral-700 sm:text-sm">
                <p>
                  1.1 Chào mừng bạn đến với H&amp;Q Store! Chúng tôi nghiêm túc
                  thực hiện trách nhiệm bảo vệ bí mật thông tin theo quy định
                  pháp luật Việt Nam (&ldquo;Luật riêng tư&rdquo;) và cam kết
                  tôn trọng quyền riêng tư của tất cả người dùng đối với website
                  và dịch vụ của chúng tôi.
                </p>
                <p>
                  1.2 &ldquo;Dữ Liệu Cá Nhân&rdquo; là dữ liệu có thể xác định
                  danh tính trực tiếp hoặc gián tiếp, bao gồm họ tên, số điện
                  thoại, email, địa chỉ giao hàng và lịch sử giao dịch mua sắm
                  tại H&amp;Q Store.
                </p>
                <p>
                  1.3 Phạm vi áp dụng: Chính sách này áp dụng cho mọi người dùng
                  đăng ký tài khoản, mua sắm hoặc tương tác với các nền tảng
                  của H&amp;Q Store trừ khi có tuyên bố rõ ràng khác.
                </p>
              </div>
            </section>

            {/* Section 2 */}
            <section
              id="section-2"
              className="scroll-mt-6 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                2. KHI NÀO H&amp;Q STORE SẼ THU THẬP DỮ LIỆU CÁ NHÂN?
              </h2>
              <p className="mt-2 text-xs text-neutral-500">
                Chúng tôi thu thập dữ liệu cá nhân của bạn trong các trường hợp
                sau:
              </p>

              <ul className="mt-4 space-y-2.5">
                {COLLECTION_CASES.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-neutral-700 sm:text-sm"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-neutral-800" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Section 3 */}
            <section
              id="section-3"
              className="scroll-mt-6 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                3. MỤC ĐÍCH THU THẬP &amp; SỬ DỤNG
              </h2>
              <ul className="mt-4 space-y-2.5">
                {USAGE_PURPOSES.map((item) => (
                  <li
                    key={item}
                    className="flex items-start gap-2.5 text-xs leading-relaxed text-neutral-700 sm:text-sm"
                  >
                    <Check className="mt-0.5 h-4 w-4 shrink-0 text-neutral-800" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </section>

            {/* Section 4 */}
            <section
              id="section-4"
              className="scroll-mt-6 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                4. PHƯƠNG THỨC BẢO VỆ DỮ LIỆU
              </h2>
              <div className="mt-3 flex items-start gap-3 rounded-xl border border-neutral-200/80 bg-[#FAF9F6]/70 p-4 text-xs leading-relaxed text-neutral-700 sm:text-sm">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-neutral-900" />
                <p>
                  Toàn bộ dữ liệu truyền tải giữa trình duyệt và máy chủ H&amp;Q
                  Store đều được mã hóa SSL/HTTPS. Mật khẩu người dùng được băm
                  an toàn và thông tin thanh toán qua cổng VNPay / ngân hàng
                  được xử lý trực tiếp bởi đối tác đạt chuẩn bảo mật.
                </p>
              </div>
            </section>

            {/* Section 5 */}
            <section
              id="section-5"
              className="scroll-mt-6 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                5. QUYỀN VÀ NGHĨA VỤ NGƯỜI DÙNG
              </h2>
              <div className="mt-3 space-y-2.5 text-xs leading-relaxed text-neutral-700 sm:text-sm">
                <p>
                  Bạn có quyền truy cập, chỉnh sửa thông tin cá nhân, cập nhật
                  địa chỉ giao hàng hoặc yêu cầu ngừng nhận thông báo tiếp thị
                  bất cứ lúc nào tại trang{" "}
                  <Link
                    to="/profile"
                    className="font-semibold text-neutral-950 underline underline-offset-2"
                  >
                    Tài khoản của tôi
                  </Link>
                  .
                </p>
                <p>
                  Người dùng có trách nhiệm bảo mật thông tin đăng nhập, mật
                  khẩu tài khoản và thông báo ngay cho H&amp;Q Store nếu phát
                  hiện truy cập trái phép.
                </p>
              </div>
            </section>

            {/* Section 6 */}
            <section
              id="section-6"
              className="scroll-mt-6 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                6. LIÊN HỆ VỚI CHÚNG TÔI
              </h2>
              <p className="mt-1.5 text-xs text-neutral-500">
                Mọi thắc mắc, yêu cầu chỉnh sửa hoặc khiếu nại về dữ liệu cá
                nhân, vui lòng liên hệ:
              </p>

              <div className="mt-4 rounded-xl border border-neutral-200/80 bg-[#FAF9F6] p-4 text-xs text-neutral-700">
                <p className="font-bold text-neutral-950">
                  H&amp;Q STORE ATELIER — Công ty TNHH H&amp;Q Việt Nam
                </p>
                <div className="mt-2.5 space-y-1.5">
                  <p className="flex items-center gap-2">
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                    <span>
                      Địa chỉ: 120 Phố Huế, Phường Ngô Thì Nhậm, Quận Hai Bà
                      Trưng, Hà Nội
                    </span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Mail className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                    <span>Email: cskh@hqstore.vn</span>
                  </p>
                  <p className="flex items-center gap-2">
                    <Phone className="h-3.5 w-3.5 shrink-0 text-neutral-500" />
                    <span>Hotline: 1900 6088</span>
                  </p>
                </div>
              </div>
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

export default PrivacyPolicy;
