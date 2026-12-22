export interface CustomMaxPriceState {
  max: number;
  forAbsoluteMax: number;
}

export const parseCategoryIdParam = (param: string | null): number | undefined => {
  if (!param) return undefined;
  const parsed = Number(param);
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined;
};

export const buildCategorySearchParams = (
  current: URLSearchParams,
  categoryId?: number
): URLSearchParams => {
  const nextParams = new URLSearchParams(current);
  if (categoryId) {
    nextParams.set("category", categoryId.toString());
  } else {
    nextParams.delete("category");
  }
  return nextParams;
};

export const resolveSliderMaxPrice = (
  absoluteMaxPrice: number,
  customSelection: CustomMaxPriceState | null
): number => {
  if (absoluteMaxPrice <= 0) return 0;
  if (!customSelection || customSelection.forAbsoluteMax !== absoluteMaxPrice) {
    return absoluteMaxPrice;
  }
  return Math.max(0, Math.min(customSelection.max, absoluteMaxPrice));
};
