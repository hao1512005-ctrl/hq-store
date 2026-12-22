import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Clock,
  Info,
  Mail,
  MapPin,
  Package,
  Phone,
  Truck,
} from "lucide-react";

const CARRIERS = ["Giao Hàng Tiết Kiệm", "Viettel Post", "J&T Express"];

const ShippingPolicy = () => {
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
            Chính sách giao hàng tận nơi
          </span>
        </nav>

        {/* Header */}
        <header className="mb-8 space-y-2">
          <div className="flex items-center gap-2.5">
            <h1 className="font-serif text-3xl font-semibold uppercase tracking-tight text-neutral-950 sm:text-4xl">
              CHÍNH SÁCH GIAO HÀNG TẬN NƠI
            </h1>
            <Truck className="h-6 w-6 shrink-0 text-neutral-800" />
          </div>
          <p className="max-w-2xl text-sm text-neutral-600">
            Thông tin chi tiết về phạm vi giao hàng, thời gian vận chuyển, chi
            phí và quy định kiểm hàng tại H&amp;Q Store.
          </p>
        </header>

        {/* 2-Column Content */}
        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Content */}
          <div className="space-y-6 lg:col-span-8">
            {/* 01 / Phạm vi giao hàng */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                01 / PHẠM VI GIAO HÀNG
              </h2>

              <div className="mt-3 flex items-center gap-2 text-xs font-bold text-neutral-900 sm:text-sm">
                <MapPin className="h-4 w-4 shrink-0 text-neutral-700" />
                <span>
                  Hỗ trợ giao hàng tận nơi trên toàn quốc (63 tỉnh thành).
                </span>
              </div>

              <p className="mt-2 text-xs leading-relaxed text-neutral-600">
                Chúng tôi hợp tác chặt chẽ với các đơn vị vận chuyển uy tín hàng
                đầu nhằm đảm bảo sản phẩm được đóng gói chuẩn mực, an toàn và
                giao tận tay khách hàng nhanh chóng nhất.
              </p>

              <div className="mt-4 flex flex-wrap gap-2.5">
                {CARRIERS.map((carrier) => (
                  <span
                    key={carrier}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-neutral-200 bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-neutral-800"
                  >
                    <Truck className="h-3.5 w-3.5 text-neutral-500" />
                    <span>{carrier}</span>
                  </span>
                ))}
              </div>
            </section>

            {/* 02 / Thời gian giao hàng dự kiến */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                02 / THỜI GIAN GIAO HÀNG DỰ KIẾN
              </h2>

              <div className="mt-4 space-y-3">
                <div className="flex flex-col justify-between gap-2 rounded-xl border border-neutral-200/80 bg-[#FAF9F6]/40 px-4 py-3.5 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-neutral-900 sm:text-sm">
                    <Truck className="h-4 w-4 text-neutral-600" />
                    <span>Khu vực nội thành Hà Nội</span>
                  </div>
                  <div className="sm:text-right">
                    <p className="text-xs font-bold text-neutral-950 sm:text-sm">
                      1 – 2 ngày làm việc
                    </p>
                    <p className="text-[11px] text-neutral-500">
                      nhanh chóng, giao tận nơi
                    </p>
                  </div>
                </div>

                <div className="flex flex-col justify-between gap-2 rounded-xl border border-neutral-200/80 bg-[#FAF9F6]/40 px-4 py-3.5 sm:flex-row sm:items-center">
                  <div className="flex items-center gap-2.5 text-xs font-semibold text-neutral-900 sm:text-sm">
                    <Package className="h-4 w-4 text-neutral-600" />
                    <span>Khu vực các tỉnh / thành phố khác</span>
                  </div>
                  <p className="text-xs font-bold text-neutral-950 sm:text-sm">
                    3 – 5 ngày làm việc
                  </p>
                </div>

                <div className="flex items-center gap-2.5 rounded-xl border border-neutral-200/80 bg-[#F7F6F2] px-4 py-3 text-xs text-neutral-600">
                  <Clock className="h-4 w-4 shrink-0 text-neutral-500" />
                  <p>
                    <strong>Lưu ý:</strong> Thời gian giao hàng không tính ngày
                    Chủ nhật và các ngày lễ, Tết theo quy định của Nhà nước.
                  </p>
                </div>
              </div>
            </section>

            {/* 03 / Phí vận chuyển */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                03 / PHÍ VẬN CHUYỂN
              </h2>

              <div className="mt-4 overflow-hidden rounded-xl border border-neutral-200">
                <table className="w-full text-left text-xs sm:text-sm">
                  <thead className="border-b border-neutral-200 bg-[#FAF9F6] text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                    <tr>
                      <th className="px-4 py-3">Giá trị đơn hàng</th>
                      <th className="px-4 py-3">Phí vận chuyển</th>
                      <th className="px-4 py-3">Ghi chú</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 bg-white">
                    <tr>
                      <td className="px-4 py-3.5 font-medium text-neutral-800">
                        Dưới 500.000đ
                      </td>
                      <td className="px-4 py-3.5 font-semibold text-neutral-950">
                        30.000đ
                      </td>
                      <td className="px-4 py-3.5 text-neutral-600">
                        Áp dụng toàn quốc
                      </td>
                    </tr>
                    <tr className="bg-emerald-50/70">
                      <td className="px-4 py-3.5 font-bold text-emerald-800">
                        Từ 500.000đ trở lên
                      </td>
                      <td className="px-4 py-3.5 font-extrabold uppercase text-emerald-700">
                        MIỄN PHÍ VẬN CHUYỂN
                      </td>
                      <td className="px-4 py-3.5 font-mono text-xs text-emerald-700">
                        [ Ưu đãi đặc biệt ]
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </section>

            {/* 04 / Kiểm tra hàng hóa (Đồng kiểm) */}
            <section className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                04 / KIỂM TRA HÀNG HÓA (ĐỒNG KIỂM)
              </h2>

              <div className="mt-4 space-y-3 text-xs leading-relaxed text-neutral-700">
                <div className="flex items-start gap-2.5">
                  <Package className="mt-0.5 h-4 w-4 shrink-0 text-neutral-600" />
                  <p>
                    Khi nhận hàng, Quý khách vui lòng kiểm tra kỹ bao bì niêm
                    phong và sản phẩm.
                  </p>
                </div>
                <div className="flex items-start gap-2.5">
                  <Info className="mt-0.5 h-4 w-4 shrink-0 text-neutral-600" />
                  <p>
                    Nếu phát hiện dấu hiệu rách, hư hỏng hoặc thiếu hụt, vui
                    lòng chụp ảnh/quay video và liên hệ ngay Hotline của chúng
                    tôi để được hỗ trợ xử lý kịp thời.
                  </p>
                </div>
              </div>
            </section>
          </div>

          {/* Right Sticky Sidebar */}
          <aside className="space-y-5 lg:sticky lg:top-6 lg:col-span-4">
            {/* Free Shipping Highlight */}
            <div className="rounded-2xl border border-neutral-200/90 bg-[#F4F3EE] p-6 shadow-2xs">
              <p className="text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-600">
                ƯU ĐÃI GIAO HÀNG
              </p>
              <div className="mt-3 text-neutral-900">
                <Truck className="h-6 w-6" />
              </div>
              <h2 className="mt-2.5 text-sm font-extrabold uppercase tracking-tight text-neutral-950">
                FREESHIP CHO ĐƠN TỪ 500.000đ
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-600">
                Tự động áp dụng khi thanh toán. Giao hàng toàn quốc tận nhà.
              </p>
            </div>

            {/* Shipping Support Center */}
            <div className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                TRUNG TÂM HỖ TRỢ VẬN CHUYỂN
              </h2>

              <div className="mt-4 space-y-3 text-xs">
                <div className="flex items-start gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-[#FAF9F6] text-neutral-800">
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
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-neutral-200 bg-[#FAF9F6] text-neutral-800">
                    <Mail className="h-3.5 w-3.5" />
                  </span>
                  <p className="font-bold text-neutral-950">
                    Email: cskh@hqstore.vn
                  </p>
                </div>
              </div>

              <p className="mt-4 text-[11px] leading-relaxed text-neutral-500">
                H&amp;Q Store luôn nỗ lực để mang đến dịch vụ giao hàng tốt nhất
                cho bạn.
              </p>

              <button
                type="button"
                onClick={() => navigate("/orders-history")}
                className="mt-4 inline-flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
              >
                <span>TRA CỨU ĐƠN HÀNG</span>
                <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default ShippingPolicy;
