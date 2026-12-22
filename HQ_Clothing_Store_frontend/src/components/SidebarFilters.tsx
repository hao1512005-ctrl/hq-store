import { useState, useEffect, useMemo, type ReactNode } from "react";
import { ChevronDown, Search, Star, X } from "lucide-react";
import type { Product, Variant } from "../services/api";
import { resolveSliderMaxPrice, type CustomMaxPriceState } from "../utils/productFilters";

export interface FilterState {
  search: string;
  sizes: string[];
  colors: string[];
  minPrice: number;
  maxPrice: number;
  status: string[];
  minRating: number | null;
}

interface SidebarFiltersProps {
  products: Product[];
  initialSearch?: string;
  onFilterChange: (filters: FilterState) => void;
  loading?: boolean;
}

const SidebarFilters = ({
  products,
  initialSearch = "",
  onFilterChange,
  loading = false,
}: SidebarFiltersProps) => {
  const [openMenus, setOpenMenus] = useState<string[]>([
    "Kích thước",
    "Tình trạng",
    "Màu sắc",
    "Khoảng giá",
    "Đánh giá",
  ]);
  const [searchOverride, setSearchOverride] = useState<{ value: string; forInitial: string } | null>(null);
  const searchTerm =
    searchOverride && searchOverride.forInitial === initialSearch
      ? searchOverride.value
      : initialSearch;
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [customMaxPrice, setCustomMaxPrice] = useState<CustomMaxPriceState | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
  const [selectedRating, setSelectedRating] = useState<number | null>(null);

  const toggleMenu = (menu: string) => {
    setOpenMenus((prev) =>
      prev.includes(menu) ? prev.filter((m) => m !== menu) : [...prev, menu]
    );
  };

  // Bọc logic quét mảng lồng nhau vào useMemo để tránh lag giao diện khi gõ hoặc kéo thanh trượt
  const { sizes, colors, absoluteMaxPrice, hasInStock, hasOutOfStock } = useMemo(() => {
    const extractedSizes = new Set<string>();
    const extractedColors = new Set<string>();
    let maxP = 2000000;
    let inStock = false;
    let outOfStock = false;

    if (products && products.length > 0) {
      maxP = 0;
      products.forEach((product) => {
        product.variants?.forEach((variant) => {
          if (variant.size) extractedSizes.add(variant.size);
          if (variant.color) extractedColors.add(variant.color);

          const vPrice = Number(variant.price) || 0;
          if (vPrice > maxP) maxP = vPrice;

          const variantWithSnake = variant as Variant & { stock_quantity?: number | string };
          const vStock = Number(variant.stockQuantity ?? variantWithSnake.stock_quantity) || 0;
          if (vStock > 0) inStock = true;
          if (vStock === 0) outOfStock = true;
        });
      });
    }

    return {
      sizes: Array.from(extractedSizes).sort(),
      colors: Array.from(extractedColors),
      absoluteMaxPrice: maxP === 0 ? 2000000 : maxP,
      hasInStock: inStock,
      hasOutOfStock: outOfStock,
    };
  }, [products]);

  const colorMap: Record<string, string> = useMemo(
    () => ({
      "Trắng": "#FFFFFF",
      "Đen": "#141414",
      "Xanh Indigo": "#4B0082",
      "Be": "#E8DFC8",
      "Xám": "#808080",
      "Xanh Navy": "#1E294B",
      "Đỏ": "#DC2626",
      "Xanh Lá": "#15803D",
      "Xanh Rêu": "#3F5E45",
      "Vàng": "#EAB308",
      "Hồng": "#F472B6",
      "Tím": "#7E22CE",
      "Cam": "#F97316",
      "Xanh Dương": "#2563EB",
      "Xanh": "#3B82F6",
      "Nâu": "#78350F",
      "Kẻ sọc": "#E5E7EB",
    }),
    []
  );

  const getColorHex = useMemo(() => {
    return (colorName: string) => colorMap[colorName] || "#CCCCCC";
  }, [colorMap]);

  const effectiveMaxPrice = resolveSliderMaxPrice(absoluteMaxPrice, customMaxPrice);

  useEffect(() => {
    onFilterChange({
      search: searchTerm,
      sizes: selectedSizes,
      colors: selectedColors,
      minPrice: 0,
      maxPrice: effectiveMaxPrice,
      status: selectedStatus,
      minRating: selectedRating,
    });
  }, [searchTerm, selectedSizes, selectedColors, effectiveMaxPrice, selectedStatus, selectedRating, onFilterChange]);

  const handleSizeToggle = (size: string) => {
    setSelectedSizes((prev) =>
      prev.includes(size) ? prev.filter((s) => s !== size) : [...prev, size]
    );
  };

  const handleColorToggle = (color: string) => {
    setSelectedColors((prev) =>
      prev.includes(color) ? prev.filter((c) => c !== color) : [...prev, color]
    );
  };

  const handleStatusToggle = (status: string) => {
    setSelectedStatus((prev) =>
      prev.includes(status) ? prev.filter((s) => s !== status) : [...prev, status]
    );
  };

  const handlePriceChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setCustomMaxPrice({
      max: Number(e.target.value),
      forAbsoluteMax: absoluteMaxPrice,
    });
  };

  const handleRatingClick = (rating: number) => {
    setSelectedRating(selectedRating === rating ? null : rating);
  };

  const clearAllFilters = () => {
    setSearchOverride({ value: "", forInitial: initialSearch });
    setSelectedSizes([]);
    setSelectedColors([]);
    setSelectedStatus([]);
    setCustomMaxPrice(null);
    setSelectedRating(null);
  };

  const activeFilterCount =
    (searchTerm.trim() ? 1 : 0) +
    selectedSizes.length +
    selectedColors.length +
    selectedStatus.length +
    (selectedRating ? 1 : 0);

  return (
    <div className="w-full lg:min-w-64 space-y-2 bg-white p-5 rounded-2xl border border-gray-200/80 shadow-xs">
      <div className="flex items-center justify-between mb-3 pb-3 border-b border-gray-100">
        <h3 className="font-black uppercase text-xs tracking-[0.18em] text-black">
          Bộ lọc tìm kiếm
        </h3>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="text-[11px] font-semibold text-red-500 hover:text-red-700 transition-colors flex items-center gap-1 cursor-pointer"
          >
            <X size={12} />
            Xóa hết ({activeFilterCount})
          </button>
        )}
      </div>

      {/* --- TÌM KIẾM TỪ KHÓA --- */}
      <div className="pb-3 border-b border-gray-100">
        <div className="relative flex items-center">
          <Search size={14} className="absolute left-3 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchOverride({ value: e.target.value, forInitial: initialSearch })}
            placeholder="Tìm tên sản phẩm..."
            className="w-full pl-9 pr-7 py-2 text-xs bg-[#FAFAFA] border border-gray-200 rounded-xl outline-none focus:bg-white focus:border-black transition-colors"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={() => setSearchOverride({ value: "", forInitial: initialSearch })}
              className="absolute right-2.5 text-gray-400 hover:text-black cursor-pointer"
              aria-label="Xóa từ khóa"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* --- KÍCH THƯỚC --- */}
      <FilterWrapper title="Kích thước" isOpen={openMenus.includes("Kích thước")} onToggle={() => toggleMenu("Kích thước")}>
        <div className="grid grid-cols-4 gap-2 mt-1 mb-2 animate-in fade-in duration-200">
          {loading ? (
            <div className="col-span-4 text-center text-[11px] text-gray-400 py-2">Đang tải...</div>
          ) : sizes.length === 0 ? (
            <div className="col-span-4 text-center text-[11px] text-gray-400 py-2">Không có size</div>
          ) : (
            sizes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => handleSizeToggle(s)}
                className={`h-8 border text-[11px] font-bold rounded-lg transition-all flex items-center justify-center cursor-pointer ${
                  selectedSizes.includes(s)
                    ? "bg-black text-white border-black shadow-xs"
                    : "border-gray-200 bg-white text-gray-700 hover:border-black"
                }`}
              >
                {s}
              </button>
            ))
          )}
        </div>
      </FilterWrapper>

      {/* --- TÌNH TRẠNG --- */}
      <FilterWrapper title="Tình trạng" isOpen={openMenus.includes("Tình trạng")} onToggle={() => toggleMenu("Tình trạng")}>
        <div className="space-y-2.5 mt-1 mb-2">
          {hasInStock && (
            <label className="flex items-center gap-2.5 cursor-pointer group w-fit">
              <input
                type="checkbox"
                checked={selectedStatus.includes("in-stock")}
                onChange={() => handleStatusToggle("in-stock")}
                className="w-4 h-4 accent-black border-gray-300 rounded cursor-pointer"
              />
              <span className="text-xs font-medium text-gray-700 group-hover:text-black transition-colors">
                Còn hàng
              </span>
            </label>
          )}
          {hasOutOfStock && (
            <label className="flex items-center gap-2.5 cursor-pointer group w-fit">
              <input
                type="checkbox"
                checked={selectedStatus.includes("out-of-stock")}
                onChange={() => handleStatusToggle("out-of-stock")}
                className="w-4 h-4 accent-black border-gray-300 rounded cursor-pointer"
              />
              <span className="text-xs font-medium text-gray-700 group-hover:text-black transition-colors">
                Hết hàng
              </span>
            </label>
          )}
          {!hasInStock && !hasOutOfStock && (
            <p className="text-[11px] text-gray-400 py-1">Không có sản phẩm</p>
          )}
        </div>
      </FilterWrapper>

      {/* --- MÀU SẮC (2 CỘT CÓ TÊN MÀU GIỐNG MẪU) --- */}
      <FilterWrapper title="Màu sắc" isOpen={openMenus.includes("Màu sắc")} onToggle={() => toggleMenu("Màu sắc")}>
        <div className="grid grid-cols-2 gap-x-2 gap-y-2 mt-1 mb-2">
          {loading ? (
            <div className="col-span-2 text-[11px] text-gray-400 py-1">Đang tải...</div>
          ) : colors.length === 0 ? (
            <div className="col-span-2 text-[11px] text-gray-400 py-1">Không có màu</div>
          ) : (
            colors.map((color) => (
              <button
                key={color}
                type="button"
                onClick={(e) => {
                  e.preventDefault();
                  handleColorToggle(color);
                }}
                title={color}
                className={`flex items-center gap-2 text-left py-1 px-1.5 rounded-lg transition-colors cursor-pointer ${
                  selectedColors.includes(color)
                    ? "bg-gray-100 text-black font-bold"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <span
                  className={`w-4 h-4 rounded-full shrink-0 border border-gray-300 ${
                    selectedColors.includes(color) ? "ring-1 ring-offset-1 ring-black" : ""
                  }`}
                  style={{ backgroundColor: getColorHex(color) }}
                />
                <span className="text-[11px] truncate">{color}</span>
              </button>
            ))
          )}
        </div>
      </FilterWrapper>

      {/* --- KHOẢNG GIÁ --- */}
      <FilterWrapper title="Khoảng giá" isOpen={openMenus.includes("Khoảng giá")} onToggle={() => toggleMenu("Khoảng giá")}>
        <div className="mt-2 px-1 mb-1">
          <input
            type="range"
            min="0"
            max={absoluteMaxPrice}
            value={effectiveMaxPrice}
            onChange={handlePriceChange}
            className="w-full h-1.5 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-black"
          />
          <div className="flex justify-between items-center mt-2.5 text-[11px] font-medium text-gray-600">
            <span>0đ - {effectiveMaxPrice.toLocaleString("vi-VN")}đ</span>
            <span className="text-[10px] text-gray-400">
              Tối đa {absoluteMaxPrice.toLocaleString("vi-VN")}đ
            </span>
          </div>
          <div className="mt-1 text-[10px] font-bold text-gray-500">
            Giá tối đa:{" "}
            <span className="text-black font-extrabold">
              {effectiveMaxPrice.toLocaleString("vi-VN")}đ
            </span>
          </div>
        </div>
      </FilterWrapper>

      {/* --- ĐÁNH GIÁ --- */}
      <FilterWrapper title="Đánh giá" isOpen={openMenus.includes("Đánh giá")} onToggle={() => toggleMenu("Đánh giá")}>
        <div className="space-y-1 mt-1 mb-1">
          {[5, 4, 3, 2, 1].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => handleRatingClick(star)}
              className={`w-full text-left flex items-center gap-2 py-1.5 px-2 rounded-lg transition-colors cursor-pointer ${
                selectedRating === star
                  ? "bg-black text-white shadow-xs"
                  : "hover:bg-gray-50 text-gray-700 hover:text-black"
              }`}
            >
              <div className="flex items-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    size={11}
                    fill={i < star ? (selectedRating === star ? "white" : "black") : "none"}
                    className={
                      i < star
                        ? selectedRating === star
                          ? "text-white"
                          : "text-black"
                        : "text-gray-300"
                    }
                  />
                ))}
              </div>
              <span
                className={`text-[11px] font-medium ${
                  selectedRating === star ? "text-white" : "text-gray-600"
                }`}
              >
                Từ {star} sao
              </span>
            </button>
          ))}
        </div>
      </FilterWrapper>
    </div>
  );
};

interface FilterWrapperProps {
  title: string;
  children: ReactNode;
  isOpen: boolean;
  onToggle: () => void;
}

function FilterWrapper({ title, children, isOpen, onToggle }: FilterWrapperProps) {
  return (
    <div className="border-b border-gray-100 last:border-b-0 py-2 transition-all">
      <div className="flex justify-between items-center cursor-pointer group py-1.5" onClick={onToggle}>
        <span className="text-[11px] font-bold uppercase tracking-wider text-black">{title}</span>
        <ChevronDown
          size={13}
          className={`text-gray-500 transition-transform duration-300 ${isOpen ? "rotate-180" : ""}`}
        />
      </div>
      {isOpen && <div className="animate-in fade-in duration-200">{children}</div>}
    </div>
  );
}

export default SidebarFilters;
