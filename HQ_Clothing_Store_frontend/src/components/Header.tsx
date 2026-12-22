import {
  ArrowRight,
  ChevronDown,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { API_BASE } from "../services/api";
import { useCategories, useNewsTitles } from "../services/hooks";
import { handleProductImageError } from "../utils/imageFallback";

function readWishlistCount(): number {
  const stored = sessionStorage.getItem("wishlistVariantIds");
  if (!stored || stored === "undefined") return 0;
  try {
    const parsed = JSON.parse(stored) as unknown;
    return Array.isArray(parsed) ? parsed.length : 0;
  } catch {
    return 0;
  }
}

function readIsLoggedIn(): boolean {
  const auth = sessionStorage.getItem("auth");
  const token = sessionStorage.getItem("token");
  const userId = sessionStorage.getItem("userId");
  return Boolean(auth || token || userId);
}

const CURATED_COLLECTIONS = [
  { label: "Winter ’26 Atelier", badge: "NEW", path: "/products" },
  { label: "Minimalist Essentials", path: "/products" },
  { label: "Darkwear Collection", path: "/products" },
  { label: "Tailored Outerwear", path: "/products" },
  { label: "Hàng mới về (New Arrivals)", path: "/products" },
  { label: "Ưu đãi & Khuyến mãi", path: "/promotions" },
];

const Header = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(readIsLoggedIn);
  const [wishlistCount, setWishlistCount] = useState<number>(readWishlistCount);
  const [cartCount, setCartCount] = useState<number>(0);
  const [isProductsDropdownOpen, setIsProductsDropdownOpen] = useState(false);
  const [isNewsDropdownOpen, setIsNewsDropdownOpen] = useState(false);
  const [isNavMenuOpen, setIsNavMenuOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [quickSearchTerm, setQuickSearchTerm] = useState("");
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { categories } = useCategories();
  const { newsTitles } = useNewsTitles();

  useEffect(() => {
    const syncClientState = () => {
      setIsLoggedIn(readIsLoggedIn());
      setWishlistCount(readWishlistCount());
    };

    window.addEventListener("storage", syncClientState);
    window.addEventListener("wishlistUpdated", syncClientState);
    return () => {
      window.removeEventListener("storage", syncClientState);
      window.removeEventListener("wishlistUpdated", syncClientState);
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    const userId = Number(sessionStorage.getItem("userId"));

    const syncCartAndAuth = async () => {
      if (!cancelled) {
        setIsLoggedIn(readIsLoggedIn());
        setWishlistCount(readWishlistCount());
      }
      if (!userId) {
        if (!cancelled) setCartCount(0);
        return;
      }
      try {
        const res = await axios.get<{ items?: { quantity?: number }[] }>(
          `${API_BASE}/cart/${userId}`
        );
        if (cancelled) return;
        const items = res.data?.items || [];
        const count = items.reduce(
          (sum, item) => sum + Number(item.quantity ?? 1),
          0
        );
        setCartCount(count);
      } catch {
        // Ignore silent header cart badge errors
      }
    };

    syncCartAndAuth();
    return () => {
      cancelled = true;
    };
  }, [location.pathname]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (!target.closest(".user-dropdown") && !target.closest(".user-button")) {
        setIsDropdownOpen(false);
      }
      if (!target.closest(".nav-menu") && !target.closest(".nav-button")) {
        setIsNavMenuOpen(false);
      }
      if (
        !target.closest(".header-search-box") &&
        !target.closest(".header-search-btn")
      ) {
        setIsSearchOpen(false);
      }
    };

    if (isDropdownOpen || isNavMenuOpen || isSearchOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen, isNavMenuOpen, isSearchOpen]);

  const handleQuickSearchSubmit = (e: FormEvent) => {
    e.preventDefault();
    const trimmed = quickSearchTerm.trim();
    setIsSearchOpen(false);
    if (trimmed) {
      navigate(`/products?search=${encodeURIComponent(trimmed)}`);
    } else {
      navigate("/products");
    }
  };

  const handleLogout = () => {
    setIsDropdownOpen(false);
    navigate("/logout");
  };

  return (
    <header className="sticky top-0 z-50">
      {/* Top Announcement Bar */}
      <div className="bg-[#111214] px-4 py-2 text-center text-[10px] font-medium uppercase tracking-[0.14em] text-neutral-300">
        <p className="mx-auto max-w-7xl truncate">
          H&amp;Q ATELIER &nbsp;•&nbsp; MIỄN PHÍ GIAO HÀNG TOÀN QUỐC CHO ĐƠN
          HÀNG TỪ 500.000đ &nbsp;•&nbsp; ĐỔI TRẢ TRONG 14 NGÀY &nbsp;•&nbsp; HỖ
          TRỢ 24/7 (1900 6088)
        </p>
      </div>

      {/* Main Navigation */}
      <nav
        className="relative border-b border-neutral-200/80 bg-white/95 backdrop-blur-md"
        onMouseLeave={() => {
          setIsProductsDropdownOpen(false);
          setIsNewsDropdownOpen(false);
        }}
      >
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-10">
          {/* LEFT: Mobile Toggle & Desktop Nav Links */}
          <div className="flex flex-1 items-center gap-3 lg:gap-6">
            <button
              type="button"
              onClick={() => setIsNavMenuOpen(!isNavMenuOpen)}
              aria-label="Mở menu"
              className="nav-button -ml-1.5 rounded-full p-2 text-neutral-900 transition hover:bg-neutral-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div
              className={`nav-menu z-50 items-start gap-5 border-b border-neutral-200 bg-white p-6 text-[11px] font-bold uppercase tracking-[0.12em] text-neutral-600 shadow-xl lg:static lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-5 xl:gap-6 lg:border-none lg:bg-transparent lg:p-0 lg:shadow-none ${
                isNavMenuOpen
                  ? "absolute left-0 top-full flex w-full flex-col"
                  : "hidden"
              }`}
            >
              <button
                type="button"
                onClick={() => {
                  navigate("/home");
                  setIsNavMenuOpen(false);
                }}
                className={`shrink-0 transition hover:text-black ${
                  location.pathname === "/home" ? "text-black" : ""
                }`}
              >
                Trang chủ
              </button>

              {/* Products Mega Menu Trigger */}
              <div
                onMouseEnter={() => {
                  setIsProductsDropdownOpen(true);
                  setIsNewsDropdownOpen(false);
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    navigate("/products");
                    setIsProductsDropdownOpen(false);
                    setIsNavMenuOpen(false);
                  }}
                  className={`inline-flex items-center gap-1 shrink-0 transition hover:text-black ${
                    location.pathname.startsWith("/products") ? "text-black" : ""
                  }`}
                >
                  <span>Sản phẩm</span>
                  <ChevronDown className="h-3 w-3" />
                </button>

                {/* Mobile inline category list */}
                {isProductsDropdownOpen && (
                  <div className="mt-2 space-y-1.5 pl-3 lg:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        navigate("/products");
                        setIsProductsDropdownOpen(false);
                        setIsNavMenuOpen(false);
                      }}
                      className="block py-1 text-left text-xs font-semibold text-neutral-800"
                    >
                      Tất cả sản phẩm
                    </button>
                    {categories?.map((category) => (
                      <button
                        key={category.id}
                        type="button"
                        onClick={() => {
                          navigate(`/products?category=${category.id}`);
                          setIsProductsDropdownOpen(false);
                          setIsNavMenuOpen(false);
                        }}
                        className="block py-1 text-left text-xs font-medium text-neutral-600"
                      >
                        {category.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  navigate("/products");
                  setIsNavMenuOpen(false);
                }}
                className="shrink-0 transition hover:text-black"
              >
                Bộ sưu tập
              </button>

              {/* News Dropdown */}
              <div
                className="relative"
                onMouseEnter={() => {
                  setIsNewsDropdownOpen(true);
                  setIsProductsDropdownOpen(false);
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    navigate("/news");
                    setIsNewsDropdownOpen(false);
                    setIsNavMenuOpen(false);
                  }}
                  className={`shrink-0 transition hover:text-black ${
                    location.pathname.startsWith("/news") ? "text-black" : ""
                  }`}
                >
                  Tin tức
                </button>

                {isNewsDropdownOpen && (
                  <div className="static left-0 top-full z-50 mt-2 w-full overflow-hidden rounded-xl border border-neutral-100 bg-neutral-50 py-2 lg:absolute lg:mt-3 lg:w-64 lg:bg-white lg:py-2.5 lg:shadow-xl">
                    <button
                      type="button"
                      onClick={() => {
                        navigate("/news");
                        setIsNewsDropdownOpen(false);
                        setIsNavMenuOpen(false);
                      }}
                      className="w-full px-4 py-2.5 text-left text-xs font-bold text-neutral-900 hover:bg-neutral-50"
                    >
                      Tất cả bài viết
                    </button>

                    {newsTitles?.slice(0, 5).map((news) => (
                      <button
                        key={news.id}
                        type="button"
                        onClick={() => {
                          navigate(`/news/${news.id}`);
                          setIsNewsDropdownOpen(false);
                          setIsNavMenuOpen(false);
                        }}
                        className="w-full px-4 py-2.5 text-left hover:bg-neutral-50"
                      >
                        <div className="line-clamp-1 text-xs font-medium normal-case tracking-normal text-neutral-800">
                          {news.title}
                        </div>
                        <div className="text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                          {news.category}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <button
                type="button"
                onClick={() => {
                  navigate("/aboutus");
                  setIsNavMenuOpen(false);
                }}
                className={`shrink-0 transition hover:text-black ${
                  location.pathname.startsWith("/aboutus") ||
                  location.pathname.startsWith("/about-us")
                    ? "text-black"
                    : ""
                }`}
              >
                Giới thiệu
              </button>

              <button
                type="button"
                onClick={() => {
                  navigate("/faq");
                  setIsNavMenuOpen(false);
                }}
                className={`shrink-0 transition hover:text-black ${
                  location.pathname.startsWith("/faq") ? "text-black" : ""
                }`}
              >
                Hỗ trợ
              </button>
            </div>
          </div>

          {/* CENTER: Wordmark */}
          <div className="flex shrink-0 justify-center">
            <span
              onClick={() => navigate("/home")}
              className="cursor-pointer text-2xl font-extrabold uppercase tracking-[0.22em] text-neutral-950 transition hover:opacity-75 sm:text-3xl"
            >
              H &amp; Q
            </span>
          </div>

          {/* RIGHT: Search, Wishlist, Account & Cart */}
          <div className="relative flex flex-1 items-center justify-end gap-1.5 sm:gap-3">
            {/* Inline Pill Search on xl+ */}
            <form
              onSubmit={handleQuickSearchSubmit}
              className="hidden items-center gap-2 rounded-full border border-neutral-200 bg-[#FAF9F6] px-3.5 py-1.5 transition focus-within:border-neutral-950 focus-within:bg-white xl:flex xl:w-52 2xl:w-60"
            >
              <Search className="h-3.5 w-3.5 shrink-0 text-neutral-400" />
              <input
                type="text"
                value={quickSearchTerm}
                onChange={(e) => setQuickSearchTerm(e.target.value)}
                placeholder="Tìm kiếm thiết kế, sản phẩm..."
                className="w-full bg-transparent text-xs text-neutral-900 outline-none placeholder:text-neutral-400"
              />
            </form>

            {/* Search Toggle Icon for < xl */}
            <div className="relative flex items-center xl:hidden">
              <button
                type="button"
                onClick={() => {
                  const nextOpen = !isSearchOpen;
                  setIsSearchOpen(nextOpen);
                  if (nextOpen) {
                    window.setTimeout(() => searchInputRef.current?.focus(), 50);
                  }
                }}
                className={`header-search-btn rounded-full p-2 text-neutral-800 transition hover:bg-neutral-100 ${
                  isSearchOpen ? "bg-neutral-100" : ""
                }`}
                title="Tìm kiếm sản phẩm"
                aria-label="Tìm kiếm sản phẩm"
              >
                <Search className="h-4.5 w-4.5" />
              </button>

              {isSearchOpen && (
                <form
                  onSubmit={handleQuickSearchSubmit}
                  className="header-search-box fixed left-4 right-4 top-24 z-50 flex items-center gap-2 rounded-xl border border-neutral-200 bg-white p-2 shadow-xl sm:absolute sm:left-auto sm:right-0 sm:top-full sm:mt-3 sm:w-80"
                >
                  <Search className="ml-2 h-4 w-4 shrink-0 text-neutral-400" />
                  <input
                    ref={searchInputRef}
                    type="text"
                    value={quickSearchTerm}
                    onChange={(e) => setQuickSearchTerm(e.target.value)}
                    placeholder="Tìm blazer, áo thun, sơ mi..."
                    className="flex-1 bg-transparent py-1.5 text-xs text-neutral-900 outline-none placeholder:text-neutral-400 sm:text-sm"
                  />
                  {quickSearchTerm && (
                    <button
                      type="button"
                      onClick={() => setQuickSearchTerm("")}
                      className="p-1 text-neutral-400 hover:text-black"
                      aria-label="Xóa từ khóa"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <button
                    type="submit"
                    className="shrink-0 rounded-lg bg-neutral-950 px-3 py-1.5 text-[11px] font-bold uppercase tracking-wider text-white hover:bg-neutral-800"
                  >
                    Tìm
                  </button>
                </form>
              )}
            </div>

            {/* Wishlist */}
            <button
              type="button"
              onClick={() => navigate("/wishlist")}
              className={`inline-flex items-center gap-1 rounded-full px-2 py-1.5 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 ${
                location.pathname === "/wishlist" ? "bg-neutral-100" : ""
              }`}
              title="Yêu thích"
            >
              <Heart
                className={`h-4.5 w-4.5 ${
                  location.pathname === "/wishlist"
                    ? "fill-neutral-950 text-neutral-950"
                    : ""
                }`}
              />
              {wishlistCount > 0 && (
                <span className="hidden text-[11px] font-semibold text-neutral-700 sm:inline">
                  ({wishlistCount})
                </span>
              )}
            </button>

            {/* User Account */}
            <div className="user-dropdown relative">
              <button
                type="button"
                onClick={() => {
                  if (!isLoggedIn) {
                    navigate("/auth");
                  } else {
                    setIsDropdownOpen(!isDropdownOpen);
                  }
                }}
                className={`user-button inline-flex items-center gap-1.5 rounded-full px-2 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-neutral-800 transition hover:bg-neutral-100 ${
                  isDropdownOpen ? "bg-neutral-100" : ""
                }`}
                title="Tài khoản"
              >
                <User className="h-4.5 w-4.5" />
                <span className="hidden md:inline">Tài khoản</span>
              </button>

              {isLoggedIn && isDropdownOpen && (
                <div className="user-dropdown absolute right-0 top-full z-50 mt-3 w-48 overflow-hidden rounded-xl border border-neutral-100 bg-white py-2 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      navigate("/profile");
                    }}
                    className="w-full px-5 py-2.5 text-left text-xs font-semibold text-neutral-800 transition hover:bg-neutral-50"
                  >
                    Thông tin cá nhân
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      navigate("/orders-history");
                    }}
                    className="w-full px-5 py-2.5 text-left text-xs font-semibold text-neutral-800 transition hover:bg-neutral-50"
                  >
                    Lịch sử đơn hàng
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      navigate("/wishlist");
                    }}
                    className="w-full px-5 py-2.5 text-left text-xs font-semibold text-neutral-800 transition hover:bg-neutral-50 md:hidden"
                  >
                    Yêu thích
                  </button>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full px-5 py-2.5 text-left text-xs font-bold text-red-600 transition hover:bg-red-50"
                  >
                    Đăng xuất
                  </button>
                </div>
              )}
            </div>

            {/* Cart Pill CTA */}
            <button
              type="button"
              onClick={() => navigate("/cart")}
              className="inline-flex items-center gap-2 rounded-full bg-neutral-950 px-3.5 py-2 text-white shadow-xs transition hover:bg-neutral-800 active:scale-95 sm:px-4"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              <span className="hidden text-[10px] font-bold uppercase tracking-[0.12em] sm:inline">
                GIỎ HÀNG{cartCount > 0 ? ` [${cartCount}]` : ""}
              </span>
            </button>
          </div>
        </div>

        {/* Desktop Full-Width Mega Menu for Products */}
        {isProductsDropdownOpen && (
          <div className="hidden border-t border-neutral-200 bg-white shadow-xl lg:block">
            <div className="mx-auto grid max-w-7xl grid-cols-12 gap-8 px-10 py-8">
              {/* 01 / DANH MỤC */}
              <div className="col-span-3 border-r border-neutral-100 pr-6">
                <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  01 / DANH MỤC
                </p>
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  SẢN PHẨM CHÍNH
                </p>
                <ul className="space-y-2.5 text-xs">
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        navigate("/products");
                        setIsProductsDropdownOpen(false);
                      }}
                      className="flex items-center gap-3 font-bold text-neutral-950 hover:underline"
                    >
                      <span className="font-mono text-[10px] text-neutral-400">
                        01
                      </span>
                      <span>Tất cả sản phẩm</span>
                    </button>
                  </li>
                  {categories?.map((category, index) => (
                    <li key={category.id}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(`/products?category=${category.id}`);
                          setIsProductsDropdownOpen(false);
                        }}
                        className="flex items-center gap-3 font-medium text-neutral-700 transition hover:text-black hover:underline"
                      >
                        <span className="font-mono text-[10px] text-neutral-400">
                          {String(index + 2).padStart(2, "0")}
                        </span>
                        <span>{category.name}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 02 / BỘ SƯU TẬP */}
              <div className="col-span-3 pr-4">
                <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  02 / BỘ SƯU TẬP
                </p>
                <p className="mb-3 text-[10px] font-semibold uppercase tracking-wider text-neutral-400">
                  CÁC DÒNG SẢN PHẨM
                </p>
                <ul className="space-y-2.5 text-xs">
                  {CURATED_COLLECTIONS.map((item) => (
                    <li key={item.label}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(item.path);
                          setIsProductsDropdownOpen(false);
                        }}
                        className="inline-flex items-center gap-2 font-medium text-neutral-700 transition hover:text-black hover:underline"
                      >
                        <span>{item.label}</span>
                        {item.badge && (
                          <span className="rounded bg-neutral-100 px-1.5 py-0.5 text-[9px] font-bold uppercase text-neutral-800">
                            {item.badge}
                          </span>
                        )}
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 03 / KHÁM PHÁ CHI TIẾT */}
              <div className="col-span-3">
                <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  03 / KHÁM PHÁ CHI TIẾT
                </p>
                <div
                  onClick={() => {
                    navigate("/products");
                    setIsProductsDropdownOpen(false);
                  }}
                  className="group relative h-56 cursor-pointer overflow-hidden rounded-xl bg-neutral-100"
                >
                  <img
                    src="/design-1.jpg"
                    onError={handleProductImageError}
                    alt="Winter ’26 Tailoring"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <p className="text-xs font-extrabold uppercase tracking-wider">
                      WINTER ’26 TAILORING
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-white/85 underline underline-offset-4">
                      <span>Khám phá phom dáng cấu trúc mới</span>
                      <ArrowRight className="h-3 w-3" />
                    </p>
                  </div>
                </div>
              </div>

              {/* 04 / CAMPAIGN & LOOKBOOK */}
              <div className="col-span-3">
                <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  04 / CAMPAIGN &amp; LOOKBOOK
                </p>
                <div
                  onClick={() => {
                    navigate("/products");
                    setIsProductsDropdownOpen(false);
                  }}
                  className="group relative h-56 cursor-pointer overflow-hidden rounded-xl bg-neutral-100"
                >
                  <img
                    src="/design-4.jpg"
                    onError={handleProductImageError}
                    alt="Campaign Lookbook"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <p className="text-xs font-extrabold uppercase tracking-wider">
                      CAMPAIGN LOOKBOOK
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-white/85 underline underline-offset-4">
                      <span>Xem toàn bộ hình ảnh bộ sưu tập</span>
                      <ArrowRight className="h-3 w-3" />
                    </p>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}
      </nav>
    </header>
  );
};

export default Header;
