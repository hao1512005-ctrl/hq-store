import { useNavigate, useSearchParams } from "react-router-dom";
import { useState, useMemo, useEffect, useCallback } from "react";
import { ChevronLeft, ChevronRight, LayoutGrid, List } from "lucide-react";
import ProductCard from "../components/ProductCard";
import SidebarFilters, { type FilterState } from "../components/SidebarFilters";
import { useProducts, useCart, useCategories } from "../services/hooks";
import { productApi, type ReviewResponse } from "../services/api";
import { buildCategorySearchParams, parseCategoryIdParam } from "../utils/productFilters";
import { getSafeProductImage, handleProductImageError } from "../utils/imageFallback";

const SORT_OPTIONS = [
  { value: "default", label: "Mặc định" },
  { value: "price-asc", label: "Giá: Thấp đến cao" },
  { value: "price-desc", label: "Giá: Cao đến thấp" },
] as const;

const ProductsPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const categoryId = parseCategoryIdParam(searchParams.get("category"));
  const urlSearch = searchParams.get("search") ?? "";
  const { products, loading, error } = useProducts(categoryId);
  const { categories } = useCategories();
  const { addToCart } = useCart();
  const itemsPerPage = 9;
  const [viewMode, setViewMode] = useState<"grid" | "list">("grid");

  // Filter state
  const [filters, setFilters] = useState<FilterState>({
    search: "",
    sizes: [],
    colors: [],
    minPrice: 0,
    maxPrice: 2000000,
    status: [],
    minRating: null,
  });
  const [currentPage, setCurrentPage] = useState(1);
  const [sortOrder, setSortOrder] = useState<string>("default");

  // Rating summaries from product detail API
  const [productReviewSummaries, setProductReviewSummaries] = useState<Record<number, ReviewResponse>>({});
  const [ratingLoading, setRatingLoading] = useState(false);

  // Fetch rating summaries using the same API as the product detail page
  useEffect(() => {
    if (products.length === 0) return;

    let cancelled = false;
    Promise.all(
      products.map(async (product) => {
        try {
          const summary = await productApi.getReviewSummary(product.id);
          return [product.id, summary] as const;
        } catch (err) {
          console.error(`Error fetching rating summary for product ${product.id}:`, err);
          return [product.id, { averageRating: 0, totalReviews: 0, reviews: [] }] as const;
        }
      })
    )
      .then((summaries) => {
        if (!cancelled) {
          setProductReviewSummaries(Object.fromEntries(summaries));
        }
      })
      .catch((err) => {
        console.error("Error fetching product review summaries:", err);
        if (!cancelled) {
          setProductReviewSummaries({});
        }
      })
      .finally(() => {
        if (!cancelled) {
          setRatingLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [products]);

  const selectedCategory = categories.find((category) => category.id === categoryId);

  // Apply filters to products
  const filteredProducts = useMemo(() => {
    return products.filter(product => {
      if (filters.search.trim()) {
        const term = filters.search.trim().toLowerCase();
        const matchesKeyword =
          (product.name ?? "").toLowerCase().includes(term) ||
          (product.brandText ?? "").toLowerCase().includes(term) ||
          (product.description ?? "").toLowerCase().includes(term);
        if (!matchesKeyword) {
          return false;
        }
      }

      if (filters.minRating !== null && ratingLoading) {
        return true;
      }

      // Lọc đánh giá từ N sao trở lên (>= N)
      if (filters.minRating !== null) {
        const summary = productReviewSummaries[product.id];
        const avgRating = summary ? Number(summary.averageRating || 0) : 0;
        if (avgRating < filters.minRating) {
          return false;
        }
      }

      // Check if any filters are active
      const hasActiveFilters =
        filters.sizes.length > 0 ||
        filters.colors.length > 0 ||
        filters.minPrice > 0 ||
        filters.maxPrice < 2000000 ||
        filters.status.length > 0;

      // If no filters active, show all products
      if (!hasActiveFilters) {
        return true;
      }

      // Check if product has any variants that match the filters
      const hasMatchingVariant = product.variants?.some(variant => {
        // Check size filter
        if (filters.sizes.length > 0 && !filters.sizes.includes(variant.size)) {
          return false;
        }

        // Check color filter
        if (filters.colors.length > 0 && !filters.colors.includes(variant.color)) {
          return false;
        }

        // Check price filter
        if (Number(variant.price) < filters.minPrice || Number(variant.price) > filters.maxPrice) {
          return false;
        }

        // Check status filter based on stock_quantity
        if (filters.status.length > 0) {
          const isInStock = Number(variant.stockQuantity) > 0;
          const isOutOfStock = Number(variant.stockQuantity) === 0;

          const matchesStatus = filters.status.some(status => {
            if (status === "in-stock" && isInStock) return true;
            if (status === "out-of-stock" && isOutOfStock) return true;
            return false;
          });

          if (!matchesStatus) {
            return false;
          }
        }

        return true;
      });

      return hasMatchingVariant ?? false;
    });
  }, [products, filters, productReviewSummaries, ratingLoading]);

  const sortedProducts = useMemo(() => {
    const sorted = [...filteredProducts];
    if (sortOrder === "price-asc") {
      sorted.sort((a, b) => {
        const minPriceA = a.variants?.length ? Math.min(...a.variants.map(v => Number(v.price))) : 0;
        const minPriceB = b.variants?.length ? Math.min(...b.variants.map(v => Number(v.price))) : 0;
        return minPriceA - minPriceB;
      });
    } else if (sortOrder === "price-desc") {
      sorted.sort((a, b) => {
        const minPriceA = a.variants?.length ? Math.min(...a.variants.map(v => Number(v.price))) : 0;
        const minPriceB = b.variants?.length ? Math.min(...b.variants.map(v => Number(v.price))) : 0;
        return minPriceB - minPriceA;
      });
    }
    return sorted;
  }, [filteredProducts, sortOrder]);

  const totalPages = Math.max(1, Math.ceil(sortedProducts.length / itemsPerPage));
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedProducts = useMemo(() => {
    const startIndex = (safeCurrentPage - 1) * itemsPerPage;
    return sortedProducts.slice(startIndex, startIndex + itemsPerPage);
  }, [sortedProducts, safeCurrentPage]);

  const handleFilterChange = useCallback((newFilters: FilterState) => {
    setFilters(newFilters);
    setCurrentPage(1);
  }, []);

  const handleCategoryClick = (id?: number) => {
    setSearchParams(buildCategorySearchParams(searchParams, id));
    setCurrentPage(1);
  };

  if (error) return <div className="h-screen flex items-center justify-center text-red-500 uppercase font-black tracking-tight">Error: {error}</div>;

  return (
            <div className="bg-[#FAF9F6] min-h-screen font-sans px-4 sm:px-6 lg:px-12 py-6 md:py-8">
              <div className="max-w-7xl mx-auto">
                <header className="mb-6">
                  <div className="flex items-center gap-1.5 text-xs text-gray-500 mb-2">
                    <button
                      type="button"
                      onClick={() => navigate("/home")}
                      className="hover:text-black transition-colors cursor-pointer"
                    >
                      Trang chủ
                    </button>
                <span>/</span>
                <span className="text-black font-medium">Sản phẩm</span>
              </div>

                <div className="flex flex-col lg:flex-row lg:justify-between lg:items-center gap-4 pb-5 border-b border-gray-200">
                  <div className="flex flex-wrap items-baseline gap-3">
                    <h1 className="text-3xl font-black text-[#141414] uppercase tracking-tight">
                      SẢN PHẨM
                    </h1>
                    <span className="text-xs sm:text-sm text-gray-500 font-medium">
                      {selectedCategory ? `Danh mục: ${selectedCategory.name}` : "Tất cả sản phẩm"}{" "}
                      ({sortedProducts.length} sản phẩm)
                    </span>
                  </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-medium text-gray-500 mr-1">Sắp xếp:</span>
                        {SORT_OPTIONS.map((option) => (
                          <button
                            key={option.value}
                            type="button"
                            onClick={() => {
                              setSortOrder(option.value);
                              setCurrentPage(1);
                            }}
                            className={`px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer border ${sortOrder === option.value
                                ? "bg-white text-black border-black shadow-xs"
                                : "bg-white/70 text-gray-600 border-gray-200 hover:border-gray-400 hover:text-black"
                              }`}
                          >
                            {option.label}
                          </button>
                        ))}
                      </div>
                    </div>

                    {/* Danh mục sản phẩm + nút đổi Grid/List */}
                    <div className="flex items-center justify-between gap-4 pt-5">
                      <div className="flex gap-2.5 overflow-x-auto scrollbar-hide pb-1">
                        <button
                          onClick={() => handleCategoryClick()}
                          className={`whitespace-nowrap px-5 py-2 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${!categoryId
                              ? "bg-[#141414] text-white shadow-sm"
                              : "bg-white text-gray-700 border border-gray-200 hover:border-black hover:text-black"
                            }`}
                        >
                          Tất cả
                        </button>
                        {categories.map((cat) => (
                          <button
                            key={cat.id}
                            onClick={() => handleCategoryClick(cat.id)}
                            className={`whitespace-nowrap px-5 py-2 rounded-full text-[11px] font-bold uppercase tracking-wider transition-all cursor-pointer ${categoryId === cat.id
                                ? "bg-[#141414] text-white shadow-sm"
                                : "bg-white text-gray-700 border border-gray-200 hover:border-black hover:text-black"
                              }`}
                          >
                            {cat.name}
                          </button>
                        ))}
                      </div>

                      <div className="hidden sm:flex items-center gap-1 bg-white border border-gray-200 rounded-lg p-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => setViewMode("grid")}
                          aria-label="Xem dạng lưới"
                          className={`p-1.5 rounded-md transition-colors cursor-pointer ${viewMode === "grid" ? "bg-black text-white" : "text-gray-500 hover:text-black"
                            }`}
                        >
                          <LayoutGrid size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setViewMode("list")}
                          aria-label="Xem dạng danh sách"
                          className={`p-1.5 rounded-md transition-colors cursor-pointer ${viewMode === "list" ? "bg-black text-white" : "text-gray-500 hover:text-black"
                            }`}
                        >
                          <List size={15} />
                        </button>
                      </div>
                    </div>
                  </header>

                  <div className="flex flex-col lg:flex-row gap-6 lg:gap-8 items-start">
                    <aside className="shrink-0 w-full lg:w-68 lg:sticky lg:top-24">
                      <SidebarFilters
                        products={products}
                        initialSearch={urlSearch}
                        onFilterChange={handleFilterChange}
                        loading={loading}
                      />
                    </aside>

                    <main className="flex-1 w-full min-w-0">
                      {loading ? (
              <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-6">
                {[...Array(6)].map((_, idx) => (
                  <div key={idx} className="aspect-3/4 bg-gray-200/70 animate-pulse rounded-xl" />
                ))}
              </div>
                      ) : sortedProducts.length === 0 ? (
                            <div className="bg-white border border-gray-200 rounded-2xl py-20 px-6 flex items-center justify-center flex-col gap-3">
                              <div className="text-xs font-black uppercase tracking-[0.25em] text-gray-500">
                                Không có sản phẩm phù hợp
                              </div>
                                <p className="text-xs text-gray-400">
                                  Vui lòng thử lại với các bộ lọc hoặc từ khóa khác
                                </p>
                            </div>
                            ) : (
                            <>
                                <div className="text-xs text-gray-500 font-medium mb-4">
                                  Tìm thấy <span className="text-black font-bold">{sortedProducts.length}</span> sản phẩm
                                </div>

                                {viewMode === "grid" ? (
                                  <div className="grid gap-x-6 gap-y-8 grid-cols-1 sm:grid-cols-2 xl:grid-cols-3">
                                    {paginatedProducts.map((item) => (
                                      <div key={item.id} className="transition-transform duration-300">
                                        <ProductCard product={item} onAddToCart={addToCart} />
                                      </div>
                                    ))}
                                  </div>
                                ) : (
                                  <div className="space-y-4">
                                    {paginatedProducts.map((item) => {
                                      const minPrice = item.variants?.length
                                        ? Math.min(...item.variants.map((v) => Number(v.price)))
                                        : 0;
                                      return (
                                        <div
                                          key={item.id}
                                          onClick={() => navigate(`/products/${item.id}`)}
                                          className="flex flex-col sm:flex-row gap-5 bg-white border border-gray-200/80 rounded-2xl p-4 hover:shadow-md transition-all cursor-pointer group"
                                        >
                                          <div className="w-full sm:w-40 aspect-3/4 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                                            <img
                                              src={getSafeProductImage(item.imageUrl)}
                                              onError={handleProductImageError}
                                              alt={item.name}
                                              className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                                            />
                                          </div>
                                          <div className="flex-1 flex flex-col justify-between py-1">
                                            <div>
                                              <p className="text-[10px] font-bold uppercase tracking-widest text-gray-400 mb-1">
                                                {item.brandText || "H&Q"}
                                              </p>
                                              <h3 className="text-base font-bold uppercase text-black mb-2 group-hover:underline">
                                                {item.name}
                                              </h3>
                                              <p className="text-xs text-gray-600 line-clamp-2 leading-relaxed">
                                                {item.description}
                                              </p>
                                            </div>
                                            <div className="flex items-center justify-between pt-4 mt-4 border-t border-gray-100">
                                              <span className="text-base font-bold text-black">
                                                {minPrice.toLocaleString("vi-VN")}đ
                                              </span>
                                              <span className="text-xs font-bold uppercase tracking-wider text-black group-hover:translate-x-1 transition-transform">
                                                Xem chi tiết →
                                              </span>
                                            </div>
                                          </div>
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}

                                {totalPages > 1 && (
                                    <div className="mt-10 flex items-center justify-center gap-2 pb-4">
                                      <button
                                        type="button"
                                        onClick={() => setCurrentPage((page) => Math.max(1, page - 1))}
                                        disabled={safeCurrentPage === 1}
                                        className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:border-black disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer transition-colors"
                                      >
                                        <ChevronLeft size={14} />
                                        <span>Trước</span>
                                      </button>

                                      {Array.from({ length: totalPages }, (_, idx) => idx + 1).map((pageNum) => (
                                        <button
                                          key={pageNum}
                                          type="button"
                                          onClick={() => setCurrentPage(pageNum)}
                                          className={`w-8 h-8 rounded-full text-xs font-bold transition-colors cursor-pointer ${safeCurrentPage === pageNum
                                              ? "bg-[#141414] text-white"
                                              : "text-gray-600 hover:bg-gray-200/70 hover:text-black"
                                            }`}
                                        >
                                          {pageNum}
                                        </button>
                                      ))}

                                      <button
                                        type="button"
                                        onClick={() => setCurrentPage((page) => Math.min(totalPages, page + 1))}
                                        disabled={safeCurrentPage === totalPages}
                                        className="inline-flex items-center gap-1 rounded-full border border-gray-200 bg-white px-4 py-2 text-xs font-semibold text-gray-700 hover:border-black disabled:cursor-not-allowed disabled:opacity-40 cursor-pointer transition-colors"
                                      >
                                        <span>Sau</span>
                                        <ChevronRight size={14} />
                                      </button>
                                    </div>
                )}
                                  </>
                                )}
                          </main>
                        </div>
      </div>
                </div>
                );
};

                export default ProductsPage;