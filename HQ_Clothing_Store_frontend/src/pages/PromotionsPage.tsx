import { useEffect, useState } from "react";
import { ArrowLeft, Tag } from "lucide-react";
import { useNavigate } from "react-router-dom";
import PromotionCard from "../components/PromotionCard";
import { promotionsApi, type PromotionItem } from "../services/api";
import {
  formatPromotionDate,
  formatPromotionDiscount,
} from "../utils/promotionFormat";

const PromotionsPage = () => {
  const navigate = useNavigate();
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    promotionsApi
      .getAll()
      .then((data) => {
        if (!cancelled) {
          setPromotions(data);
        }
      })
      .catch((error) => {
        console.error("Lỗi khi tải khuyến mãi", error);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <section className="border-b border-neutral-200 bg-white px-4 py-10 sm:px-6 md:py-12 lg:px-10">
        <div className="mx-auto max-w-7xl">
          <button
            type="button"
            onClick={() => navigate("/home")}
            className="mb-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-neutral-500 transition hover:text-neutral-950"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>TRANG CHỦ</span>
          </button>

          <div className="flex flex-wrap items-center gap-3">
            <Tag className="h-7 w-7 text-red-500 sm:h-8 sm:w-8" />
            <h1 className="text-3xl font-black uppercase tracking-tight text-neutral-950 sm:text-4xl lg:text-5xl">
              KHUYẾN MÃI &amp; ƯU ĐÃI
            </h1>
          </div>

          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-neutral-600">
            Khám phá các chương trình khuyến mãi độc quyền tại H&amp;Q Store.
            Lưu ngay mã giảm giá để tận hưởng trải nghiệm mua sắm tuyệt vời với
            mức giá ưu đãi nhất.
          </p>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-10 sm:px-6 md:py-12 lg:px-10">
        {loading ? (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {[...Array(6)].map((_, index) => (
              <div
                key={index}
                className="h-44 animate-pulse rounded-2xl border border-neutral-200 bg-white shadow-2xs"
              />
            ))}
          </div>
        ) : promotions.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white px-6 py-20 text-center shadow-2xs">
            <Tag className="mx-auto mb-4 h-12 w-12 text-neutral-300" />
            <p className="text-base font-medium text-neutral-600">
              Hiện tại không có khuyến mãi nào khả dụng.
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {promotions.map((promo) => (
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
    </div>
  );
};

export default PromotionsPage;
