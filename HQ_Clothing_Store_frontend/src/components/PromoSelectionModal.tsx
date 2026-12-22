import { ArrowRight, Ticket, X } from "lucide-react";
import type { PromotionItem } from "../services/api";
import {
  formatPromotionDate,
  formatPromotionDiscount,
} from "../utils/promotionFormat";

interface PromoSelectionModalProps {
  isOpen: boolean;
  onClose: () => void;
  promotions: PromotionItem[];
  onSelectPromo: (promo: PromotionItem) => void;
}

export const PromoSelectionModal = ({
  isOpen,
  onClose,
  promotions,
  onSelectPromo,
}: PromoSelectionModalProps) => {
  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4 py-8 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl overflow-hidden rounded-2xl border border-neutral-200 bg-[#FAF9F6] shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-neutral-200 bg-white px-6 py-4">
          <div className="flex items-center gap-2.5">
            <Ticket className="h-5 w-5 text-neutral-900" />
            <div>
              <h3 className="text-base font-extrabold uppercase tracking-tight text-neutral-950">
                Chọn mã giảm giá
              </h3>
              <p className="text-[11px] text-neutral-500">
                Chọn một ưu đãi để áp dụng trực tiếp cho đơn hàng của bạn
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng danh sách mã giảm giá"
            className="rounded-full p-2 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="max-h-[70vh] space-y-3.5 overflow-y-auto px-6 py-5">
          {promotions.length === 0 ? (
            <div className="rounded-xl border border-neutral-200 bg-white py-12 text-center text-sm text-neutral-500">
              Không có mã giảm giá khả dụng.
            </div>
          ) : (
            promotions.map((promo) => (
              <div
                key={promo.id}
                className="relative flex items-stretch overflow-hidden rounded-2xl border border-neutral-200 bg-white shadow-2xs transition hover:shadow-md"
              >
                <div className="flex w-28 shrink-0 flex-col items-center justify-center bg-[#141414] px-3 py-4 text-center text-white sm:w-32">
                  <span className="mb-1.5 inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[9px] font-bold uppercase tracking-wider">
                    <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                    HOT
                  </span>
                  <p className="text-lg font-black tracking-tight text-white">
                    {formatPromotionDiscount(promo)}
                  </p>
                  <p className="mt-0.5 text-[9px] uppercase tracking-wider text-neutral-300">
                    Ưu đãi
                  </p>
                </div>

                <div className="relative flex w-0 flex-col items-center justify-center">
                  <span className="absolute -top-2.5 h-5 w-5 rounded-full border border-neutral-200 bg-[#FAF9F6]" />
                  <span className="h-full border-l border-dashed border-neutral-200" />
                  <span className="absolute -bottom-2.5 h-5 w-5 rounded-full border border-neutral-200 bg-[#FAF9F6]" />
                </div>

                <div className="flex flex-1 flex-col justify-between gap-3 p-4 sm:flex-row sm:items-center sm:p-5">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 rounded bg-neutral-100 px-2 py-0.5 font-mono text-[10px] font-bold uppercase text-neutral-950">
                        <span className="h-1.5 w-1.5 rounded-full bg-red-500" />
                        {promo.code}
                      </span>
                      <span className="text-[11px] text-neutral-400">
                        HSD: {formatPromotionDate(promo.endDate)}
                      </span>
                    </div>
                    <p className="mt-1.5 text-sm font-bold text-neutral-950">
                      {promo.title || promo.code}
                    </p>
                    <p className="mt-0.5 text-xs text-neutral-600">
                      {promo.description}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => onSelectPromo(promo)}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-neutral-950 px-5 py-2.5 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800"
                  >
                    <span>Áp dụng</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
