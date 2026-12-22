import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, ChevronLeft, ChevronRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import ProductCard from '../components/ProductCard';
import NewsCard from '../components/NewsCard';
import ServicesCard from '../components/ServicesCard';
import PromotionCard from '../components/PromotionCard';
import { useCart, useProducts, useNews, useServices, usePromotions } from '../services/hooks';
import type { Product } from '../services/api';
import { handleProductImageError } from '../utils/imageFallback';
import { formatPromotionDate, formatPromotionDiscount } from '../utils/promotionFormat';

interface HeroSlideConfig {
  id: string;
  eyebrow: string;
  titleLine1: string;
  titleLine2: string;
  description: string;
  targetUrl: string;
  nextShortTitle: string;
  lookLabel: string;
  fabricLabel: string;
  detailImage: string;
  categoryId?: number;
  keyword?: string;
}

const HERO_SLIDES: HeroSlideConfig[] = [
  {
    id: "summer-2026",
    eyebrow: "BỘ SƯU TẬP MÙA HÈ 2026 — NEW ARRIVALS",
    titleLine1: "BỘ SƯU TẬP",
    titleLine2: "MỚI NHẤT",
    description:
      "Khám phá ngôn ngữ thời trang tối giản, tinh tế và đương đại. Chất liệu cao cấp cho mùa hè 2026.",
    targetUrl: "/products",
    nextShortTitle: "BST Linen & Cotton",
    lookLabel: "LOOK 01 / SUMMER EDIT",
    fabricLabel: "FABRIC: FINE COTTON",
    detailImage: "/design-2.jpg",
  },
  {
    id: "linen-cotton",
    eyebrow: "CHẤT LIỆU TỰ NHIÊN — LINEN & COTTON",
    titleLine1: "BST LINEN",
    titleLine2: "& COTTON",
    description:
      "Bề mặt dệt thoáng mát, phom dáng tự nhiên cho nhịp sống hiện đại. Dễ phối từ công sở đến dạo phố.",
    targetUrl: "/products?search=Linen",
    nextShortTitle: "Áo Len & Dệt Kim",
    lookLabel: "LOOK 02 / LINEN EDIT",
    fabricLabel: "FABRIC: LINEN BLEND",
    detailImage: "/design-3.jpg",
    keyword: "linen",
  },
  {
    id: "knitwear",
    eyebrow: "DÒNG SẢN PHẨM CHỦ ĐẠO — KNITWEAR",
    titleLine1: "ÁO LEN &",
    titleLine2: "DỆT KIM",
    description:
      "Sợi dệt mềm mịn, co giãn nhẹ và giữ phom ổn định. Thiết kế thanh lịch phù hợp mặc đơn hoặc phối lớp.",
    targetUrl: "/products?category=3",
    nextShortTitle: "AirSense Blazer",
    lookLabel: "LOOK 03 / KNITWEAR",
    fabricLabel: "FABRIC: PREMIUM KNIT",
    detailImage: "/design-2.jpg",
    categoryId: 3,
  },
  {
    id: "airsense-blazer",
    eyebrow: "SMART CASUAL — PHONG THÁI HIỆN ĐẠI",
    titleLine1: "AIRSENSE",
    titleLine2: "BLAZER",
    description:
      "Trọng lượng siêu nhẹ, thoáng khí và hạn chế nhăn tối đa. Hoàn thiện diện mạo chỉn chu suốt cả ngày dài.",
    targetUrl: "/products?search=Blazer",
    nextShortTitle: "Bộ sưu tập Mùa Hè 2026",
    lookLabel: "LOOK 04 / AIRSENSE BLAZER",
    fabricLabel: "FABRIC: WOOL-LIKE",
    detailImage: "/design-3.jpg",
    keyword: "blazer",
  },
];

const pickSlideProducts = (
  slide: HeroSlideConfig,
  slideIdx: number,
  validProducts: Product[]
): { primary?: Product; secondary?: Product } => {
  if (validProducts.length === 0) return {};

  const matched = validProducts.filter((p) => {
    if (slide.categoryId && p.categoryId === slide.categoryId) return true;
    if (slide.keyword) {
      const term = slide.keyword.toLowerCase();
      return (
        p.name.toLowerCase().includes(term) ||
        (p.description ?? "").toLowerCase().includes(term)
      );
    }
    return false;
  });

  const primary =
    matched[0] ?? validProducts[(slideIdx * 2) % validProducts.length];
  const secondary =
    matched.find((p) => p.id !== primary?.id) ??
    validProducts.find((p, idx) => idx >= (slideIdx * 2 + 1) % validProducts.length && p.id !== primary?.id) ??
    validProducts.find((p) => p.id !== primary?.id) ??
    primary;

  return { primary, secondary };
};

const DESIGN_MINDSET_IMAGES = [
  { src: "/design-1.jpg", alt: "Lookbook thời trang tối giản H&Q Store", offsetClass: "lg:-translate-y-2" },
  { src: "/design-2.jpg", alt: "Cận cảnh chất liệu vải cao cấp H&Q Store", offsetClass: "lg:translate-y-3" },
  { src: "/design-3.jpg", alt: "Xưởng thiết kế và cắt may thủ công H&Q Store", offsetClass: "lg:-translate-y-2" },
  { src: "/design-4.jpg", alt: "Không gian cửa hàng tối giản H&Q Store", offsetClass: "lg:translate-y-3" },
];

const Home = () => {
  const navigate = useNavigate();
  const { products, loading } = useProducts();
  const { addToCart } = useCart();
  const { news, loading: newsLoading } = useNews();
  const { services, loading: servicesLoading } = useServices();
  const { promotions, loading: promotionsLoading } = usePromotions();

  const [failedHeroIds, setFailedHeroIds] = useState<number[]>([]);
  const [heroSlideIndex, setHeroSlideIndex] = useState(0);
  const [isHeroPaused, setIsHeroPaused] = useState(false);

  // Lấy các sản phẩm có ảnh chính hợp lệ để đưa vào 4 slide Hero
  const heroProducts = useMemo(() => {
    const valid = products.filter(
      (p) => Boolean(p.imageUrl?.trim()) && !failedHeroIds.includes(p.id)
    );
    return [...valid].sort((a, b) => b.id - a.id);
  }, [products, failedHeroIds]);

  useEffect(() => {
    if (isHeroPaused) return;
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
    }, 4500);
    return () => window.clearInterval(timer);
  }, [isHeroPaused]);

  const handleHeroImageError = (productId: number) => {
    setFailedHeroIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
  };

  const activeSlide = HERO_SLIDES[heroSlideIndex];
  const nextSlideIdx = (heroSlideIndex + 1) % HERO_SLIDES.length;
  const nextSlide = HERO_SLIDES[nextSlideIdx];

  const activePair = useMemo(
    () => pickSlideProducts(activeSlide, heroSlideIndex, heroProducts),
    [activeSlide, heroSlideIndex, heroProducts]
  );
  const nextPair = useMemo(
    () => pickSlideProducts(nextSlide, nextSlideIdx, heroProducts),
    [nextSlide, nextSlideIdx, heroProducts]
  );

  const handlePrevSlide = () => {
    setHeroSlideIndex((prev) => (prev - 1 + HERO_SLIDES.length) % HERO_SLIDES.length);
  };

  const handleNextSlide = () => {
    setHeroSlideIndex((prev) => (prev + 1) % HERO_SLIDES.length);
  };

  const handleAddToCart = async (variantId: number, quantity: number) => {
    try {
      await addToCart(variantId, quantity);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể thêm vào giỏ hàng.");
    }
  };

  const displayedPromotions = promotions.slice(0, 3);

  return (
      <div className="bg-[#FAF9F6] font-sans text-black overflow-hidden select-none">
        {/* --- SECTION 1: HERO SLIDER 01/04 --- */}
        <main
          onMouseEnter={() => setIsHeroPaused(true)}
          onMouseLeave={() => setIsHeroPaused(false)}
          className="relative px-6 lg:px-20 pt-8 lg:pt-10 pb-10 lg:pb-14"
        >
          {/* Mảng nền khối editorial bên phải giống mẫu */}
          <div className="hidden lg:block absolute top-0 right-0 w-[39%] h-full bg-[#ECE7DF] pointer-events-none" />

          <div className="relative z-10 max-w-7xl mx-auto grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-8 items-center">
            {/* Cột trái: Tiêu đề, CTA & thanh chuyển slide 01 / 04 */}
            <div className="lg:col-span-5 flex flex-col justify-between order-2 lg:order-1">
              <div>
                <p className="inline-flex items-center gap-2 text-[10px] lg:text-[11px] font-bold uppercase tracking-[0.22em] text-gray-600 mb-5">
                  <span className="w-1.5 h-1.5 rounded-full bg-red-600 shrink-0" />
                  <span>{activeSlide.eyebrow}</span>
                </p>

                <h1
                  className="text-4xl sm:text-5xl lg:text-[68px] font-bold uppercase leading-[0.98] tracking-tight text-[#141414] mb-5"
                  style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
                >
                  {activeSlide.titleLine1}
                  <br />
                  {activeSlide.titleLine2}
                </h1>

                <p className="text-gray-600 text-sm leading-relaxed max-w-md mb-3">
                  {activeSlide.description}
                </p>
                <p className="text-xs text-gray-500 mb-8">
                  Miễn phí vận chuyển &nbsp;•&nbsp; Tặng voucher 50.000đ cho thành viên mới
                </p>

                <div className="flex flex-wrap items-center gap-3.5 mb-10 lg:mb-14">
                  <button
                    type="button"
                    onClick={() => navigate(activeSlide.targetUrl)}
                    className="bg-[#141414] text-white inline-flex items-center gap-3 px-7 py-3.5 rounded-full hover:bg-black transition-all group cursor-pointer shadow-md"
                  >
                    <span className="text-[11px] font-bold uppercase tracking-[0.2em]">Mua Ngay</span>
                    <ArrowRight size={15} className="group-hover:translate-x-1 transition-transform duration-300" />
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      document.getElementById("design-mindset")?.scrollIntoView({ behavior: "smooth" })
                    }
                    className="border border-gray-800 bg-transparent text-black px-7 py-3.5 rounded-full text-[11px] font-bold uppercase tracking-[0.18em] hover:bg-black hover:text-white transition-all cursor-pointer"
                  >
                    Xem Lookbook
                  </button>
                </div>
              </div>

              {/* Thanh điều hướng 01 / 04 + Tiếp theo */}
              <div className="flex flex-wrap items-center gap-4 pt-2">
                <div className="text-sm font-medium tracking-widest text-gray-400">
                  <span className="font-bold text-black">
                    {String(heroSlideIndex + 1).padStart(2, "0")}
                  </span>{" "}
                  / {String(HERO_SLIDES.length).padStart(2, "0")}
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handlePrevSlide}
                    aria-label="Slide trước"
                    className="w-9 h-9 rounded-lg border border-gray-300 bg-white/80 hover:bg-black hover:text-white hover:border-black flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronLeft size={15} />
                  </button>
                  <button
                    type="button"
                    onClick={handleNextSlide}
                    aria-label="Slide tiếp theo"
                    className="w-9 h-9 rounded-lg border border-gray-300 bg-white/80 hover:bg-black hover:text-white hover:border-black flex items-center justify-center transition-colors cursor-pointer"
                  >
                    <ChevronRight size={15} />
                  </button>
                </div>

                <button
                  type="button"
                  onClick={handleNextSlide}
                  className="flex items-center gap-3 pl-2 pr-3 py-1.5 rounded-xl hover:bg-black/5 transition-colors text-left cursor-pointer group"
                >
                  <img
                    src={nextPair.primary?.imageUrl || "/design-1.jpg"}
                    onError={handleProductImageError}
                    alt={nextSlide.nextShortTitle}
                    className="w-9 h-10 rounded-md object-cover object-top border border-gray-200 bg-white shrink-0"
                  />
                  <div>
                    <p className="text-[10px] text-gray-500 leading-tight">Tiếp theo:</p>
                    <p className="text-xs font-bold text-gray-900 group-hover:underline leading-tight">
                      {activeSlide.nextShortTitle}
                    </p>
                  </div>
                </button>
              </div>
            </div>

            {/* Cột phải: Bố cục 2 ảnh sản phẩm + thẻ chi tiết nổi */}
            <div className="lg:col-span-7 order-1 lg:order-2 relative">
              <div className="grid grid-cols-12 gap-4 lg:gap-5 items-center">
                {/* Ảnh chính (lớn bên trái) */}
                <div className="col-span-7">
                  <div
                    onClick={() => activePair.primary?.id && navigate(`/products/${activePair.primary.id}`)}
                    className="relative aspect-3/4 rounded-2xl overflow-hidden shadow-xl bg-white border border-white cursor-pointer group"
                  >
                    <img
                      key={activePair.primary?.id ?? `primary-${heroSlideIndex}`}
                      src={activePair.primary?.imageUrl || "/design-1.jpg"}
                      onError={() => {
                        if (activePair.primary?.id) handleHeroImageError(activePair.primary.id);
                      }}
                      alt={activePair.primary?.name || activeSlide.titleLine1}
                      className="w-full h-full object-cover animate-auth-kenburns"
                    />
                  </div>
                  <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-500">
                    {activeSlide.lookLabel}
                  </p>
                </div>

                {/* Ảnh phụ (lệch nhẹ bên phải) */}
                <div className="col-span-5 pt-6 lg:pt-12">
                  <div
                    onClick={() => activePair.secondary?.id && navigate(`/products/${activePair.secondary.id}`)}
                    className="relative aspect-3/4 rounded-2xl overflow-hidden shadow-lg bg-white border border-white cursor-pointer group"
                  >
                    <img
                      key={activePair.secondary?.id ?? `secondary-${heroSlideIndex}`}
                      src={activePair.secondary?.imageUrl || "/design-4.jpg"}
                      onError={() => {
                        if (activePair.secondary?.id) handleHeroImageError(activePair.secondary.id);
                      }}
                      alt={activePair.secondary?.name || activeSlide.fabricLabel}
                      className="w-full h-full object-cover animate-auth-kenburns"
                    />
                  </div>
                  <p className="mt-2.5 text-[10px] font-bold uppercase tracking-[0.2em] text-gray-600 text-right">
                    {activeSlide.fabricLabel}
                  </p>
                </div>
              </div>

              {/* Thẻ ảnh chi tiết vải lơ lửng (DETAILS / 2026) */}
              <div className="hidden sm:block absolute bottom-8 left-[46%] -translate-x-1/2 w-28 lg:w-32 bg-white p-1.5 rounded-xl shadow-2xl border border-gray-100 z-20 pointer-events-none">
                <div className="aspect-square rounded-lg overflow-hidden bg-gray-100">
                  <img
                    src={activeSlide.detailImage}
                    onError={handleProductImageError}
                    alt="Details 2026"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="pt-1.5 pb-0.5 text-[9px] font-bold uppercase tracking-[0.18em] text-gray-600 text-center">
                  DETAILS / 2026
                </p>
              </div>
            </div>
          </div>
        </main>

        {/* --- SECTION 2: HÀNG MỚI --- */}
            <section className="py-10 md:py-14 px-6 lg:px-20 bg-white">
              <div className="max-w-7xl mx-auto">
                <div className="flex justify-between items-end border-b border-gray-200 pb-4 mb-7">
                  <h2 className="text-3xl lg:text-4xl font-[1000] uppercase leading-none tracking-tighter">
                    Hàng Mới
                  </h2>
                  <button
                    onClick={() => navigate("/products")}
                    className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider border-b border-black pb-0.5 hover:text-gray-500 transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Xem tất cả</span>
                    <ArrowRight size={13} />
                  </button>
                </div>

                {loading ? (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-7">
                    {[...Array(4)].map((_, i) => (
                      <div key={i} className="aspect-3/4 bg-gray-100 animate-pulse rounded-xl"></div>
                    ))}
                  </div>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-7">
                    {products.slice(0, 4).map((product) => (
                      <ProductCard
                        key={product.id}
                        product={product}
                        onAddToCart={handleAddToCart}
                      />
                    ))}
                  </div>
                )}
              </div>
            </section>

                {/* --- SECTION 3: TƯ DUY THIẾT KẾ CỦA CHÚNG TÔI (BENTO GRID) --- */}
                <section id="design-mindset" className="py-10 md:py-14 px-6 lg:px-20 bg-[#FAF9F6]">
                  <div className="max-w-7xl mx-auto">
                    <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 mb-7">
                      <div>
                        <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-white border border-gray-200 text-[10px] font-bold uppercase tracking-widest text-gray-700 mb-3">
                          <span className="w-1.5 h-1.5 rounded-full bg-black" />
                          Triết lý thương hiệu
                        </span>
                        <h2 className="text-3xl lg:text-5xl font-[1000] uppercase tracking-tight leading-[1.02]">
                          Tư Duy Thiết Kế <br className="hidden sm:block" />Của Chúng Tôi
                        </h2>
                      </div>
                      <div className="max-w-md space-y-2.5">
                        <p className="text-gray-600 text-xs sm:text-sm leading-relaxed">
                          Tại H&amp;Q Store, chúng tôi kết hợp sự sáng tạo với tay nghề thủ công tinh xảo để tạo nên những thiết kế vượt thời gian, chú trọng từng đường nét và chất liệu cao cấp.
                        </p>
                        <button
                          type="button"
                          onClick={() => navigate("/aboutus")}
                          className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-black border-b border-black pb-0.5 hover:text-gray-500 transition-colors cursor-pointer"
                        >
                          <span>Khám phá câu chuyện</span>
                          <ArrowRight size={13} />
                        </button>
                      </div>
                    </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Cột trái: 01 / Phom dáng đương đại */}
            <div className="lg:col-span-4 relative min-h-[320px] lg:min-h-[416px] rounded-2xl overflow-hidden shadow-sm border border-gray-200/70 bg-white group">
              <img
                src={DESIGN_MINDSET_IMAGES[0].src}
                onError={handleProductImageError}
                alt={DESIGN_MINDSET_IMAGES[0].alt}
                className="w-full h-full object-cover object-top transition-transform duration-700 group-hover:scale-105"
              />
              <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
              <div className="absolute bottom-5 left-5 right-5 text-white">
                <p className="text-xs font-bold uppercase tracking-wider mb-1">01 / Phom dáng đương đại</p>
                <p className="text-[11px] text-white/80">Tối giản, vừa vặn, tôn dáng tự nhiên.</p>
              </div>
            </div>

                              {/* Khối phải 2x2 */}
                              <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-4">
                                {/* 02 / Chất liệu chọn lọc */}
                                <div className="relative h-48 lg:h-50 rounded-2xl overflow-hidden shadow-sm border border-gray-200/70 bg-white group">
                                  <img
                                    src={DESIGN_MINDSET_IMAGES[1].src}
                                    onError={handleProductImageError}
                                    alt={DESIGN_MINDSET_IMAGES[1].alt}
                                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                                  />
                                  <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
                                  <div className="absolute bottom-4 left-5 right-5 text-white">
                                    <p className="text-xs font-bold uppercase tracking-wider mb-0.5">02 / Chất liệu chọn lọc</p>
                                    <p className="text-[11px] text-white/80">Vải AirSense thoáng nhẹ, bền phom.</p>
                                  </div>
                                </div>

                                {/* 03 / Thủ công tỉ mỉ */}
                                <div className="relative h-48 lg:h-50 rounded-2xl overflow-hidden shadow-sm border border-gray-200/70 bg-white group">
                                  <img
                                    src={DESIGN_MINDSET_IMAGES[2].src}
                                    onError={handleProductImageError}
                                    alt={DESIGN_MINDSET_IMAGES[2].alt}
                                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                                  />
                                  <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
                                  <div className="absolute bottom-4 left-5 right-5 text-white">
                                    <p className="text-xs font-bold uppercase tracking-wider mb-0.5">03 / Thủ công tỉ mỉ</p>
                                    <p className="text-[11px] text-white/80">Bản vẽ &amp; cắt may thủ công bậc thầy.</p>
                                  </div>
                                </div>

                                {/* Card đen nhấn cam kết chất lượng */}
                                <div className="h-48 lg:h-50 rounded-2xl bg-[#141414] text-white p-6 flex flex-col justify-between shadow-sm">
                                  <div className="space-y-3">
                                    <div>
                                      <p className="text-2xl font-black tracking-tight">100%</p>
                                      <p className="text-[11px] text-gray-400">Chăm chút từng đường may</p>
                                    </div>
                                    <div>
                                      <p className="text-2xl font-black tracking-tight">12 THÁNG</p>
                                      <p className="text-[11px] text-gray-400">Bảo hành chất lượng</p>
                                    </div>
                                  </div>
                                  <div className="pt-2.5 border-t border-white/15">
                                    <p className="text-[11px] text-gray-300">Độ hoàn thiện tinh xảo</p>
                                  </div>
                                </div>

                                {/* 04 / Không gian trải nghiệm */}
                                <div className="relative h-48 lg:h-50 rounded-2xl overflow-hidden shadow-sm border border-gray-200/70 bg-white group">
                                  <img
                                    src={DESIGN_MINDSET_IMAGES[3].src}
                                    onError={handleProductImageError}
                                    alt={DESIGN_MINDSET_IMAGES[3].alt}
                                    className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                                  />
                                  <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
                                  <div className="absolute bottom-4 left-5 right-5 text-white">
                                    <p className="text-xs font-bold uppercase tracking-wider mb-0.5">04 / Không gian trải nghiệm</p>
                                    <p className="text-[11px] text-white/80">Không gian mua sắm tinh tế, gần gũi.</p>
                                  </div>
                                </div>
                              </div>
                            </div>
                          </div>
      </section>

                    {/* --- SECTION 4: DỊCH VỤ ĐẶC QUYỀN --- */}
                    <section
                      className="relative py-10 md:py-14 px-6 lg:px-20 bg-cover bg-center"
                      style={{ backgroundImage: "url('https://images.unsplash.com/photo-1441984904996-e0b6ba687e04?q=80&w=2000')" }}
                    >
                            <div className="absolute inset-0 bg-black/65 backdrop-blur-[1px]"></div>
                            <div className="max-w-7xl mx-auto relative z-10">
                              <div className="text-center mb-8 text-white">
                                <p className="text-[10px] font-bold uppercase tracking-[0.28em] text-gray-300 mb-2">
                                  • Dịch vụ đặc quyền
                                </p>
                                <h2 className="text-2xl lg:text-4xl font-[1000] uppercase tracking-tight mb-2.5">
                                  Dịch vụ đặc quyền
                                </h2>
                                <p className="text-gray-300 text-xs max-w-md mx-auto leading-relaxed">
                                  H&amp;Q Store cam kết mang lại trải nghiệm mua sắm đẳng cấp và dịch vụ hậu mãi vượt trội.
                                </p>
                              </div>
                                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-5">
                                  {servicesLoading ? (
                                    [...Array(4)].map((_, i) => (
                <div key={i} className="h-44 bg-white/10 animate-pulse rounded-2xl"></div>
                                    ))
                                  ) : (
                                    services.map((item) => (
                                      <ServicesCard key={item.id} iconName={item.iconName} title={item.title} description={item.description} />
                                    ))
                                  )}
                                </div>
                              </div>
                            </section>

                            {/* --- SECTION 5: PROMOTIONS (KHUYẾN MÃI HÔM NAY) --- */}
                                  <section className="py-10 md:py-14 px-6 lg:px-20 bg-[#FAF9F6]">
                                    <div className="max-w-7xl mx-auto">
                                      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-end mb-7 pb-4 border-b border-gray-200 gap-4">
                                        <div>
                                          <p className="text-[10px] font-bold uppercase tracking-widest text-gray-600 mb-2 flex items-center gap-2">
                                            <span className="inline-block w-1.5 h-1.5 bg-red-500 rounded-full"></span>
                                            Ưu đãi đặc biệt &amp; HOT
                                          </p>
                                          <h2 className="text-3xl lg:text-4xl font-[1000] uppercase leading-none tracking-tighter text-black">
                                            Khuyến Mãi <span className="text-gray-500">Hôm Nay</span>
                                          </h2>
                                        </div>
                                        <button
                                          onClick={() => navigate('/promotions')}
                                          className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-5 py-2.5 border border-black text-black rounded-full hover:bg-black hover:text-white transition-all duration-300 whitespace-nowrap cursor-pointer"
                                        >
                                          <span>Xem tất cả</span>
                                          <ArrowRight size={12} />
                                        </button>
                                      </div>

                                      {promotionsLoading ? (
                                        <div className="h-36 bg-gray-200 animate-pulse rounded-2xl"></div>
                                      ) : displayedPromotions.length === 0 ? (
                                        <div className="bg-white border border-gray-200 rounded-2xl p-8 text-center text-sm text-gray-500">
                                          Hiện chưa có mã khuyến mãi nào đang diễn ra.
                                        </div>
                                      ) : displayedPromotions.length === 1 ? (
                                        <PromotionCard
                                          variant="ticket"
                                          code={displayedPromotions[0].code}
                                          title={displayedPromotions[0].title ?? displayedPromotions[0].code}
                                          description={displayedPromotions[0].description}
                                          discountText={formatPromotionDiscount(displayedPromotions[0])}
                                          endDate={formatPromotionDate(displayedPromotions[0].endDate)}
                                        />
                                      ) : (
                                        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
                                          {displayedPromotions.map((promo) => (
                                            <PromotionCard
                                              key={promo.id}
                                              variant="card"
                                              code={promo.code}
                                              title={promo.title ?? promo.code}
                                              description={promo.description}
                                              discountText={formatPromotionDiscount(promo)}
                                              endDate={formatPromotionDate(promo.endDate)}
                                            />
                                          ))}
                                        </div>
                                      )}
                                    </div>
                                  </section>

                                  {/* --- SECTION 6: NEWS (TIN TỨC & SỰ KIỆN) --- */}
                                        <section className="py-10 md:py-14 px-6 lg:px-20 bg-white">
                                          <div className="max-w-7xl mx-auto">
                                            <div className="flex justify-between items-end mb-7 pb-4 border-b border-gray-200">
                                              <div>
                                                <p className="text-[10px] font-bold uppercase tracking-[0.25em] text-gray-500 mb-1.5 flex items-center gap-2">
                                                  <span className="w-1.5 h-1.5 rounded-full bg-gray-400" />
                                                  Tạp chí &amp; Tin tức
                                                </p>
                                                <h2 className="text-3xl lg:text-4xl font-[1000] uppercase leading-none tracking-tighter">
                                                  Tin tức &amp; Sự kiện
                                                </h2>
                                              </div>
                                              <button
                                                onClick={() => navigate("/news")}
                                                className="inline-flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider px-4 py-2 border border-gray-300 rounded-lg hover:border-black transition-colors whitespace-nowrap cursor-pointer"
                                              >
                                                <span>Xem tất cả</span>
                                                <ArrowRight size={12} />
                                              </button>
                                            </div>
                                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6 lg:gap-8">
                                              {newsLoading ? (
                                                [...Array(3)].map((_, i) => (
                                                  <div key={i} className="h-72 bg-gray-100 animate-pulse rounded-xl"></div>
                                                ))
                                              ) : (
                                                news.slice(0, 3).map((newsItem) => (
                                                  <NewsCard category={''} img={''} desc={''} key={newsItem.id} {...newsItem} />
                                                ))
                                              )}
                                            </div>
                                          </div>
                                        </section>

                                      </div>
                                      );
};

                                      export default Home;
