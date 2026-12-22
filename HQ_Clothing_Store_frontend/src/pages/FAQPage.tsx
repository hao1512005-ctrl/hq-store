import { useMemo, useState, type FormEvent, type ReactNode } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  CreditCard,
  MessageCircle,
  Minus,
  Phone,
  Plus,
  RotateCcw,
  Ruler,
  Search,
  Truck,
  UserCircle,
  X,
} from "lucide-react";

interface FaqItem {
  id: number;
  category: string;
  question: string;
  answer: string;
}

const FAQ_ITEMS: FaqItem[] = [
  // Giao hàng & Theo dõi đơn (delivery)
  {
    id: 1,
    category: "delivery",
    question: "H&Q có giao hàng toàn quốc không?",
    answer:
      "H&Q Store hỗ trợ giao hàng tận nơi trên toàn bộ 63 tỉnh thành toàn quốc. Chúng tôi hợp tác với các đơn vị vận chuyển uy tín (Giao Hàng Tiết Kiệm, Viettel Post, J&T Express) nhằm đảm bảo sản phẩm đến tay bạn an toàn và nhanh chóng nhất. Miễn phí giao hàng cho mọi đơn hàng từ 500.000đ trở lên (dưới 500.000đ phí cố định là 30.000đ).",
  },
  {
    id: 2,
    category: "delivery",
    question: "Làm thế nào để tôi theo dõi đơn hàng?",
    answer:
      "Sau khi đặt hàng, bạn có thể theo dõi trạng thái xử lý và vận chuyển trực tiếp tại mục 'Lịch sử đơn hàng' trong Tài khoản cá nhân, hoặc kiểm tra email xác nhận đơn hàng từ H&Q Store.",
  },
  {
    id: 3,
    category: "delivery",
    question: "Thời gian giao hàng dự kiến là bao lâu?",
    answer:
      "Khu vực nội thành Hà Nội nhận hàng từ 1 – 2 ngày làm việc. Các tỉnh/thành phố khác từ 3 – 5 ngày làm việc (không tính Chủ nhật và ngày lễ, Tết).",
  },
  {
    id: 4,
    category: "delivery",
    question: "Tôi có thể thay đổi địa chỉ giao hàng sau khi đặt không?",
    answer:
      "Bạn có thể liên hệ ngay Hotline CSKH 1900 6088 khi đơn hàng còn ở trạng thái 'Chờ xử lý' để nhân viên hỗ trợ cập nhật địa chỉ nhận hàng mới trước khi bàn giao đơn vị vận chuyển.",
  },

  // Đổi trả & Hoàn tiền (returns)
  {
    id: 5,
    category: "returns",
    question: "Tôi có thể đổi sản phẩm trong bao lâu?",
    answer:
      "Quý khách có thể thông báo đổi trả trong vòng 48 giờ nếu sản phẩm thiếu phụ kiện hoặc lỗi vận chuyển, và gửi chuyển trả sản phẩm trong vòng 14 ngày kể từ ngày nhận hàng. Sản phẩm cần còn nguyên tem mác và hóa đơn mua hàng.",
  },
  {
    id: 6,
    category: "returns",
    question: "Làm thế nào để yêu cầu hoàn tiền?",
    answer:
      "Vui lòng liên hệ Hotline 1900 6088 hoặc Email cskh@hqstore.vn kèm mã đơn hàng và hình ảnh/video kiểm hàng. Sau khi xác minh điều kiện hoàn trả, H&Q Store sẽ hỗ trợ đổi mới hoặc hoàn tiền nhanh chóng.",
  },
  {
    id: 7,
    category: "returns",
    question: "Tôi có phải trả phí khi đổi size không?",
    answer:
      "Nếu đổi size theo nhu cầu cá nhân, quý khách vui lòng thanh toán phí vận chuyển 2 chiều. Nếu sản phẩm lỗi từ nhà sản xuất hoặc giao nhầm mẫu/size, H&Q Store sẽ chịu toàn bộ chi phí vận chuyển.",
  },
  {
    id: 8,
    category: "returns",
    question: "Thời gian xử lý hoàn tiền mất bao lâu?",
    answer:
      "Sau khi nhận được sản phẩm hoàn trả và kiểm tra đạt yêu cầu, khoản tiền sẽ được hoàn về tài khoản ngân hàng của quý khách trong vòng 3 – 5 ngày làm việc.",
  },

  // Thanh toán & Khuyến mãi (payments)
  {
    id: 9,
    category: "payments",
    question: "H&Q hỗ trợ những phương thức thanh toán nào?",
    answer:
      "H&Q Store hỗ trợ 3 phương thức thanh toán: Chuyển khoản ngân hàng (Mã QR), Thanh toán trực tuyến qua cổng VNPay (hỗ trợ ATM nội địa, Visa, Mastercard, JCB), và Thanh toán tiền mặt khi nhận hàng (COD).",
  },
  {
    id: 10,
    category: "payments",
    question: "Làm thế nào để áp dụng mã giảm giá khi đặt hàng?",
    answer:
      "Tại trang Giỏ hàng hoặc Thanh toán, bạn có thể nhập trực tiếp mã ưu đãi vào ô 'Mã giảm giá' hoặc nhấn 'Chọn từ danh sách' để áp dụng voucher đang diễn ra.",
  },
  {
    id: 11,
    category: "payments",
    question: "Tôi có thể sử dụng nhiều mã giảm giá cùng lúc không?",
    answer:
      "Mỗi đơn hàng hiện áp dụng tối đa 01 mã giảm giá. Hệ thống sẽ tự động tính toán mức giảm ngay tại mục Tóm tắt đơn hàng trước khi bạn xác nhận thanh toán.",
  },
  {
    id: 12,
    category: "payments",
    question: "Tại sao mã giảm giá của tôi báo lỗi không áp dụng được?",
    answer:
      "Mã giảm giá có thể đã hết hạn sử dụng, hết lượt áp dụng hoặc nhập sai ký tự. Bạn vui lòng kiểm tra lại thời hạn và điều kiện của voucher trên trang Khuyến mãi.",
  },

  // Thông số sản phẩm (sizes)
  {
    id: 13,
    category: "sizes",
    question: "Làm sao để chọn đúng size trang phục phom rộng?",
    answer:
      "Các thiết kế đương đại và phom rộng (Oversized / Relaxed Fit) tại H&Q Store được cắt may tạo độ rũ thoải mái. Nếu muốn mặc chuẩn lookbook, hãy chọn đúng size thông thường; nếu muốn gọn gàng hơn, bạn có thể lùi 1 size.",
  },
  {
    id: 14,
    category: "sizes",
    question: "Làm sao để chọn đúng size áo khoác & blazer tại H&Q Store?",
    answer:
      "Với dòng AirSense Blazer & Wool-like Jacket, bạn nên dựa theo số đo vòng ngực và chiều cao/cân nặng. Nếu thường mặc layering cùng áo len hoặc sơ mi dày, hãy ưu tiên size có độ rộng vai thoải mái.",
  },
  {
    id: 15,
    category: "sizes",
    question: "Tôi có thể xem bảng số đo chi tiết (Size Chart) ở đâu?",
    answer:
      "Ngay trên từng trang Chi tiết sản phẩm, bạn chỉ cần bấm vào liên kết 'Hướng dẫn chọn size ↗' cạnh danh sách kích thước để xem bảng đối chiếu chiều cao, cân nặng và vòng ngực.",
  },
  {
    id: 16,
    category: "sizes",
    question: "H&Q Store có dịch vụ chỉnh sửa phom dáng hoặc cắt gấu không?",
    answer:
      "Khách hàng mua sắm trực tiếp hoặc mang sản phẩm kèm hóa đơn đến hệ thống cửa hàng H&Q Store tại Hà Nội sẽ được hỗ trợ chỉnh sửa phom dáng cơ bản và cắt gấu miễn phí.",
  },

  // Tài khoản & Bảo mật (personal)
  {
    id: 17,
    category: "personal",
    question: "Tôi quên mật khẩu tài khoản thì phải làm sao?",
    answer:
      "Quý khách vui lòng bấm vào liên kết 'Quên mật khẩu' tại trang Đăng nhập, sau đó nhập email đã đăng ký. Hệ thống H&Q Store sẽ gửi hướng dẫn đặt lại mật khẩu qua email trong vài phút.",
  },
  {
    id: 18,
    category: "personal",
    question: "Thông tin của tôi có được bảo mật không?",
    answer:
      "Tuyệt đối bảo mật. H&Q Store áp dụng kết nối mã hóa SSL/HTTPS, bảo vệ mật khẩu và xử lý giao dịch thanh toán qua cổng đối tác đạt chuẩn an toàn, không chia sẻ thông tin cá nhân cho bên thứ ba.",
  },
  {
    id: 19,
    category: "personal",
    question: "Tôi có thể xóa tài khoản vĩnh viễn không?",
    answer:
      "Có. Bạn vui lòng gửi yêu cầu từ email đã đăng ký tới cskh@hqstore.vn hoặc gọi Hotline 1900 6088, bộ phận hỗ trợ sẽ xác minh và xử lý yêu cầu xóa dữ liệu trong vòng 24 – 48 giờ.",
  },
  {
    id: 20,
    category: "personal",
    question: "Làm thế nào để thay đổi số điện thoại và địa chỉ giao hàng?",
    answer:
      "Sau khi đăng nhập, bạn vào mục 'Tài khoản của tôi' → chọn 'Chỉnh sửa' hoặc 'Sổ địa chỉ giao hàng' để cập nhật họ tên, số điện thoại và địa chỉ mặc định.",
  },
];

const CATEGORIES: { id: string; name: string; icon: ReactNode }[] = [
  {
    id: "delivery",
    name: "Giao hàng & Theo dõi đơn",
    icon: <Truck className="h-4 w-4" />,
  },
  {
    id: "returns",
    name: "Đổi trả & Hoàn tiền",
    icon: <RotateCcw className="h-4 w-4" />,
  },
  {
    id: "payments",
    name: "Thanh toán & Khuyến mãi",
    icon: <CreditCard className="h-4 w-4" />,
  },
  {
    id: "sizes",
    name: "Thông số sản phẩm",
    icon: <Ruler className="h-4 w-4" />,
  },
  {
    id: "personal",
    name: "Tài khoản & Bảo mật",
    icon: <UserCircle className="h-4 w-4" />,
  },
];

const FAQPage = () => {
  const navigate = useNavigate();
  const [activeTab, setActiveTab] = useState("delivery");
  const [searchInput, setSearchInput] = useState("");
  const [appliedQuery, setAppliedQuery] = useState("");
  const [openId, setOpenId] = useState<number | null>(FAQ_ITEMS[0].id);

  const countByCategory = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of FAQ_ITEMS) {
      counts.set(item.category, (counts.get(item.category) ?? 0) + 1);
    }
    return counts;
  }, []);

  const visibleFaqs = useMemo(() => {
    const term = appliedQuery.trim().toLowerCase();
    if (term) {
      return FAQ_ITEMS.filter(
        (item) =>
          item.question.toLowerCase().includes(term) ||
          item.answer.toLowerCase().includes(term)
      );
    }
    return FAQ_ITEMS.filter((faq) => faq.category === activeTab);
  }, [activeTab, appliedQuery]);

  const handleSearchSubmit = (event: FormEvent) => {
    event.preventDefault();
    setAppliedQuery(searchInput);
    const term = searchInput.trim().toLowerCase();
    if (term) {
      const firstMatch = FAQ_ITEMS.find(
        (item) =>
          item.question.toLowerCase().includes(term) ||
          item.answer.toLowerCase().includes(term)
      );
      setOpenId(firstMatch ? firstMatch.id : null);
    } else {
      const firstInTab = FAQ_ITEMS.find((item) => item.category === activeTab);
      setOpenId(firstInTab ? firstInTab.id : null);
    }
  };

  const handleClearSearch = () => {
    setSearchInput("");
    setAppliedQuery("");
    const firstInTab = FAQ_ITEMS.find((item) => item.category === activeTab);
    setOpenId(firstInTab ? firstInTab.id : null);
  };

  const handleSelectTab = (tabId: string) => {
    setActiveTab(tabId);
    setSearchInput("");
    setAppliedQuery("");
    const firstInTab = FAQ_ITEMS.find((item) => item.category === tabId);
    setOpenId(firstInTab ? firstInTab.id : null);
  };

  const activeCategoryName =
    CATEGORIES.find((cat) => cat.id === activeTab)?.name ?? "";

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
            onClick={() => navigate("/home")}
            className="inline-flex items-center gap-1.5 font-medium text-neutral-700 transition hover:text-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Trở lại</span>
          </button>
          <span>/</span>
          <span>Trung tâm hỗ trợ</span>
          <span>/</span>
          <span className="font-medium text-neutral-900">Hỏi đáp (FAQ)</span>
        </nav>

        {/* Hero Title & Search */}
        <header className="mb-10">
          <h1 className="font-serif text-3xl font-medium tracking-tight text-neutral-950 sm:text-4xl lg:text-[42px]">
            Chúng tôi có thể giúp gì cho bạn?
          </h1>
          <p className="mt-2.5 max-w-2xl text-sm leading-relaxed text-neutral-600">
            Tìm kiếm câu hỏi hoặc chọn danh mục bên dưới để được giải đáp nhanh
            chóng. Đội ngũ hỗ trợ H&amp;Q luôn sẵn sàng 24/7.
          </p>

          <form
            onSubmit={handleSearchSubmit}
            className="mt-6 flex max-w-2xl flex-wrap items-center gap-2.5 sm:flex-nowrap"
          >
            <div className="flex flex-1 items-center gap-2.5 rounded-xl border border-neutral-200 bg-white px-4 py-2.5 shadow-2xs focus-within:border-neutral-950">
              <Search className="h-4 w-4 shrink-0 text-neutral-400" />
              <input
                type="text"
                value={searchInput}
                onChange={(event) => setSearchInput(event.target.value)}
                placeholder="Tìm kiếm câu hỏi, chủ đề (ví dụ: đổi trả, giao hàng, bảo hành...)"
                className="w-full bg-transparent text-xs text-neutral-900 outline-none placeholder:text-neutral-400 sm:text-sm"
              />
              {searchInput && (
                <button
                  type="button"
                  onClick={handleClearSearch}
                  aria-label="Xóa từ khóa"
                  className="rounded p-0.5 text-neutral-400 hover:text-neutral-800"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="rounded-xl bg-neutral-950 px-6 py-2.5 text-xs font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800"
            >
              TÌM KIẾM
            </button>
          </form>
        </header>

        {/* Main 2-Column Help Center */}
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12">
          {/* Left Category Sidebar */}
          <aside className="rounded-2xl border border-neutral-200/90 bg-white p-5 shadow-2xs lg:sticky lg:top-6 lg:col-span-4">
            <h2 className="mb-3 text-[11px] font-extrabold uppercase tracking-[0.14em] text-neutral-950">
              DANH MỤC TRỢ GIÚP
            </h2>

            <nav className="space-y-1">
              {CATEGORIES.map((cat) => {
                const isActive = !appliedQuery.trim() && activeTab === cat.id;
                const count = countByCategory.get(cat.id) ?? 0;

                return (
                  <button
                    key={cat.id}
                    type="button"
                    onClick={() => handleSelectTab(cat.id)}
                    className={`flex w-full items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-left text-xs transition ${
                      isActive
                        ? "border-l-2 border-neutral-950 bg-[#F5F4EF] font-bold text-neutral-950"
                        : "font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                    }`}
                  >
                    <span className="flex min-w-0 items-center gap-2.5">
                      <span className="shrink-0">{cat.icon}</span>
                      <span className="truncate">{cat.name}</span>
                    </span>

                    <span
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full font-mono text-[10px] font-bold ${
                        isActive
                          ? "bg-neutral-950 text-white"
                          : "bg-neutral-100 text-neutral-500"
                      }`}
                    >
                      {String(count).padStart(2, "0")}
                    </span>
                  </button>
                );
              })}
            </nav>

            <div className="mt-5 border-t border-neutral-100 pt-4 text-xs">
              <p className="text-[11px] text-neutral-500">
                Bạn cần tra cứu đơn hàng nhanh?
              </p>
              <Link
                to="/orders-history"
                className="mt-1 inline-flex items-center gap-1 font-bold text-neutral-950 underline underline-offset-4 hover:text-neutral-700"
              >
                <span>Tra cứu đơn hàng →</span>
              </Link>
            </div>
          </aside>

          {/* Right Accordion Questions & Contact Strip */}
          <main className="space-y-6 lg:col-span-8">
            <div>
              <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-[11px] font-bold uppercase tracking-[0.14em] text-neutral-500">
                  {appliedQuery.trim()
                    ? `KẾT QUẢ TÌM KIẾM "${appliedQuery.trim()}" (${visibleFaqs.length})`
                    : `DANH MỤC: ${activeCategoryName.toUpperCase()}`}
                </h2>

                {appliedQuery.trim() && (
                  <button
                    type="button"
                    onClick={handleClearSearch}
                    className="text-xs font-semibold text-neutral-700 underline underline-offset-2 hover:text-black"
                  >
                    Hiển thị tất cả
                  </button>
                )}
              </div>

              <div className="divide-y divide-neutral-200 border-t border-neutral-200">
                {visibleFaqs.length > 0 ? (
                  visibleFaqs.map((faq) => {
                    const isOpen = openId === faq.id;
                    return (
                      <div key={faq.id}>
                        <button
                          type="button"
                          onClick={() => setOpenId(isOpen ? null : faq.id)}
                          aria-expanded={isOpen}
                          className="flex w-full items-center justify-between gap-4 py-4 text-left transition hover:text-black"
                        >
                          <span className="text-sm font-semibold text-neutral-950 sm:text-[15px]">
                            {faq.question}
                          </span>
                          <span className="shrink-0 text-neutral-700">
                            {isOpen ? (
                              <Minus className="h-4 w-4" />
                            ) : (
                              <Plus className="h-4 w-4" />
                            )}
                          </span>
                        </button>

                        {isOpen && (
                          <div className="pb-5">
                            <div className="rounded-xl bg-[#F3F2EE] px-5 py-4 text-xs leading-relaxed text-neutral-700 sm:text-sm">
                              {faq.answer}
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })
                ) : (
                  <div className="py-16 text-center text-sm text-neutral-500">
                    Không tìm thấy câu hỏi phù hợp. Bạn vui lòng thử từ khóa khác
                    hoặc liên hệ bộ phận CSKH bên dưới.
                  </div>
                )}
              </div>
            </div>

            {/* Bottom Need More Support Banner */}
            <div className="flex flex-col justify-between gap-4 rounded-2xl border border-neutral-200/90 bg-[#F3F2EE] p-6 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wider text-neutral-950">
                  BẠN VẪN CẦN HỖ TRỢ?
                </h3>
                <p className="mt-1 max-w-md text-xs leading-relaxed text-neutral-600">
                  Đội ngũ chăm sóc khách hàng của H&amp;Q Store luôn sẵn sàng
                  giải đáp mọi thắc mắc của bạn 24/7.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                <a
                  href="https://www.facebook.com/h&qstore/"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-neutral-950 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>CHAT VỚI NHÂN VIÊN</span>
                </a>

                <a
                  href="tel:19006088"
                  className="inline-flex items-center gap-2 rounded-xl border border-neutral-300 bg-white px-4 py-2.5 text-[11px] font-bold uppercase tracking-wider text-neutral-900 transition hover:border-neutral-950"
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>HOTLINE: 1900 6088</span>
                </a>
              </div>
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

export default FAQPage;
