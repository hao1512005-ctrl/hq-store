import assert from "node:assert/strict";
import test from "node:test";
import type { Product, ReviewResponse } from "../src/services/api.ts";
import {
  compareProductSizes,
  extractCatalogFacets,
  filterProducts,
  normalizeSearchText,
  sortProducts,
  type ProductFilterCriteria,
} from "../src/utils/productFilters.ts";

const makeProduct = (
  id: number,
  name: string,
  variants: Product["variants"],
  brandText = "H&Q"
): Product => ({
  id,
  name,
  brandText,
  imageUrl: "",
  imageSrc: "",
  description: `Mô tả ${name}`,
  variants,
});

const DEFAULT_FILTERS: ProductFilterCriteria = {
  search: "",
  sizes: [],
  colors: [],
  minPrice: 0,
  maxPrice: 2000000,
  isPriceFiltered: false,
  status: [],
  exactRating: null,
};

test("normalizeSearchText strips Vietnamese accents and đ cleanly", () => {
  assert.equal(normalizeSearchText("Áo Khoác Đen Đương Đại"), "ao khoac den duong dai");
  assert.equal(normalizeSearchText("  Xanh   Navy  "), "xanh navy");
});

test("extractCatalogFacets sorts apparel sizes properly and supports snake_case stock", () => {
  const products: Product[] = [
    makeProduct(1, "Jacket", [
      { id: 1, size: "XL", color: "Đen", price: 2500000, stockQuantity: 0 },
      { id: 2, size: "S", color: "Trắng", price: 650000, stockQuantity: 5 },
      { id: 3, size: "M", color: "Xanh Navy", price: 650000, stockQuantity: 0 },
      { id: 4, size: "L", color: "Đen", price: 650000, stockQuantity: 2 },
    ]),
    makeProduct(2, "Trousers", [
      { id: 5, size: "32", color: "Đen", price: 500000, stockQuantity: 0 },
      {
        id: 6,
        size: "30",
        color: "Be",
        price: 500000,
        stockQuantity: undefined as unknown as number,
        ...({ stock_quantity: 4 } as Record<string, unknown>),
      },
    ]),
  ];

  const facets = extractCatalogFacets(products);
  assert.deepEqual(facets.sizes, ["S", "M", "L", "XL", "30", "32"]);
  assert.equal(facets.absoluteMaxPrice, 2500000);
  assert.equal(facets.hasInStock, true);
  assert.equal(facets.hasOutOfStock, true);
  assert.ok(compareProductSizes("S", "L") < 0);
  assert.ok(compareProductSizes("XL", "30") < 0);
});

test("filterProducts supports accent-insensitive keyword search and preserves >2M products when price slider is inactive", () => {
  const products: Product[] = [
    makeProduct(1, "AirSense Áo Khoác Blazer", [
      { id: 1, size: "M", color: "Xanh Navy", price: 2800000, stockQuantity: 3 },
    ]),
    makeProduct(2, "Áo Thun Tối Giản", []),
  ];

  // When isPriceFiltered = false, both >2M and variant-less products remain visible
  const allUnfiltered = filterProducts(products, DEFAULT_FILTERS, {}, true);
  assert.equal(allUnfiltered.length, 2);

  // Accent-insensitive search across name and variant color
  const matched = filterProducts(
    products,
    { ...DEFAULT_FILTERS, search: "ao khoac xanh navy" },
    {},
    true
  );
  assert.deepEqual(
    matched.map((p) => p.id),
    [1]
  );
});

test("filterProducts intersects size, color, price, and stock status on the same variant", () => {
  const products: Product[] = [
    makeProduct(1, "Blazer Mix Stock", [
      { id: 1, size: "S", color: "Đen", price: 650000, stockQuantity: 5 },
      { id: 2, size: "M", color: "Đen", price: 650000, stockQuantity: 0 },
    ]),
    makeProduct(2, "Blazer Available M", [
      { id: 3, size: "M", color: "Đen", price: 450000, stockQuantity: 3 },
    ]),
  ];

  // Size M + Còn hàng must exclude product 1 (its M is out of stock) and return product 2
  const inStockM = filterProducts(
    products,
    {
      ...DEFAULT_FILTERS,
      sizes: ["M"],
      status: ["in-stock"],
    },
    {},
    true
  );
  assert.deepEqual(
    inStockM.map((p) => p.id),
    [2]
  );

  // Active price filter caps at 500k
  const under500k = filterProducts(
    products,
    {
      ...DEFAULT_FILTERS,
      maxPrice: 500000,
      isPriceFiltered: true,
    },
    {},
    true
  );
  assert.deepEqual(
    under500k.map((p) => p.id),
    [2]
  );
});

test("filterProducts matches exact star rating tier without merging higher ratings", () => {
  const products: Product[] = [
    makeProduct(1, "One Star", [{ id: 1, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
    makeProduct(2, "Two Stars", [{ id: 2, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
    makeProduct(3, "Three Stars", [{ id: 3, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
    makeProduct(4, "Four Stars", [{ id: 4, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
    makeProduct(5, "Five Stars Rounded", [{ id: 5, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
    makeProduct(6, "Perfect Five Stars", [{ id: 6, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
    makeProduct(7, "Unrated", [{ id: 7, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
  ];

  const reviews: Record<number, ReviewResponse> = {
    1: { averageRating: 1.2, totalReviews: 2, reviews: [] },
    2: { averageRating: 2.3, totalReviews: 3, reviews: [] },
    3: { averageRating: 3.1, totalReviews: 1, reviews: [] },
    4: { averageRating: 4.4, totalReviews: 5, reviews: [] },
    5: { averageRating: 4.5, totalReviews: 2, reviews: [] },
    6: { averageRating: 5.0, totalReviews: 4, reviews: [] },
    7: { averageRating: 0, totalReviews: 0, reviews: [] },
  };

  // While ratings are still loading, do not prematurely hide products
  assert.equal(
    filterProducts(products, { ...DEFAULT_FILTERS, exactRating: 4 }, {}, false).length,
    7
  );

  // 5 stars: only 4.5..5.0 (ids 5 & 6), not 4.4
  assert.deepEqual(
    filterProducts(products, { ...DEFAULT_FILTERS, exactRating: 5 }, reviews, true).map((p) => p.id),
    [5, 6]
  );

  // 4 stars: only 3.5..4.4 (id 4), excludes 5-star products
  assert.deepEqual(
    filterProducts(products, { ...DEFAULT_FILTERS, exactRating: 4 }, reviews, true).map((p) => p.id),
    [4]
  );

  // 3, 2, 1 stars: strictly separated and excludes unrated product 7
  assert.deepEqual(
    filterProducts(products, { ...DEFAULT_FILTERS, exactRating: 3 }, reviews, true).map((p) => p.id),
    [3]
  );
  assert.deepEqual(
    filterProducts(products, { ...DEFAULT_FILTERS, exactRating: 2 }, reviews, true).map((p) => p.id),
    [2]
  );
  assert.deepEqual(
    filterProducts(products, { ...DEFAULT_FILTERS, exactRating: 1 }, reviews, true).map((p) => p.id),
    [1]
  );

  // Clearing exactRating restores all products
  assert.equal(
    filterProducts(products, { ...DEFAULT_FILTERS, exactRating: null }, reviews, true).length,
    7
  );
});

test("sortProducts orders by numeric minimum variant price ascending/descending", () => {
  const products: Product[] = [
    makeProduct(1, "High", [{ id: 1, size: "M", color: "Đen", price: 900000, stockQuantity: 1 }]),
    makeProduct(2, "Low", [{ id: 2, size: "M", color: "Đen", price: 350000, stockQuantity: 1 }]),
    makeProduct(3, "Mid", [{ id: 3, size: "M", color: "Đen", price: 550000, stockQuantity: 1 }]),
  ];

  assert.deepEqual(
    sortProducts(products, "price-asc").map((p) => p.id),
    [2, 3, 1]
  );
  assert.deepEqual(
    sortProducts(products, "price-desc").map((p) => p.id),
    [1, 3, 2]
  );
});
