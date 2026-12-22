import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Menu,
  Package,
  Pencil,
  Plus,
  Search,
  Shirt,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import AdminNotificationBell from "../../components/AdminNotificationBell";
import ProductModal from "../../components/ProductModal";
import {
  API_BASE,
  productApi,
  supplierApi,
  type Category,
  type Product as ApiProduct,
  type Supplier,
} from "../../services/api";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../../utils/imageFallback";
import { confirmDialog } from "../../utils/notify";
import { normalizeSearchText } from "../../utils/productFilters";

interface ProductFormState {
  name: string;
  brandText: string;
  description: string;
  imageUrl: string;
  categoryId: string;
  supplierId: string;
}

interface ModalVariantPayload {
  tempId?: string;
  size: string;
  color: string;
  price: string;
  stock_quantity: string;
  sku: string;
}

interface AdminProductItem extends ApiProduct {
  displayVariantCount: number;
  minPrice: number;
  totalStock: number;
  hasLowStock: boolean;
}

type SortMode =
  | "newest"
  | "price_asc"
  | "price_desc"
  | "variants_desc"
  | "name_asc";
type StockFilter = "all" | "in_stock" | "low" | "out";

const ITEMS_PER_PAGE = 6;
const LOW_STOCK_VARIANT_THRESHOLD = 5;

const INITIAL_FORM: ProductFormState = {
  name: "",
  brandText: "",
  description: "",
  imageUrl: "",
  categoryId: "",
  supplierId: "",
};

function getAdminInitial(): string {
  try {
    const raw = sessionStorage.getItem("auth");
    if (!raw) return "A";
    const parsed = JSON.parse(raw) as {
      user?: { full_name?: string; fullName?: string; email?: string };
    };
    const name =
      parsed.user?.full_name ||
      parsed.user?.fullName ||
      parsed.user?.email ||
      "Admin";
    return name.trim().charAt(0).toUpperCase() || "A";
  } catch {
    return "A";
  }
}

function enrichProducts(data: ApiProduct[]): AdminProductItem[] {
  return data.map((product) => {
    const variants = Array.isArray(product.variants) ? product.variants : [];
    const prices = variants
      .map((variant) => Number(variant.price))
      .filter((price) => Number.isFinite(price) && price > 0);
    const minPrice = prices.length > 0 ? Math.min(...prices) : 0;
    const totalStock = variants.reduce(
      (sum, variant) => sum + (Number(variant.stockQuantity) || 0),
      0
    );
    const hasLowStock =
      variants.length === 0 ||
      variants.some(
        (variant) =>
          (Number(variant.stockQuantity) || 0) <= LOW_STOCK_VARIANT_THRESHOLD
      );

    return {
      ...product,
      displayVariantCount: variants.length,
      minPrice,
      totalStock,
      hasLowStock,
    };
  });
}

function extractApiErrorMessage(error: unknown, fallback: string): string {
  if (
    typeof error === "object" &&
    error !== null &&
    "response" in error &&
    typeof (error as { response?: { data?: { message?: unknown } } }).response
      ?.data?.message === "string"
  ) {
    return (error as { response: { data: { message: string } } }).response.data
      .message;
  }
  if (error instanceof Error && error.message) {
    return error.message;
  }
  return fallback;
}

const ProductManager = () => {
  const navigate = useNavigate();
  const [products, setProducts] = useState<AdminProductItem[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [suppliers, setSuppliers] = useState<Supplier[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>("all");
  const [sortMode, setSortMode] = useState<SortMode>("newest");
  const [stockFilter, setStockFilter] = useState<StockFilter>("all");
  const [brandFilter, setBrandFilter] = useState<string>("all");
  const [showAdvancedFilters, setShowAdvancedFilters] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [showModal, setShowModal] = useState(false);
  const [editingProduct, setEditingProduct] =
    useState<AdminProductItem | null>(null);
  const [formData, setFormData] = useState<ProductFormState>(INITIAL_FORM);

  const quickSearchRef = useRef<HTMLInputElement>(null);

  const reloadProducts = async () => {
    const data = await productApi.getAllForAdmin();
    setProducts(enrichProducts(Array.isArray(data) ? data : []));
    setCurrentPage(1);
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      productApi.getAllForAdmin(),
      productApi.getCategories().catch(() => [] as Category[]),
      supplierApi.getAll().catch(() => [] as Supplier[]),
      axios
        .get<{ status?: string }[]>(`${API_BASE}/orders/admin/all`)
        .catch(() => ({ data: [] as { status?: string }[] })),
    ])
      .then(([productsData, categoriesData, suppliersData, ordersRes]) => {
        if (cancelled) return;
        setProducts(
          enrichProducts(Array.isArray(productsData) ? productsData : [])
        );
        setCategories(Array.isArray(categoriesData) ? categoriesData : []);
        setSuppliers(Array.isArray(suppliersData) ? suppliersData : []);
        const ordersList = Array.isArray(ordersRes.data) ? ordersRes.data : [];
        setPendingOrdersCount(
          ordersList.filter(
            (order) => (order.status || "").toLowerCase() === "pending"
          ).length
        );
      })
      .catch(() => {
        if (!cancelled) {
          toast.error("Lỗi khi tải danh sách sản phẩm");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const handleShortcut = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        quickSearchRef.current?.focus();
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  const categoryMap = useMemo(
    () => new Map(categories.map((cat) => [cat.id, cat.name])),
    [categories]
  );

  const brandOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const product of products) {
      if (product.brandText?.trim()) {
        unique.add(product.brandText.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "vi"));
  }, [products]);

  const lowStockCount = useMemo(
    () => products.filter((product) => product.hasLowStock).length,
    [products]
  );

  const categorySummaryText = useMemo(() => {
    if (categories.length === 0) return "CHƯA CÓ DANH MỤC";
    const preview = categories
      .slice(0, 2)
      .map((cat) => cat.name.toUpperCase())
      .join(", ");
    return categories.length > 2 ? `${preview}, V.V.` : preview;
  }, [categories]);

  const filteredProducts = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchTerm.trim());

    const list = products.filter((product) => {
      if (
        selectedCategoryId !== "all" &&
        String(product.categoryId || "") !== selectedCategoryId
      ) {
        return false;
      }

      if (stockFilter === "low" && !product.hasLowStock) return false;
      if (stockFilter === "out" && product.totalStock > 0) return false;
      if (stockFilter === "in_stock" && product.totalStock <= 0) return false;

      if (
        brandFilter !== "all" &&
        (product.brandText || "").trim() !== brandFilter
      ) {
        return false;
      }

      if (normalizedQuery) {
        const haystacks = [
          product.name,
          product.brandText || "",
          product.description || "",
          `#${product.id}`,
          categoryMap.get(product.categoryId || 0) || "",
        ].map((item) => normalizeSearchText(item));
        if (!haystacks.some((text) => text.includes(normalizedQuery))) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...list];
    if (sortMode === "price_asc") {
      sorted.sort((a, b) => a.minPrice - b.minPrice);
    } else if (sortMode === "price_desc") {
      sorted.sort((a, b) => b.minPrice - a.minPrice);
    } else if (sortMode === "variants_desc") {
      sorted.sort((a, b) => b.displayVariantCount - a.displayVariantCount);
    } else if (sortMode === "name_asc") {
      sorted.sort((a, b) => a.name.localeCompare(b.name, "vi"));
    } else {
      sorted.sort((a, b) => b.id - a.id);
    }

    return sorted;
  }, [
    products,
    searchTerm,
    selectedCategoryId,
    stockFilter,
    brandFilter,
    sortMode,
    categoryMap,
  ]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredProducts.length / ITEMS_PER_PAGE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedProducts = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, safeCurrentPage]);

  const openModal = (product?: AdminProductItem) => {
    if (product) {
      setEditingProduct(product);
      setFormData({
        name: product.name || "",
        brandText: product.brandText || "",
        description: product.description || "",
        imageUrl: product.imageUrl || "",
        categoryId: product.categoryId?.toString() || "",
        supplierId: product.supplierId?.toString() || "",
      });
    } else {
      setEditingProduct(null);
      setFormData(INITIAL_FORM);
    }
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingProduct(null);
    setFormData(INITIAL_FORM);
  };

  const handleSubmit = async (variants?: ModalVariantPayload[]) => {
    try {
      setSaving(true);

      const payload: Partial<ApiProduct> = {
        name: formData.name.trim(),
        brandText: formData.brandText.trim() || undefined,
        description: formData.description.trim() || undefined,
        imageUrl: formData.imageUrl.trim() || undefined,
        categoryId: formData.categoryId
          ? Number.parseInt(formData.categoryId, 10)
          : undefined,
        supplierId: formData.supplierId
          ? Number.parseInt(formData.supplierId, 10)
          : undefined,
      };

      if (variants?.length) {
        payload.variants = variants.map((variant) => ({
          size: variant.size,
          color: variant.color,
          price: Number.parseInt(variant.price, 10) || 0,
          stockQuantity: Number.parseInt(variant.stock_quantity, 10) || 0,
          sku: variant.sku?.trim() || undefined,
        }));
      } else if (!editingProduct) {
        toast.error("⚠️ Vui lòng thêm ít nhất 1 kích cỡ/màu/giá");
        setSaving(false);
        return;
      }

      if (editingProduct) {
        await productApi.update(editingProduct.id, payload);
        toast.success("Cập nhật sản phẩm thành công!");
      } else {
        await productApi.create(payload as Omit<ApiProduct, "id">);
        toast.success("Thêm sản phẩm thành công!");
      }

      await reloadProducts();
      closeModal();
    } catch (error: unknown) {
      toast.error(
        `Lỗi: ${extractApiErrorMessage(error, "Lỗi không xác định")}`
      );
      throw error;
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, name: string) => {
    const confirmed = await confirmDialog({
      title: "Xóa sản phẩm",
      message: `Bạn có chắc chắn muốn xóa sản phẩm "${name}"?`,
      confirmText: "Xác nhận xóa",
      cancelText: "Hủy",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await productApi.delete(id);
      toast.success("Xóa sản phẩm thành công");
      await reloadProducts();
    } catch (error: unknown) {
      toast.error(
        extractApiErrorMessage(error, "Lỗi khi xóa sản phẩm")
      );
    }
  };

  const resetAllFilters = () => {
    setSearchTerm("");
    setSelectedCategoryId("all");
    setSortMode("newest");
    setStockFilter("all");
    setBrandFilter("all");
    setCurrentPage(1);
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);
  const rangeStart =
    filteredProducts.length === 0
      ? 0
      : (safeCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * ITEMS_PER_PAGE,
    filteredProducts.length
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={pendingOrdersCount}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Bar */}
        <header className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EAE8E3] bg-[#FAF9F6] px-5 py-4 lg:px-8">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setSidebarOpen((prev) => !prev)}
              aria-label="Mở menu quản trị"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-xl border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] lg:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <div>
              <h1 className="text-xl font-black tracking-tight text-[#141414] md:text-2xl">
                QUẢN LÝ SẢN PHẨM
              </h1>
              <p className="mt-0.5 text-xs text-neutral-500">
                Quản lý danh mục, biến thể và số lượng sản phẩm H&amp;Q Store
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <div className="relative hidden sm:block">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-400" />
              <input
                ref={quickSearchRef}
                type="text"
                value={searchTerm}
                onChange={(e) => {
                  setSearchTerm(e.target.value);
                  setCurrentPage(1);
                }}
                placeholder="Tìm nhanh..."
                className="w-56 rounded-full border border-[#EAE8E3] bg-white py-2 pl-9 pr-12 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414]"
              />
              <span className="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border border-[#EAE8E3] bg-[#FAF9F6] px-1.5 py-0.5 text-[10px] font-semibold text-neutral-400">
                ⌘K
              </span>
            </div>

            <AdminNotificationBell pendingOrdersCount={pendingOrdersCount} />

            <button
              type="button"
              onClick={() => navigate("/admin/profile")}
              title="Tài khoản quản trị"
              className="flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-linear-to-br from-rose-200 to-amber-100 text-xs font-bold text-[#141414] ring-1 ring-[#EAE8E3] transition hover:opacity-90"
            >
              {adminInitial}
            </button>
          </div>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8">
          <div className="mx-auto max-w-[1440px] space-y-5">
            {/* KPI Summary Row */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {/* Total Products */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Tổng sản phẩm
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50/70 text-amber-700">
                    <Shirt className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3">
                  <span className="text-3xl font-black tracking-tight text-[#141414]">
                    {products.length}
                  </span>
                </div>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  TỔNG SẢN PHẨM
                </p>
              </div>

              {/* Search Results */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Kết quả tìm kiếm
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-600">
                    <Search className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-3xl font-black tracking-tight text-[#141414]">
                    {filteredProducts.length}
                  </span>
                  <span className="rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                    Đang bán
                  </span>
                </div>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  SẢN PHẨM PHÙ HỢP
                </p>
              </div>

              {/* Categories */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Danh mục
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50/70 text-amber-700">
                    <Package className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3">
                  <span className="text-3xl font-black tracking-tight text-[#141414]">
                    {categories.length}
                  </span>
                </div>
                <p className="mt-2 truncate text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  {categorySummaryText}
                </p>
              </div>

              {/* Low Stock Alert */}
              <button
                type="button"
                onClick={() => {
                  setStockFilter((prev) => (prev === "low" ? "all" : "low"));
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  stockFilter === "low"
                    ? "border-red-300 bg-red-50/30"
                    : "border-[#EAE8E3] bg-white hover:border-red-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Tồn kho thấp
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200/70 bg-red-50 text-red-500">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                </div>
                <div className="mt-3 flex items-baseline justify-between gap-2">
                  <span className="text-3xl font-black tracking-tight text-[#141414]">
                    {lowStockCount}
                  </span>
                  <span className="rounded-full border border-red-200/80 bg-red-50 px-2.5 py-0.5 text-[11px] font-bold text-red-600">
                    Cần nhập
                  </span>
                </div>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  CẦN NHẬP THÊM
                </p>
              </button>
            </section>

            {/* Control Toolbar */}
            <section className="rounded-2xl border border-[#EAE8E3] bg-white p-3.5 shadow-2xs">
              <div className="flex flex-wrap items-center gap-2.5">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm kiếm theo tên sản phẩm hoặc mô tả..."
                    className="w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-10 pr-4 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414] focus:bg-white"
                  />
                </div>

                {/* Category Dropdown */}
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400">
                    Danh mục:
                  </span>
                  <select
                    aria-label="Lọc theo danh mục"
                    value={selectedCategoryId}
                    onChange={(e) => {
                      setSelectedCategoryId(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-20 pr-8 text-xs font-bold text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                  >
                    <option value="all">Tất cả</option>
                    {categories.map((cat) => (
                      <option key={cat.id} value={String(cat.id)}>
                        {cat.name}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                </div>

                {/* Sort Dropdown */}
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400">
                    Sắp xếp:
                  </span>
                  <select
                    aria-label="Sắp xếp sản phẩm"
                    value={sortMode}
                    onChange={(e) => {
                      setSortMode(e.target.value as SortMode);
                      setCurrentPage(1);
                    }}
                    className="cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-[68px] pr-8 text-xs font-bold text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                  >
                    <option value="newest">Mới nhất</option>
                    <option value="price_asc">Giá tăng dần</option>
                    <option value="price_desc">Giá giảm dần</option>
                    <option value="variants_desc">Nhiều biến thể</option>
                    <option value="name_asc">Tên A – Z</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                </div>

                <button
                  type="button"
                  onClick={() => openModal()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm sản phẩm
                </button>

                <button
                  type="button"
                  onClick={() => setShowAdvancedFilters((prev) => !prev)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    showAdvancedFilters ||
                    stockFilter !== "all" ||
                    brandFilter !== "all"
                      ? "border-[#141414] bg-[#141414] text-white"
                      : "border-[#EAE8E3] bg-white text-[#141414] hover:border-[#141414]"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Lọc nâng cao
                </button>
              </div>

              {showAdvancedFilters && (
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#EAE8E3] pt-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Kho hàng:
                    </span>
                    <select
                      value={stockFilter}
                      onChange={(e) => {
                        setStockFilter(e.target.value as StockFilter);
                        setCurrentPage(1);
                      }}
                      className="rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
                    >
                      <option value="all">Tất cả trạng thái</option>
                      <option value="in_stock">Còn hàng</option>
                      <option value="low">Tồn kho thấp (≤ 5/mẫu)</option>
                      <option value="out">Hết hàng</option>
                    </select>
                  </div>

                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Thương hiệu:
                    </span>
                    <select
                      value={brandFilter}
                      onChange={(e) => {
                        setBrandFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
                    >
                      <option value="all">Tất cả thương hiệu</option>
                      {brandOptions.map((brand) => (
                        <option key={brand} value={brand}>
                          {brand}
                        </option>
                      ))}
                    </select>
                  </div>

                  {(searchTerm ||
                    selectedCategoryId !== "all" ||
                    stockFilter !== "all" ||
                    brandFilter !== "all" ||
                    sortMode !== "newest") && (
                    <button
                      type="button"
                      onClick={resetAllFilters}
                      className="ml-auto cursor-pointer text-xs font-semibold text-neutral-500 underline hover:text-[#141414]"
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Product Card Grid */}
            {loading ? (
              <div className="rounded-2xl border border-[#EAE8E3] bg-white py-16 text-center text-xs text-neutral-400">
                Đang tải danh sách sản phẩm...
              </div>
            ) : paginatedProducts.length === 0 ? (
              <div className="rounded-2xl border border-[#EAE8E3] bg-white py-16 text-center">
                <p className="text-sm font-semibold text-neutral-600">
                  Không tìm thấy sản phẩm phù hợp.
                </p>
                <button
                  type="button"
                  onClick={resetAllFilters}
                  className="mt-3 cursor-pointer rounded-xl border border-[#EAE8E3] px-4 py-2 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              <>
                <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {paginatedProducts.map((product) => {
                    const categoryName = product.categoryId
                      ? categoryMap.get(product.categoryId) ||
                        `Danh mục #${product.categoryId}`
                      : "Chưa phân loại";

                    return (
                      <article
                        key={product.id}
                        className="group flex flex-col overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs transition hover:border-neutral-300 hover:shadow-md"
                      >
                        {/* Image Container */}
                        <div className="relative h-56 w-full overflow-hidden bg-[#F5F4F0]">
                          <img
                            src={getSafeProductImage(product.imageUrl)}
                            alt={product.name}
                            onError={handleProductImageError}
                            className="h-full w-full object-cover object-top transition duration-500 group-hover:scale-105"
                          />

                          {/* Floating Product ID Pill */}
                          <span className="absolute bottom-3 left-3 rounded-md border border-[#EAE8E3]/80 bg-white/95 px-2.5 py-1 text-[11px] font-bold text-[#141414] shadow-2xs backdrop-blur-xs">
                            Mã #{product.id}
                          </span>

                          {/* Optional Low / Out-of-stock pill */}
                          {product.totalStock === 0 ? (
                            <span className="absolute right-3 top-3 rounded-full border border-red-200/80 bg-red-50/95 px-2.5 py-0.5 text-[10px] font-bold text-red-600 backdrop-blur-xs">
                              Hết hàng
                            </span>
                          ) : product.hasLowStock ? (
                            <span className="absolute right-3 top-3 rounded-full border border-amber-200/80 bg-amber-50/95 px-2.5 py-0.5 text-[10px] font-bold text-amber-700 backdrop-blur-xs">
                              Sắp hết
                            </span>
                          ) : null}
                        </div>

                        {/* Card Details */}
                        <div className="flex flex-1 flex-col justify-between p-4">
                          <div>
                            <h3
                              title={product.name}
                              className="truncate text-[15px] font-bold text-[#141414]"
                            >
                              {product.name}
                            </h3>
                            <p className="mt-1 truncate text-[11px] text-neutral-500">
                              Thương hiệu: {product.brandText || "H&Q"} · Danh
                              mục: {categoryName}
                            </p>
                          </div>

                          <div className="mt-3.5 flex items-center justify-between gap-2 pt-1">
                            <div className="flex min-w-0 items-center gap-2">
                              <span className="whitespace-nowrap text-[14px] font-extrabold text-[#141414]">
                                {product.minPrice > 0
                                  ? `${product.minPrice.toLocaleString("vi-VN")}đ`
                                  : "Liên hệ"}
                              </span>
                              <span className="text-neutral-300">•</span>
                              {product.displayVariantCount > 0 ? (
                                <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-full border border-emerald-200/80 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-emerald-700">
                                  <Check className="h-3 w-3 stroke-[2.5]" />
                                  {product.displayVariantCount} biến thể
                                </span>
                              ) : (
                                <span className="whitespace-nowrap rounded-full border border-amber-200/80 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-700">
                                  0 biến thể
                                </span>
                              )}
                            </div>

                            <div className="flex shrink-0 items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => openModal(product)}
                                title="Chỉnh sửa sản phẩm"
                                aria-label={`Chỉnh sửa ${product.name}`}
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDelete(product.id, product.name)
                                }
                                title="Xóa sản phẩm"
                                aria-label={`Xóa ${product.name}`}
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-red-200/80 bg-white text-red-500 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </section>

                {/* Pagination Bar */}
                <div className="flex flex-wrap items-center justify-between gap-3 pt-1 text-xs text-neutral-500">
                  <span>
                    Hiển thị {rangeStart}–{rangeEnd} trong{" "}
                    {filteredProducts.length} sản phẩm
                  </span>

                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      disabled={safeCurrentPage === 1}
                      onClick={() =>
                        setCurrentPage((prev) => Math.max(1, prev - 1))
                      }
                      aria-label="Trang trước"
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] bg-white text-neutral-600 transition hover:border-[#141414] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>

                    {Array.from({ length: totalPages }, (_, idx) => idx + 1)
                      .slice(
                        Math.max(0, safeCurrentPage - 3),
                        Math.max(5, safeCurrentPage + 2)
                      )
                      .map((pageNum) => (
                        <button
                          key={pageNum}
                          type="button"
                          onClick={() => setCurrentPage(pageNum)}
                          className={`h-7 min-w-[28px] cursor-pointer rounded-lg px-2 text-xs font-bold transition ${
                            safeCurrentPage === pageNum
                              ? "border border-[#EAE8E3] bg-white text-[#141414] shadow-2xs"
                              : "text-neutral-500 hover:text-[#141414]"
                          }`}
                        >
                          {pageNum}
                        </button>
                      ))}

                    <button
                      type="button"
                      disabled={safeCurrentPage === totalPages}
                      onClick={() =>
                        setCurrentPage((prev) => Math.min(totalPages, prev + 1))
                      }
                      aria-label="Trang sau"
                      className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] bg-white text-neutral-600 transition hover:border-[#141414] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </main>
      </div>

      {/* Product Create / Edit Modal */}
      <ProductModal
        isOpen={showModal}
        isEditing={!!editingProduct}
        formData={formData}
        editingProduct={editingProduct}
        categories={categories}
        suppliers={suppliers}
        onClose={closeModal}
        onFormDataChange={setFormData}
        onSave={handleSubmit}
        loading={saving}
      />
    </div>
  );
};

export default ProductManager;
