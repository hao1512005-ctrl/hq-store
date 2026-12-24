import { useEffect, useMemo, useState, type FormEvent } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Heart,
  Link2,
  Share2,
  Tag,
} from "lucide-react";
import { toast } from "react-toastify";
import { newsApi, productApi, type Product } from "../services/api";
import {
  getSafeProductImage,
  handleProductImageError,
} from "../utils/imageFallback";

interface NewsItem {
  id: number;
  category: string;
  title: string;
  date: string;
  img: string;
  desc: string;
  content?: string;
}

const SAVED_NEWS_KEY = "hq_saved_news_ids";

function readSavedNewsIds(): number[] {
  const stored = localStorage.getItem(SAVED_NEWS_KEY);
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

function estimateReadMinutes(text?: string): number {
  if (!text) return 3;
  const plain = text.replace(/<[^>]+>/g, " ").trim();
  const words = plain ? plain.split(/\s+/).length : 0;
  return Math.max(3, Math.min(8, Math.ceil(words / 160) || 4));
}

function buildCategoryHashtag(category?: string): string {
  if (!category) return "#Editorial";
  const normalized = category
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "");
  return normalized ? `#${normalized}` : "#Editorial";
}

function getMinProductPrice(product: Product): number {
  if (!product.variants || product.variants.length === 0) return 0;
  const prices = product.variants
    .map((variant) => Number(variant.price))
    .filter((price) => Number.isFinite(price) && price > 0);
  return prices.length ? Math.min(...prices) : 0;
}

const NewsDetailPage = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [news, setNews] = useState<NewsItem | null>(null);
  const [loadedNewsId, setLoadedNewsId] = useState<string | null>(null);
  const [allNews, setAllNews] = useState<NewsItem[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [savedIds, setSavedIds] = useState<number[]>(readSavedNewsIds);
  const [copiedLink, setCopiedLink] = useState(false);
  const [newsletterEmail, setNewsletterEmail] = useState("");

  useEffect(() => {
    if (!id) return;
    let cancelled = false;

    Promise.all([
      newsApi.getById(id).catch((err) => {
        console.error("Failed to fetch news detail", err);
        return null;
      }),
      newsApi.getAll().catch(() => [] as NewsItem[]),
      productApi.getAll().catch(() => [] as Product[]),
    ])
      .then(([detail, list, productList]) => {
        if (cancelled) return;
        setNews(detail || null);
        setAllNews(Array.isArray(list) ? list : []);
        setProducts(Array.isArray(productList) ? productList : []);
      })
      .finally(() => {
        if (!cancelled) {
          setLoadedNewsId(id);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const loading = Boolean(id && loadedNewsId !== id);

  const featuredProducts = useMemo(() => {
    if (!products.length) return [];
    const keywordSource = `${news?.title ?? ""} ${news?.desc ?? ""}`.toLowerCase();
    const matched = products.filter((product) =>
      product.name
        .toLowerCase()
        .split(/\s+/)
        .some((token) => token.length > 3 && keywordSource.includes(token))
    );
    const pool = matched.length >= 2 ? matched : products;
    return pool.slice(0, 2);
  }, [news?.desc, news?.title, products]);

  const currentCategory = news?.category?.toLowerCase() ?? "";

  const relatedNews = useMemo(() => {
    const currentId = Number(id);
    const others = allNews.filter((item) => item.id !== currentId);
    const sameCategory = currentCategory
      ? others.filter(
          (item) => (item.category?.toLowerCase() ?? "") === currentCategory
        )
      : [];
    const combined = [
      ...sameCategory,
      ...others.filter((item) => !sameCategory.some((s) => s.id === item.id)),
    ];
    return combined.slice(0, 3);
  }, [allNews, currentCategory, id]);

  const isSaved = news ? savedIds.includes(news.id) : false;
  const readMinutes = useMemo(
    () => estimateReadMinutes(news?.content || news?.desc),
    [news?.content, news?.desc]
  );

  const handleToggleSave = () => {
    if (!news) return;
    const willSave = !isSaved;
    const next = willSave
      ? Array.from(new Set([...savedIds, news.id]))
      : savedIds.filter((item) => item !== news.id);
    localStorage.setItem(SAVED_NEWS_KEY, JSON.stringify(next));
    setSavedIds(next);
    toast.success(
      willSave ? "Đã lưu bài viết vào danh sách đọc!" : "Đã bỏ lưu bài viết."
    );
  };

  const handleCopyLink = () => {
    navigator.clipboard?.writeText(window.location.href);
    setCopiedLink(true);
    toast.success("Đã sao chép liên kết bài viết!");
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleShare = async () => {
    const shareUrl = window.location.href;
    if (navigator.share) {
      try {
        await navigator.share({
          title: news?.title || "H&Q Journal",
          text: news?.desc || "",
          url: shareUrl,
        });
        return;
      } catch {
        // Fallback to copy
      }
    }
    handleCopyLink();
  };

  const handleNewsletterSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmed = newsletterEmail.trim();
    if (!trimmed || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed)) {
      toast.error("Vui lòng nhập địa chỉ email hợp lệ.");
      return;
    }
    toast.success("Đăng ký nhận bản tin H&Q Journal thành công!");
    setNewsletterEmail("");
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6] text-xs font-bold uppercase tracking-[0.25em] text-neutral-400">
        <span className="animate-pulse">Đang tải bài viết...</span>
      </div>
    );
  }

  if (!news) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[#FAF9F6] px-4">
        <div className="text-lg font-bold uppercase tracking-[0.16em] text-neutral-500">
          Không tìm thấy bài viết
        </div>
        <button
          type="button"
          onClick={() => navigate("/news")}
          className="rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.14em] text-white transition hover:bg-neutral-800"
        >
          Quay lại Tin tức
        </button>
      </div>
    );
  }

  const tags = [
    "#HQJournal",
    buildCategoryHashtag(news.category),
    "#HQStore",
    "#PhongCach2026",
  ];

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 md:py-8 lg:px-10">
        {/* Top Breadcrumb */}
        <nav
          aria-label="Breadcrumb"
          className="mb-6 flex flex-wrap items-center gap-2 text-xs text-neutral-500"
        >
          <button
            type="button"
            onClick={() => navigate("/news")}
            className="inline-flex items-center gap-1.5 font-medium text-neutral-700 transition hover:text-black"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Trở lại tin tức</span>
          </button>
          <span>/</span>
          <Link to="/news" className="transition hover:text-neutral-900">
            Tin tức &amp; Sự kiện
          </Link>
          <span>/</span>
          <span>{news.category || "Editorial"}</span>
          <span>/</span>
          <span className="line-clamp-1 font-medium text-neutral-900">
            {news.title}
          </span>
        </nav>

        <div className="grid grid-cols-1 items-start gap-8 lg:grid-cols-12 lg:gap-10">
          {/* Left Main Article Column */}
          <article className="lg:col-span-8">
            {/* Editorial Metadata */}
            <div className="mb-3 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[11px] font-semibold uppercase tracking-[0.14em] text-neutral-500">
              <span className="inline-flex items-center gap-1.5 text-neutral-800">
                <Tag className="h-3.5 w-3.5 text-red-500" />
                {news.category || "EDITORIAL"}
              </span>
              <span>•</span>
              <span>{news.date || "Mới cập nhật"}</span>
              <span>•</span>
              <span>{readMinutes} PHÚT ĐỌC</span>
              <span>•</span>
              <span>TÁC GIẢ: BAN BIÊN TẬP H&amp;Q</span>
            </div>

            <h1 className="text-3xl font-extrabold uppercase leading-[1.12] tracking-tight text-neutral-950 sm:text-4xl lg:text-[42px]">
              {news.title}
            </h1>

            {news.desc && (
              <p className="mt-4 max-w-3xl text-base leading-relaxed text-neutral-600 sm:text-lg">
                {news.desc}
              </p>
            )}

            {/* Action & Reading Bar */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-neutral-200 py-3.5 text-xs">
              <div className="flex flex-wrap items-center gap-5">
                <button
                  type="button"
                  onClick={handleToggleSave}
                  className="inline-flex items-center gap-1.5 font-medium text-neutral-700 transition hover:text-black"
                >
                  <Heart
                    className={`h-4 w-4 ${
                      isSaved ? "fill-red-500 text-red-500" : ""
                    }`}
                  />
                  <span>{isSaved ? "Đã lưu bài viết" : "Lưu bài viết"}</span>
                </button>

                <button
                  type="button"
                  onClick={handleShare}
                  className="inline-flex items-center gap-1.5 font-medium text-neutral-700 transition hover:text-black"
                >
                  <Share2 className="h-3.5 w-3.5" />
                  <span>Chia sẻ</span>
                </button>

                <button
                  type="button"
                  onClick={handleCopyLink}
                  className="inline-flex items-center gap-1.5 font-medium text-neutral-700 transition hover:text-black"
                >
                  {copiedLink ? (
                    <Check className="h-3.5 w-3.5 text-emerald-600" />
                  ) : (
                    <Link2 className="h-3.5 w-3.5" />
                  )}
                  <span>
                    {copiedLink ? "Đã sao chép liên kết" : "Sao chép liên kết"}
                  </span>
                </button>
              </div>

              <div className="text-[11px] font-medium text-neutral-400">
                H&amp;Q Journal • {readMinutes} phút đọc
              </div>
            </div>

            {/* Cover Photo */}
            <figure className="mt-6">
              <div className="aspect-video overflow-hidden rounded-2xl border border-neutral-200/80 bg-[#F2F1EC]">
                <img
                  src={getSafeProductImage(news.img)}
                  referrerPolicy="no-referrer"
                  onError={handleProductImageError}
                  alt={news.title}
                  className="h-full w-full object-cover"
                />
              </div>
              <figcaption className="mt-2.5 text-xs text-neutral-500">
                {news.title} — Góc nhìn biên tập từ đội ngũ thiết kế H&amp;Q
                Atelier.
              </figcaption>
            </figure>

            {/* Editorial Content Body */}
            <div className="mt-8 space-y-6 text-base leading-relaxed text-neutral-800">
              {news.content ? (
                <div
                  className="space-y-4 [&>blockquote]:border-l-2 [&>blockquote]:border-neutral-900 [&>blockquote]:pl-4 [&>blockquote]:italic [&>blockquote]:text-neutral-700 [&>h2]:pt-3 [&>h2]:text-xl [&>h2]:font-extrabold [&>h2]:uppercase [&>h2]:tracking-tight [&>h2]:text-neutral-950 [&>h3]:pt-2 [&>h3]:text-lg [&>h3]:font-bold [&>h3]:text-neutral-900 [&>p]:leading-8 [&>ul]:list-disc [&>ul]:space-y-2 [&>ul]:pl-5"
                  dangerouslySetInnerHTML={{ __html: news.content }}
                />
              ) : (
                <div className="space-y-4">
                  <p className="leading-8">
                    {news.desc ||
                      "Nội dung chi tiết của bài viết đang được cập nhật tại H&Q Journal."}
                  </p>
                  <blockquote className="border-l-2 border-neutral-950 pl-4 text-sm italic leading-relaxed text-neutral-600">
                    “Thời trang tối giản không phải là sự thiếu thốn, mà là sự
                    chọn lọc tinh tế nhất trong từng đường cắt và chất liệu.” —
                    Ban Biên Tập H&amp;Q Store.
                  </blockquote>
                </div>
              )}

              {/* Article Tags */}
              <div className="flex flex-wrap items-center gap-2 border-t border-neutral-200 pt-6">
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="rounded-full border border-neutral-200 bg-white px-3.5 py-1 text-[11px] font-medium text-neutral-600"
                  >
                    {tag}
                  </span>
                ))}
              </div>
            </div>
          </article>

          {/* Right Sidebar */}
          <aside className="space-y-5 lg:sticky lg:top-6 lg:col-span-4">
            {/* Products Mentioned */}
            <div className="rounded-2xl border border-neutral-200/90 bg-white p-5 shadow-2xs">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                SẢN PHẨM TRONG BÀI VIẾT
              </h2>

              {featuredProducts.length === 0 ? (
                <p className="mt-4 text-xs text-neutral-500">
                  Khám phá các thiết kế mới nhất trong cửa hàng.
                </p>
              ) : (
                <div className="mt-4 space-y-3.5">
                  {featuredProducts.map((product) => {
                    const price = getMinProductPrice(product);
                    return (
                      <div
                        key={product.id}
                        onClick={() => navigate(`/products/${product.id}`)}
                        className="group flex cursor-pointer items-center gap-3.5 rounded-xl p-1.5 transition hover:bg-[#FAF9F6]"
                      >
                        <img
                          src={getSafeProductImage(product.imageUrl)}
                          referrerPolicy="no-referrer"
                          onError={handleProductImageError}
                          alt={product.name}
                          className="h-16 w-14 shrink-0 rounded-lg border border-neutral-100 bg-[#F3F2EE] object-cover"
                        />
                        <div className="min-w-0 flex-1">
                          <h3 className="truncate text-xs font-bold text-neutral-950 group-hover:underline">
                            {product.name}
                          </h3>
                          {price > 0 && (
                            <p className="mt-0.5 text-xs font-bold text-neutral-900">
                              {price.toLocaleString("vi-VN")}đ
                            </p>
                          )}
                          <span className="mt-1 inline-flex items-center gap-1 text-[11px] font-medium text-neutral-600 group-hover:text-black">
                            <span>Xem sản phẩm</span>
                            <ArrowRight className="h-3 w-3" />
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Related Articles */}
            <div className="rounded-2xl border border-neutral-200/90 bg-white p-5 shadow-2xs">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                BÀI VIẾT LIÊN QUAN
              </h2>

              {relatedNews.length === 0 ? (
                <p className="mt-4 text-xs text-neutral-500">
                  Hiện chưa có bài viết liên quan khác.
                </p>
              ) : (
                <div className="mt-4 divide-y divide-neutral-100">
                  {relatedNews.map((item, index) => (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => navigate(`/news/${item.id}`)}
                      className="flex w-full items-start gap-3 py-3 text-left transition first:pt-0 last:pb-0 hover:opacity-75"
                    >
                      <span className="font-mono text-xs font-semibold text-neutral-400">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="line-clamp-2 text-xs font-semibold leading-snug text-neutral-900">
                          {item.title}
                        </p>
                        <p className="mt-1 text-[11px] text-neutral-400">
                          {estimateReadMinutes(item.content || item.desc)} phút
                          đọc
                        </p>
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Newsletter Box */}
            <div className="rounded-2xl border border-neutral-200/90 bg-white p-5 shadow-2xs">
              <h2 className="text-xs font-extrabold uppercase tracking-[0.12em] text-neutral-950">
                BẢN TIN H&amp;Q
              </h2>
              <p className="mt-1.5 text-xs leading-relaxed text-neutral-500">
                Đăng ký nhận tin tức thời trang và ưu đãi mới nhất.
              </p>

              <form
                onSubmit={handleNewsletterSubmit}
                className="mt-4 flex items-center gap-2"
              >
                <input
                  type="email"
                  value={newsletterEmail}
                  onChange={(event) => setNewsletterEmail(event.target.value)}
                  placeholder="Email của bạn..."
                  className="min-w-0 flex-1 rounded-lg border border-neutral-200 bg-[#FAF9F6] px-3 py-2 text-xs text-neutral-900 outline-none transition placeholder:text-neutral-400 focus:border-neutral-950 focus:bg-white"
                />
                <button
                  type="submit"
                  className="shrink-0 rounded-lg bg-neutral-950 px-3.5 py-2 text-[11px] font-bold uppercase tracking-wider text-white transition hover:bg-neutral-800"
                >
                  ĐĂNG KÝ
                </button>
              </form>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};

export default NewsDetailPage;
