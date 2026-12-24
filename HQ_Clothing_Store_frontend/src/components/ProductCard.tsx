import React, { useRef, useState, useEffect, useMemo } from 'react';
import gsap from 'gsap';
import { Heart, ShoppingBag } from 'lucide-react';
import { API_BASE, type Product } from '../services/api';
import { getSafeProductImage, handleProductImageError } from '../utils/imageFallback';
import { useNavigate } from 'react-router-dom';
import axios from 'axios';
import { toast } from 'react-toastify';

interface ProductCardProps {
  product: Product;
  onAddToCart: (variantId: number, quantity: number) => Promise<unknown> | void;
}

const WISHLIST_KEY = "wishlistVariantIds";

const colorMap: Record<string, string> = {
  "Trắng": "#FFFFFF",
  "Đen": "#000000",
  "Xanh Indigo": "#4B0082",
  "Be": "#F5F5DC",
  "Xám": "#808080",
  "Xanh Navy": "#000080",
  "Đỏ": "#FF0000",
  "Xanh Lá": "#008000",
  "Vàng": "#FFFF00",
  "Hồng": "#FFC0CB",
  "Tím": "#800080",
  "Cam": "#FFA500",
  "Xanh Dương": "#0000FF",
  "Xanh": "#3b82f6",
  "Nâu": "#8B4513",
  "Kẻ sọc": "#e5e7eb"
};

const getColorHex = (colorName: string) => {
  return colorMap[colorName] || "#CCCCCC";
};

const getUserId = () => {
  const auth = sessionStorage.getItem("auth");
  if (auth) {
    try {
      const parsed = JSON.parse(auth);
      return parsed.user?.id || parsed.user?.Id;
    } catch {
      // Ignore malformed auth JSON in sessionStorage
    }
  }
  return Number(sessionStorage.getItem("userId")) || null;
};

const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onAddToCart
}) => {
  const { name, variants, brandText } = product;
  const imageSrc = getSafeProductImage(product.imageUrl || product.imageSrc);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const quantity = 1;
  const [isFavorite, setIsFavorite] = useState(false);

  const availableColors = useMemo(
    () => Array.from(new Set(variants.map((v) => v.color).filter(Boolean))),
    [variants]
  );

  const allSizes = useMemo(
    () => Array.from(new Set(variants.map((v) => v.size).filter(Boolean))).sort(),
    [variants]
  );

  const variantToAdd = useMemo(() => {
    if (!selectedColor || !selectedSize) return null;
    return variants.find((v) => v.color === selectedColor && v.size === selectedSize) ?? null;
  }, [selectedColor, selectedSize, variants]);

  const activeVariant = variantToAdd || variants[0] || null;
  const displayPrice = variantToAdd
    ? variantToAdd.price
    : (variants.length > 0 ? Math.min(...variants.map((v) => Number(v.price))) : 0);

  useEffect(() => {
    const checkWishlist = () => {
      if (!activeVariant?.id) return;
      const stored = sessionStorage.getItem(WISHLIST_KEY);
      const wishlist: number[] = stored ? JSON.parse(stored) : [];
      setIsFavorite(wishlist.includes(activeVariant.id));
    };

    checkWishlist();
    window.addEventListener("wishlistUpdated", checkWishlist);
    return () => window.removeEventListener("wishlistUpdated", checkWishlist);
  }, [activeVariant]);

  const updateWishlistStorage = (variantId: number, add: boolean) => {
    const stored = sessionStorage.getItem(WISHLIST_KEY);
    const wishlist: number[] = stored ? JSON.parse(stored) : [];
    const next = add
      ? Array.from(new Set([...wishlist, variantId]))
      : wishlist.filter((id) => id !== variantId);
    sessionStorage.setItem(WISHLIST_KEY, JSON.stringify(next));
    setIsFavorite(add);
    window.dispatchEvent(new Event("wishlistUpdated"));
  };

  const navigate = useNavigate();
  const handleToggleFavorite = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    
    const userId = getUserId();
    if (!userId) {
      toast.info("Vui lòng đăng nhập để thêm vào yêu thích!");
      navigate("/auth");
      return;
    }

    if (!activeVariant) return;

    const variantId = activeVariant.id;
    if (!variantId) return;
    const willAdd = !isFavorite;

    try {
      if (willAdd) {
        await axios.post(`${API_BASE}/wishlist`, { userId, variantId });
        toast.success("Đã thêm vào danh sách yêu thích");
      } else {
        await axios.delete(`${API_BASE}/wishlist/${userId}/${variantId}`);
        toast.info("Đã xóa khỏi danh sách yêu thích");
      }
      updateWishlistStorage(variantId, willAdd);
    } catch (err: unknown) {
      console.error("Lỗi đồng bộ wishlist:", err);
      const message = axios.isAxiosError(err)
        ? (err.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.error(message || "Lỗi khi cập nhật danh sách yêu thích!");
    }
  };

  const handleAddToCart = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const auth = sessionStorage.getItem("auth");
    if (!auth) {
      toast.info("Vui lòng đăng nhập để thực hiện mua sắm tại H&Q Store!");
      navigate("/auth");
      return;
    }

    if (!variantToAdd) {
      toast.warning("Vui lòng chọn đầy đủ màu sắc và kích thước!");
      return;
    }

    if (!variantToAdd.id) {
      toast.error("Không tìm thấy mã phân loại của sản phẩm!");
      return;
    }

    const currentStock =
      variantToAdd.stockQuantity ??
      (variantToAdd as { stock_quantity?: number | string }).stock_quantity;
    if (Number(currentStock) <= 0) {
      toast.warning("Sản phẩm này hiện đã hết hàng!");
      return;
    }

    const button = buttonRef.current;
    if (!button || button.classList.contains('active')) return;

    try {
      await Promise.resolve(onAddToCart(variantToAdd.id, quantity));
      toast.success(`Đã thêm "${name}" vào giỏ hàng!`);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Không thể thêm sản phẩm vào giỏ hàng!");
      return;
    }

    button.classList.add('active');
    const tl = gsap.timeline();

    tl.to(button, {
      keyframes: [
        { '--background-scale': 0.97, duration: 0.15 },
        { '--background-scale': 1, delay: 0.125, duration: 1.2, ease: 'elastic.out(1, .6)' },
      ],
    }).to(button, {
      keyframes: [
        {
          '--shirt-scale': 1,
          '--shirt-y': '-42px',
          '--cart-x': '0px',
          '--cart-scale': 1,
          duration: 0.4,
          ease: 'power1.in'
        },
        { '--shirt-y': '-40px', duration: 0.3 },
        { '--shirt-y': '16px', '--shirt-scale': 0.9, duration: 0.25 },
        {
          '--shirt-scale': 0,
          duration: 0.3,
          onComplete: () => {
            setTimeout(() => {
              if (button) {
                button.classList.remove('active');
                gsap.set(button, {
                  '--shirt-y': '-42px',
                  '--shirt-scale': 0,
                  '--cart-x': '-120px',
                  '--cart-scale': 0.6,
                  '--text-o': 1
                });
              }
            }, 2000);
          }
        },
      ],
    }, 0);

    gsap.to(button, { '--text-o': 0, duration: 0.3 });
  };

  return (
     <div className="group cursor-pointer w-full"
         onClick={() => navigate(`/products/${product.id}`)}
    >
      <div className="relative aspect-1500/2000 bg-[#F5F5F5] rounded-xl overflow-hidden mb-3 shadow-xs border border-gray-100">
        <img
          src={imageSrc}
          referrerPolicy="no-referrer"
          onError={handleProductImageError}
          alt={name}
          className="w-full h-full object-cover grayscale-[0.1] group-hover:grayscale-0 group-hover:scale-105 transition-all duration-1000 ease-out"
        />

        <button
          onClick={handleToggleFavorite}
          className={`absolute right-3 top-3 z-10 rounded-full bg-white/95 p-2 shadow-sm border border-gray-100 transition hover:scale-105 cursor-pointer ${
            isFavorite ? 'text-red-500' : 'text-gray-700 hover:text-red-500'
          }`}
          aria-label={isFavorite ? "Xóa khỏi yêu thích" : "Thêm vào yêu thích"}
        >
          <Heart fill={isFavorite ? "currentColor" : "none"} stroke="currentColor" size={16} />
        </button>

        {/* Thanh Quick-Add nổi bo tròn ở cạnh dưới ảnh khi hover giống mẫu */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="absolute inset-x-2.5 bottom-2.5 z-10 opacity-0 translate-y-2 group-hover:opacity-100 group-hover:translate-y-0 transition-all duration-300"
        >
          <div className="bg-white/92 backdrop-blur-md border border-white/80 rounded-xl shadow-lg p-1.5 flex items-center justify-between gap-2">
            <div className="flex items-center gap-1 overflow-x-auto scrollbar-hide">
              {allSizes.map((size) => {
                const isAvailable = !selectedColor || variants.some((v) => v.color === selectedColor && v.size === size);
                return (
                  <button
                    key={size}
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      if (isAvailable) {
                        setSelectedSize(size);
                        if (!selectedColor) {
                          const colorForSize = variants.find((v) => v.size === size)?.color;
                          if (colorForSize) setSelectedColor(colorForSize);
                        }
                      }
                    }}
                    disabled={!isAvailable}
                    className={`min-w-7 h-7 px-1.5 flex items-center justify-center text-[10px] font-bold rounded-lg transition-all cursor-pointer shrink-0 ${
                      selectedSize === size
                        ? 'bg-white text-black border border-gray-300 shadow-xs'
                        : isAvailable
                          ? 'text-gray-600 hover:text-black hover:bg-black/5'
                          : 'text-gray-300 cursor-not-allowed line-through'
                    }`}
                  >
                    {size}
                  </button>
                );
              })}
            </div>

            <button
              ref={buttonRef}
              type="button"
              onClick={handleAddToCart}
              disabled={!!(variantToAdd && Number(variantToAdd.stockQuantity ?? (variantToAdd as { stock_quantity?: number | string }).stock_quantity) <= 0)}
              className={`add-to-cart relative shrink-0 px-3 py-2 rounded-lg bg-[#141414] text-white text-[10px] font-bold uppercase tracking-wider overflow-hidden transition-all cursor-pointer ${
                variantToAdd && Number(variantToAdd.stockQuantity ?? (variantToAdd as { stock_quantity?: number | string }).stock_quantity) <= 0
                  ? 'opacity-50 cursor-not-allowed'
                  : 'hover:bg-black'
              }`}
              style={{
                '--shirt-y': '-42px',
                '--shirt-scale': 0,
                '--cart-x': '-120px',
                '--cart-scale': 0.6,
                '--text-o': 1,
                '--background-scale': 1
              } as React.CSSProperties}
            >
              <span
                className="relative z-10 inline-flex items-center gap-1.5 transition-opacity duration-300 whitespace-nowrap"
                style={{ opacity: 'var(--text-o)' }}
              >
                <ShoppingBag size={12} />
                <span>
                  {variantToAdd && Number(variantToAdd.stockQuantity ?? (variantToAdd as { stock_quantity?: number | string }).stock_quantity) <= 0
                    ? 'Hết hàng'
                    : 'Thêm vào giỏ'}
                </span>
              </span>

              <div
                className="shirt pointer-events-none absolute left-1/2 top-0 -ml-3 origin-bottom"
                style={{
                  transform: 'translateY(var(--shirt-y)) scale(var(--shirt-scale))',
                  opacity: 'var(--shirt-scale)'
                }}
              >
                <svg className="w-6 h-6 fill-white" viewBox="0 0 24 24"><path d="M4.99997 3L8.99997 1.5C8.99997 1.5 10.6901 3 12 3C13.3098 3 15 1.5 15 1.5L19 3L22.5 8L19.5 10.5L19 9.5L17.1781 18.6093C17.062 19.1901 16.778 19.7249 16.3351 20.1181C15.4265 20.925 13.7133 22.3147 12 23C10.2868 22.3147 8.57355 20.925 7.66487 20.1181C7.22198 19.7249 6.93798 19.1901 6.82183 18.6093L4.99997 9.5L4.5 10.5L1.5 8L4.99997 3Z" /></svg>
              </div>

              <div
                className="cart pointer-events-none absolute left-1/2 top-1/2 -ml-4.5 -mt-3.25"
                style={{
                  transform: 'translateX(var(--cart-x)) scale(var(--cart-scale))',
                  opacity: 'var(--cart-scale)'
                }}
              >
                <svg className="w-9 h-6.5 fill-none stroke-white stroke-2" viewBox="0 0 36 26"><path d="M1 2.5H6L10 18.5H25.5L28.5 7.5L7.5 7.5" /><circle cx="11.5" cy="23" r="2" fill="currentColor" stroke="none" /><circle cx="24" cy="23" r="2" fill="currentColor" stroke="none" /></svg>
              </div>
            </button>
          </div>
        </div>
      </div>

      <div className="flex justify-between items-start px-0.5 pt-0.5 gap-3">
        <div className="flex flex-col gap-1 min-w-0">
          <p className="text-[9px] text-gray-400 font-bold uppercase tracking-[0.15em] leading-none">
            {brandText || 'H&Q'}
          </p>
          <h3 className="text-black text-[11px] uppercase font-bold tracking-tight leading-tight line-clamp-1">
            {name}
          </h3>
          {availableColors.length > 0 && (
            <div className="flex items-center gap-1.5 mt-1">
              {availableColors.slice(0, 6).map((color) => (
                <button
                  key={color}
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedColor(color);
                    if (selectedSize && !variants.some((v) => v.color === color && v.size === selectedSize)) {
                      setSelectedSize(null);
                    }
                  }}
                  title={color}
                  aria-label={`Chọn màu ${color}`}
                  className={`w-3.5 h-3.5 rounded-full border border-gray-300 transition-all cursor-pointer ${
                    selectedColor === color ? 'ring-1 ring-offset-2 ring-black scale-110' : 'hover:scale-110'
                  }`}
                  style={{ backgroundColor: getColorHex(color) }}
                />
              ))}
            </div>
          )}
        </div>
        <p className="text-[11px] font-bold text-black shrink-0">
          {Number(displayPrice).toLocaleString('vi-VN')}đ
        </p>
      </div>
    </div>
  );
};

export default ProductCard;