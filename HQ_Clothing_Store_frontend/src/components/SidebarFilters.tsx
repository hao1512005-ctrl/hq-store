import { useState, useEffect, useMemo, type ReactNode } from "react";
import { ChevronDown, Search, Star, X } from "lucide-react";
import type { Product } from "../services/api";
import {
  extractCatalogFacets,
  resolveSliderMaxPrice,
  type CustomMaxPriceState,
  type ProductFilterCriteria,
} from "../utils/productFilters";

export type FilterState = ProductFilterCriteria;

interface SidebarFiltersProps {
  products: Product[];
  initialSearch?: string;
  onClearUrlSearch?: () => void;
  onFilterChange: (filters: FilterState) => void;
  loading?: boolean;
}

const COLOR_HEX_MAP: Record<string, string> = {
  Trắng: "#FFFFFF",
  Đen: "#141414",
  "Xanh Indigo": "#4B0082",
  Be: "#E8DFC8",
  Xám: "#808080",
  "Xanh Navy": "#1E294B",
  Đỏ: "#DC2626",
  "Xanh Lá": "#15803D",
  "Xanh Rêu": "#3F5E45",
  Vàng: "#EAB308",
  Hồng: "#F472B6",
  Tím: "#7E22CE",
  Cam: "#F97316",
  "Xanh Dương": "#2563EB",
  Xanh: "#3B82F6",
  Nâu: "#78350F",
  "Kẻ sọc": "#E5E7EB",
};

function getColorHex(colorName: string): string {
  return COLOR_HEX_MAP[colorName] || "#CCCCCC";
}

const SidebarFilters = ({
  products,
  initialSearch = "",
  onClearUrlSearch,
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
  const [searchOverride, setSearchOverride] = useState<{
    value: string;
    forInitial: string;
  } | null>(null);
  const searchTerm =
    searchOverride && searchOverride.forInitial === initialSearch
      ? searchOverride.value
      : initialSearch;
  const [selectedSizes, setSelectedSizes] = useState<string[]>([]);
  const [selectedColors, setSelectedColors] = useState<string[]>([]);
  const [customMaxPrice, setCustomMaxPrice] =
    useState<CustomMaxPriceState | null>(null);
  const [selectedStatus, setSelectedStatus] = useState<string[]>([]);
  const [selectedRating, setSelectedRating] = useState<number | null>(null);

  const toggleMenu = (menu: string) => {
    setOpenMenus((prev) =>
      prev.includes(menu) ? prev.filter((m) => m !== menu) : [...prev, menu]
    );
  };

  const { sizes, colors, absoluteMaxPrice, hasInStock, hasOutOfStock } = useMemo(
    () => extractCatalogFacets(products),
    [products]
  );

  // Intersect active selections with currently available catalog facets
  // so category switches never trap invisible ghost filters.
  const effectiveSizes = useMemo(
    () => selectedSizes.filter((s) => sizes.includes(s)),
    [selectedSizes, sizes]
  );
  const effectiveColors = useMemo(
    () => selectedColors.filter((c) => colors.includes(c)),
    [selectedColors, colors]
  );
  const effectiveStatus = useMemo(
    () =>
      selectedStatus.filter(
        (status) =>
          (status === "in-stock" && hasInStock) ||
          (status === "out-of-stock" && hasOutOfStock)
      ),
    [hasInStock, hasOutOfStock, selectedStatus]
  );

  const effectiveMaxPrice = resolveSliderMaxPrice(
    absoluteMaxPrice,
    customMaxPrice
  );
  const isPriceFiltered =
    absoluteMaxPrice > 0 && effectiveMaxPrice < absoluteMaxPrice;

  const sliderStep =
    absoluteMaxPrice % 10000 === 0
      ? 10000
      : absoluteMaxPrice % 1000 === 0
        ? 1000
        : 1;

  useEffect(() => {
    onFilterChange({
      search: searchTerm,
      sizes: effectiveSizes,
      colors: effectiveColors,
      minPrice: 0,
      maxPrice: effectiveMaxPrice,
      isPriceFiltered,
      status: effectiveStatus,
      minRating: selectedRating,
    });
  }, [
    searchTerm,
    effectiveSizes,
    effectiveColors,
    effectiveMaxPrice,
    isPriceFiltered,
    effectiveStatus,
    selectedRating,
    onFilterChange,
  ]);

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
      prev.includes(status)
        ? prev.filter((s) => s !== status)
        : [...prev, status]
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

  const handleClearSearchKeyword = () => {
    setSearchOverride({ value: "", forInitial: initialSearch });
    if (initialSearch) {
      onClearUrlSearch?.();
    }
  };

  const clearAllFilters = () => {
    setSearchOverride({ value: "", forInitial: initialSearch });
    if (initialSearch) {
      onClearUrlSearch?.();
    }
    setSelectedSizes([]);
    setSelectedColors([]);
    setSelectedStatus([]);
    setCustomMaxPrice(null);
    setSelectedRating(null);
  };

  const activeFilterCount =
    (searchTerm.trim() ? 1 : 0) +
    effectiveSizes.length +
    effectiveColors.length +
    effectiveStatus.length +
    (isPriceFiltered ? 1 : 0) +
    (selectedRating ? 1 : 0);

  return (
    <div className="w-full space-y-2 rounded-2xl border border-gray-200/80 bg-white p-5 shadow-xs lg:min-w-64">
      <div className="mb-3 flex items-center justify-between border-b border-gray-100 pb-3">
        <h3 className="text-xs font-black uppercase tracking-[0.18em] text-black">
          Bộ lọc tìm kiếm
        </h3>
        {activeFilterCount > 0 && (
          <button
            type="button"
            onClick={clearAllFilters}
            className="flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-red-500 transition-colors hover:text-red-700"
          >
            <X size={12} />
            Xóa hết ({activeFilterCount})
          </button>
        )}
      </div>

      {/* --- TÌM KIẾM TỪ KHÓA --- */}
      <div className="border-b border-gray-100 pb-3">
        <div className="relative flex items-center">
          <Search size={14} className="absolute left-3 text-gray-400" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) =>
              setSearchOverride({
                value: e.target.value,
                forInitial: initialSearch,
              })
            }
            placeholder="Tìm tên sản phẩm..."
            className="w-full rounded-xl border border-gray-200 bg-[#FAFAFA] py-2 pl-9 pr-7 text-xs outline-none transition-colors focus:border-black focus:bg-white"
          />
          {searchTerm && (
            <button
              type="button"
              onClick={handleClearSearchKeyword}
              className="absolute right-2.5 cursor-pointer text-gray-400 hover:text-black"
              aria-label="Xóa từ khóa"
            >
              <X size={12} />
            </button>
          )}
        </div>
      </div>

      {/* --- KÍCH THƯỚC --- */}
      <FilterWrapper
        title="Kích thước"
        isOpen={openMenus.includes("Kích thước")}
        onToggle={() => toggleMenu("Kích thước")}
      >
        <div className="animate-in fade-in mb-2 mt-1 grid grid-cols-4 gap-2 duration-200">
          {loading ? (
            <div className="col-span-4 py-2 text-center text-[11px] text-gray-400">
              Đang tải...
            </div>
          ) : sizes.length === 0 ? (
            <div className="col-span-4 py-2 text-center text-[11px] text-gray-400">
              Không có size
            </div>
          ) : (
            sizes.map((s) => (
              <button
                key={s}
                type="button"
                onClick={() => handleSizeToggle(s)}
                className={`flex h-8 cursor-pointer items-center justify-center rounded-lg border text-[11px] font-bold transition-all ${
                  effectiveSizes.includes(s)
                    ? "border-black bg-black text-white shadow-xs"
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
      <FilterWrapper
        title="Tình trạng"
        isOpen={openMenus.includes("Tình trạng")}
        onToggle={() => toggleMenu("Tình trạng")}
      >
        <div className="mb-2 mt-1 space-y-2.5">
          {hasInStock && (
            <label className="group flex w-fit cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={effectiveStatus.includes("in-stock")}
                onChange={() => handleStatusToggle("in-stock")}
                className="h-4 w-4 cursor-pointer rounded border-gray-300 accent-black"
              />
              <span className="text-xs font-medium text-gray-700 transition-colors group-hover:text-black">
                Còn hàng
              </span>
            </label>
          )}
          {hasOutOfStock && (
            <label className="group flex w-fit cursor-pointer items-center gap-2.5">
              <input
                type="checkbox"
                checked={effectiveStatus.includes("out-of-stock")}
                onChange={() => handleStatusToggle("out-of-stock")}
                className="h-4 w-4 cursor-pointer rounded border-gray-300 accent-black"
              />
              <span className="text-xs font-medium text-gray-700 transition-colors group-hover:text-black">
                Hết hàng
              </span>
            </label>
          )}
          {!hasInStock && !hasOutOfStock && (
            <p className="py-1 text-[11px] text-gray-400">Không có sản phẩm</p>
          )}
        </div>
      </FilterWrapper>

      {/* --- MÀU SẮC --- */}
      <FilterWrapper
        title="Màu sắc"
        isOpen={openMenus.includes("Màu sắc")}
        onToggle={() => toggleMenu("Màu sắc")}
      >
        <div className="mb-2 mt-1 grid grid-cols-2 gap-x-2 gap-y-2">
          {loading ? (
            <div className="col-span-2 py-1 text-[11px] text-gray-400">
              Đang tải...
            </div>
          ) : colors.length === 0 ? (
            <div className="col-span-2 py-1 text-[11px] text-gray-400">
              Không có màu
            </div>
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
                className={`flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-left transition-colors ${
                  effectiveColors.includes(color)
                    ? "bg-gray-100 font-bold text-black"
                    : "text-gray-700 hover:bg-gray-50"
                }`}
              >
                <span
                  className={`h-4 w-4 shrink-0 rounded-full border border-gray-300 ${
                    effectiveColors.includes(color)
                      ? "ring-1 ring-black ring-offset-1"
                      : ""
                  }`}
                  style={{ backgroundColor: getColorHex(color) }}
                />
                <span className="truncate text-[11px]">{color}</span>
              </button>
            ))
          )}
        </div>
      </FilterWrapper>

      {/* --- KHOẢNG GIÁ --- */}
      <FilterWrapper
        title="Khoảng giá"
        isOpen={openMenus.includes("Khoảng giá")}
        onToggle={() => toggleMenu("Khoảng giá")}
      >
        <div className="mb-1 mt-2 px-1">
          <input
            type="range"
            min="0"
            max={absoluteMaxPrice}
            step={sliderStep}
            value={effectiveMaxPrice}
            onChange={handlePriceChange}
            className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-gray-200 accent-black"
          />
          <div className="mt-2.5 flex items-center justify-between text-[11px] font-medium text-gray-600">
            <span>0đ - {effectiveMaxPrice.toLocaleString("vi-VN")}đ</span>
            <span className="text-[10px] text-gray-400">
              Tối đa {absoluteMaxPrice.toLocaleString("vi-VN")}đ
            </span>
          </div>
          <div className="mt-1 text-[10px] font-bold text-gray-500">
            Giá tối đa:{" "}
            <span className="font-extrabold text-black">
              {effectiveMaxPrice.toLocaleString("vi-VN")}đ
            </span>
          </div>
        </div>
      </FilterWrapper>

      {/* --- ĐÁNH GIÁ --- */}
      <FilterWrapper
        title="Đánh giá"
        isOpen={openMenus.includes("Đánh giá")}
        onToggle={() => toggleMenu("Đánh giá")}
      >
        <div className="mb-1 mt-1 space-y-1">
          {[5, 4, 3, 2, 1].map((star) => (
            <button
              key={star}
              type="button"
              onClick={() => handleRatingClick(star)}
              className={`flex w-full cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-left transition-colors ${
                selectedRating === star
                  ? "bg-black text-white shadow-xs"
                  : "text-gray-700 hover:bg-gray-50 hover:text-black"
              }`}
            >
              <div className="flex items-center gap-0.5">
                {[...Array(5)].map((_, i) => (
                  <Star
                    key={i}
                    size={11}
                    fill={
                      i < star
                        ? selectedRating === star
                          ? "white"
                          : "black"
                        : "none"
                    }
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

function FilterWrapper({
  title,
  children,
  isOpen,
  onToggle,
}: FilterWrapperProps) {
  return (
    <div className="border-b border-gray-100 py-2 transition-all last:border-b-0">
      <div
        className="group flex cursor-pointer items-center justify-between py-1.5"
        onClick={onToggle}
      >
        <span className="text-[11px] font-bold uppercase tracking-wider text-black">
          {title}
        </span>
        <ChevronDown
          size={13}
          className={`text-gray-500 transition-transform duration-300 ${
            isOpen ? "rotate-180" : ""
          }`}
        />
      </div>
      {isOpen && (
        <div className="animate-in fade-in duration-200">{children}</div>
      )}
    </div>
  );
}

export default SidebarFilters;
