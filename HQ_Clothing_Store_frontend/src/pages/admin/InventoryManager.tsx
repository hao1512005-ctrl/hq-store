import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  AlertTriangle,
  Box,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  Eye,
  Menu,
  PackagePlus,
  Pencil,
  RefreshCw,
  Search,
  ShoppingCart,
  TrendingUp,
  Upload,
  X,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import AdminNotificationBell from "../../components/AdminNotificationBell";
import { API_BASE, productApi, type Product } from "../../services/api";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../../utils/imageFallback";
import { normalizeSearchText } from "../../utils/productFilters";

interface InventoryApiRecord {
  sku?: string | null;
  productName?: string | null;
  categoryName?: string | null;
  stockQuantity?: number | null;
  size?: string | null;
  color?: string | null;
  reservedQuantity?: number | null;
  updatedAt?: string | null;
}

interface EnrichedInventoryRow {
  rowKey: string;
  sku: string;
  productName: string;
  categoryName: string;
  size: string;
  color: string;
  stockQuantity: number;
  reservedQuantity: number;
  availableQuantity: number;
  updatedAt: string;
  imageUrl: string;
  matchedProduct?: Product;
}

type InventoryStatusFilter = "all" | "inStock" | "lowStock" | "outOfStock";

const ITEMS_PER_PAGE = 5;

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

function getStockStatusMeta(stockQuantity: number): {
  label: string;
  badgeClass: string;
} {
  if (stockQuantity >= 20) {
    return {
      label: "Đủ hàng",
      badgeClass:
        "border border-emerald-200/80 bg-emerald-50 text-emerald-700",
    };
  }
  if (stockQuantity > 0) {
    return {
      label: "Sắp hết",
      badgeClass: "border border-amber-200/80 bg-amber-50 text-amber-700",
    };
  }
  return {
    label: "Cần nhập",
    badgeClass: "border border-red-200/80 bg-red-50 text-red-600",
  };
}

function escapeCsvCell(value: string | number): string {
  const str = String(value);
  if (str.includes(",") || str.includes('"') || str.includes("\n")) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const InventoryManager = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [rawInventory, setRawInventory] = useState<InventoryApiRecord[]>([]);
  const [adminProducts, setAdminProducts] = useState<Product[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [syncing, setSyncing] = useState(false);

  const [searchTerm, setSearchTerm] = useState("");
  const [statusFilter, setStatusFilter] =
    useState<InventoryStatusFilter>("all");
  const [categoryFilter, setCategoryFilter] = useState<string>("all");
  const [currentPage, setCurrentPage] = useState(1);

  const [viewingRow, setViewingRow] = useState<EnrichedInventoryRow | null>(
    null
  );
  const [editingRow, setEditingRow] = useState<EnrichedInventoryRow | null>(
    null
  );
  const [isImportModalOpen, setIsImportModalOpen] = useState(false);
  const [selectedImportSku, setSelectedImportSku] = useState("");
  const [importDelta, setImportDelta] = useState<number>(10);
  const [editStockValue, setEditStockValue] = useState<number>(0);
  const [isSavingStock, setIsSavingStock] = useState(false);

  const quickSearchRef = useRef<HTMLInputElement>(null);

  const fetchInventoryBundle = async (showToast = false) => {
    if (showToast) setSyncing(true);
    else setLoading(true);

    try {
      const [inventoryRes, productsList, ordersRes] = await Promise.all([
        axios.get<InventoryApiRecord[]>(`${API_BASE}/promotions/inventory`),
        productApi.getAllForAdmin().catch(() => [] as Product[]),
        axios
          .get<{ status?: string }[]>(`${API_BASE}/orders/admin/all`)
          .catch(() => ({ data: [] as { status?: string }[] })),
      ]);

      setRawInventory(Array.isArray(inventoryRes.data) ? inventoryRes.data : []);
      setAdminProducts(Array.isArray(productsList) ? productsList : []);
      const ordersList = Array.isArray(ordersRes.data) ? ordersRes.data : [];
      setPendingOrdersCount(
        ordersList.filter((o) => (o.status || "").toLowerCase() === "pending")
          .length
      );
      if (showToast) {
        toast.success("Đã đồng bộ dữ liệu tồn kho mới nhất.");
      }
    } catch {
      toast.error("Lỗi kết nối máy chủ khi tải dữ liệu kho!");
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      axios.get<InventoryApiRecord[]>(`${API_BASE}/promotions/inventory`),
      productApi.getAllForAdmin().catch(() => [] as Product[]),
      axios
        .get<{ status?: string }[]>(`${API_BASE}/orders/admin/all`)
        .catch(() => ({ data: [] as { status?: string }[] })),
    ])
      .then(([inventoryRes, productsList, ordersRes]) => {
        if (cancelled) return;
        setRawInventory(
          Array.isArray(inventoryRes.data) ? inventoryRes.data : []
        );
        setAdminProducts(Array.isArray(productsList) ? productsList : []);
        const ordersList = Array.isArray(ordersRes.data) ? ordersRes.data : [];
        setPendingOrdersCount(
          ordersList.filter(
            (o) => (o.status || "").toLowerCase() === "pending"
          ).length
        );
      })
      .catch(() => {
        if (!cancelled) {
          toast.error("Lỗi kết nối máy chủ khi tải dữ liệu kho!");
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

  const enrichedInventory = useMemo<EnrichedInventoryRow[]>(() => {
    const productByName = new Map<string, Product>();
    const productBySku = new Map<string, Product>();

    for (const product of adminProducts) {
      if (product.name) {
        productByName.set(product.name.trim().toLowerCase(), product);
      }
      for (const variant of product.variants || []) {
        if (variant.sku) {
          productBySku.set(variant.sku.trim().toLowerCase(), product);
        }
      }
    }

    return rawInventory.map((item, idx) => {
      const sku = (item.sku || "").trim() || `SKU-${idx + 1}`;
      const productName = (item.productName || "").trim() || "Sản phẩm H&Q";
      const size = (item.size || "").trim() || "Free";
      const color = (item.color || "").trim() || "Mặc định";
      const stockQuantity = Math.max(0, Number(item.stockQuantity ?? 0));
      const reservedQuantity = Math.max(0, Number(item.reservedQuantity ?? 0));
      const availableQuantity = Math.max(0, stockQuantity - reservedQuantity);
      const matchedProduct =
        productBySku.get(sku.toLowerCase()) ||
        productByName.get(productName.toLowerCase());

      return {
        rowKey: `${sku}-${size}-${color}-${idx}`,
        sku,
        productName,
        categoryName: (item.categoryName || "").trim() || "Khác",
        size,
        color,
        stockQuantity,
        reservedQuantity,
        availableQuantity,
        updatedAt: item.updatedAt || "",
        imageUrl: matchedProduct?.imageUrl || "",
        matchedProduct,
      };
    });
  }, [rawInventory, adminProducts]);

  const categoryOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const item of enrichedInventory) {
      if (item.categoryName && item.categoryName !== "N/A") {
        unique.add(item.categoryName);
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "vi"));
  }, [enrichedInventory]);

  const stats = useMemo(() => {
    const totalTypes = enrichedInventory.length;
    let inStock = 0;
    let lowStock = 0;
    let outOfStock = 0;
    let totalQuantity = 0;

    for (const item of enrichedInventory) {
      if (item.stockQuantity >= 20) inStock += 1;
      else if (item.stockQuantity > 0) lowStock += 1;
      else outOfStock += 1;
      totalQuantity += item.availableQuantity;
    }

    return { totalTypes, inStock, lowStock, outOfStock, totalQuantity };
  }, [enrichedInventory]);

  const filteredData = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchTerm.trim());

    return enrichedInventory.filter((item) => {
      if (statusFilter === "inStock" && item.stockQuantity < 20) return false;
      if (
        statusFilter === "lowStock" &&
        (item.stockQuantity <= 0 || item.stockQuantity >= 20)
      ) {
        return false;
      }
      if (statusFilter === "outOfStock" && item.stockQuantity > 0) {
        return false;
      }

      if (categoryFilter !== "all" && item.categoryName !== categoryFilter) {
        return false;
      }

      if (normalizedQuery) {
        const haystacks = [
          item.sku,
          item.productName,
          item.size,
          item.color,
          item.categoryName,
        ].map((field) => normalizeSearchText(field));
        if (!haystacks.some((text) => text.includes(normalizedQuery))) {
          return false;
        }
      }

      return true;
    });
  }, [enrichedInventory, searchTerm, statusFilter, categoryFilter]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredData.length / ITEMS_PER_PAGE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const currentItems = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredData.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredData, safeCurrentPage]);

  const handleExportCsv = () => {
    if (filteredData.length === 0) {
      toast.info("Không có dữ liệu kho để xuất báo cáo.");
      return;
    }
    const headers = [
      "Mã SKU",
      "Sản phẩm",
      "Danh mục",
      "Kích cỡ",
      "Màu sắc",
      "Tồn kho",
      "Đã đặt",
      "Có thể bán",
      "Trạng thái",
    ];
    const rows = filteredData.map((row) => [
      row.sku,
      row.productName,
      row.categoryName,
      row.size,
      row.color,
      row.stockQuantity,
      row.reservedQuantity,
      row.availableQuantity,
      getStockStatusMeta(row.stockQuantity).label,
    ]);
    const csvContent =
      "\uFEFF" +
      [headers, ...rows]
        .map((line) => line.map(escapeCsvCell).join(","))
        .join("\n");

    const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `bao-cao-kho-${new Date().toISOString().slice(0, 10)}.csv`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success(`Đã xuất báo cáo ${filteredData.length} SKU.`);
  };

  const updateSkuStockInBackend = async (
    targetRow: EnrichedInventoryRow,
    newStockQuantity: number
  ) => {
    const product = targetRow.matchedProduct;
    if (!product || !product.variants?.length) {
      toast.warning(
        "Không tìm thấy biến thể gốc của SKU này. Vui lòng cập nhật tại trang Sản phẩm."
      );
      return false;
    }

    const updatedVariants = product.variants.map((variant) => {
      const sameSku =
        variant.sku &&
        variant.sku.trim().toLowerCase() === targetRow.sku.toLowerCase();
      const sameSizeColor =
        variant.size.trim().toLowerCase() === targetRow.size.toLowerCase() &&
        variant.color.trim().toLowerCase() === targetRow.color.toLowerCase();

      if (sameSku || sameSizeColor) {
        return {
          size: variant.size,
          color: variant.color,
          price: Number(variant.price) || 0,
          stockQuantity: Math.max(0, newStockQuantity),
          sku: variant.sku,
        };
      }
      return {
        size: variant.size,
        color: variant.color,
        price: Number(variant.price) || 0,
        stockQuantity: Math.max(0, Number(variant.stockQuantity) || 0),
        sku: variant.sku,
      };
    });

    await productApi.update(product.id, {
      name: product.name,
      brandText: product.brandText,
      description: product.description,
      imageUrl: product.imageUrl,
      categoryId: product.categoryId,
      supplierId: product.supplierId,
      variants: updatedVariants,
    });
    return true;
  };

  const handleOpenEditStock = (row: EnrichedInventoryRow) => {
    setEditingRow(row);
    setEditStockValue(row.stockQuantity);
  };

  const handleSaveEditStock = async (event: FormEvent) => {
    event.preventDefault();
    if (!editingRow) return;
    setIsSavingStock(true);
    try {
      const updated = await updateSkuStockInBackend(editingRow, editStockValue);
      if (updated) {
        toast.success(
          `Đã cập nhật tồn kho ${editingRow.sku} thành ${Math.max(0, editStockValue)}.`
        );
        setEditingRow(null);
        await fetchInventoryBundle(false);
      }
    } catch {
      toast.error("Không thể cập nhật số lượng tồn kho.");
    } finally {
      setIsSavingStock(false);
    }
  };

  const handleOpenImportModal = () => {
    const firstCandidate =
      filteredData[0]?.rowKey || enrichedInventory[0]?.rowKey || "";
    setSelectedImportSku(firstCandidate);
    setImportDelta(10);
    setIsImportModalOpen(true);
  };

  const handleSubmitImportStock = async (event: FormEvent) => {
    event.preventDefault();
    const target = enrichedInventory.find(
      (item) => item.rowKey === selectedImportSku
    );
    if (!target) {
      toast.warning("Vui lòng chọn mã SKU cần nhập kho.");
      return;
    }
    if (importDelta <= 0) {
      toast.warning("Số lượng nhập kho phải lớn hơn 0.");
      return;
    }

    setIsSavingStock(true);
    try {
      const nextStock = target.stockQuantity + importDelta;
      const updated = await updateSkuStockInBackend(target, nextStock);
      if (updated) {
        toast.success(
          `Đã nhập thêm +${importDelta} cho ${target.sku} (Tồn mới: ${nextStock}).`
        );
        setIsImportModalOpen(false);
        await fetchInventoryBundle(false);
      }
    } catch {
      toast.error("Lỗi khi thực hiện nhập kho.");
    } finally {
      setIsSavingStock(false);
    }
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);
  const rangeStart =
    filteredData.length === 0 ? 0 : (safeCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * ITEMS_PER_PAGE,
    filteredData.length
  );

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={pendingOrdersCount}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header Bar */}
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
                QUẢN LÝ KHO HÀNG
              </h1>
              <p className="mt-0.5 text-xs text-neutral-500">
                Theo dõi tồn kho, hàng chờ giao, nhập xuất và trạng thái tồn kho
                H&amp;Q Store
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

        {/* Workspace */}
        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8">
          <div className="mx-auto max-w-[1440px] space-y-5">
            {/* 5 KPI Summary Cards */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-5">
              {/* Total SKUs */}
              <button
                type="button"
                onClick={() => {
                  setStatusFilter("all");
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  statusFilter === "all"
                    ? "border-[#141414] bg-white"
                    : "border-[#EAE8E3] bg-white hover:border-neutral-300"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Loại sản phẩm
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/70 bg-indigo-50 text-indigo-600">
                    <Box className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {stats.totalTypes}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  SKU PHÂN LOẠI
                </p>
              </button>

              {/* In Stock */}
              <button
                type="button"
                onClick={() => {
                  setStatusFilter((prev) =>
                    prev === "inStock" ? "all" : "inStock"
                  );
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  statusFilter === "inStock"
                    ? "border-emerald-400 bg-emerald-50/30"
                    : "border-[#EAE8E3] bg-white hover:border-emerald-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Đủ hàng
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-600">
                    <Check className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {stats.inStock}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  TỒN KHO ỔN ĐỊNH
                </p>
              </button>

              {/* Low Stock */}
              <button
                type="button"
                onClick={() => {
                  setStatusFilter((prev) =>
                    prev === "lowStock" ? "all" : "lowStock"
                  );
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  statusFilter === "lowStock"
                    ? "border-amber-400 bg-amber-50/30"
                    : "border-[#EAE8E3] bg-white hover:border-amber-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Sắp hết
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50 text-amber-600">
                    <AlertTriangle className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {stats.lowStock}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  CẦN THEO DÕI
                </p>
              </button>

              {/* Out of stock / Reorder needed */}
              <button
                type="button"
                onClick={() => {
                  setStatusFilter((prev) =>
                    prev === "outOfStock" ? "all" : "outOfStock"
                  );
                  setCurrentPage(1);
                }}
                className={`cursor-pointer rounded-2xl border p-5 text-left shadow-2xs transition ${
                  statusFilter === "outOfStock"
                    ? "border-red-400 bg-red-50/30"
                    : "border-[#EAE8E3] bg-white hover:border-red-200"
                }`}
              >
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Cần nhập
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-red-200/70 bg-red-50 text-red-500">
                    <ShoppingCart className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {stats.outOfStock}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  HẾT HÀNG TRONG KHO
                </p>
              </button>

              {/* Total Quantity */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Tổng tồn
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/70 bg-indigo-50 text-indigo-600">
                    <TrendingUp className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {stats.totalQuantity.toLocaleString("vi-VN")}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  SẢN PHẨM TRONG KHO
                </p>
              </div>
            </section>

            {/* Main Table Card */}
            <section className="overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs">
              {/* Filter & Action Toolbar */}
              <div className="flex flex-wrap items-center gap-2.5 border-b border-[#EAE8E3] p-4">
                <div className="relative min-w-[220px] flex-1">
                  <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                  <input
                    type="text"
                    value={searchTerm}
                    onChange={(e) => {
                      setSearchTerm(e.target.value);
                      setCurrentPage(1);
                    }}
                    placeholder="Tìm kiếm theo mã SKU, tên sản phẩm..."
                    className="w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-10 pr-4 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414] focus:bg-white"
                  />
                </div>

                {/* Combined Filter Select Pills */}
                <div className="flex flex-wrap items-center overflow-hidden rounded-xl border border-[#EAE8E3] bg-[#FAF9F6]">
                  <div className="relative flex items-center">
                    <span className="pointer-events-none pl-3 text-xs text-neutral-400">
                      Trạng thái:
                    </span>
                    <select
                      aria-label="Lọc trạng thái kho"
                      value={statusFilter}
                      onChange={(e) => {
                        setStatusFilter(
                          e.target.value as InventoryStatusFilter
                        );
                        setCurrentPage(1);
                      }}
                      className="cursor-pointer appearance-none bg-transparent py-2 pl-1.5 pr-6 text-xs font-bold text-[#141414] outline-none"
                    >
                      <option value="all">Tất cả</option>
                      <option value="inStock">Đủ hàng (≥ 20)</option>
                      <option value="lowStock">Sắp hết (1–19)</option>
                      <option value="outOfStock">Cần nhập (0)</option>
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                  </div>

                  <span className="h-4 w-px bg-[#EAE8E3]" />

                  <div className="relative flex items-center">
                    <span className="pointer-events-none pl-3 text-xs text-neutral-400">
                      Kho:
                    </span>
                    <select
                      aria-label="Lọc theo danh mục kho"
                      value={categoryFilter}
                      onChange={(e) => {
                        setCategoryFilter(e.target.value);
                        setCurrentPage(1);
                      }}
                      className="cursor-pointer appearance-none bg-transparent py-2 pl-1.5 pr-7 text-xs font-bold text-[#141414] outline-none"
                    >
                      <option value="all">Tổng kho H&amp;Q</option>
                      {categoryOptions.map((cat) => (
                        <option key={cat} value={cat}>
                          {cat}
                        </option>
                      ))}
                    </select>
                    <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                  </div>
                </div>

                {/* Action Buttons */}
                <button
                  type="button"
                  onClick={() => void fetchInventoryBundle(true)}
                  disabled={syncing}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black disabled:opacity-60"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${syncing ? "animate-spin" : ""}`}
                  />
                  Đồng bộ kho
                </button>

                <button
                  type="button"
                  onClick={handleExportCsv}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2 text-xs font-semibold text-[#141414] transition hover:border-[#141414]"
                >
                  <Upload className="h-3.5 w-3.5" />
                  Xuất báo cáo
                </button>

                <button
                  type="button"
                  onClick={handleOpenImportModal}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2 text-xs font-semibold text-[#141414] transition hover:border-[#141414]"
                >
                  <Download className="h-3.5 w-3.5" />
                  Nhập kho
                </button>
              </div>

              {/* Inventory Table */}
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] text-left">
                  <thead>
                    <tr className="border-b border-[#EAE8E3] bg-[#FAF9F6]/60 text-[10px] font-bold uppercase tracking-[0.12em] text-neutral-400">
                      <th className="py-3 pl-5 pr-3">MÃ SKU</th>
                      <th className="py-3 px-3">SẢN PHẨM &amp; BIẾN THỂ</th>
                      <th className="py-3 px-3 text-right">TỒN KHO</th>
                      <th className="py-3 px-3 text-right">ĐÃ ĐẶT</th>
                      <th className="py-3 px-3 text-right">CÓ THỂ BÁN</th>
                      <th className="py-3 px-3 text-center">TRẠNG THÁI</th>
                      <th className="py-3 pl-3 pr-5 text-right">THAO TÁC</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-[#EAE8E3] text-xs">
                    {loading ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-16 text-center text-neutral-400"
                        >
                          Đang tải dữ liệu kho hàng...
                        </td>
                      </tr>
                    ) : currentItems.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="py-16 text-center text-neutral-400"
                        >
                          Không có SKU phù hợp với bộ lọc hiện tại.
                        </td>
                      </tr>
                    ) : (
                      currentItems.map((item) => {
                        const statusMeta = getStockStatusMeta(
                          item.stockQuantity
                        );
                        const isLowOrEmpty = item.stockQuantity < 20;

                        return (
                          <tr
                            key={item.rowKey}
                            className="transition hover:bg-[#FAF9F6]/60"
                          >
                            {/* SKU Code Pill */}
                            <td className="py-3.5 pl-5 pr-3">
                              <span className="inline-block rounded-md border border-indigo-200/70 bg-indigo-50/70 px-2.5 py-1 font-mono text-[11px] font-bold text-indigo-700">
                                {item.sku}
                              </span>
                            </td>

                            {/* Product Thumbnail + Name + Variant */}
                            <td className="py-3.5 px-3">
                              <div className="flex items-center gap-3">
                                <img
                                  src={getSafeProductImage(item.imageUrl)}
                                  alt={item.productName}
                                  onError={handleProductImageError}
                                  className="h-10 w-10 shrink-0 rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] object-cover"
                                />
                                <div className="min-w-0">
                                  <p className="max-w-xs truncate font-bold text-[#141414]">
                                    {item.productName}
                                  </p>
                                  <p className="mt-0.5 text-[11px] text-neutral-500">
                                    {item.size} | {item.color}
                                  </p>
                                </div>
                              </div>
                            </td>

                            {/* Stock Quantity */}
                            <td className="py-3.5 px-3 text-right">
                              <span
                                className={`font-extrabold ${
                                  item.stockQuantity <= 0
                                    ? "text-red-600"
                                    : isLowOrEmpty
                                      ? "text-amber-600"
                                      : "text-[#141414]"
                                }`}
                              >
                                {item.stockQuantity}
                              </span>
                            </td>

                            {/* Reserved Quantity */}
                            <td className="py-3.5 px-3 text-right">
                              <span
                                className={`font-semibold ${
                                  item.reservedQuantity > 0
                                    ? "font-bold text-amber-600"
                                    : "text-neutral-500"
                                }`}
                              >
                                {item.reservedQuantity}
                              </span>
                            </td>

                            {/* Available Quantity */}
                            <td className="py-3.5 px-3 text-right">
                              <span
                                className={`font-extrabold ${
                                  item.availableQuantity <= 0
                                    ? "text-red-600"
                                    : item.availableQuantity < 20
                                      ? "text-amber-600"
                                      : "text-emerald-600"
                                }`}
                              >
                                {item.availableQuantity}
                              </span>
                            </td>

                            {/* Status Badge */}
                            <td className="py-3.5 px-3 text-center">
                              <span
                                className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold whitespace-nowrap ${statusMeta.badgeClass}`}
                              >
                                {statusMeta.label}
                              </span>
                            </td>

                            {/* Icon-only Actions */}
                            <td className="py-3.5 pl-3 pr-5 text-right">
                              <div className="inline-flex items-center gap-1.5">
                                <button
                                  type="button"
                                  onClick={() => setViewingRow(item)}
                                  title="Xem chi tiết SKU"
                                  aria-label={`Xem chi tiết ${item.sku}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                                >
                                  <Eye className="h-3.5 w-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => handleOpenEditStock(item)}
                                  title="Điều chỉnh tồn kho"
                                  aria-label={`Điều chỉnh tồn kho ${item.sku}`}
                                  className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-full border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Pagination Footer */}
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#EAE8E3] px-5 py-3.5 text-xs text-neutral-500">
                <span>
                  Hiển thị {rangeStart}–{rangeEnd} trong {filteredData.length}{" "}
                  SKU
                </span>

                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    disabled={safeCurrentPage === 1}
                    onClick={() =>
                      setCurrentPage((prev) => Math.max(1, prev - 1))
                    }
                    aria-label="Trang trước"
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] text-neutral-600 transition hover:border-[#141414] disabled:cursor-not-allowed disabled:opacity-40"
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
                            ? "border border-[#EAE8E3] bg-[#FAF9F6] text-[#141414] shadow-2xs"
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
                    className="flex h-7 w-7 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] text-neutral-600 transition hover:border-[#141414] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            </section>
          </div>
        </main>
      </div>

      {/* View SKU Detail Modal */}
      {viewingRow && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setViewingRow(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[460px] overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Box className="h-4 w-4 text-[#141414]" />
                <h3 className="text-[15px] font-bold text-[#141414]">
                  Chi tiết tồn kho SKU
                </h3>
                <span className="rounded-md border border-indigo-200/70 bg-indigo-50 px-2 py-0.5 font-mono text-[11px] font-bold text-indigo-700">
                  {viewingRow.sku}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingRow(null)}
                aria-label="Đóng"
                className="cursor-pointer rounded-full p-1 text-neutral-400 transition hover:bg-neutral-100 hover:text-[#141414]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              <div className="flex items-center gap-3.5 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-3.5">
                <img
                  src={getSafeProductImage(viewingRow.imageUrl)}
                  alt={viewingRow.productName}
                  onError={handleProductImageError}
                  className="h-14 w-14 shrink-0 rounded-lg border border-[#EAE8E3] bg-white object-cover"
                />
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#141414]">
                    {viewingRow.productName}
                  </p>
                  <p className="mt-0.5 text-[11px] text-neutral-500">
                    Biến thể: {viewingRow.size} | {viewingRow.color} · Danh mục:{" "}
                    {viewingRow.categoryName}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="rounded-xl border border-[#EAE8E3] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                    TỒN KHO
                  </p>
                  <p className="mt-1 text-lg font-black text-[#141414]">
                    {viewingRow.stockQuantity}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAE8E3] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                    ĐÃ ĐẶT
                  </p>
                  <p className="mt-1 text-lg font-black text-amber-600">
                    {viewingRow.reservedQuantity}
                  </p>
                </div>
                <div className="rounded-xl border border-[#EAE8E3] p-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                    CÓ THỂ BÁN
                  </p>
                  <p className="mt-1 text-lg font-black text-emerald-600">
                    {viewingRow.availableQuantity}
                  </p>
                </div>
              </div>

              <div className="flex items-center justify-between rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-3.5 py-2.5">
                <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                  TRẠNG THÁI KHO
                </span>
                <span
                  className={`rounded-full px-3 py-1 text-[11px] font-bold ${
                    getStockStatusMeta(viewingRow.stockQuantity).badgeClass
                  }`}
                >
                  {getStockStatusMeta(viewingRow.stockQuantity).label}
                </span>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-6 pb-5 pt-1">
              <button
                type="button"
                onClick={() => setViewingRow(null)}
                className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewingRow;
                  setViewingRow(null);
                  handleOpenEditStock(target);
                }}
                className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-black"
              >
                Điều chỉnh tồn kho
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Adjust Single SKU Stock Modal */}
      {editingRow && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => !isSavingStock && setEditingRow(null)}
        >
          <form
            onSubmit={handleSaveEditStock}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[420px] overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <Pencil className="h-4 w-4 text-[#141414]" />
                <h3 className="text-[15px] font-bold text-[#141414]">
                  Điều chỉnh tồn kho
                </h3>
                <span className="rounded-md bg-[#F6EFE0] px-2 py-0.5 font-mono text-[11px] font-bold text-[#8B6B2E]">
                  {editingRow.sku}
                </span>
              </div>
              <button
                type="button"
                disabled={isSavingStock}
                onClick={() => setEditingRow(null)}
                className="cursor-pointer rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-[#141414]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              <div className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-3.5">
                <p className="font-bold text-[#141414]">
                  {editingRow.productName}
                </p>
                <p className="mt-0.5 text-[11px] text-neutral-500">
                  Biến thể: {editingRow.size} | {editingRow.color} · Đã đặt:{" "}
                  {editingRow.reservedQuantity}
                </p>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  SỐ LƯỢNG TỒN KHO MỚI
                </label>
                <input
                  required
                  type="number"
                  min={0}
                  value={editStockValue}
                  onChange={(e) =>
                    setEditStockValue(Math.max(0, Number(e.target.value)))
                  }
                  className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-sm font-bold text-[#141414] outline-none focus:border-[#141414]"
                />
                <p className="mt-1.5 text-[11px] text-neutral-500">
                  Có thể bán sau điều chỉnh:{" "}
                  <strong className="text-[#141414]">
                    {Math.max(0, editStockValue - editingRow.reservedQuantity)}
                  </strong>
                </p>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-6 pb-5 pt-1">
              <button
                type="button"
                disabled={isSavingStock}
                onClick={() => setEditingRow(null)}
                className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSavingStock}
                className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-black disabled:opacity-50"
              >
                {isSavingStock ? "Đang lưu..." : "Lưu thay đổi"}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Quick Stock-In Modal ("Nhập kho") */}
      {isImportModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => !isSavingStock && setIsImportModalOpen(false)}
        >
          <form
            onSubmit={handleSubmitImportStock}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-[440px] overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <PackagePlus className="h-4 w-4 text-[#141414]" />
                <h3 className="text-[15px] font-bold text-[#141414]">
                  Nhập kho nhanh
                </h3>
              </div>
              <button
                type="button"
                disabled={isSavingStock}
                onClick={() => setIsImportModalOpen(false)}
                className="cursor-pointer rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-[#141414]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-4 p-6 text-xs">
              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  CHỌN MÃ SKU CẦN NHẬP
                </label>
                <div className="relative mt-1.5">
                  <select
                    value={selectedImportSku}
                    onChange={(e) => setSelectedImportSku(e.target.value)}
                    className="w-full cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-white py-2.5 pl-3.5 pr-8 text-xs font-semibold text-[#141414] outline-none focus:border-[#141414]"
                  >
                    {enrichedInventory.map((row) => (
                      <option key={row.rowKey} value={row.rowKey}>
                        [{row.sku}] {row.productName} ({row.size}/{row.color}) –
                        Tồn: {row.stockQuantity}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-4 w-4 -translate-y-1/2 text-neutral-400" />
                </div>
              </div>

              <div>
                <label className="block text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-500">
                  SỐ LƯỢNG NHẬP THÊM
                </label>
                <input
                  required
                  type="number"
                  min={1}
                  value={importDelta}
                  onChange={(e) =>
                    setImportDelta(Math.max(1, Number(e.target.value)))
                  }
                  className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-sm font-bold text-[#141414] outline-none focus:border-[#141414]"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 px-6 pb-5 pt-1">
              <button
                type="button"
                disabled={isSavingStock}
                onClick={() => setIsImportModalOpen(false)}
                className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
              >
                Hủy
              </button>
              <button
                type="submit"
                disabled={isSavingStock}
                className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white shadow-sm transition hover:bg-black disabled:opacity-50"
              >
                {isSavingStock ? "Đang nhập kho..." : "Xác nhận nhập kho"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};

export default InventoryManager;
