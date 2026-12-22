import { useEffect, useMemo, useState } from 'react';
import { ArrowRight } from "lucide-react";
import { useNavigate } from "react-router-dom";
import ProductCard from '../components/ProductCard';
import NewsCard from '../components/NewsCard';
import ServicesCard from '../components/ServicesCard';
import PromotionCard from '../components/PromotionCard';
import { useCart, useProducts, useNews, useServices, usePromotions } from '../services/hooks';
import { getSafeProductImage, handleProductImageError } from '../utils/imageFallback';
import { formatPromotionDate, formatPromotionDiscount } from '../utils/promotionFormat';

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

  // Lấy các sản phẩm có ảnh chính hợp lệ để trình chiếu liên tục ở đầu trang
  const heroProducts = useMemo(() => {
    const valid = products.filter(
      (p) => Boolean(p.imageUrl?.trim()) && !failedHeroIds.includes(p.id)
    );
    return [...valid].sort((a, b) => b.id - a.id);
  }, [products, failedHeroIds]);

  useEffect(() => {
    if (heroProducts.length <= 2) return;
    const timer = window.setInterval(() => {
      setHeroSlideIndex((prev) => (prev + 1) % heroProducts.length);
    }, 3200);
    return () => window.clearInterval(timer);
  }, [heroProducts.length]);

  const handleHeroImageError = (productId: number) => {
    setFailedHeroIds((prev) => (prev.includes(productId) ? prev : [...prev, productId]));
  };

  const leftSlotIndex = heroProducts.length > 0 ? heroSlideIndex % heroProducts.length : 0;
  const rightSlotIndex =
    heroProducts.length > 1 ? (heroSlideIndex + 1) % heroProducts.length : leftSlotIndex;

  const handleAddToCart = async (variantId: number, quantity: number) => {
    try {
      await addToCart(variantId, quantity);
    } catch (error) {
      alert(error instanceof Error ? error.message : "Không thể thêm vào giỏ hàng.");
    }
  };

  const displayedPromotions = promotions.slice(0, 3);

  return (
    <div className="bg-[#F5F5F5] min-h-[calc(100vh-70px)] font-sans text-black overflow-hidden select-none">
      {/* --- SECTION 1: HERO (ẢNH SẢN PHẨM CHUYỂN ĐỘNG LIÊN TỤC) --- */}
      <main className="grid grid-cols-1 lg:grid-cols-10 gap-8 lg:gap-6 px-6 lg:px-20 pt-10 lg:pt-16 pb-16 lg:pb-20 items-center">
        <div className="col-span-1 lg:col-span-4 flex flex-col pt-2 order-2 lg:order-1">
          <div className="mb-10 lg:mb-16">
            <h1 className="text-5xl lg:text-[84px] font-[1000] uppercase leading-[0.95] tracking-tighter mb-4 lg:mb-6">
              Bộ Sưu Tập <br className="hidden lg:block" />Mới Nhất
            </h1>
            <p className="text-gray-400 font-bold text-[10px] lg:text-[12px] tracking-[0.3em] uppercase opacity-80">
              Mùa Hè 2026
            </p>
          </div>
          <div className="flex items-center">
            <button
              onClick={() => navigate("/products")}
              className="bg-[#141414] text-white flex items-center gap-6 px-8 py-4 rounded-full hover:bg-black transition-all group cursor-pointer shadow-md"
            >
              <span className="text-[11px] font-bold uppercase tracking-[0.22em]">Mua Ngay</span>
              <ArrowRight size={17} className="group-hover:translate-x-1.5 transition-transform duration-300" />
            </button>
          </div>
        </div>

        <div className="col-span-1 lg:col-span-6 order-1 lg:order-2">
          <div className="grid grid-cols-2 gap-4 lg:gap-5">
            {[leftSlotIndex, rightSlotIndex].map((activeIdx, slotPosition) => (
              <div
                key={slotPosition}
                onClick={() => {
                  const currentProduct = heroProducts[activeIdx];
                  if (currentProduct?.id) {
                    navigate(`/products/${currentProduct.id}`);
                  }
                }}
                className="relative aspect-1500/2000 overflow-hidden rounded-xl shadow-sm bg-white border border-gray-100 cursor-pointer group"
              >
                {heroProducts.length === 0 ? (
                  <img
                    src={getSafeProductImage()}
                    alt="Bộ sưu tập H&Q Store"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  heroProducts.map((item, idx) => (
                    <img
                      key={item.id}
                      src={item.imageUrl}
                      alt={item.name}
                      onError={() => handleHeroImageError(item.id)}
                      className={`absolute inset-0 w-full h-full object-cover transition-opacity duration-1000 ease-in-out animate-auth-kenburns ${
                        idx === activeIdx ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                      }`}
                    />
                  ))
                )}
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* --- SECTION 2: HÀNG MỚI --- */}
      <section className="px-6 lg:px-20 pb-16 lg:pb-28 bg-white pt-16 lg:pt-24">
        <div className="flex justify-between items-end mb-8 lg:mb-12">
          <h2 className="text-3xl lg:text-5xl font-[1000] uppercase leading-[0.8] tracking-tighter">
            Hàng Mới
          </h2>
          <button
            onClick={() => navigate("/products")}
            className="text-[11px] font-bold uppercase border-b border-black pb-0.5 hover:text-gray-500 transition-colors whitespace-nowrap cursor-pointer"
          >
            Xem tất cả
          </button>
        </div>

        {loading ? (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-8">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="aspect-3/4 bg-gray-100 animate-pulse rounded-sm"></div>
            ))}
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 lg:gap-8">
            {products.slice(0, 4).map((product) => (
              <ProductCard
                key={product.id}
                product={product}
                onAddToCart={handleAddToCart}
              />
            ))}
          </div>
        )}
      </section>

      {/* --- SECTION 3: TƯ DUY THIẾT KẾ CỦA CHÚNG TÔI --- */}
      <section className="py-16 lg:py-28 px-6 lg:px-20 bg-[#F5F5F5]">
        <div className="max-w-4xl mx-auto text-center mb-12 lg:mb-20">
          <h2 className="text-3xl lg:text-5xl font-[1000] uppercase tracking-[-0.02em] mb-4 lg:mb-6 leading-tight">
            Tư Duy Thiết Kế Của Chúng Tôi
          </h2>
          <p className="text-gray-500 text-xs lg:text-[13px] font-medium tracking-[0.12em] uppercase leading-relaxed max-w-2xl mx-auto opacity-80">
            Tại H&amp;Q Store, chúng tôi kết hợp sự sáng tạo với tay nghề thủ công bậc thầy để tạo ra
            những thiết kế vượt thời gian. Mỗi sản phẩm đều được chăm chút tỉ mỉ,
            đảm bảo chất lượng cao nhất và độ hoàn thiện tinh xảo.
          </p>
        </div>
        <div className="max-w-6xl mx-auto grid grid-cols-2 lg:grid-cols-4 gap-5 lg:gap-7 items-center">
          {DESIGN_MINDSET_IMAGES.map((imgItem, index) => (
            <div key={index} className={imgItem.offsetClass}>
              <div className="aspect-4/3 overflow-hidden rounded-xl shadow-sm border border-gray-200/70 bg-white group">
                <img
                  src={imgItem.src}
                  onError={handleProductImageError}
                  alt={imgItem.alt}
                  className={`w-full h-full object-cover transition-transform duration-700 group-hover:scale-105 ${
                    index === 0 ? 'object-top' : 'object-center'
                  }`}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* --- SECTION 4: DỊCH VỤ ĐẶC QUYỀN --- */}
      <section
        className="relative py-16 lg:py-28 bg-fixed bg-cover bg-center"
        style={{ backgroundImage: "url('https://images.unsplash.com/photo-1441984904996-e0b6ba687e04?q=80&w=2000')" }}
      >
        <div className="absolute inset-0 bg-black/50 backdrop-blur-[2px]"></div>
        <div className="container mx-auto px-6 lg:px-20 relative z-10">
          <div className="text-center mb-12 lg:mb-16 text-white">
            <h2 className="text-2xl lg:text-4xl font-[1000] uppercase tracking-tighter mb-4">Dịch vụ đặc quyền</h2>
            <div className="w-12 h-0.5 bg-white mx-auto opacity-50"></div>
            <p className="text-gray-300 text-[10px] lg:text-xs uppercase tracking-[0.3em] mt-6">
              H&amp;Q Store cam kết mang lại trải nghiệm mua sắm đẳng cấp
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 lg:gap-8">
            {servicesLoading ? (
              [...Array(4)].map((_, i) => (
                <div key={i} className="h-40 bg-gray-100 animate-pulse rounded-sm"></div>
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
      <section className="py-16 lg:py-24 px-6 lg:px-20 bg-[#F5F5F5]">
        <div className="flex flex-col lg:flex-row justify-between items-start lg:items-center mb-10 lg:mb-14 pb-6 border-b border-gray-200 gap-6 lg:gap-0">
          <div>
            <p className="text-[10px] font-black uppercase tracking-widest text-gray-700 mb-2.5 flex items-center gap-2">
              <span className="inline-block w-2 h-2 bg-red-500 rounded-full"></span>
              Đặc Biệt &amp; HOT
            </p>
            <h2 className="text-3xl lg:text-5xl font-[1000] uppercase leading-tight tracking-tighter text-black">
              Khuyến Mãi <span className="text-gray-500">Hôm Nay</span>
            </h2>
          </div>
          <button
            onClick={() => navigate('/promotions')}
            className="text-[10px] lg:text-[11px] font-black uppercase px-6 py-3 border border-black text-black rounded-full hover:bg-black hover:text-white transition-all duration-300 whitespace-nowrap cursor-pointer"
          >
            Xem tất cả
          </button>
        </div>

        {promotionsLoading ? (
          <div className="h-44 bg-gray-200 animate-pulse rounded-2xl"></div>
        ) : displayedPromotions.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-2xl p-10 text-center text-sm text-gray-500">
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
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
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
      </section>

      {/* --- SECTION 6: NEWS (TIN TỨC & SỰ KIỆN) --- */}
      <section className="py-16 lg:py-28 px-6 lg:px-20 bg-white">
        <div className="flex justify-between items-end mb-10 lg:mb-14">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.4em] text-gray-400 mb-2">Tạp Chí</p>
            <h2 className="text-3xl lg:text-5xl font-[1000] uppercase leading-[0.9] tracking-tighter">
              Tin tức &amp; Sự kiện
            </h2>
          </div>
          <button
            onClick={() => navigate("/news")}
            className="text-[11px] font-bold uppercase border-b border-black pb-1 hover:text-gray-500 whitespace-nowrap cursor-pointer"
          >
            Xem tất cả
          </button>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-8 lg:gap-10">
          {newsLoading ? (
            [...Array(3)].map((_, i) => (
              <div key={i} className="h-80 bg-gray-100 animate-pulse rounded-xl"></div>
            ))
          ) : (
            news.slice(0, 3).map((newsItem) => (
              <NewsCard category={''} img={''} desc={''} key={newsItem.id} {...newsItem} />
            ))
          )}
        </div>
      </section>

    </div>
  );
};

export default Home;
