import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  Calendar,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Eye,
  FileText,
  Menu,
  Pencil,
  Plus,
  Search,
  SlidersHorizontal,
  Tag,
  Trash2,
  X,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import AdminNotificationBell from "../../components/AdminNotificationBell";
import NewsModal, { type NewsFormData } from "../../components/NewsModal";
import { API_BASE, newsApi, type NewsManagerItem } from "../../services/api";
import { newsController } from "../../services/controller";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../../utils/imageFallback";
import { confirmDialog } from "../../utils/notify";
import { normalizeSearchText } from "../../utils/productFilters";

type NewsStatusFilter = "all" | "published" | "scheduled";
type NewsSortMode = "newest" | "oldest" | "title_asc";

const ITEMS_PER_PAGE = 6;

const INITIAL_FORM: NewsFormData = {
  title: "",
  category: "Tin tức",
  description: "",
  content: "",
  imgUrl: "",
  publishDate: new Date().toISOString().split("T")[0],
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

function isArticlePublished(publishDate: string): boolean {
  const parsed = new Date(publishDate);
  if (Number.isNaN(parsed.getTime())) return true;
  const endOfToday = new Date();
  endOfToday.setHours(23, 59, 59, 999);
  return parsed <= endOfToday;
}

function estimateReadMinutes(content?: string, description?: string): number {
  const text = `${description || ""} ${content || ""}`.trim();
  if (!text) return 1;
  const words = text.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.ceil(words / 180));
}

function getCategoryPillClass(category: string): string {
  const norm = normalizeSearchText(category);
  if (norm.includes("uu dai") || norm.includes("su kien") || norm.includes("khuyen mai")) {
    return "border border-amber-200/80 bg-amber-50 text-amber-800";
  }
  if (norm.includes("phong cach") || norm.includes("editorial") || norm.includes("thoi trang")) {
    return "border border-sky-200/80 bg-sky-50 text-sky-700";
  }
  return "border border-indigo-200/80 bg-indigo-50 text-indigo-700";
}

function formatDateVi(input: string): string {
  const d = new Date(input);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleDateString("vi-VN");
}

function extractApiError(error: unknown, fallback: string): string {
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
  if (error instanceof Error && error.message) return error.message;
  return fallback;
}

const NewsManager = () => {
  const navigate = useNavigate();
  const [news, setNews] = useState<NewsManagerItem[]>([]);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [searchTerm, setSearchTerm] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<NewsStatusFilter>("all");
  const [sortMode, setSortMode] = useState<NewsSortMode>("newest");
  const [showAdvanced, setShowAdvanced] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);

  const [viewingNews, setViewingNews] = useState<NewsManagerItem | null>(null);
  const [showModal, setShowModal] = useState(false);
  const [editingNews, setEditingNews] = useState<NewsManagerItem | null>(null);
  const [formData, setFormData] = useState<NewsFormData>(INITIAL_FORM);

  const quickSearchRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let cancelled = false;
    Promise.all([
      newsApi.getAllForAdmin(),
      axios
        .get<{ status?: string }[]>(`${API_BASE}/orders/admin/all`)
        .catch(() => ({ data: [] as { status?: string }[] })),
    ])
      .then(([newsData, ordersRes]) => {
        if (cancelled) return;
        setNews(Array.isArray(newsData) ? newsData : []);
        const ordersList = Array.isArray(ordersRes.data) ? ordersRes.data : [];
        setPendingOrdersCount(
          ordersList.filter(
            (order) => (order.status || "").toLowerCase() === "pending"
          ).length
        );
      })
      .catch(() => {
        if (!cancelled) {
          toast.error("Lỗi khi tải danh sách tin tức.");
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

  const categoryOptions = useMemo(() => {
    const unique = new Set<string>();
    for (const item of news) {
      if (item.category?.trim()) {
        unique.add(item.category.trim());
      }
    }
    return Array.from(unique).sort((a, b) => a.localeCompare(b, "vi"));
  }, [news]);

  const categoryPreviewText = useMemo(() => {
    if (categoryOptions.length === 0) return "CHƯA CÓ DANH MỤC";
    return categoryOptions
      .slice(0, 3)
      .map((c) => c.toUpperCase())
      .join(", ");
  }, [categoryOptions]);

  const filteredNews = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchTerm.trim());

    const list = news.filter((item) => {
      if (
        categoryFilter !== "all" &&
        (item.category || "").trim() !== categoryFilter
      ) {
        return false;
      }

      const published = isArticlePublished(item.publishDate);
      if (statusFilter === "published" && !published) return false;
      if (statusFilter === "scheduled" && published) return false;

      if (normalizedQuery) {
        const haystacks = [
          item.title,
          item.category,
          item.description || "",
          item.content || "",
        ].map((field) => normalizeSearchText(field));
        if (!haystacks.some((val) => val.includes(normalizedQuery))) {
          return false;
        }
      }

      return true;
    });

    const sorted = [...list];
    if (sortMode === "oldest") {
      sorted.sort(
        (a, b) =>
          new Date(a.publishDate).getTime() - new Date(b.publishDate).getTime()
      );
    } else if (sortMode === "title_asc") {
      sorted.sort((a, b) => a.title.localeCompare(b.title, "vi"));
    } else {
      sorted.sort(
        (a, b) =>
          new Date(b.publishDate).getTime() - new Date(a.publishDate).getTime()
      );
    }

    return sorted;
  }, [news, searchTerm, categoryFilter, statusFilter, sortMode]);

  const totalPages = Math.max(
    1,
    Math.ceil(filteredNews.length / ITEMS_PER_PAGE)
  );
  const safeCurrentPage = Math.min(currentPage, totalPages);

  const paginatedNews = useMemo(() => {
    const start = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
    return filteredNews.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredNews, safeCurrentPage]);

  const openModal = (item?: NewsManagerItem) => {
    if (item) {
      setEditingNews(item);
      setFormData({
        title: item.title || "",
        category: item.category || "Tin tức",
        description: item.description || "",
        content: item.content || "",
        imgUrl: item.imgUrl || "",
        publishDate: (item.publishDate || "").split("T")[0],
      });
    } else {
      setEditingNews(null);
      setFormData({
        ...INITIAL_FORM,
        publishDate: new Date().toISOString().split("T")[0],
      });
    }
    setShowModal(true);
  };

  const closeModal = () => {
    setShowModal(false);
    setEditingNews(null);
    setFormData(INITIAL_FORM);
  };

  const handleSave = async () => {
    try {
      setSaving(true);
      const validationResult = newsController.validateNews(formData);
      if (!validationResult.success) {
        toast.error(validationResult.message);
        setSaving(false);
        return;
      }

      const payload = {
        title: formData.title.trim(),
        category: formData.category.trim(),
        description: formData.description.trim(),
        content: formData.content.trim(),
        imgUrl: formData.imgUrl.trim() || undefined,
        publishDate: formData.publishDate,
      };

      if (editingNews) {
        await newsApi.update(editingNews.id, payload);
        toast.success("Cập nhật bài viết thành công!");
      } else {
        await newsApi.create(payload);
        toast.success("Đăng bài viết mới thành công!");
      }

      const data = await newsApi.getAllForAdmin();
      setNews(Array.isArray(data) ? data : []);
      closeModal();
    } catch (error: unknown) {
      toast.error(extractApiError(error, "Lỗi lưu bài viết"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number, title: string) => {
    const confirmed = await confirmDialog({
      title: "Xóa bài viết",
      message: `Bạn có chắc muốn xóa bài viết "${title}"?`,
      confirmText: "Xóa bài viết",
      cancelText: "Hủy",
      variant: "danger",
    });
    if (!confirmed) return;

    try {
      await newsApi.delete(id);
      toast.success("Đã xóa bài viết thành công.");
      const data = await newsApi.getAllForAdmin();
      setNews(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Lỗi khi xóa bài viết!");
    }
  };

  const handleFormChange = (field: string, value: string) => {
    setFormData((prev) => ({ ...prev, [field]: value }));
  };

  const resetFilters = () => {
    setSearchTerm("");
    setCategoryFilter("all");
    setStatusFilter("all");
    setSortMode("newest");
    setCurrentPage(1);
  };

  const adminInitial = useMemo(() => getAdminInitial(), []);
  const rangeStart =
    filteredNews.length === 0
      ? 0
      : (safeCurrentPage - 1) * ITEMS_PER_PAGE + 1;
  const rangeEnd = Math.min(
    safeCurrentPage * ITEMS_PER_PAGE,
    filteredNews.length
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
                QUẢN LÝ TIN TỨC
              </h1>
              <p className="mt-0.5 text-xs text-neutral-500">
                Quản lý nội dung tin tức, bài viết thời trang và chương trình ưu
                đãi H&amp;Q Store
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
            {/* 3 KPI Summary Cards */}
            <section className="grid grid-cols-1 gap-4 md:grid-cols-3">
              {/* Total Articles */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Tổng tin tức
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-indigo-200/70 bg-indigo-50 text-indigo-600">
                    <FileText className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {news.length}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  BÀI VIẾT ĐÃ ĐĂNG
                </p>
              </div>

              {/* Matching Results */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Kết quả tìm kiếm
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-emerald-200/70 bg-emerald-50 text-emerald-600">
                    <Search className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {filteredNews.length}
                </p>
                <p className="mt-2 text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  BÀI VIẾT HIỂN THỊ
                </p>
              </div>

              {/* Categories */}
              <div className="rounded-2xl border border-[#EAE8E3] bg-white p-5 shadow-2xs">
                <div className="flex items-start justify-between">
                  <p className="text-xs font-medium text-neutral-500">
                    Danh mục
                  </p>
                  <span className="flex h-8 w-8 items-center justify-center rounded-lg border border-amber-200/70 bg-amber-50/80 text-amber-700">
                    <Tag className="h-4 w-4" />
                  </span>
                </div>
                <p className="mt-3 text-3xl font-black tracking-tight text-[#141414]">
                  {categoryOptions.length}
                </p>
                <p className="mt-2 truncate text-[10px] font-bold uppercase tracking-[0.08em] text-neutral-400">
                  {categoryPreviewText}
                </p>
              </div>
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
                    placeholder="Tìm kiếm tin tức, bài viết, chuyên mục..."
                    className="w-full rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-10 pr-4 text-xs text-[#141414] placeholder:text-neutral-400 outline-none transition focus:border-[#141414] focus:bg-white"
                  />
                </div>

                {/* Category Select */}
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400">
                    Danh mục:
                  </span>
                  <select
                    aria-label="Lọc theo danh mục tin tức"
                    value={categoryFilter}
                    onChange={(e) => {
                      setCategoryFilter(e.target.value);
                      setCurrentPage(1);
                    }}
                    className="cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-20 pr-8 text-xs font-bold text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                  >
                    <option value="all">Tất cả</option>
                    {categoryOptions.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat}
                      </option>
                    ))}
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                </div>

                {/* Status Select */}
                <div className="relative">
                  <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-xs text-neutral-400">
                    Trạng thái:
                  </span>
                  <select
                    aria-label="Lọc theo trạng thái bài viết"
                    value={statusFilter}
                    onChange={(e) => {
                      setStatusFilter(e.target.value as NewsStatusFilter);
                      setCurrentPage(1);
                    }}
                    className="cursor-pointer appearance-none rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] py-2 pl-[74px] pr-8 text-xs font-bold text-[#141414] outline-none transition focus:border-[#141414] focus:bg-white"
                  >
                    <option value="all">Tất cả</option>
                    <option value="published">Đã xuất bản</option>
                    <option value="scheduled">Lên lịch</option>
                  </select>
                  <ChevronDown className="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500" />
                </div>

                <button
                  type="button"
                  onClick={() => openModal()}
                  className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white shadow-sm transition hover:bg-black"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Thêm tin tức
                </button>

                <button
                  type="button"
                  onClick={() => setShowAdvanced((prev) => !prev)}
                  className={`inline-flex cursor-pointer items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold transition ${
                    showAdvanced || sortMode !== "newest"
                      ? "border-[#141414] bg-[#141414] text-white"
                      : "border-[#EAE8E3] bg-white text-[#141414] hover:border-[#141414]"
                  }`}
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Lọc nâng cao
                </button>
              </div>

              {showAdvanced && (
                <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-[#EAE8E3] pt-3">
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold uppercase tracking-wider text-neutral-400">
                      Sắp xếp:
                    </span>
                    <select
                      value={sortMode}
                      onChange={(e) => {
                        setSortMode(e.target.value as NewsSortMode);
                        setCurrentPage(1);
                      }}
                      className="rounded-lg border border-[#EAE8E3] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
                    >
                      <option value="newest">Mới nhất trước</option>
                      <option value="oldest">Cũ nhất trước</option>
                      <option value="title_asc">Tiêu đề A – Z</option>
                    </select>
                  </div>

                  {(searchTerm ||
                    categoryFilter !== "all" ||
                    statusFilter !== "all" ||
                    sortMode !== "newest") && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="ml-auto cursor-pointer text-xs font-semibold text-neutral-500 underline hover:text-[#141414]"
                    >
                      Đặt lại bộ lọc
                    </button>
                  )}
                </div>
              )}
            </section>

            {/* Articles 3-Column Grid (Max 6 per page) */}
            {loading ? (
              <div className="rounded-2xl border border-[#EAE8E3] bg-white py-16 text-center text-xs text-neutral-400">
                Đang tải danh sách tin tức...
              </div>
            ) : paginatedNews.length === 0 ? (
              <div className="rounded-2xl border border-[#EAE8E3] bg-white py-16 text-center">
                <p className="text-sm font-semibold text-neutral-600">
                  Không tìm thấy bài viết phù hợp.
                </p>
                <button
                  type="button"
                  onClick={resetFilters}
                  className="mt-3 cursor-pointer rounded-xl border border-[#EAE8E3] px-4 py-2 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
                >
                  Xóa bộ lọc
                </button>
              </div>
            ) : (
              <>
                <section className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
                  {paginatedNews.map((item) => {
                    const published = isArticlePublished(item.publishDate);
                    const readMinutes = estimateReadMinutes(
                      item.content,
                      item.description
                    );

                    return (
                      <article
                        key={item.id}
                        className="group flex flex-col overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xs transition hover:border-neutral-300 hover:shadow-md"
                      >
                        {/* Article Cover */}
                        <div className="h-48 w-full overflow-hidden bg-[#F5F4F0]">
                          <img
                            src={getSafeProductImage(item.imgUrl)}
                            alt={item.title}
                            onError={handleProductImageError}
                            className="h-full w-full object-cover transition duration-500 group-hover:scale-105"
                          />
                        </div>

                        {/* Content */}
                        <div className="flex flex-1 flex-col p-4">
                          <span
                            className={`inline-block w-fit rounded-md px-2.5 py-0.5 text-[11px] font-bold ${getCategoryPillClass(
                              item.category
                            )}`}
                          >
                            {item.category}
                          </span>

                          <h3
                            title={item.title}
                            className="mt-2.5 line-clamp-2 text-[15px] font-bold leading-snug text-[#141414]"
                          >
                            {item.title}
                          </h3>

                          <p className="mt-1.5 text-[11px] text-neutral-400">
                            H&amp;Q Editorial · {formatDateVi(item.publishDate)}{" "}
                            · {readMinutes} phút đọc
                          </p>

                          <p className="mt-2 line-clamp-2 flex-1 text-xs leading-relaxed text-neutral-500">
                            {item.description ||
                              item.content ||
                              "Nội dung đang được cập nhật."}
                          </p>

                          {/* Footer Status + Actions */}
                          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#EAE8E3] pt-3">
                            <span
                              className={`inline-block rounded-full px-3 py-0.5 text-[11px] font-bold whitespace-nowrap ${
                                published
                                  ? "border border-emerald-200/80 bg-emerald-50 text-emerald-700"
                                  : "border border-amber-200/80 bg-amber-50 text-amber-700"
                              }`}
                            >
                              {published ? "Đã xuất bản" : "Lên lịch"}
                            </span>

                            <div className="flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setViewingNews(item)}
                                title="Xem chi tiết bài viết"
                                aria-label={`Xem ${item.title}`}
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                              >
                                <Eye className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => openModal(item)}
                                title="Chỉnh sửa bài viết"
                                aria-label={`Sửa ${item.title}`}
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] bg-white text-[#141414] transition hover:border-[#141414] hover:bg-[#FAF9F6]"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void handleDelete(item.id, item.title)
                                }
                                title="Xóa bài viết"
                                aria-label={`Xóa ${item.title}`}
                                className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-[#EAE8E3] bg-white text-neutral-500 transition hover:border-red-300 hover:bg-red-50 hover:text-red-600"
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
                    Hiển thị {rangeStart}–{rangeEnd} trong {filteredNews.length}{" "}
                    bài viết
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

      {/* Article Detail Modal */}
      {viewingNews && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setViewingNews(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[90vh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-[#EAE8E3] bg-white shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#EAE8E3] px-6 py-4">
              <div className="flex items-center gap-2.5">
                <FileText className="h-4 w-4 text-[#141414]" />
                <h3 className="text-[15px] font-bold text-[#141414]">
                  Chi tiết bài viết
                </h3>
                <span
                  className={`rounded-md px-2 py-0.5 text-[11px] font-bold ${getCategoryPillClass(
                    viewingNews.category
                  )}`}
                >
                  {viewingNews.category}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setViewingNews(null)}
                aria-label="Đóng"
                className="cursor-pointer rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-[#141414]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-4 overflow-y-auto p-6">
              <div className="h-48 w-full overflow-hidden rounded-xl border border-[#EAE8E3] bg-[#F5F4F0]">
                <img
                  src={getSafeProductImage(viewingNews.imgUrl)}
                  alt={viewingNews.title}
                  onError={handleProductImageError}
                  className="h-full w-full object-cover"
                />
              </div>

              <div>
                <h4 className="text-lg font-extrabold leading-snug text-[#141414]">
                  {viewingNews.title}
                </h4>
                <div className="mt-1.5 flex items-center gap-3 text-[11px] text-neutral-500">
                  <span className="inline-flex items-center gap-1">
                    <Calendar className="h-3.5 w-3.5" />
                    {formatDateVi(viewingNews.publishDate)}
                  </span>
                  <span>·</span>
                  <span>
                    {estimateReadMinutes(
                      viewingNews.content,
                      viewingNews.description
                    )}{" "}
                    phút đọc
                  </span>
                </div>
              </div>

              {viewingNews.description && (
                <p className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-3.5 text-xs font-medium leading-relaxed text-neutral-700">
                  {viewingNews.description}
                </p>
              )}

              <div className="whitespace-pre-line text-xs leading-relaxed text-neutral-700">
                {viewingNews.content}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2.5 border-t border-[#EAE8E3] px-6 py-4">
              <button
                type="button"
                onClick={() => setViewingNews(null)}
                className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-5 py-2.5 text-xs font-bold text-[#141414] hover:border-[#141414]"
              >
                Đóng
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = viewingNews;
                  setViewingNews(null);
                  openModal(target);
                }}
                className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2.5 text-xs font-bold text-white hover:bg-black"
              >
                Chỉnh sửa bài viết
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit News Modal */}
      <NewsModal
        isOpen={showModal}
        editingNews={editingNews}
        formData={formData}
        onClose={closeModal}
        onFormChange={handleFormChange}
        onSave={handleSave}
        isSaving={saving}
      />
    </div>
  );
};

export default NewsManager;
