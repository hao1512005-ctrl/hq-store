import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Heart, ShoppingCart } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { toast } from "react-toastify";
import axios from "axios";
import { API_BASE, type Product, type Variant } from "../services/api";
import { useCart, useProducts } from "../services/hooks";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../utils/imageFallback";

type WishlistCardEntry = {
  savedVariantId: number;
  productId: number;
  name: string;
  brandText: string;
  initialColor: string;
  initialSize: string;
  image: string;
  variants: Variant[];
};

const DEFAULT_WISHLIST: number[] = [];

const COLOR_HEX_MAP: Record<string, string> = {
  Trắng: "#FFFFFF",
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
  return COLOR_HEX_MAP[colorName] || "#D4D4D8";
}

function getStoredUserId(): number | null {
  const auth = sessionStorage.getItem("auth");
  if (auth) {
    try {
      const parsed = JSON.parse(auth) as {
        user?: { id?: number; Id?: number };
      };
      return parsed.user?.id || parsed.user?.Id || null;
    } catch {
      return Number(sessionStorage.getItem("userId")) || null;
    }
  }
  return Number(sessionStorage.getItem("userId")) || null;
}

const WishlistPage = () => {
  const navigate = useNavigate();
  const { products, loading, error } = useProducts();
  const { addToCart, isAdding } = useCart();
  const [isAddingAll, setIsAddingAll] = useState(false);

  const [wishlistVariantIds, setWishlistVariantIds] = useState<number[]>(() => {
    if (getStoredUserId()) return DEFAULT_WISHLIST;
    const stored = sessionStorage.getItem("wishlistVariantIds");
    if (stored && stored !== "undefined") {
      try {
        return JSON.parse(stored) as number[];
      } catch (e) {
        console.error("Lỗi parse wishlist", e);
      }
    }
    return DEFAULT_WISHLIST;
  });

  const [selectedVariantByEntry, setSelectedVariantByEntry] = useState<
    Record<number, { color: string; size: string }>
  >({});

  useEffect(() => {
    const userId = getStoredUserId();
    if (!userId) return;

    let cancelled = false;
    axios
      .get(`${API_BASE}/wishlist/${userId}`)
      .then((res) => {
        if (!cancelled) {
          setWishlistVariantIds(res.data);
          sessionStorage.setItem(
            "wishlistVariantIds",
            JSON.stringify(res.data)
          );
        }
      })
      .catch((err) => {
        console.error("Lỗi lấy danh sách yêu thích:", err);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  const wishlistItems = useMemo(() => {
    const items: WishlistCardEntry[] = [];

    products.forEach((product: Product) => {
      (product.variants || []).forEach((variant: Variant) => {
        const variantId = Number(variant.id);
        if (variantId > 0 && wishlistVariantIds.includes(variantId)) {
          items.push({
            savedVariantId: variantId,
            productId: product.id,
            name: product.name,
            brandText: product.brandText || "H&Q",
            initialColor: variant.color,
            initialSize: variant.size,
            image: getSafeProductImage(product.imageUrl),
            variants: product.variants || [],
          });
        }
      });
    });

    return items;
  }, [products, wishlistVariantIds]);

  const getSelectionForEntry = (entry: WishlistCardEntry) => {
    const override = selectedVariantByEntry[entry.savedVariantId];
    const color = override?.color ?? entry.initialColor;
    const size = override?.size ?? entry.initialSize;
    const matchedVariant =
      entry.variants.find((v) => v.color === color && v.size === size) ||
      entry.variants.find((v) => v.color === color) ||
      entry.variants[0];
    return {
      color,
      size: matchedVariant?.size ?? size,
      variant: matchedVariant,
    };
  };

  const handleSelectColor = (entry: WishlistCardEntry, color: string) => {
    const current = getSelectionForEntry(entry);
    const matchesCurrentSize = entry.variants.some(
      (v) => v.color === color && v.size === current.size
    );
    const fallbackVariant = entry.variants.find((v) => v.color === color);
    setSelectedVariantByEntry((prev) => ({
      ...prev,
      [entry.savedVariantId]: {
        color,
        size: matchesCurrentSize
          ? current.size
          : fallbackVariant?.size ?? current.size,
      },
    }));
  };

  const handleSelectSize = (entry: WishlistCardEntry, size: string) => {
    const current = getSelectionForEntry(entry);
    setSelectedVariantByEntry((prev) => ({
      ...prev,
      [entry.savedVariantId]: {
        color: current.color,
        size,
      },
    }));
  };

  const saveWishlist = (variantIds: number[]) => {
    sessionStorage.setItem("wishlistVariantIds", JSON.stringify(variantIds));
    setWishlistVariantIds(variantIds);
    window.dispatchEvent(new Event("wishlistUpdated"));
  };

  const handleRemoveFavorite = async (variantId: number) => {
    const userId = getStoredUserId();

    const updateLocalState = () => {
      saveWishlist(wishlistVariantIds.filter((id) => id !== variantId));
      toast.info("Đã xóa khỏi danh sách yêu thích");
    };

    if (userId) {
      try {
        await axios.delete(`${API_BASE}/wishlist/${userId}/${variantId}`);
        updateLocalState();
      } catch (err) {
        console.error("Lỗi khi xóa khỏi DB:", err);
        toast.error("Lỗi khi xóa khỏi danh sách yêu thích");
      }
    } else {
      updateLocalState();
    }
  };

  const handleAddToCart = async (variantId: number, productName: string) => {
    try {
      await addToCart(variantId, 1);
      toast.success(`Đã thêm "${productName}" vào giỏ hàng!`, {
        icon: <ShoppingCart size={18} className="text-green-500" />,
      });
    } catch {
      toast.error("Không thể thêm vào giỏ hàng. Vui lòng thử lại.");
    }
  };

  const handleAddAllToCart = async () => {
    if (!wishlistItems.length || isAddingAll) return;

    const userId = getStoredUserId();
    if (!userId) {
      toast.info("Vui lòng đăng nhập để thêm sản phẩm vào giỏ hàng!");
      navigate("/auth");
      return;
    }

    const targets = wishlistItems
      .map((entry) => getSelectionForEntry(entry).variant)
      .filter(
        (variant): variant is Variant & { id: number } =>
          Boolean(variant?.id) && Number(variant?.stockQuantity ?? 0) > 0
      );

    if (!targets.length) {
      toast.warning("Hiện chưa có sản phẩm nào còn hàng để thêm vào giỏ.");
      return;
    }

    setIsAddingAll(true);
    let addedCount = 0;

    try {
      for (const target of targets) {
        await addToCart(target.id, 1);
        addedCount += 1;
      }
      if (addedCount > 0) {
        toast.success(`Đã thêm ${addedCount} sản phẩm vào giỏ hàng!`, {
          icon: <ShoppingCart size={18} className="text-green-500" />,
        });
      }
    } catch {
      toast.error(
        addedCount > 0
          ? `Đã thêm ${addedCount} sản phẩm, một số sản phẩm không thể thêm.`
          : "Không thể thêm vào giỏ hàng. Vui lòng thử lại."
      );
    } finally {
      setIsAddingAll(false);
    }
  };

  const handleProductClick = (productId: number) => {
    navigate(`/products/${productId}`);
  };

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-10">
        {/* Page Header */}
        <header className="mb-8 flex flex-col justify-between gap-5 border-b border-neutral-200 pb-6 md:flex-row md:items-end">
          <div>
            <div className="flex flex-wrap items-center gap-3">
              <h1 className="text-3xl font-extrabold uppercase tracking-tight text-neutral-950 sm:text-4xl">
                YÊU THÍCH
              </h1>
              <span className="rounded-full border border-neutral-200 bg-white px-3 py-1 text-xs font-medium text-neutral-600">
                {wishlistItems.length} sản phẩm
              </span>
            </div>
            <p className="mt-2 text-sm text-neutral-600">
              Những thiết kế bạn đã lưu lại để mua sắm sau.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="inline-flex items-center gap-1.5 border-b-2 border-neutral-950 pb-1 text-xs font-bold uppercase tracking-[0.08em] text-neutral-950 transition hover:border-neutral-500 hover:text-neutral-600"
            >
              <span>TIẾP TỤC MUA SẮM</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>

            {wishlistItems.length > 0 && (
              <button
                type="button"
                onClick={handleAddAllToCart}
                disabled={isAddingAll || isAdding}
                className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-5 py-2.5 text-xs font-semibold uppercase tracking-[0.08em] text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                <ShoppingCart className="h-3.5 w-3.5" />
                <span>
                  {isAddingAll ? "ĐANG THÊM..." : "THÊM TẤT CẢ VÀO GIỎ"}
                </span>
              </button>
            )}
          </div>
        </header>

        {loading && (
          <div className="flex justify-center py-20">
            <div className="animate-pulse text-xs font-bold uppercase tracking-[0.25em] text-neutral-400">
              Đang tải dữ liệu...
            </div>
          </div>
        )}

        {error && (
          <p className="py-10 text-center text-sm font-semibold text-red-600">
            {error}
          </p>
        )}

        {!loading && !wishlistItems.length && (
          <div className="rounded-2xl border border-neutral-200 bg-white px-6 py-16 text-center shadow-2xs">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF9F6] text-neutral-400">
              <Heart className="h-5 w-5" />
            </div>
            <p className="text-sm text-neutral-600">
              Danh sách yêu thích của bạn hiện đang trống.
            </p>
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="mt-5 inline-flex items-center gap-2 rounded-full bg-neutral-950 px-7 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
            >
              <span>Khám phá sản phẩm</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        {/* 3-Column Wishlist Grid */}
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {wishlistItems.map((item) => {
            const { color, size, variant } = getSelectionForEntry(item);
            const availableColors = Array.from(
              new Set(item.variants.map((v) => v.color).filter(Boolean))
            );
            const allSizes = Array.from(
              new Set(item.variants.map((v) => v.size).filter(Boolean))
            );
            const availableSizesForColor = item.variants
              .filter((v) => v.color === color)
              .map((v) => v.size);

            const stockQuantity = Number(variant?.stockQuantity ?? 0);
            const inStock = stockQuantity > 0;
            const activePrice = Number(variant?.price ?? 0);
            const targetVariantId = Number(
              variant?.id ?? item.savedVariantId
            );

            return (
              <article
                key={item.savedVariantId}
                className="group flex flex-col justify-between rounded-2xl border border-neutral-200/90 bg-white p-4 shadow-2xs transition hover:shadow-md"
              >
                <div>
                  {/* Card Thumbnail */}
                  <div
                    onClick={() => handleProductClick(item.productId)}
                    className="relative aspect-[4/4.2] w-full cursor-pointer overflow-hidden rounded-xl bg-[#F3F2EE]"
                  >
                    <img
                      src={getSafeProductImage(item.image)}
                      referrerPolicy="no-referrer"
                      onError={handleProductImageError}
                      alt={item.name}
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />

                    <div className="absolute right-3 top-3 flex flex-col items-end gap-1.5">
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation();
                          handleRemoveFavorite(item.savedVariantId);
                        }}
                        aria-label={`Xóa ${item.name} khỏi yêu thích`}
                        title="Xóa khỏi yêu thích"
                        className="flex h-9 w-9 items-center justify-center rounded-full border border-neutral-200/80 bg-white/95 text-red-500 shadow-xs transition hover:scale-105"
                      >
                        <Heart className="h-4 w-4 fill-red-500 text-red-500" />
                      </button>

                      <span className="pointer-events-none rounded-md bg-white/95 px-2 py-0.5 text-[10px] font-medium text-neutral-600 opacity-0 shadow-xs transition group-hover:opacity-100">
                        Xóa
                      </span>
                    </div>
                  </div>

                  {/* Card Details */}
                  <div className="mt-4 space-y-2.5">
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.12em]">
                      <span className="text-neutral-500">{item.brandText}</span>
                      <span className="text-neutral-300">•</span>
                      <span
                        className={
                          inStock ? "text-emerald-700" : "text-red-600"
                        }
                      >
                        {inStock ? "CÒN HÀNG" : "HẾT HÀNG"}
                      </span>
                    </div>

                    <h2
                      onClick={() => handleProductClick(item.productId)}
                      className="cursor-pointer truncate text-base font-bold uppercase tracking-tight text-neutral-950 transition hover:text-neutral-600"
                    >
                      {item.name}
                    </h2>

                    {/* Color Chips */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="mr-1 text-[11px] text-neutral-500">
                        Màu sắc:
                      </span>
                      {availableColors.map((colorName) => {
                        const isSelected = colorName === color;
                        return (
                          <button
                            key={colorName}
                            type="button"
                            onClick={() => handleSelectColor(item, colorName)}
                            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] transition ${
                              isSelected
                                ? "border border-neutral-900 bg-white font-semibold text-neutral-950"
                                : "border border-transparent bg-transparent text-neutral-600 hover:border-neutral-200 hover:bg-neutral-50"
                            }`}
                          >
                            <span
                              className="h-2.5 w-2.5 rounded-full border border-black/20"
                              style={{ backgroundColor: getColorHex(colorName) }}
                            />
                            <span>{colorName}</span>
                          </button>
                        );
                      })}
                    </div>

                    {/* Size Pills */}
                    <div className="flex flex-wrap items-center gap-1.5 text-xs">
                      <span className="mr-1 text-[11px] text-neutral-500">
                        Size:
                      </span>
                      {allSizes.map((sizeName) => {
                        const isAvailable =
                          availableSizesForColor.includes(sizeName);
                        const isSelected = sizeName === size;
                        return (
                          <button
                            key={sizeName}
                            type="button"
                            disabled={!isAvailable}
                            onClick={() => handleSelectSize(item, sizeName)}
                            className={`flex h-7 min-w-7 items-center justify-center rounded-md px-2 text-[11px] font-semibold transition ${
                              isSelected
                                ? "border border-neutral-950 bg-neutral-950 text-white"
                                : "border border-neutral-200 bg-white text-neutral-700 hover:border-neutral-500"
                            } ${
                              !isAvailable
                                ? "cursor-not-allowed line-through opacity-35"
                                : ""
                            }`}
                          >
                            {sizeName}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {/* Price & Bottom Actions */}
                <div className="mt-4 space-y-3 pt-1">
                  <p className="text-lg font-bold tracking-tight text-neutral-950 underline decoration-neutral-400/60 underline-offset-4">
                    {activePrice.toLocaleString("vi-VN")}đ
                  </p>

                  <button
                    type="button"
                    onClick={() => handleAddToCart(targetVariantId, item.name)}
                    disabled={isAdding || isAddingAll || !inStock}
                    className="w-full rounded-full bg-neutral-950 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-600"
                  >
                    {!inStock
                      ? "HẾT HÀNG"
                      : isAdding
                        ? "ĐANG THÊM..."
                        : "THÊM VÀO GIỎ HÀNG"}
                  </button>

                  <button
                    type="button"
                    onClick={() => handleRemoveFavorite(item.savedVariantId)}
                    className="block w-full text-center text-[11px] font-medium text-neutral-400 transition hover:text-red-600"
                  >
                    Xóa khỏi danh sách
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </main>
    </div>
  );
};

export default WishlistPage;
