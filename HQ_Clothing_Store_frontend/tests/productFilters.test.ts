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
  minRating: null,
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

test("filterProducts applies rating threshold only once review summaries are ready", () => {
  const products: Product[] = [
    makeProduct(1, "Top Rated", [{ id: 1, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
    makeProduct(2, "Low Rated", [{ id: 2, size: "M", color: "Đen", price: 500000, stockQuantity: 1 }]),
  ];

  const reviews: Record<number, ReviewResponse> = {
    1: { averageRating: 4.5, totalReviews: 2, reviews: [] },
    2: { averageRating: 3.2, totalReviews: 1, reviews: [] },
  };

  // While ratings are still loading, do not prematurely hide products
  assert.equal(
    filterProducts(products, { ...DEFAULT_FILTERS, minRating: 4 }, {}, false).length,
    2
  );

  const fourStarsUp = filterProducts(
    products,
    { ...DEFAULT_FILTERS, minRating: 4 },
    reviews,
    true
  );
  assert.deepEqual(
    fourStarsUp.map((p) => p.id),
    [1]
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
