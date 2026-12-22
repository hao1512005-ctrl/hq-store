import type { Product, ReviewResponse, Variant } from "../services/api";

export interface CustomMaxPriceState {
  max: number;
  forAbsoluteMax: number;
}

export interface ProductFilterCriteria {
  search: string;
  sizes: string[];
  colors: string[];
  minPrice: number;
  maxPrice: number;
  isPriceFiltered: boolean;
  status: string[];
  exactRating: number | null;
}

export const matchesExactStarRating = (
  averageRating: number,
  totalReviews: number,
  targetStar: number
): boolean => {
  if (!Number.isInteger(targetStar) || targetStar < 1 || targetStar > 5) {
    return false;
  }
  if (totalReviews <= 0 || !Number.isFinite(averageRating) || averageRating <= 0) {
    return false;
  }
  return Math.round(averageRating) === targetStar;
};

export type VariantWithSnakeStock = Variant & {
  stock_quantity?: number | string;
};

const APPAREL_SIZE_ORDER = new Map<string, number>([
  ["XXS", 1],
  ["XS", 2],
  ["S", 3],
  ["M", 4],
  ["L", 5],
  ["XL", 6],
  ["XXL", 7],
  ["2XL", 8],
  ["3XL", 9],
  ["4XL", 10],
  ["FREESIZE", 11],
  ["ONE SIZE", 12],
]);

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

export const normalizeSearchText = (value: string): string => {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/đ/g, "d")
    .replace(/Đ/g, "D")
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
};

export const getVariantStock = (variant: Variant): number => {
  const withSnake = variant as VariantWithSnakeStock;
  const raw = variant.stockQuantity ?? withSnake.stock_quantity ?? 0;
  const parsed = Number(raw);
  return Number.isFinite(parsed) ? parsed : 0;
};

export const getProductMinPrice = (product: Product): number => {
  if (!product.variants || product.variants.length === 0) return 0;
  const prices = product.variants
    .map((variant) => Number(variant.price))
    .filter((price) => Number.isFinite(price) && price >= 0);
  return prices.length > 0 ? Math.min(...prices) : 0;
};

export const compareProductSizes = (a: string, b: string): number => {
  const upperA = a.trim().toUpperCase();
  const upperB = b.trim().toUpperCase();
  const rankA = APPAREL_SIZE_ORDER.get(upperA);
  const rankB = APPAREL_SIZE_ORDER.get(upperB);

  if (rankA !== undefined && rankB !== undefined) return rankA - rankB;
  if (rankA !== undefined) return -1;
  if (rankB !== undefined) return 1;

  const numA = Number(upperA);
  const numB = Number(upperB);
  if (Number.isFinite(numA) && Number.isFinite(numB)) return numA - numB;

  return upperA.localeCompare(upperB, "vi");
};

export interface ExtractedCatalogFacets {
  sizes: string[];
  colors: string[];
  absoluteMaxPrice: number;
  hasInStock: boolean;
  hasOutOfStock: boolean;
}

export const extractCatalogFacets = (
  products: Product[]
): ExtractedCatalogFacets => {
  const extractedSizes = new Set<string>();
  const extractedColors = new Set<string>();
  let maxP = 0;
  let hasInStock = false;
  let hasOutOfStock = false;

  for (const product of products) {
    for (const variant of product.variants || []) {
      if (variant.size?.trim()) extractedSizes.add(variant.size.trim());
      if (variant.color?.trim()) extractedColors.add(variant.color.trim());

      const vPrice = Number(variant.price) || 0;
      if (vPrice > maxP) maxP = vPrice;

      const vStock = getVariantStock(variant);
      if (vStock > 0) hasInStock = true;
      if (vStock <= 0) hasOutOfStock = true;
    }
  }

  return {
    sizes: Array.from(extractedSizes).sort(compareProductSizes),
    colors: Array.from(extractedColors).sort((a, b) => a.localeCompare(b, "vi")),
    absoluteMaxPrice: maxP > 0 ? maxP : 2000000,
    hasInStock,
    hasOutOfStock,
  };
};

export const filterProducts = (
  products: Product[],
  filters: ProductFilterCriteria,
  reviewSummaries: Record<number, ReviewResponse>,
  ratingsReady = true
): Product[] => {
  const normalizedSearch = normalizeSearchText(filters.search);
  const normalizedFilterSizes = filters.sizes.map((s) => s.trim().toUpperCase());
  const normalizedFilterColors = filters.colors.map((c) => normalizeSearchText(c));

  return products.filter((product) => {
    if (normalizedSearch) {
      const searchableChunks = [
        product.name ?? "",
        product.brandText ?? "",
        product.description ?? "",
        ...(product.variants || []).map((v) => `${v.color ?? ""} ${v.size ?? ""}`),
      ];
      const combined = normalizeSearchText(searchableChunks.join(" "));
      const tokens = normalizedSearch.split(" ");
      const matchesAllTokens = tokens.every((token) => combined.includes(token));
      if (!matchesAllTokens) {
        return false;
      }
    }

    if (filters.exactRating !== null && ratingsReady) {
      const summary = reviewSummaries[product.id];
      const avgRating = summary ? Number(summary.averageRating || 0) : 0;
      const totalReviews = summary ? Number(summary.totalReviews || 0) : 0;
      if (!matchesExactStarRating(avgRating, totalReviews, filters.exactRating)) {
        return false;
      }
    }

    const hasVariantFilters =
      normalizedFilterSizes.length > 0 ||
      normalizedFilterColors.length > 0 ||
      filters.isPriceFiltered ||
      filters.minPrice > 0 ||
      filters.status.length > 0;

    if (!hasVariantFilters) {
      return true;
    }

    const variants = product.variants || [];
    if (variants.length === 0) {
      return false;
    }

    return variants.some((variant) => {
      if (normalizedFilterSizes.length > 0) {
        const variantSize = (variant.size ?? "").trim().toUpperCase();
        if (!normalizedFilterSizes.includes(variantSize)) {
          return false;
        }
      }

      if (normalizedFilterColors.length > 0) {
        const variantColor = normalizeSearchText(variant.color ?? "");
        if (!normalizedFilterColors.includes(variantColor)) {
          return false;
        }
      }

      if (filters.isPriceFiltered || filters.minPrice > 0) {
        const vPrice = Number(variant.price) || 0;
        if (vPrice < filters.minPrice || vPrice > filters.maxPrice) {
          return false;
        }
      }

      if (filters.status.length > 0) {
        const stock = getVariantStock(variant);
        const isInStock = stock > 0;
        const isOutOfStock = stock <= 0;

        const matchesStatus = filters.status.some((status) => {
          if (status === "in-stock") return isInStock;
          if (status === "out-of-stock") return isOutOfStock;
          return false;
        });

        if (!matchesStatus) {
          return false;
        }
      }

      return true;
    });
  });
};

export const sortProducts = (products: Product[], sortOrder: string): Product[] => {
  const sorted = [...products];
  if (sortOrder === "price-asc") {
    sorted.sort((a, b) => getProductMinPrice(a) - getProductMinPrice(b));
  } else if (sortOrder === "price-desc") {
    sorted.sort((a, b) => getProductMinPrice(b) - getProductMinPrice(a));
  }
  return sorted;
};
