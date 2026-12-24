import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router-dom";
import axios from "axios";
import {
  ArrowLeft,
  ArrowUpRight,
  ChevronDown,
  ChevronRight,
  Heart,
  Minus,
  Plus,
  ShoppingBag,
  Star,
  X,
} from "lucide-react";
import { toast } from "react-toastify";
import { API_BASE, productApi, type Category } from "../services/api";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../utils/imageFallback";
import {
  getGalleryViewsForProduct,
  getProductMaterialDetails,
  getProductSizeGuide,
} from "../utils/productGuide";

interface Variant {
  id: number;
  size: string;
  color: string;
  price: number;
  stockQuantity: number;
  sku?: string;
}

interface Product {
  id: number;
  name: string;
  brandText?: string;
  description?: string;
  imageUrl?: string;
  categoryId?: number;
  categoryName?: string;
  variants: Variant[];
}

interface ReviewItem {
  id: number;
  userId: number;
  productId: number;
  rating: number;
  comment?: string;
  createdAt: string;
  userName: string;
}

interface ReviewResponse {
  averageRating: number;
  totalReviews: number;
  reviews: ReviewItem[];
}

const WISHLIST_KEY = "wishlistVariantIds";

const COLOR_HEX_MAP: Record<string, string> = {
  Trắng: "#F5F5F4",
  Đen: "#171717",
  "Xanh Indigo": "#3730A3",
  Be: "#E7DFD1",
  Xám: "#737373",
  "Xanh Navy": "#172554",
  Đỏ: "#DC2626",
  "Xanh Lá": "#15803D",
  "Xanh Rêu": "#3F4E3A",
  Vàng: "#EAB308",
  Hồng: "#F472B6",
  Tím: "#7E22CE",
  Cam: "#EA580C",
  "Xanh Dương": "#2563EB",
  Xanh: "#3B82F6",
  Nâu: "#78350F",
  "Kẻ sọc": "#D4D4D8",
};

function getColorHex(colorName: string): string {
  return COLOR_HEX_MAP[colorName] || "#A3A3A3";
}

function getUserId(): number {
  const rawUserId = Number(sessionStorage.getItem("userId"));
  if (rawUserId > 0) return rawUserId;

  const authRaw = sessionStorage.getItem("auth");
  if (!authRaw) return 0;
  try {
    const parsed = JSON.parse(authRaw) as {
      user?: { id?: number; Id?: number };
    };
    return Number(parsed.user?.id || parsed.user?.Id || 0);
  } catch {
    return 0;
  }
}

function readWishlistIds(): number[] {
  const stored = sessionStorage.getItem(WISHLIST_KEY);
  if (!stored) return [];
  try {
    const parsed = JSON.parse(stored) as unknown;
    return Array.isArray(parsed)
      ? parsed.map((item) => Number(item)).filter((item) => Number.isFinite(item))
      : [];
  } catch {
    return [];
  }
}

function renderStars(rating: number, sizeClass = "h-3.5 w-3.5") {
  const rounded = Math.round(rating);
  return (
    <span
      className="inline-flex items-center gap-0.5"
      aria-label={`${rating} sao`}
    >
      {[1, 2, 3, 4, 5].map((starIndex) => (
        <Star
          key={starIndex}
          className={`${sizeClass} ${starIndex <= rounded
            ? "fill-amber-400 text-amber-400"
            : "fill-neutral-200 text-neutral-200"
            }`}
        />
      ))}
    </span>
  );
}

const ProductDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const location = useLocation();
  const from = (location.state as { from?: string } | null)?.from;

  const [product, setProduct] = useState<Product | null>(null);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loadedProductId, setLoadedProductId] = useState<string | null>(null);
  const [reviewsData, setReviewsData] = useState<ReviewResponse>({
    averageRating: 0,
    totalReviews: 0,
    reviews: [],
  });
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [quantity, setQuantity] = useState<number>(1);
  const [activeImageView, setActiveImageView] = useState<number>(0);
  const [openAccordion, setOpenAccordion] = useState<"details" | "policy" | null>(
    "details"
  );
  const [showSizeGuide, setShowSizeGuide] = useState<boolean>(false);
  const [showReviewForm, setShowReviewForm] = useState<boolean>(false);
  const [wishlistIds, setWishlistIds] = useState<number[]>(readWishlistIds);
  const [error, setError] = useState("");
  const [reviewRating, setReviewRating] = useState<number>(5);
  const [reviewComment, setReviewComment] = useState<string>("");
  const [submittingReview, setSubmittingReview] = useState<boolean>(false);
  const [reviewError, setReviewError] = useState<string>("");
  const [reviewSuccess, setReviewSuccess] = useState<string>("");

  const fetchReviews = async (productId: string) => {
    try {
      const reviewsRes = await axios.get(
        `${API_BASE}/products/${productId}/reviews`
      );
      setReviewsData(reviewsRes.data);
    } catch (err) {
      console.error("Không tải được reviews:", err);
      setReviewsData({
        averageRating: 0,
        totalReviews: 0,
        reviews: [],
      });
    }
  };

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    axios
      .get(`${API_BASE}/products/${id}`)
      .then((productRes) => {
        if (cancelled) return;
        const data = productRes.data as Product;
        setProduct(data);
        setError("");
        setSelectedColor(null);
        setSelectedSize(null);
        setQuantity(1);
        setActiveImageView(0);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error(err);
        setError("Không tải được sản phẩm");
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedProductId(id);
        }
      });

    axios
      .get(`${API_BASE}/products/${id}/reviews`)
      .then((reviewsRes) => {
        if (!cancelled) {
          setReviewsData(reviewsRes.data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          console.error("Không tải được reviews:", err);
          setReviewsData({
            averageRating: 0,
            totalReviews: 0,
            reviews: [],
          });
        }
      });

    productApi
      .getCategories()
      .then((list) => {
        if (!cancelled) {
          setCategories(Array.isArray(list) ? list : []);
        }
      })
      .catch(() => {
        // Ignore category lookup fallback failure
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  useEffect(() => {
    const syncWishlist = () => setWishlistIds(readWishlistIds());
    window.addEventListener("wishlistUpdated", syncWishlist);
    return () => window.removeEventListener("wishlistUpdated", syncWishlist);
  }, []);

  const ratingBreakdown = useMemo(() => {
    const counts = new Map<number, number>([
      [5, 0],
      [4, 0],
      [3, 0],
      [2, 0],
      [1, 0],
    ]);
    for (const review of reviewsData.reviews) {
      const star = Math.min(5, Math.max(1, Math.round(review.rating)));
      counts.set(star, (counts.get(star) || 0) + 1);
    }
    const total = reviewsData.totalReviews || reviewsData.reviews.length;
    return [5, 4, 3, 2, 1].map((star) => {
      const count = counts.get(star) || 0;
      const percentage = total > 0 ? Math.round((count / total) * 100) : 0;
      return { star, count, percentage };
    });
  }, [reviewsData.reviews, reviewsData.totalReviews]);

  const loading = Boolean(id && loadedProductId !== id);

  if (loading) {
    return (
      <div className="bg-[#FAF9F6] py-24 text-center text-sm text-neutral-600">
        Đang tải thông tin sản phẩm...
      </div>
    );
  }
  if (error) {
    return (
      <div className="bg-[#FAF9F6] py-24 text-center text-sm font-medium text-red-600">
        {error}
      </div>
    );
  }
  if (!product) return null;

  const availableColors = Array.from(
    new Set(product.variants.map((v) => v.color))
  );
  const allSizes = Array.from(new Set(product.variants.map((v) => v.size)));

  const availableSizes = selectedColor
    ? product.variants
      .filter((v) => v.color === selectedColor)
      .map((v) => v.size)
    : allSizes;

  const selectedVariant =
    selectedColor && selectedSize
      ? product.variants.find(
        (v) => v.color === selectedColor && v.size === selectedSize
      ) || null
      : null;

  const wishlistTargetVariant = selectedVariant || product.variants[0] || null;
  const isFavorite = wishlistTargetVariant
    ? wishlistIds.includes(wishlistTargetVariant.id)
    : false;
  const isOutOfStock = Boolean(
    selectedVariant && Number(selectedVariant.stockQuantity) <= 0
  );
  const displayPrice = selectedVariant
    ? selectedVariant.price
    : product.variants[0]?.price;
  const mainImageSrc = getSafeProductImage(product.imageUrl);
  const resolvedCategoryName =
    product.categoryName ||
    categories.find((c) => c.id === product.categoryId)?.name ||
    "";
  const productGuideInput = {
    name: product.name,
    categoryName: resolvedCategoryName,
    description: product.description,
    sizes: allSizes,
  };
  const galleryViews = getGalleryViewsForProduct(productGuideInput);
  const sizeGuide = getProductSizeGuide(productGuideInput);
  const materialDetails = getProductMaterialDetails(productGuideInput);

  const handleQuantity = (type: "plus" | "minus") => {
    if (type === "plus") {
      const maxStock = selectedVariant?.stockQuantity || 99;
      if (quantity < maxStock) setQuantity((q) => q + 1);
    } else if (quantity > 1) {
      setQuantity((q) => q - 1);
    }
  };

  const handleToggleFavorite = async () => {
    const userId = getUserId();
    if (!userId) {
      toast.info("Vui lòng đăng nhập để thêm vào yêu thích!");
      navigate("/auth");
      return;
    }

    if (!wishlistTargetVariant?.id) return;
    const variantId = wishlistTargetVariant.id;
    const willAdd = !isFavorite;

    try {
      if (willAdd) {
        await axios.post(`${API_BASE}/wishlist`, { userId, variantId });
        toast.success("Đã thêm vào danh sách yêu thích");
      } else {
        await axios.delete(`${API_BASE}/wishlist/${userId}/${variantId}`);
        toast.info("Đã xóa khỏi danh sách yêu thích");
      }
      const next = willAdd
        ? Array.from(new Set([...wishlistIds, variantId]))
        : wishlistIds.filter((item) => item !== variantId);
      sessionStorage.setItem(WISHLIST_KEY, JSON.stringify(next));
      setWishlistIds(next);
      window.dispatchEvent(new Event("wishlistUpdated"));
    } catch (err) {
      console.error("Lỗi đồng bộ wishlist:", err);
      toast.error("Lỗi khi cập nhật danh sách yêu thích!");
    }
  };

  const validateVariantSelection = (): Variant | null => {
    if (!selectedColor || !selectedSize) {
      toast.warning("Vui lòng chọn màu sắc và kích cỡ!");
      return null;
    }
    if (!selectedVariant) {
      toast.error("Phân loại sản phẩm không hợp lệ!");
      return null;
    }
    if (Number(selectedVariant.stockQuantity) <= 0) {
      toast.warning("Sản phẩm này hiện đã hết hàng!");
      return null;
    }
    return selectedVariant;
  };

  const handleAddToCart = async () => {
    const chosen = validateVariantSelection();
    if (!chosen) return;

    const userId = getUserId();
    if (!userId) {
      toast.info("Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng!");
      navigate("/auth");
      return;
    }

    try {
      await axios.post(`${API_BASE}/cart/add`, {
        userId,
        variantId: chosen.id,
        quantity,
      });

      window.dispatchEvent(new Event("cartUpdated"));
      toast.success("Đã thêm sản phẩm vào giỏ hàng!");
    } catch (err) {
      console.error(err);
      toast.error("Không thể thêm sản phẩm vào giỏ hàng!");
    }
  };

  const handleBuyNow = async () => {
    const chosen = validateVariantSelection();
    if (!chosen) return;

    const userId = getUserId();
    if (!userId) {
      toast.info("Vui lòng đăng nhập để mua sản phẩm!");
      navigate("/auth");
      return;
    }

    try {
      await axios.post(`${API_BASE}/cart/add`, {
        userId,
        variantId: chosen.id,
        quantity,
      });
      const itemPrice = Number(chosen.price);
      navigate("/checkout", {
        state: {
          items: [
            {
              id: chosen.id,
              variantId: chosen.id,
              productId: product.id,
              productName: product.name,
              size: chosen.size,
              color: chosen.color,
              price: itemPrice,
              quantity,
              total: itemPrice * quantity,
              image: product.imageUrl || "",
            },
          ],
          promo: null,
          total: itemPrice * quantity,
        },
      });
    } catch (err) {
      console.error(err);
      toast.error("Không thể chuyển sang thanh toán lúc này!");
    }
  };

  const handleSubmitReview = async (e: FormEvent) => {
    e.preventDefault();
    if (!id) return;

    const userId = getUserId();
    if (!userId) {
      setReviewError("Vui lòng đăng nhập để gửi đánh giá.");
      return;
    }

    setSubmittingReview(true);
    setReviewError("");
    setReviewSuccess("");

    try {
      await axios.post(`${API_BASE}/Reviews`, {
        userId,
        productId: product.id,
        rating: reviewRating,
        comment: reviewComment.trim(),
      });
      setReviewSuccess("Cảm ơn bạn đã gửi đánh giá sản phẩm!");
      setReviewComment("");
      setReviewRating(5);
      await fetchReviews(id);
    } catch (err) {
      if (axios.isAxiosError(err)) {
        setReviewError(
          (err.response?.data as { message?: string } | undefined)?.message ||
          "Không thể gửi đánh giá."
        );
      } else {
        setReviewError("Không thể gửi đánh giá.");
      }
    } finally {
      setSubmittingReview(false);
    }
  };

  const scrollToReviews = () => {
    const el = document.getElementById("product-reviews");
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  return (
    <div className="bg-[#FAF9F6] text-neutral-900">
      {/* Top Back & Breadcrumb Bar */}
      <div className="border-b border-neutral-200/80 bg-[#FAF9F6]">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-4 px-4 py-3.5 sm:px-6 lg:px-10">
          <button
            type="button"
            onClick={() => {
              if (from === "cart") navigate("/cart");
              else if (from === "products") navigate("/products");
              else navigate(-1);
            }}
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-neutral-800 transition hover:text-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Trở lại</span>
          </button>

          <span className="h-3.5 w-px bg-neutral-300" aria-hidden="true" />

          <nav
            aria-label="Breadcrumb"
            className="flex flex-wrap items-center gap-1.5 text-xs text-neutral-500"
          >
            <Link to="/" className="transition hover:text-neutral-900">
              Trang chủ
            </Link>
            <span>/</span>
            <Link to="/products" className="transition hover:text-neutral-900">
              Sản phẩm
            </Link>
            <span>/</span>
            <span>{product.brandText || "H&Q"}</span>
            <span>/</span>
            <span className="font-medium text-neutral-900">{product.name}</span>
          </nav>
        </div>
      </div>

      {/* Main Showcase */}
      <section className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-10 lg:px-10">
        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left Gallery */}
          <div className="flex flex-col-reverse gap-3.5 sm:flex-row lg:col-span-6">
            <div className="flex gap-2.5 sm:w-20 sm:shrink-0 sm:flex-col">
              {galleryViews.map((view, index) => (
                <button
                  key={view.id}
                  type="button"
                  onClick={() => setActiveImageView(index)}
                  aria-label={`Xem góc ${view.label}`}
                  className={`aspect-square w-16 shrink-0 overflow-hidden rounded-xl bg-white transition sm:w-full ${activeImageView === index
                    ? "border-2 border-neutral-950 shadow-xs"
                    : "border border-neutral-200 opacity-75 hover:opacity-100"
                    }`}
                >
                  <img
                    src={mainImageSrc}
                    referrerPolicy="no-referrer"
                    onError={handleProductImageError}
                    alt={`${product.name} - ${view.label}`}
                    className={`h-full w-full object-cover ${view.imgClass}`}
                  />
                </button>
              ))}
            </div>

            <div className="relative flex-1 overflow-hidden rounded-2xl border border-neutral-200/80 bg-[#F2F1EC]">
              <div className="aspect-[4/4.35] w-full overflow-hidden">
                <img
                  src={mainImageSrc}
                  referrerPolicy="no-referrer"
                  onError={handleProductImageError}
                  alt={product.name}
                  className={`h-full w-full object-cover transition-transform duration-500 ${galleryViews[activeImageView]?.imgClass || "object-center"
                    }`}
                />
              </div>

              <button
                type="button"
                onClick={handleToggleFavorite}
                aria-label="Yêu thích sản phẩm"
                className="absolute right-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-neutral-200/80 bg-white/95 text-neutral-700 shadow-xs transition hover:scale-105 hover:text-black"
              >
                <Heart
                  className={`h-4 w-4 ${isFavorite ? "fill-red-500 text-red-500" : ""
                    }`}
                />
              </button>
            </div>
          </div>

          {/* Right Product Info & Actions */}
          <div className="space-y-5 lg:col-span-6">
            <div className="space-y-2">
              <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-neutral-500">
                {product.brandText || "H&Q"} • BỘ SƯU TẬP ĐƯƠNG ĐẠI
              </p>

              <h1 className="text-2xl font-extrabold uppercase tracking-tight text-neutral-950 sm:text-3xl">
                {product.name}
              </h1>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
                <div className="flex items-center gap-2 text-xs text-neutral-700">
                  {renderStars(reviewsData.averageRating)}
                  <span className="font-semibold text-neutral-900">
                    {reviewsData.averageRating.toFixed(1)}
                  </span>
                  <span className="text-neutral-500">
                    ({reviewsData.totalReviews} đánh giá)
                  </span>
                </div>

                <button
                  type="button"
                  onClick={scrollToReviews}
                  className="text-xs font-medium text-neutral-700 underline underline-offset-4 transition hover:text-black"
                >
                  Xem {reviewsData.totalReviews} đánh giá
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-baseline gap-3">
              <p className="text-2xl font-bold tracking-tight text-neutral-950 underline decoration-neutral-400/70 underline-offset-4 sm:text-3xl">
                {displayPrice !== undefined
                  ? `${Number(displayPrice).toLocaleString("vi-VN")}đ`
                  : "Liên hệ"}
              </p>
              {selectedVariant && !isOutOfStock && (
                <span className="text-xs font-medium text-emerald-700">
                  Còn {selectedVariant.stockQuantity} sản phẩm
                </span>
              )}
              {isOutOfStock && (
                <span className="text-xs font-semibold uppercase tracking-wider text-red-600">
                  Hết hàng
                </span>
              )}
            </div>

            {product.description && (
              <p className="max-w-xl text-sm leading-relaxed text-neutral-600">
                {product.description}
              </p>
            )}

            {/* Color Swatches */}
            <div className="space-y-2.5 pt-1">
              <div className="flex items-center gap-2 text-xs">
                <span className="font-semibold text-neutral-900">Màu sắc:</span>
                <span className="text-neutral-600">
                  {selectedColor || "Chọn màu sắc"}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-4">
                {availableColors.map((color) => {
                  const active = selectedColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => {
                        setSelectedColor(color);
                        if (
                          selectedSize &&
                          !product.variants.some(
                            (v) => v.color === color && v.size === selectedSize
                          )
                        ) {
                          setSelectedSize(null);
                        }
                      }}
                      className="group inline-flex items-center gap-2 text-xs transition"
                    >
                      <span
                        className={`flex h-7 w-7 items-center justify-center rounded-full border transition ${active
                          ? "border-2 border-neutral-950 p-0.5"
                          : "border-neutral-300 group-hover:border-neutral-600"
                          }`}
                      >
                        <span
                          className="h-full w-full rounded-full border border-black/10"
                          style={{ backgroundColor: getColorHex(color) }}
                        />
                      </span>
                      <span
                        className={
                          active
                            ? "font-semibold text-neutral-950"
                            : "text-neutral-600 group-hover:text-neutral-950"
                        }
                      >
                        {color}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Size Selector */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="font-semibold text-neutral-900">
                  Kích thước:
                  {selectedSize ? (
                    <span className="ml-1.5 font-normal text-neutral-600">
                      {selectedSize}
                    </span>
                  ) : null}
                </span>

                <button
                  type="button"
                  onClick={() => setShowSizeGuide(true)}
                  className="inline-flex items-center gap-1 font-medium text-neutral-700 underline underline-offset-4 transition hover:text-black"
                >
                  <span>Hướng dẫn chọn size</span>
                  <ArrowUpRight className="h-3.5 w-3.5" />
                </button>
              </div>

              <div className="flex flex-wrap gap-2">
                {allSizes.map((size) => {
                  const isAvailable =
                    !selectedColor || availableSizes.includes(size);
                  const active = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => isAvailable && setSelectedSize(size)}
                      disabled={!isAvailable}
                      className={`h-10 min-w-11 rounded-lg px-3.5 text-xs font-semibold transition ${active
                        ? "border-2 border-neutral-950 bg-white text-neutral-950 shadow-2xs"
                        : "border border-neutral-300 bg-white text-neutral-700 hover:border-neutral-700"
                        } ${!isAvailable ? "cursor-not-allowed line-through opacity-40" : ""}`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Quantity & Action Buttons */}
            <div className="flex flex-wrap items-center gap-3 pt-2 sm:flex-nowrap">
              <div className="inline-flex h-11 items-center rounded-full border border-neutral-300 bg-white px-1.5">
                <button
                  type="button"
                  onClick={() => handleQuantity("minus")}
                  aria-label="Giảm số lượng"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-700 transition hover:bg-neutral-100"
                >
                  <Minus className="h-3.5 w-3.5" />
                </button>
                <span className="w-8 text-center text-xs font-semibold text-neutral-950">
                  {quantity}
                </span>
                <button
                  type="button"
                  onClick={() => handleQuantity("plus")}
                  aria-label="Tăng số lượng"
                  className="flex h-8 w-8 items-center justify-center rounded-full text-neutral-700 transition hover:bg-neutral-100"
                >
                  <Plus className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                type="button"
                onClick={handleAddToCart}
                disabled={isOutOfStock}
                className={`inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-full px-6 text-xs font-semibold uppercase tracking-[0.12em] text-white transition ${isOutOfStock
                  ? "cursor-not-allowed bg-neutral-400"
                  : "bg-neutral-950 hover:bg-neutral-800"
                  }`}
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{isOutOfStock ? "HẾT HÀNG" : "THÊM VÀO GIỎ HÀNG"}</span>
              </button>

              <button
                type="button"
                onClick={handleBuyNow}
                disabled={isOutOfStock}
                className={`inline-flex h-11 items-center justify-center rounded-full border px-6 text-xs font-semibold uppercase tracking-[0.12em] transition ${isOutOfStock
                  ? "cursor-not-allowed border-neutral-300 bg-neutral-100 text-neutral-400"
                  : "border-neutral-900 bg-white text-neutral-950 hover:bg-neutral-950 hover:text-white"
                  }`}
              >
                MUA NGAY
              </button>
            </div>

            {/* Detail & Policy Accordions */}
            <div className="divide-y divide-neutral-200 border-t border-neutral-200 pt-1">
              <div className="py-3.5">
                <button
                  type="button"
                  onClick={() =>
                    setOpenAccordion(
                      openAccordion === "details" ? null : "details"
                    )
                  }
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-semibold text-neutral-900">
                    Chi tiết sản phẩm &amp; Chất liệu
                  </span>
                  {openAccordion === "details" ? (
                    <ChevronDown className="h-4 w-4 text-neutral-600" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-neutral-600" />
                  )}
                </button>
                {openAccordion === "details" && (
                  <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-neutral-600">
                    <p>{materialDetails.summary}</p>
                    <ul className="list-disc space-y-1 pl-4 text-neutral-600">
                      {materialDetails.highlights.map((line) => (
                        <li key={line}>{line}</li>
                      ))}
                      <li>{materialDetails.careNote}</li>
                    </ul>
                    {selectedVariant?.sku && (
                      <p className="pt-0.5 font-mono text-[11px] text-neutral-500">
                        SKU: {selectedVariant.sku}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="py-3.5">
                <button
                  type="button"
                  onClick={() =>
                    setOpenAccordion(openAccordion === "policy" ? null : "policy")
                  }
                  className="flex w-full items-center justify-between text-left"
                >
                  <span className="text-xs font-semibold text-neutral-900">
                    Chính sách đổi trả &amp; Giao hàng
                  </span>
                  {openAccordion === "policy" ? (
                    <ChevronDown className="h-4 w-4 text-neutral-600" />
                  ) : (
                    <ChevronRight className="h-4 w-4 text-neutral-600" />
                  )}
                </button>
                {openAccordion === "policy" && (
                  <div className="mt-2 space-y-1.5 text-xs leading-relaxed text-neutral-600">
                    <p>Đổi trả 7 ngày miễn phí, giao hàng hỏa tốc 24h.</p>
                    <div className="flex flex-wrap gap-4 pt-0.5">
                      <Link
                        to="/refund-policy"
                        className="font-medium text-neutral-900 underline underline-offset-4"
                      >
                        Xem chính sách đổi trả
                      </Link>
                      <Link
                        to="/shipping-policy"
                        className="font-medium text-neutral-900 underline underline-offset-4"
                      >
                        Xem chính sách giao hàng
                      </Link>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Product Reviews Section */}
      <section
        id="product-reviews"
        className="border-t border-neutral-200 bg-[#FAF9F6] py-10 md:py-14"
      >
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-10">
          <div className="mb-8 flex flex-wrap items-center justify-between gap-4">
            <div className="flex flex-wrap items-center gap-3">
              <h2 className="text-lg font-extrabold uppercase tracking-tight text-neutral-950 sm:text-xl">
                ĐÁNH GIÁ SẢN PHẨM
              </h2>
              <div className="flex items-center gap-2 text-xs">
                {renderStars(reviewsData.averageRating)}
                <span className="font-semibold text-neutral-900">
                  {reviewsData.averageRating.toFixed(1)}
                </span>
                <span className="text-neutral-500">
                  ({reviewsData.totalReviews} đánh giá)
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setShowReviewForm((prev) => !prev)}
              className="rounded-full border border-neutral-300 bg-white px-4 py-2 text-xs font-semibold text-neutral-900 transition hover:border-neutral-950"
            >
              {showReviewForm ? "Đóng biểu mẫu" : "+ Viết đánh giá của bạn"}
            </button>
          </div>

          <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Summary Rating Card */}
            <div className="rounded-2xl border border-neutral-200 bg-white p-6 lg:col-span-4">
              <div className="flex items-center justify-between gap-3">
                <p className="text-3xl font-bold tracking-tight text-neutral-950">
                  {reviewsData.averageRating.toFixed(1)}
                  <span className="text-lg font-medium text-neutral-500">
                    {" "}
                    / 5
                  </span>
                </p>
                {renderStars(reviewsData.averageRating, "h-4 w-4")}
              </div>
              <p className="mt-1.5 text-xs text-neutral-500">
                Dựa trên {reviewsData.totalReviews} đánh giá từ khách hàng đã
                trải nghiệm sản phẩm.
              </p>

              <div className="mt-5 space-y-2.5">
                {ratingBreakdown.map((item) => (
                  <div
                    key={item.star}
                    className="flex items-center gap-2.5 text-xs text-neutral-600"
                  >
                    <span className="w-9 shrink-0 font-medium">
                      {item.star} sao
                    </span>
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-neutral-100">
                      <div
                        className="h-full rounded-full bg-neutral-900 transition-all"
                        style={{ width: `${item.percentage}%` }}
                      />
                    </div>
                    <span className="w-8 text-right text-[11px] text-neutral-500">
                      {item.count}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Review Form & List */}
            <div className="space-y-4 lg:col-span-8">
              {showReviewForm && (
                <form
                  onSubmit={handleSubmitReview}
                  className="space-y-4 rounded-2xl border border-neutral-200 bg-white p-6"
                >
                  <h3 className="text-sm font-bold uppercase tracking-wide text-neutral-950">
                    Viết đánh giá của bạn
                  </h3>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-neutral-700">
                      Chọn số sao
                    </label>
                    <div className="flex items-center gap-1.5">
                      {[1, 2, 3, 4, 5].map((star) => (
                        <button
                          key={star}
                          type="button"
                          onClick={() => setReviewRating(star)}
                          className="p-0.5 transition-transform hover:scale-110"
                          aria-label={`${star} sao`}
                        >
                          <Star
                            className={`h-6 w-6 ${star <= reviewRating
                              ? "fill-amber-400 text-amber-400"
                              : "fill-neutral-200 text-neutral-200"
                              }`}
                          />
                        </button>
                      ))}
                      <span className="ml-2 text-xs font-medium text-neutral-600">
                        {reviewRating}/5 sao
                      </span>
                    </div>
                  </div>

                  <div>
                    <label className="mb-2 block text-xs font-semibold text-neutral-700">
                      Nhận xét
                    </label>
                    <textarea
                      rows={3}
                      value={reviewComment}
                      onChange={(e) => setReviewComment(e.target.value)}
                      placeholder="Chia sẻ cảm nhận của bạn về phom dáng, chất liệu..."
                      className="w-full rounded-xl border border-neutral-300 bg-[#FAF9F6] p-3 text-sm outline-none transition focus:border-neutral-950 focus:bg-white"
                    />
                  </div>

                  {reviewError && (
                    <p className="text-xs font-medium text-red-600">
                      {reviewError}
                    </p>
                  )}
                  {reviewSuccess && (
                    <p className="text-xs font-medium text-emerald-700">
                      {reviewSuccess}
                    </p>
                  )}

                  <div className="flex items-center gap-3">
                    <button
                      type="submit"
                      disabled={submittingReview}
                      className="rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {submittingReview ? "Đang gửi..." : "Gửi đánh giá"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowReviewForm(false)}
                      className="rounded-full border border-neutral-300 px-4 py-2 text-xs font-medium text-neutral-700 hover:border-neutral-900"
                    >
                      Hủy
                    </button>
                  </div>
                </form>
              )}

              {reviewsData.reviews.length === 0 ? (
                <div className="rounded-2xl border border-neutral-200 bg-white p-8 text-center text-sm text-neutral-500">
                  Chưa có đánh giá nào. Hãy là người đầu tiên đánh giá sản phẩm
                  này.
                </div>
              ) : (
                reviewsData.reviews.map((review) => (
                  <article
                    key={review.id}
                    className="rounded-2xl border border-neutral-200 bg-white p-5"
                  >
                    <div className="flex items-center justify-between gap-4">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <p className="text-sm font-bold text-neutral-950">
                          {review.userName}
                        </p>
                        {renderStars(review.rating)}
                        <span className="text-xs font-semibold text-neutral-700">
                          {review.rating.toFixed(1)}
                        </span>
                      </div>
                      <span className="text-xs text-neutral-400">
                        {new Date(review.createdAt).toLocaleDateString("vi-VN")}
                      </span>
                    </div>
                    {review.comment && (
                      <p className="mt-2.5 text-sm leading-relaxed text-neutral-700">
                        {review.comment}
                      </p>
                    )}
                  </article>
                ))
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Size Guide Modal */}
      {showSizeGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          onClick={() => setShowSizeGuide(false)}
        >
          <div
            className="w-full max-w-lg overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="flex items-center justify-between border-b border-neutral-200 px-6 py-4">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.16em] text-neutral-500">
                  {sizeGuide.eyebrow}
                </p>
                <h3 className="mt-0.5 text-base font-bold text-neutral-950">
                  {sizeGuide.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setShowSizeGuide(false)}
                aria-label="Đóng bảng size"
                className="rounded-full p-2 text-neutral-500 transition hover:bg-neutral-100 hover:text-neutral-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-6">
              <div className="overflow-hidden rounded-xl border border-neutral-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#FAF9F6] font-semibold uppercase tracking-wider text-neutral-700">
                    <tr>
                      {sizeGuide.headers.map((header) => (
                        <th key={header} className="px-4 py-3">
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-neutral-200 text-neutral-700">
                    {sizeGuide.rows.map((row) => (
                      <tr key={row[0]}>
                        <td className="px-4 py-2.5 font-bold text-neutral-950">
                          {row[0]}
                        </td>
                        {row.slice(1).map((cell, idx) => (
                          <td key={idx} className="px-4 py-2.5">
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <p className="mt-4 text-xs leading-relaxed text-neutral-500">
                {sizeGuide.note}
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

export default ProductDetailPage;
