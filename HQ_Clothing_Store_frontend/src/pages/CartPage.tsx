import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import {
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  Gift,
  Heart,
  Minus,
  Plus,
  RefreshCw,
  ShieldCheck,
  ShoppingBag,
  Tag,
  Ticket,
  Trash2,
  X,
  Zap,
} from "lucide-react";
import { toast } from "react-toastify";
import { confirmDialog } from "../utils/notify";
import { API_BASE, cartApi, productApi, promotionsApi, type Variant } from "../services/api";
import type { PromotionItem, PromotionValidationResult } from "../services/api";
import { PromoSelectionModal } from "../components/PromoSelectionModal";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../utils/imageFallback";
import { compareProductSizes } from "../utils/productFilters";
import { calculateShippingFee, FREE_SHIPPING_THRESHOLD } from "../utils/shipping";

interface CartVariantOption {
  id: number;
  size: string;
  color: string;
  price: number;
  stockQuantity: number;
}

interface CartItem {
  id: number;
  variantId: number;
  productId: number;
  productName: string;
  size: string;
  color: string;
  price: number;
  quantity: number;
  total: number;
  image: string;
  stockQuantity?: number;
  availableVariants?: CartVariantOption[];
}

interface CartResponse {
  cartId: number;
  items: CartItem[];
}

const WISHLIST_KEY = "wishlistVariantIds";

function readStoredWishlist(): number[] {
  const raw = sessionStorage.getItem(WISHLIST_KEY);
  if (!raw || raw === "undefined") return [];
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.map((id) => Number(id)).filter((id) => Number.isFinite(id))
      : [];
  } catch {
    return [];
  }
}

function readInitialPromo(): PromotionValidationResult | null {
  const stored = sessionStorage.getItem("selectedPromo");
  if (!stored) return null;
  try {
    return JSON.parse(stored) as PromotionValidationResult;
  } catch {
    sessionStorage.removeItem("selectedPromo");
    return null;
  }
}

const CartPage = () => {
  const navigate = useNavigate();
  const initialPromo = useMemo(() => readInitialPromo(), []);

  const [cart, setCart] = useState<CartResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [promoCode, setPromoCode] = useState(initialPromo?.code || "");
  const [promoMessage, setPromoMessage] = useState(
    initialPromo ? `Mã ${initialPromo.code} đã được áp dụng.` : ""
  );
  const [promoResult, setPromoResult] =
    useState<PromotionValidationResult | null>(initialPromo);
  const [isApplyingPromo, setIsApplyingPromo] = useState(false);
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [showPromoModal, setShowPromoModal] = useState(false);
  const [selectedItems, setSelectedItems] = useState<number[]>([]);
  const [wishlistIds, setWishlistIds] = useState<number[]>(readStoredWishlist);
  const [giftWrap, setGiftWrap] = useState(false);
  const [quantityDrafts, setQuantityDrafts] = useState<Record<number, string>>(
    {}
  );
  const [updatingVariantId, setUpdatingVariantId] = useState<number | null>(
    null
  );
  const [fallbackVariantsByProduct, setFallbackVariantsByProduct] = useState<
    Record<number, CartVariantOption[]>
  >({});

  const userId = Number(sessionStorage.getItem("userId"));

  useEffect(() => {
    if (!userId) {
      navigate("/auth");
      return;
    }

    let cancelled = false;

    axios
      .get(`${API_BASE}/cart/${userId}`)
      .then((res) => {
        if (!cancelled) {
          setCart(res.data);
          const items = (res.data?.items || []) as CartItem[];
          const missingVariants = items.some(
            (i) => !i.availableVariants || i.availableVariants.length === 0
          );
          if (missingVariants && items.length > 0) {
            productApi
              .getAll()
              .then((allProducts) => {
                if (cancelled) return;
                const map: Record<number, CartVariantOption[]> = {};
                for (const p of allProducts) {
                  map[p.id] = (p.variants || []).map((v: Variant) => ({
                    id: Number(v.id ?? 0),
                    size: v.size,
                    color: v.color,
                    price: Number(v.price),
                    stockQuantity: Number(v.stockQuantity),
                  }));
                }
                setFallbackVariantsByProduct(map);
              })
              .catch(() => {
                // Keep empty fallback
              });
          }
        }
      })
      .catch((err) => {
        console.error("Lỗi lấy cart:", err);
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    promotionsApi
      .getAll()
      .then((data) => {
        if (!cancelled) {
          setPromotions(data);
          const storedPromo = readInitialPromo();
          if (
            storedPromo?.code?.trim().toUpperCase() === "WELCOME2026" &&
            !data.some((p) => p.code.trim().toUpperCase() === "WELCOME2026")
          ) {
            setPromoCode("");
            setPromoResult(null);
            setPromoMessage("");
            sessionStorage.removeItem("selectedPromo");
          }
        }
      })
      .catch((err) => {
        console.error("Lỗi lấy danh sách mã giảm giá:", err);
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, userId]);

  const handleQuantity = async (id: number, newQuantity: number) => {
    if (!cart) return;

    const targetItem = cart.items.find((item) => item.id === id);
    if (!targetItem) return;

    const qty = Math.max(Math.floor(newQuantity), 1);
    if (targetItem.stockQuantity !== undefined && qty > targetItem.stockQuantity) {
      toast.error(
        `Số lượng trong kho không đủ! Chỉ còn ${targetItem.stockQuantity} sản phẩm.`
      );
      setQuantityDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      return;
    }

    try {
      await cartApi.updateQuantity(id, qty);
      const updatedItems = cart.items.map((item) =>
        item.id === id
          ? { ...item, quantity: qty, total: qty * item.price }
          : item
      );
      setCart({ ...cart, items: updatedItems });
      setQuantityDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      window.dispatchEvent(new Event("cartUpdated"));
    } catch (err) {
      setQuantityDrafts((prev) => {
        const next = { ...prev };
        delete next[id];
        return next;
      });
      if (axios.isAxiosError(err)) {
        toast.error(
          (err.response?.data as { message?: string } | undefined)?.message ||
            "Không thể cập nhật số lượng sản phẩm."
        );
      } else {
        toast.error("Không thể cập nhật số lượng sản phẩm.");
      }
    }
  };

  const commitQuantityDraft = (item: CartItem) => {
    const raw = quantityDrafts[item.id];
    if (raw === undefined) return;
    const parsed = Number(raw.trim());
    if (!Number.isFinite(parsed) || Math.floor(parsed) < 1) {
      setQuantityDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      return;
    }
    const clamped = Math.floor(parsed);
    if (clamped === item.quantity) {
      setQuantityDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        return next;
      });
      return;
    }
    void handleQuantity(item.id, clamped);
  };

  const handleVariantChange = async (
    item: CartItem,
    nextVariant: CartVariantOption
  ) => {
    if (!cart || nextVariant.id === item.variantId) return;
    if (updatingVariantId === item.id) return;

    setUpdatingVariantId(item.id);
    try {
      const result = await cartApi.changeVariant(item.id, nextVariant.id);
      const cartRes = await axios.get<CartResponse>(`${API_BASE}/cart/${userId}`);
      setCart(cartRes.data);
      setQuantityDrafts((prev) => {
        const next = { ...prev };
        delete next[item.id];
        delete next[result.targetCartItemId];
        return next;
      });

      if (result.merged) {
        setSelectedItems((prev) => {
          const wasOldSelected = prev.includes(item.id);
          const filtered = prev.filter((id) => id !== item.id);
          if (wasOldSelected && !filtered.includes(result.targetCartItemId)) {
            return [...filtered, result.targetCartItemId];
          }
          return filtered;
        });
        toast.success(
          `Đã gộp "${item.productName}" trùng màu/size (tổng SL: ${result.quantity}).`
        );
      } else {
        toast.success("Đã cập nhật màu sắc / kích cỡ!");
      }
      window.dispatchEvent(new Event("cartUpdated"));
    } catch (err) {
      if (axios.isAxiosError(err)) {
        toast.error(
          (err.response?.data as { message?: string } | undefined)?.message ||
            "Không thể đổi phân loại sản phẩm."
        );
      } else {
        toast.error("Không thể đổi phân loại sản phẩm.");
      }
    } finally {
      setUpdatingVariantId(null);
    }
  };

  const handleRemove = async (id: number) => {
    const confirmDelete = await confirmDialog({
      title: "Xóa sản phẩm",
      message: "Bạn có muốn xóa sản phẩm này khỏi giỏ hàng không?",
      confirmText: "Xóa",
      cancelText: "Giữ lại",
      variant: "danger",
    });
    if (!confirmDelete) return;

    try {
      await cartApi.remove(id);
      if (!cart) return;
      const updatedItems = cart.items.filter((item) => item.id !== id);
      setCart({ ...cart, items: updatedItems });
      setSelectedItems((prev) => prev.filter((itemId) => itemId !== id));
      toast.success("Đã xóa sản phẩm khỏi giỏ hàng.");
      window.dispatchEvent(new Event("cartUpdated"));
    } catch (err) {
      console.error("Lỗi xóa sản phẩm:", err);
      toast.error("Không thể xóa sản phẩm khỏi giỏ hàng.");
    }
  };

  const handleClearSelection = () => {
    if (selectedItems.length === 0) return;
    setSelectedItems([]);
  };

  const handleSaveToWishlist = async (variantId: number) => {
    if (!userId) {
      navigate("/auth");
      return;
    }

    const exists = wishlistIds.includes(variantId);
    if (exists) {
      toast.info("Sản phẩm này đã có trong danh sách yêu thích.");
      return;
    }

    try {
      await axios.post(`${API_BASE}/wishlist`, { userId, variantId });
      const next = Array.from(new Set([...wishlistIds, variantId]));
      sessionStorage.setItem(WISHLIST_KEY, JSON.stringify(next));
      setWishlistIds(next);
      window.dispatchEvent(new Event("wishlistUpdated"));
      toast.success("Đã lưu vào danh sách yêu thích!");
    } catch (err) {
      console.error("Lỗi thêm wishlist:", err);
      toast.error("Không thể lưu vào danh sách yêu thích.");
    }
  };

  const toggleSelectItem = (id: number) => {
    setSelectedItems((prev) =>
      prev.includes(id)
        ? prev.filter((itemId) => itemId !== id)
        : [...prev, id]
    );
  };

  const toggleSelectAll = () => {
    if (!cart) return;

    if (selectedItems.length === cart.items.length) {
      setSelectedItems([]);
    } else {
      setSelectedItems(cart.items.map((item) => item.id));
    }
  };

  const handleApplyPromo = async () => {
    if (!promoCode.trim()) {
      setPromoMessage("Vui lòng nhập mã giảm giá.");
      return;
    }

    setIsApplyingPromo(true);
    try {
      const result = await promotionsApi.validateCode(promoCode.trim());
      setPromoResult(result);
      setPromoMessage(`Áp dụng mã ${result.code} thành công!`);
      sessionStorage.setItem("selectedPromo", JSON.stringify(result));
    } catch (err) {
      setPromoResult(null);
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { message?: string } | undefined)?.message
        : undefined;
      setPromoMessage(message || "Mã giảm giá không hợp lệ hoặc đã hết hạn.");
      sessionStorage.removeItem("selectedPromo");
    } finally {
      setIsApplyingPromo(false);
    }
  };

  const handleSelectPromo = async (promo: PromotionItem) => {
    setPromoCode(promo.code);
    setShowPromoModal(false);
    try {
      const result = await promotionsApi.validateCode(promo.code);
      setPromoResult(result);
      setPromoMessage(`Áp dụng mã ${result.code} thành công!`);
      sessionStorage.setItem("selectedPromo", JSON.stringify(result));
    } catch (err) {
      setPromoResult(null);
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { message?: string } | undefined)?.message
        : undefined;
      setPromoMessage(message || "Mã giảm giá không hợp lệ hoặc đã hết hạn.");
      sessionStorage.removeItem("selectedPromo");
    }
  };

  const clearPromo = () => {
    setPromoCode("");
    setPromoResult(null);
    setPromoMessage("");
    sessionStorage.removeItem("selectedPromo");
  };

  const selectedCartItems = useMemo(() => {
    return (
      cart?.items.filter((item) => selectedItems.includes(item.id)) || []
    );
  }, [cart?.items, selectedItems]);

  const totalPrice = useMemo(() => {
    return selectedCartItems.reduce((sum, item) => sum + item.total, 0);
  }, [selectedCartItems]);

  const discountAmount = useMemo(() => {
    if (!promoResult) return 0;
    return promoResult.discountType === "Percentage"
      ? Math.round((totalPrice * promoResult.discountValue) / 100)
      : Math.min(promoResult.discountValue, totalPrice);
  }, [promoResult, totalPrice]);

  const shippingFee = calculateShippingFee(totalPrice);
  const amountToFreeShip = Math.max(0, FREE_SHIPPING_THRESHOLD - totalPrice);
  const totalAfterDiscount =
    Math.max(0, totalPrice - discountAmount) + shippingFee;

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-10 lg:px-10">
        {/* Back Link + Page Heading */}
        <div className="mb-7 space-y-3">
          <button
            type="button"
            onClick={() => navigate("/products")}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-neutral-600 transition hover:text-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Tiếp tục mua sắm</span>
          </button>

          <div className="flex flex-wrap items-baseline gap-3">
            <h1 className="font-serif text-3xl font-semibold uppercase tracking-tight text-neutral-950 sm:text-4xl">
              GIỎ HÀNG
            </h1>
            {cart && (
              <span className="text-xs font-medium uppercase tracking-[0.12em] text-neutral-500">
                ({String(cart.items.length).padStart(2, "0")} SẢN PHẨM)
              </span>
            )}
          </div>
        </div>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24">
            <div className="mb-4 h-9 w-9 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-950" />
            <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
              Đang tải giỏ hàng...
            </p>
          </div>
        ) : !cart || cart.items.length === 0 ? (
          <div className="rounded-2xl border border-neutral-200 bg-white px-6 py-16 text-center shadow-2xs">
            <div className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#FAF9F6] text-neutral-500">
              <ShoppingBag className="h-5 w-5" />
            </div>
            <p className="text-sm text-neutral-600">
              Giỏ hàng của bạn hiện đang trống. Hãy khám phá thêm những thiết kế
              mới từ H&amp;Q Store.
            </p>
            <button
              type="button"
              onClick={() => navigate("/products")}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-neutral-950 px-7 py-3 text-xs font-semibold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
            >
              <span>Khám phá ngay</span>
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 items-start gap-7 lg:grid-cols-12">
            {/* Left Column: Cart Items */}
            <div className="space-y-4 lg:col-span-8">
              {/* Select All & Bulk Delete Bar */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-b border-neutral-200 pb-3.5">
                <label className="inline-flex cursor-pointer items-center gap-2.5">
                  <input
                    type="checkbox"
                    checked={
                      cart.items.length > 0 &&
                      selectedItems.length === cart.items.length
                    }
                    onChange={toggleSelectAll}
                    className="h-4 w-4 cursor-pointer rounded accent-neutral-950"
                  />
                  <span className="text-xs font-bold uppercase tracking-[0.08em] text-neutral-900">
                    CHỌN TẤT CẢ ({String(selectedItems.length).padStart(2, "0")}
                    /{String(cart.items.length).padStart(2, "0")})
                  </span>
                </label>

                <button
                  type="button"
                  onClick={handleClearSelection}
                  disabled={selectedItems.length === 0}
                  className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-neutral-500 transition hover:text-neutral-950 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  <X className="h-3.5 w-3.5" />
                  <span>BỎ CHỌN CÁC MỤC ĐÃ CHỌN</span>
                </button>
              </div>

              {/* Cart Items List */}
              <div className="space-y-3.5">
                {cart.items.map((item) => {
                  const isLowStock =
                    item.stockQuantity !== undefined &&
                    item.stockQuantity > 0 &&
                    item.stockQuantity <= 20;
                  const isSaved = wishlistIds.includes(item.variantId);
                  const itemVariants =
                    item.availableVariants && item.availableVariants.length > 0
                      ? item.availableVariants
                      : fallbackVariantsByProduct[item.productId] || [];
                  const availableColors = Array.from(
                    new Set(itemVariants.map((v) => v.color).filter(Boolean))
                  );
                  const variantsForCurrentColor = itemVariants
                    .filter((v) => v.color === item.color)
                    .sort((a, b) => compareProductSizes(a.size, b.size));
                  const isUpdatingVariant = updatingVariantId === item.id;
                  const draftQty =
                    quantityDrafts[item.id] ?? String(item.quantity);

                  return (
                    <article
                      key={item.id}
                      onClick={() =>
                        navigate(`/products/${item.productId}`, {
                          state: { from: "cart" },
                        })
                      }
                      className="group flex cursor-pointer flex-col justify-between gap-4 rounded-2xl border border-neutral-200/90 bg-white p-4 shadow-2xs transition hover:shadow-md sm:flex-row sm:items-center sm:p-5"
                    >
                      <div className="flex w-full items-start gap-3.5 sm:flex-1 sm:items-center sm:gap-4">
                        <input
                          type="checkbox"
                          checked={selectedItems.includes(item.id)}
                          onClick={(event) => event.stopPropagation()}
                          onChange={() => toggleSelectItem(item.id)}
                          aria-label={`Chọn ${item.productName}`}
                          className="mt-1 h-4 w-4 shrink-0 cursor-pointer rounded accent-neutral-950 sm:mt-0"
                        />

                        <div className="h-28 w-22 shrink-0 overflow-hidden rounded-xl border border-neutral-100 bg-[#F3F2EE]">
                          <img
                            src={getSafeProductImage(item.image)}
                            referrerPolicy="no-referrer"
                            onError={handleProductImageError}
                            alt={item.productName}
                            className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                          />
                        </div>

                        <div className="min-w-0 flex-1 space-y-1.5">
                          <p className="text-[10px] font-semibold uppercase tracking-[0.14em] text-neutral-400">
                            H&amp;Q ATELIER •{" "}
                            {isLowStock ? "SẢN PHẨM GIỚI HẠN" : "BST ĐƯƠNG ĐẠI"}
                          </p>

                          <h2 className="truncate text-sm font-bold uppercase tracking-tight text-neutral-950 sm:text-base">
                            {item.productName}
                          </h2>

                          <div
                            onClick={(event) => event.stopPropagation()}
                            className="flex flex-wrap items-center gap-2.5 pt-0.5 text-xs text-neutral-600"
                          >
                            {availableColors.length > 0 ? (
                              <label className="inline-flex items-center gap-1.5">
                                <span className="text-[11px] text-neutral-500">
                                  Màu:
                                </span>
                                <select
                                  value={item.color}
                                  disabled={
                                    isUpdatingVariant ||
                                    availableColors.length <= 1
                                  }
                                  aria-label={`Đổi màu cho ${item.productName}`}
                                  onChange={(event) => {
                                    const nextColor = event.target.value;
                                    const enoughStockSameSize = itemVariants.find(
                                      (v) =>
                                        v.color === nextColor &&
                                        v.size === item.size &&
                                        v.stockQuantity >= item.quantity
                                    );
                                    const enoughStockForColor = itemVariants.find(
                                      (v) =>
                                        v.color === nextColor &&
                                        v.stockQuantity >= item.quantity
                                    );
                                    const sameSizeVariant = itemVariants.find(
                                      (v) =>
                                        v.color === nextColor &&
                                        v.size === item.size &&
                                        v.stockQuantity > 0
                                    );
                                    const inStockForColor = itemVariants.find(
                                      (v) =>
                                        v.color === nextColor &&
                                        v.stockQuantity > 0
                                    );
                                    const anyForColor = itemVariants.find(
                                      (v) => v.color === nextColor
                                    );
                                    const chosen =
                                      enoughStockSameSize ||
                                      enoughStockForColor ||
                                      sameSizeVariant ||
                                      inStockForColor ||
                                      anyForColor;
                                    if (chosen) {
                                      void handleVariantChange(item, chosen);
                                    }
                                  }}
                                  className="cursor-pointer rounded-lg border border-neutral-200 bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-neutral-900 outline-none transition hover:border-neutral-400 focus:border-neutral-950 disabled:cursor-default disabled:opacity-80"
                                >
                                  {availableColors.map((colorOption) => (
                                    <option
                                      key={colorOption}
                                      value={colorOption}
                                    >
                                      {colorOption}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ) : (
                              <span>
                                Màu:{" "}
                                <strong className="font-semibold text-neutral-900">
                                  {item.color}
                                </strong>
                              </span>
                            )}

                            {variantsForCurrentColor.length > 0 ? (
                              <label className="inline-flex items-center gap-1.5">
                                <span className="text-[11px] text-neutral-500">
                                  Kích cỡ:
                                </span>
                                <select
                                  value={item.size}
                                  disabled={
                                    isUpdatingVariant ||
                                    variantsForCurrentColor.length <= 1
                                  }
                                  aria-label={`Đổi kích cỡ cho ${item.productName}`}
                                  onChange={(event) => {
                                    const nextSize = event.target.value;
                                    const chosen = variantsForCurrentColor.find(
                                      (v) => v.size === nextSize
                                    );
                                    if (chosen) {
                                      void handleVariantChange(item, chosen);
                                    }
                                  }}
                                  className="cursor-pointer rounded-lg border border-neutral-200 bg-[#FAF9F6] px-2.5 py-1 text-xs font-semibold text-neutral-900 outline-none transition hover:border-neutral-400 focus:border-neutral-950 disabled:cursor-default disabled:opacity-80"
                                >
                                  {variantsForCurrentColor.map((variantOpt) => (
                                    <option
                                      key={variantOpt.id}
                                      value={variantOpt.size}
                                      disabled={variantOpt.stockQuantity <= 0}
                                    >
                                      {variantOpt.size}
                                      {variantOpt.stockQuantity <= 0
                                        ? " (Hết hàng)"
                                        : variantOpt.stockQuantity < item.quantity
                                          ? ` (Còn ${variantOpt.stockQuantity})`
                                          : ""}
                                    </option>
                                  ))}
                                </select>
                              </label>
                            ) : (
                              <span>
                                Kích cỡ:{" "}
                                <strong className="font-semibold text-neutral-900">
                                  {item.size}
                                </strong>
                              </span>
                            )}
                          </div>

                          {item.stockQuantity !== undefined &&
                            item.stockQuantity <= 0 && (
                              <p className="inline-block rounded-md bg-red-50 px-2.5 py-1 text-[11px] font-semibold text-red-600">
                                Sản phẩm này vừa hết hàng
                              </p>
                            )}

                          {item.stockQuantity !== undefined &&
                            item.stockQuantity > 0 &&
                            item.quantity > item.stockQuantity && (
                              <p className="inline-block rounded-md bg-orange-50 px-2.5 py-1 text-[11px] font-semibold text-orange-700">
                                Chỉ còn {item.stockQuantity} sản phẩm trong kho
                              </p>
                            )}

                          {isLowStock &&
                            item.quantity <= (item.stockQuantity ?? 0) && (
                              <p className="inline-block rounded-md bg-amber-50 px-2.5 py-1 text-[11px] font-medium text-amber-800">
                                Chỉ còn {item.stockQuantity} sản phẩm cuối cùng
                                trong kho
                              </p>
                            )}

                          <div className="flex flex-wrap items-center gap-4 pt-1.5 text-[11px] font-medium text-neutral-500">
                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleSaveToWishlist(item.variantId);
                              }}
                              className="inline-flex items-center gap-1 transition hover:text-neutral-950"
                            >
                              <Heart
                                className={`h-3.5 w-3.5 ${
                                  isSaved ? "fill-red-500 text-red-500" : ""
                                }`}
                              />
                              <span>
                                {isSaved
                                  ? "Đã lưu yêu thích"
                                  : "Lưu vào yêu thích"}
                              </span>
                            </button>

                            <span className="text-neutral-300">|</span>

                            <button
                              type="button"
                              onClick={(event) => {
                                event.stopPropagation();
                                handleRemove(item.id);
                              }}
                              className="inline-flex items-center gap-1 transition hover:text-red-600"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Xóa</span>
                            </button>
                          </div>
                        </div>
                      </div>

                      {/* Quantity Stepper + Direct Input & Line Total */}
                      <div className="flex w-full items-center justify-between gap-5 border-t border-neutral-100 pt-3 sm:w-auto sm:justify-end sm:border-t-0 sm:pt-0">
                        <div
                          onClick={(event) => event.stopPropagation()}
                          className="inline-flex items-center rounded-xl border border-neutral-200 bg-white px-1 py-0.5 focus-within:border-neutral-950"
                        >
                          <button
                            type="button"
                            onClick={() => {
                              if (item.quantity <= 1) void handleRemove(item.id);
                              else void handleQuantity(item.id, item.quantity - 1);
                            }}
                            aria-label="Giảm số lượng"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-black"
                          >
                            <Minus className="h-3.5 w-3.5" />
                          </button>

                          <input
                            type="number"
                            min={1}
                            max={item.stockQuantity ?? 999}
                            value={draftQty}
                            aria-label={`Số lượng cho ${item.productName}`}
                            onChange={(event) => {
                              const nextVal = event.target.value;
                              setQuantityDrafts((prev) => ({
                                ...prev,
                                [item.id]: nextVal,
                              }));
                            }}
                            onBlur={() => commitQuantityDraft(item)}
                            onKeyDown={(event) => {
                              if (event.key === "Enter") {
                                event.currentTarget.blur();
                              }
                            }}
                            className="w-11 bg-transparent text-center text-xs font-bold text-neutral-950 outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none"
                          />

                          <button
                            type="button"
                            onClick={() =>
                              void handleQuantity(item.id, item.quantity + 1)
                            }
                            aria-label="Tăng số lượng"
                            className="flex h-8 w-8 items-center justify-center rounded-lg text-neutral-600 transition hover:bg-neutral-100 hover:text-black"
                          >
                            <Plus className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <div className="min-w-24 text-right">
                          <p className="text-xs text-neutral-400">
                            {item.price.toLocaleString("vi-VN")}đ
                          </p>
                          <p className="text-base font-bold tracking-tight text-neutral-950">
                            {item.total.toLocaleString("vi-VN")}đ
                          </p>
                        </div>
                      </div>
                    </article>
                  );
                })}
              </div>
            </div>

            {/* Right Column: Order Summary */}
            <aside className="lg:col-span-4">
              <div className="sticky top-6 space-y-5 rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-xs">
                <div>
                  <h2 className="text-lg font-extrabold uppercase tracking-tight text-neutral-950">
                    TÓM TẮT ĐƠN HÀNG
                  </h2>
                  <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
                    H&amp;Q EXCLUSIVE CHECKOUT
                  </p>
                </div>

                {/* Promo Code Box */}
                <div className="space-y-2.5 border-y border-neutral-100 py-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-neutral-700">
                      <Ticket className="h-3.5 w-3.5" />
                      <span>Mã giảm giá:</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowPromoModal(true)}
                      className="inline-flex items-center gap-1 font-semibold text-neutral-700 transition hover:text-black"
                    >
                      <span>Chọn từ danh sách</span>
                      <ChevronDown className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center rounded-xl border border-neutral-200 bg-[#FAF9F6] p-1 focus-within:border-neutral-950 focus-within:bg-white">
                    <input
                      type="text"
                      value={promoCode}
                      onChange={(event) => setPromoCode(event.target.value)}
                      placeholder="Nhập mã ưu đãi..."
                      className="w-full bg-transparent px-3 py-1.5 text-xs font-medium text-neutral-900 outline-none placeholder:text-neutral-400"
                    />
                    <button
                      type="button"
                      onClick={handleApplyPromo}
                      disabled={isApplyingPromo}
                      className="shrink-0 rounded-lg bg-neutral-950 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800 disabled:opacity-50"
                    >
                      {isApplyingPromo ? "..." : "ÁP DỤNG"}
                    </button>
                  </div>

                  {promoResult && (
                    <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 text-xs text-emerald-800">
                      <span className="font-medium">
                        ✓ Đã áp dụng: <strong>{promoResult.code}</strong>
                        {discountAmount > 0
                          ? ` (-${discountAmount.toLocaleString("vi-VN")}đ)`
                          : ""}
                      </span>
                      <button
                        type="button"
                        onClick={clearPromo}
                        aria-label="Gỡ mã giảm giá"
                        className="rounded p-0.5 text-emerald-700 transition hover:bg-emerald-100"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  )}

                  {promoMessage && !promoResult && (
                    <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
                      {promoMessage}
                    </p>
                  )}
                </div>

                {/* Summary Calculations */}
                <div className="space-y-2.5 text-xs text-neutral-600">
                  <div className="flex items-center justify-between">
                    <span>
                      Tạm tính (
                      {String(selectedCartItems.length).padStart(2, "0")} sản
                      phẩm)
                    </span>
                    <span className="font-semibold text-neutral-950">
                      {totalPrice.toLocaleString("vi-VN")}đ
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span>Phí vận chuyển tiêu chuẩn</span>
                    {selectedCartItems.length === 0 ? (
                      <span className="font-semibold text-neutral-950">0đ</span>
                    ) : shippingFee === 0 ? (
                      <span className="font-semibold text-emerald-700">
                        Miễn phí
                      </span>
                    ) : (
                      <span className="font-semibold text-neutral-950">
                        {shippingFee.toLocaleString("vi-VN")}đ
                      </span>
                    )}
                  </div>

                  {selectedCartItems.length > 0 && (
                    <div className="rounded-xl border border-neutral-200/80 bg-[#FAF9F6] px-3 py-2.5 text-[11px]">
                      {amountToFreeShip > 0 ? (
                        <>
                          <p className="font-medium text-neutral-700">
                            Mua thêm{" "}
                            <strong className="font-bold text-neutral-950">
                              {amountToFreeShip.toLocaleString("vi-VN")}đ
                            </strong>{" "}
                            để được miễn phí vận chuyển (đơn từ 500.000đ).
                          </p>
                          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-neutral-200">
                            <div
                              className="h-full bg-neutral-950 transition-all"
                              style={{
                                width: `${Math.min(
                                  100,
                                  Math.round(
                                    (totalPrice / FREE_SHIPPING_THRESHOLD) * 100
                                  )
                                )}%`,
                              }}
                            />
                          </div>
                        </>
                      ) : (
                        <p className="font-medium text-emerald-700">
                          ✓ Đơn hàng từ 500.000đ — Miễn phí vận chuyển toàn quốc.
                        </p>
                      )}
                    </div>
                  )}

                  {discountAmount > 0 && promoResult && (
                    <div className="flex items-center justify-between text-emerald-700">
                      <span className="inline-flex items-center gap-1">
                        <Tag className="h-3 w-3" />
                        <span>Ưu đãi ({promoResult.code})</span>
                      </span>
                      <span className="font-semibold">
                        -{discountAmount.toLocaleString("vi-VN")}đ
                      </span>
                    </div>
                  )}
                </div>

                <div className="flex items-baseline justify-between border-t border-neutral-200 pt-4">
                  <span className="text-sm font-extrabold uppercase tracking-wide text-neutral-950">
                    TỔNG CỘNG
                  </span>
                  <span className="text-2xl font-extrabold tracking-tight text-neutral-950">
                    {totalAfterDiscount.toLocaleString("vi-VN")}đ
                  </span>
                </div>

                {/* Checkout Button */}
                <button
                  type="button"
                  disabled={selectedItems.length === 0}
                  onClick={() => {
                    if (selectedItems.length === 0) return;
                    navigate("/checkout", {
                      state: {
                        items: selectedCartItems,
                        promo: promoResult,
                        total: totalPrice,
                      },
                    });
                  }}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-neutral-950 py-3.5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800 disabled:cursor-not-allowed disabled:bg-neutral-300 disabled:text-neutral-500"
                >
                  <span>
                    {selectedItems.length === 0
                      ? "CHỌN SẢN PHẨM THANH TOÁN"
                      : "TIẾN HÀNH THANH TOÁN"}
                  </span>
                  {selectedItems.length > 0 && (
                    <ArrowRight className="h-3.5 w-3.5" />
                  )}
                </button>

                {/* Gift Wrap & Service Guarantees */}
                <div className="space-y-3 border-t border-neutral-100 pt-4 text-[11px] text-neutral-500">
                  <label className="flex cursor-pointer items-center gap-2 text-neutral-700">
                    <input
                      type="checkbox"
                      checked={giftWrap}
                      onChange={(event) => setGiftWrap(event.target.checked)}
                      className="h-3.5 w-3.5 rounded accent-neutral-950"
                    />
                    <Gift className="h-3.5 w-3.5 text-neutral-600" />
                    <span>Thêm hộp quà tặng H&amp;Q Atelier (Miễn phí)</span>
                  </label>

                  <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px] text-neutral-500">
                    <span className="inline-flex items-center gap-1">
                      <Zap className="h-3 w-3" />
                      Giao hỏa tốc 24h
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <RefreshCw className="h-3 w-3" />
                      Đổi trả 7 ngày tận nơi
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <ShieldCheck className="h-3 w-3" />
                      Thanh toán bảo mật
                    </span>
                  </div>
                </div>
              </div>
            </aside>
          </div>
        )}

        <PromoSelectionModal
          isOpen={showPromoModal}
          onClose={() => setShowPromoModal(false)}
          promotions={promotions}
          onSelectPromo={handleSelectPromo}
        />
      </div>
    </div>
  );
};

export default CartPage;
