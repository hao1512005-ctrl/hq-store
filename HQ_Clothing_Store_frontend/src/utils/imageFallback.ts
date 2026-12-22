import type { SyntheticEvent } from "react";

export const PRODUCT_IMAGE_FALLBACK = "/product-placeholder.svg";

export const getSafeProductImage = (url?: string | null): string => {
  const trimmed = url?.trim();
  return trimmed ? trimmed : PRODUCT_IMAGE_FALLBACK;
};

export const handleProductImageError = (
  event: SyntheticEvent<HTMLImageElement>
): void => {
  const img = event.currentTarget;
  if (img.dataset.fallbackApplied === "true") {
    return;
  }
  img.dataset.fallbackApplied = "true";
  img.src = PRODUCT_IMAGE_FALLBACK;
};
