import type { PromotionItem } from "../services/api";

export const formatPromotionDiscount = (
  promo: Pick<PromotionItem, "discountText" | "discountType" | "discountValue" | "discountPercent">
): string => {
  if (promo.discountText?.trim()) {
    return promo.discountText.trim();
  }

  if (typeof promo.discountPercent === "number" && promo.discountPercent > 0) {
    return `${promo.discountPercent}%`;
  }

  const value = Number(promo.discountValue) || 0;
  const normalizedType = promo.discountType?.trim().toLowerCase();
  const isPercentage =
    normalizedType === "percentage" ||
    (!normalizedType && value > 0 && value <= 100);

  if (isPercentage) {
    return `${value}%`;
  }

  return `${value.toLocaleString("vi-VN")}đ`;
};

export const formatPromotionDate = (value?: string | null): string => {
  if (!value) return "";
  const trimmed = value.trim();
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(trimmed)) {
    return trimmed;
  }

  const isoMatch = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (isoMatch) {
    return `${isoMatch[3]}/${isoMatch[2]}/${isoMatch[1]}`;
  }

  return trimmed;
};
