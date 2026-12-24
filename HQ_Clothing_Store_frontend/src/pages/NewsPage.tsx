import { useState, useEffect, useMemo } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { Search, ChevronLeft, ChevronRight, ArrowRight, SlidersHorizontal, X } from 'lucide-react';
import { newsApi } from '../services/api';
import { getSafeProductImage, handleProductImageError } from '../utils/imageFallback';

interface NewsItem {
  id: number;
  category: string;
  title: string;
  date: string;
  img: string;
  desc: string;
}

const ITEMS_PER_PAGE = 3;

const NewsPage = () => {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const [news, setNews] = useState<NewsItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const selectedCategory = searchParams.get('category') || 'all';
  const [showFilters, setShowFilters] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);

  const setSelectedCategory = (category: string) => {
    const next = new URLSearchParams(searchParams);
    if (category && category !== 'all') {
      next.set('category', category);
    } else {
      next.delete('category');
    }
    setSearchParams(next);
  };

  useEffect(() => {
    const fetchNews = async () => {
      try {
        setLoading(true);
        const data = await newsApi.getAll();
        setNews(data);
      } catch (error) {
        console.error('Failed to fetch news', error);
      } finally {
        setLoading(false);
      }
    };

    fetchNews();
  }, []);

  const categoryCounts = useMemo(() => {
    const counts = new Map<string, number>();
    news.forEach((item) => {
      const cat = item.category?.trim() || 'Tin tức';
      counts.set(cat, (counts.get(cat) ?? 0) + 1);
    });
    return counts;
  }, [news]);

  const categories = useMemo(() => ['all', ...Array.from(categoryCounts.keys())], [categoryCounts]);

  const filteredNews = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return news.filter((item) => {
      const matchSearch =
        !term ||
        (item.title ?? '').toLowerCase().includes(term) ||
        (item.desc ?? '').toLowerCase().includes(term) ||
        (item.category ?? '').toLowerCase().includes(term);
      const itemCategory = item.category?.trim() || 'Tin tức';
      const matchCategory = selectedCategory === 'all' || itemCategory === selectedCategory;
      return matchSearch && matchCategory;
    });
  }, [news, searchTerm, selectedCategory]);

  const totalPages = Math.max(1, Math.ceil(filteredNews.length / ITEMS_PER_PAGE));
  const safeCurrentPage = Math.min(currentPage, totalPages);
  const startIndex = (safeCurrentPage - 1) * ITEMS_PER_PAGE;
  const paginatedNews = filteredNews.slice(startIndex, startIndex + ITEMS_PER_PAGE);

  const featuredArticle = paginatedNews[0];
  const secondaryLeftArticle = paginatedNews[1];
  const secondaryRightArticle = paginatedNews[2];

  const featuredArticleId = featuredArticle?.id;
  const otherNews = news.filter((item) => item.id !== featuredArticleId);
  const mostReadArticles = (otherNews.length >= 3 ? otherNews : news).slice(0, 3);

  const handlePageChange = (page: number) => {
    if (page >= 1 && page <= totalPages) {
      setCurrentPage(page);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  };

  return (
    <div className="bg-[#FAF9F6] min-h-screen font-sans text-black py-8 md:py-10 px-4 sm:px-6 lg:px-12">
      <div className="max-w-7xl mx-auto">
        {/* --- HEADER JOURNAL --- */}
        <header className="mb-6">
          <p className="inline-flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-gray-500 mb-2.5">
            <span className="w-1.5 h-1.5 rounded-full bg-red-600" />
            <span>H&amp;Q Journal / Tạp chí &amp; Sự kiện</span>
          </p>

          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 mb-5">
            <div className="flex flex-wrap items-center gap-3">
              <h1
                className="text-3xl sm:text-4xl lg:text-[44px] font-bold uppercase tracking-tight leading-none text-[#141414]"
                style={{ fontFamily: 'Georgia, "Times New Roman", serif' }}
              >
                TIN TỨC &amp; SỰ KIỆN
              </h1>
              <span className="inline-flex items-center px-3 py-1 rounded-full bg-white border border-gray-200 text-[11px] font-semibold uppercase tracking-wider text-gray-600">
                ({filteredNews.length} bài viết)
              </span>
            </div>

            <div className="flex items-center gap-2.5">
              <div className="relative flex-1 sm:w-72">
                <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-gray-400" />
                <input
                  type="text"
                  placeholder="Tìm kiếm bài viết..."
                  value={searchTerm}
                  onChange={(e) => {
                    setSearchTerm(e.target.value);
                    setCurrentPage(1);
                  }}
                  className="w-full pl-9 pr-8 py-2 text-xs sm:text-sm bg-white border border-gray-200 rounded-full outline-none focus:border-black transition-colors"
                />
                {searchTerm && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchTerm('');
                      setCurrentPage(1);
                    }}
                    aria-label="Xóa từ khóa"
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-black cursor-pointer"
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <button
                type="button"
                onClick={() => setShowFilters((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full border text-xs font-semibold transition-colors cursor-pointer shrink-0 ${
                  showFilters
                    ? 'bg-white border-gray-300 text-black hover:border-black'
                    : 'bg-black border-black text-white'
                }`}
              >
                <SlidersHorizontal size={13} />
                <span>Bộ lọc</span>
              </button>
            </div>
          </div>

          {/* Danh mục bài viết */}
          {showFilters && (
            <div
              id="news-category-tabs"
              className="flex gap-2 overflow-x-auto pb-1 scrollbar-hide scroll-mt-24"
            >
              {categories.map((category) => {
                const count = category === 'all' ? news.length : (categoryCounts.get(category) ?? 0);
                const isActive = selectedCategory === category;
                return (
                  <button
                    key={category}
                    type="button"
                    onClick={() => {
                      setSelectedCategory(category);
                      setCurrentPage(1);
                    }}
                    className={`px-4 py-1.5 rounded-full text-[11px] font-bold uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer ${
                      isActive
                        ? 'bg-[#141414] text-white shadow-xs'
                        : 'bg-white border border-gray-200 text-gray-700 hover:border-black hover:text-black'
                    }`}
                  >
                    {category === 'all' ? `Tất cả (${count})` : `${category} (${count})`}
                  </button>
                );
              })}
            </div>
          )}
        </header>

        {/* --- NỘI DUNG TẠP CHÍ --- */}
        {loading ? (
          <div className="space-y-5">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
              <div className="lg:col-span-8 h-96 bg-gray-200/70 animate-pulse rounded-2xl" />
              <div className="lg:col-span-4 h-96 bg-gray-200/70 animate-pulse rounded-2xl" />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-36 bg-gray-200/70 animate-pulse rounded-2xl" />
              ))}
            </div>
          </div>
        ) : paginatedNews.length > 0 && featuredArticle ? (
          <div className="space-y-5">
            {/* Hàng trên: Featured (8 cột) + Đọc nhiều nhất (4 cột) */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
              {/* Featured Article */}
              <div
                onClick={() => navigate(`/news/${featuredArticle.id}`)}
                className="lg:col-span-8 relative min-h-[340px] lg:min-h-[410px] rounded-2xl overflow-hidden shadow-sm border border-gray-200/70 bg-white cursor-pointer group"
              >
                <img
                  src={getSafeProductImage(featuredArticle.img)}
                  referrerPolicy="no-referrer"
                  onError={handleProductImageError}
                  alt={featuredArticle.title}
                  className="absolute inset-0 w-full h-full object-cover transition-transform duration-700 group-hover:scale-105"
                />
                <div className="absolute inset-0 bg-linear-to-t from-black/45 via-transparent to-transparent" />

                {/* Thẻ nội dung nổi bên dưới trái */}
                <div className="relative z-10 h-full flex items-end p-4 sm:p-6">
                  <div className="bg-white/95 backdrop-blur-md rounded-2xl p-5 sm:p-6 max-w-lg shadow-lg border border-white">
                    <div className="flex flex-wrap items-center gap-2 text-[10px] font-bold uppercase tracking-widest mb-2">
                      <span className="text-red-600">Nổi bật</span>
                      <span className="text-gray-300">•</span>
                      <span className="text-gray-600">{featuredArticle.category || 'EDITORIAL'}</span>
                      <span className="text-gray-300">•</span>
                      <span className="text-gray-500">{featuredArticle.date}</span>
                    </div>

                    <h2 className="text-lg sm:text-2xl font-bold text-[#141414] leading-snug mb-2 group-hover:underline line-clamp-2">
                      {featuredArticle.title}
                    </h2>

                    <p className="text-xs sm:text-sm text-gray-600 leading-relaxed line-clamp-2 mb-4">
                      {featuredArticle.desc}
                    </p>

                    <span className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-black border-b border-black pb-0.5">
                      <span>Đọc bài viết</span>
                      <ArrowRight size={13} className="group-hover:translate-x-1 transition-transform" />
                    </span>
                  </div>
                </div>
              </div>

              {/* Sidebar: ĐỌC NHIỀU NHẤT */}
              <aside className="lg:col-span-4 bg-white border border-gray-200/80 rounded-2xl p-5 flex flex-col justify-between shadow-xs">
                <div>
                  <div className="pb-3 mb-3 border-b border-gray-100">
                    <h2 className="text-xs font-black uppercase tracking-[0.18em] text-black">
                      Đọc nhiều nhất
                    </h2>
                  </div>

                  <div className="divide-y divide-gray-100">
                    {mostReadArticles.map((article, idx) => (
                      <div
                        key={article.id}
                        onClick={() => navigate(`/news/${article.id}`)}
                        className="py-3.5 first:pt-1 last:pb-1 flex items-start gap-3.5 cursor-pointer group"
                      >
                        <div className="w-20 h-16 rounded-xl overflow-hidden bg-gray-100 shrink-0 border border-gray-100">
                          <img
                            src={getSafeProductImage(article.img)}
                            referrerPolicy="no-referrer"
                            onError={handleProductImageError}
                            alt={article.title}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                          />
                        </div>
                        <div className="flex-1 min-w-0">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-gray-500 mb-1 truncate">
                            {String(idx + 1).padStart(2, '0')} / {article.category || 'TIN TỨC'} • {article.date}
                          </p>
                          <h3 className="text-xs sm:text-sm font-bold text-[#141414] leading-snug line-clamp-2 group-hover:underline">
                            {article.title}
                          </h3>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const currentIdx = categories.indexOf(selectedCategory);
                    const nextCategory =
                      categories.length > 1
                        ? categories[(currentIdx + 1) % categories.length]
                        : 'all';
                    setShowFilters(true);
                    setSelectedCategory(nextCategory);
                    setSearchTerm('');
                    setCurrentPage(1);
                    window.setTimeout(() => {
                      document
                        .getElementById('news-category-tabs')
                        ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
                    }, 30);
                  }}
                  className="mt-4 pt-3 border-t border-gray-100 text-[11px] font-bold uppercase tracking-wider text-gray-500 hover:text-black flex items-center justify-between cursor-pointer transition-colors"
                >
                  <span>Xem tất cả chuyên mục</span>
                  <ArrowRight size={13} />
                </button>
              </aside>
            </div>

            {/* Hàng dưới: 2 thẻ bài viết ngang + 1 Quote card đen ở giữa */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
              {/* Ô 1: Bài viết phụ bên trái */}
              {secondaryLeftArticle ? (
                <div
                  onClick={() => navigate(`/news/${secondaryLeftArticle.id}`)}
                  className="bg-white border border-gray-200/80 rounded-2xl p-4 flex items-center gap-4 shadow-xs hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="w-24 sm:w-28 h-24 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                    <img
                      src={getSafeProductImage(secondaryLeftArticle.img)}
                      referrerPolicy="no-referrer"
                      onError={handleProductImageError}
                      alt={secondaryLeftArticle.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between h-full py-0.5">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1 truncate">
                        {secondaryLeftArticle.category || 'LOOKBOOK'} • {secondaryLeftArticle.date}
                      </p>
                      <h3 className="text-sm font-bold text-[#141414] leading-snug line-clamp-2 group-hover:underline">
                        {secondaryLeftArticle.title}
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-black mt-2">
                      <span>Xem chi tiết</span>
                      <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
                    </span>
                  </div>
                </div>
              ) : (
                <div className="hidden md:block" />
              )}

              {/* Ô 2 (Giữa): Thẻ Quote Triết lý thương hiệu */}
              <div className="bg-[#141414] text-white rounded-2xl p-6 flex flex-col justify-between shadow-sm">
                <div>
                  <p className="text-sm sm:text-base font-medium leading-relaxed text-white/95 mb-3">
                    <span className="inline-block w-2 h-2 rounded-full bg-red-500 mr-2 align-middle" />
                    &ldquo;Thời trang tối giản không phải là sự thiếu thốn, mà là sự chọn lọc tinh tế nhất.&rdquo;
                  </p>
                  <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-gray-400">
                    — Đội ngũ thiết kế H&amp;Q Store
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => navigate('/aboutus')}
                  className="mt-4 inline-flex items-center gap-1.5 text-[11px] font-semibold text-white/90 hover:text-white w-fit cursor-pointer group"
                >
                  <span>Khám phá triết lý</span>
                  <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
                </button>
              </div>

              {/* Ô 3: Bài viết phụ bên phải */}
              {secondaryRightArticle ? (
                <div
                  onClick={() => navigate(`/news/${secondaryRightArticle.id}`)}
                  className="bg-white border border-gray-200/80 rounded-2xl p-4 flex items-center gap-4 shadow-xs hover:shadow-md transition-all cursor-pointer group"
                >
                  <div className="w-24 sm:w-28 h-24 rounded-xl overflow-hidden bg-gray-100 shrink-0">
                    <img
                      src={getSafeProductImage(secondaryRightArticle.img)}
                      referrerPolicy="no-referrer"
                      onError={handleProductImageError}
                      alt={secondaryRightArticle.title}
                      className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
                    />
                  </div>
                  <div className="flex-1 min-w-0 flex flex-col justify-between h-full py-0.5">
                    <div>
                      <p className="text-[10px] font-bold uppercase tracking-wider text-gray-400 mb-1 truncate">
                        {secondaryRightArticle.category || 'TIN TỨC'} • {secondaryRightArticle.date}
                      </p>
                      <h3 className="text-sm font-bold text-[#141414] leading-snug line-clamp-2 group-hover:underline">
                        {secondaryRightArticle.title}
                      </h3>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-black mt-2">
                      <span>Đọc thêm</span>
                      <ArrowRight size={12} className="group-hover:translate-x-1 transition-transform" />
                    </span>
                  </div>
                </div>
              ) : (
                <div className="hidden md:block" />
              )}
            </div>

            {/* Phân trang đánh số ở giữa chân trang */}
            {totalPages > 1 && (
              <div className="pt-6 flex items-center justify-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(safeCurrentPage - 1)}
                  disabled={safeCurrentPage === 1}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-gray-600 hover:text-black disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <ChevronLeft size={14} />
                  <span>Trước</span>
                </button>

                {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                  <button
                    key={pageNum}
                    type="button"
                    onClick={() => handlePageChange(pageNum)}
                    className={`w-8 h-8 rounded-full text-xs font-bold transition-all cursor-pointer ${
                      safeCurrentPage === pageNum
                        ? 'bg-[#141414] text-white'
                        : 'text-gray-600 hover:bg-gray-200/70 hover:text-black'
                    }`}
                  >
                    {pageNum}
                  </button>
                ))}

                <button
                  type="button"
                  onClick={() => handlePageChange(safeCurrentPage + 1)}
                  disabled={safeCurrentPage === totalPages}
                  className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-bold uppercase tracking-wider text-gray-600 hover:text-black disabled:opacity-40 disabled:cursor-not-allowed cursor-pointer transition-colors"
                >
                  <span>Sau</span>
                  <ChevronRight size={14} />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div className="bg-white border border-gray-200 rounded-2xl text-center py-20 px-6">
            <p className="text-gray-500 text-sm uppercase font-bold tracking-widest mb-4">
              Không tìm thấy bài viết phù hợp
            </p>
            <button
              type="button"
              onClick={() => {
                setSearchTerm('');
                setSelectedCategory('all');
                setCurrentPage(1);
              }}
              className="px-6 py-2.5 rounded-full bg-black text-white text-xs font-bold uppercase tracking-wider hover:bg-zinc-800 transition-colors cursor-pointer"
            >
              Xóa bộ lọc
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default NewsPage;
