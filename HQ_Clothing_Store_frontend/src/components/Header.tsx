import {
  ArrowRight,
  Bell,
  ChevronDown,
  Heart,
  Menu,
  Search,
  ShoppingBag,
  User,
  X,
} from "lucide-react";
import { useCallback, useEffect, useRef, useState, type FormEvent } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import axios from "axios";
import { API_BASE, notificationsApi, type NotificationItem } from "../services/api";
import { useCategories, useNewsTitles } from "../services/hooks";
import { handleProductImageError } from "../utils/imageFallback";
import { formatNotificationTime } from "../utils/notificationFormat";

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

function readHasJwtToken(): boolean {
  const auth = sessionStorage.getItem("auth");
  if (!auth) return false;
  try {
    const parsed = JSON.parse(auth) as { token?: string };
    return Boolean(parsed?.token);
  } catch {
    return false;
  }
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
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState<number>(0);
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isLoadingNotifications, setIsLoadingNotifications] = useState(false);
  const [isMarkingAllRead, setIsMarkingAllRead] = useState(false);
  const [renderedAtMs, setRenderedAtMs] = useState<number>(() => Date.now());
  const searchInputRef = useRef<HTMLInputElement>(null);
  const { categories } = useCategories();
  const { newsTitles } = useNewsTitles();
  const newsCategories = Array.from(
    new Set((newsTitles || []).map((n) => n.category?.trim()).filter(Boolean))
  );

  const fetchNotifications = useCallback(async (showSpinner = false) => {
    if (!readHasJwtToken()) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    if (showSpinner) {
      setIsLoadingNotifications(true);
    }
    try {
      const data = await notificationsApi.getAll();
      setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
      setUnreadCount(Number(data?.unreadCount ?? 0));
      setRenderedAtMs(Date.now());
    } catch {
      // Keep header resilient if notification polling fails
    } finally {
      if (showSpinner) {
        setIsLoadingNotifications(false);
      }
    }
  }, []);

  useEffect(() => {
    const syncClientState = () => {
      const loggedIn = readIsLoggedIn();
      setIsLoggedIn(loggedIn);
      setWishlistCount(readWishlistCount());
      if (!loggedIn) {
        setNotifications([]);
        setUnreadCount(0);
        setIsNotificationOpen(false);
      }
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
    window.addEventListener("cartUpdated", syncCartAndAuth);
    return () => {
      cancelled = true;
      window.removeEventListener("cartUpdated", syncCartAndAuth);
    };
  }, [location.pathname]);

  useEffect(() => {
    let cancelled = false;
    if (!readHasJwtToken()) {
      return;
    }

    notificationsApi
      .getAll()
      .then((data) => {
        if (cancelled) return;
        setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
        setUnreadCount(Number(data?.unreadCount ?? 0));
        setRenderedAtMs(Date.now());
      })
      .catch(() => {
        // Ignore silent header notification badge errors
      });

    return () => {
      cancelled = true;
    };
  }, [location.pathname, isLoggedIn]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Element;
      if (!target.closest(".user-dropdown") && !target.closest(".user-button")) {
        setIsDropdownOpen(false);
      }
      if (
        !target.closest(".notification-dropdown") &&
        !target.closest(".notification-button")
      ) {
        setIsNotificationOpen(false);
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

    if (isDropdownOpen || isNotificationOpen || isNavMenuOpen || isSearchOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }

    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isDropdownOpen, isNotificationOpen, isNavMenuOpen, isSearchOpen]);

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

  const handleToggleNotifications = () => {
    if (isNotificationOpen) {
      setIsNotificationOpen(false);
      return;
    }
    setIsDropdownOpen(false);
    setIsSearchOpen(false);
    setIsNotificationOpen(true);
    setRenderedAtMs(Date.now());
    void fetchNotifications(notifications.length === 0);
  };

  const handleMarkAllAsRead = async () => {
    if (unreadCount === 0 || isMarkingAllRead) return;
    setIsMarkingAllRead(true);
    try {
      await notificationsApi.markAllAsRead();
      setNotifications((prev) => prev.map((item) => ({ ...item, isRead: true })));
      setUnreadCount(0);
    } catch {
      // Keep current state if markAllAsRead fails
    } finally {
      setIsMarkingAllRead(false);
    }
  };

  const handleNotificationClick = async (item: NotificationItem) => {
    setIsNotificationOpen(false);
    if (!item.isRead) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
      );
      setUnreadCount((prev) => Math.max(0, prev - 1));
      try {
        const res = await notificationsApi.markAsRead(item.id);
        if (typeof res?.unreadCount === "number") {
          setUnreadCount(res.unreadCount);
        }
      } catch {
        // Ignore silent failure while navigating
      }
    }

    if (item.orderId) {
      navigate(`/orders-history/${item.orderId}`);
    } else {
      navigate("/orders-history");
    }
  };

  const handleLogout = () => {
    setIsDropdownOpen(false);
    setIsNotificationOpen(false);
    setNotifications([]);
    setUnreadCount(0);
    navigate("/logout");
  };

  return (
    <header className="sticky top-0 z-50">
      {/* Main Navigation */}
      <nav
        className="relative border-b border-neutral-200/80 bg-white/95 backdrop-blur-md"
        onMouseLeave={() => {
          setIsProductsDropdownOpen(false);
          setIsNewsDropdownOpen(false);
        }}
      >
        <div className="mx-auto flex max-w-[1440px] items-center justify-between gap-6 px-4 py-4 sm:px-8 lg:px-12">
          {/* LEFT: Mobile Toggle & Desktop Nav Links */}
          <div className="flex flex-1 items-center gap-3 lg:gap-7">
            <button
              type="button"
              onClick={() => setIsNavMenuOpen(!isNavMenuOpen)}
              aria-label="Mở menu"
              className="nav-button -ml-1.5 rounded-full p-2 text-neutral-900 transition hover:bg-neutral-100 lg:hidden"
            >
              <Menu className="h-5 w-5" />
            </button>

            <div
              className={`nav-menu z-50 items-start gap-6 border-b border-neutral-200 bg-white p-6 text-sm font-semibold tracking-normal text-neutral-600 shadow-xl lg:static lg:flex lg:w-auto lg:flex-row lg:items-center lg:gap-6 xl:gap-8 lg:border-none lg:bg-transparent lg:p-0 lg:shadow-none ${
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
                className={`shrink-0 whitespace-nowrap py-1 transition hover:text-black ${
                  location.pathname === "/home"
                    ? "border-b-2 border-neutral-950 text-black"
                    : ""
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
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap py-1 transition hover:text-black ${
                    location.pathname.startsWith("/products")
                      ? "border-b-2 border-neutral-950 text-black"
                      : ""
                  }`}
                >
                  <span>Sản phẩm</span>
                  <ChevronDown className="h-3.5 w-3.5" />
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

              {/* News Mega Menu Trigger */}
              <div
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
                  className={`inline-flex shrink-0 items-center gap-1 whitespace-nowrap py-1 transition hover:text-black ${
                    location.pathname.startsWith("/news")
                      ? "border-b-2 border-neutral-950 text-black"
                      : ""
                  }`}
                >
                  <span>Tin tức</span>
                  <ChevronDown className="h-3.5 w-3.5" />
                </button>

                {/* Mobile inline news links */}
                {isNewsDropdownOpen && (
                  <div className="mt-2 space-y-1.5 pl-3 lg:hidden">
                    <button
                      type="button"
                      onClick={() => {
                        navigate("/news");
                        setIsNewsDropdownOpen(false);
                        setIsNavMenuOpen(false);
                      }}
                      className="block py-1 text-left text-xs font-semibold text-neutral-800"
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
                        className="block py-1 text-left text-xs font-medium normal-case tracking-normal text-neutral-600"
                      >
                        {news.title}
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
                className={`shrink-0 whitespace-nowrap py-1 transition hover:text-black ${
                  location.pathname.startsWith("/aboutus") ||
                  location.pathname.startsWith("/about-us")
                    ? "border-b-2 border-neutral-950 text-black"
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
                className={`shrink-0 whitespace-nowrap py-1 transition hover:text-black ${
                  location.pathname.startsWith("/faq")
                    ? "border-b-2 border-neutral-950 text-black"
                    : ""
                }`}
              >
                Hỗ trợ
              </button>
            </div>
          </div>

          {/* CENTER: Wordmark */}
          <div className="flex shrink-0 justify-center">
            <button
              type="button"
              onClick={() => navigate("/home")}
              className="group inline-flex cursor-pointer items-center whitespace-nowrap transition hover:opacity-80"
              aria-label="Trang chủ H&Q Store"
            >
              <span className="text-[28px] font-black uppercase tracking-[0.06em] text-neutral-950 sm:text-[34px]">
                H<span className="mx-0.5 font-serif font-normal text-neutral-700">&amp;</span>Q
              </span>
            </button>
          </div>

          {/* RIGHT: Search, Wishlist, Account & Cart */}
          <div className="relative flex flex-1 items-center justify-end gap-2 sm:gap-3.5">
            {/* Inline Pill Search on xl+ */}
            <form
              onSubmit={handleQuickSearchSubmit}
              className="hidden items-center gap-2.5 rounded-full border border-neutral-200 bg-[#FAF9F6] px-4 py-2 transition focus-within:border-neutral-950 focus-within:bg-white xl:flex xl:w-60 2xl:w-68"
            >
              <Search className="h-4 w-4 shrink-0 text-neutral-400" />
              <input
                type="text"
                value={quickSearchTerm}
                onChange={(e) => setQuickSearchTerm(e.target.value)}
                placeholder="Tìm kiếm thiết kế, sản phẩm..."
                className="w-full bg-transparent text-[13px] text-neutral-900 outline-none placeholder:text-neutral-400"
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
                className={`header-search-btn rounded-full p-2.5 text-neutral-800 transition hover:bg-neutral-100 ${
                  isSearchOpen ? "bg-neutral-100" : ""
                }`}
                title="Tìm kiếm sản phẩm"
                aria-label="Tìm kiếm sản phẩm"
              >
                <Search className="h-5 w-5" />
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
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-2 text-xs font-medium text-neutral-800 transition hover:bg-neutral-100 ${
                location.pathname === "/wishlist" ? "bg-neutral-100" : ""
              }`}
              title="Yêu thích"
            >
              <Heart
                className={`h-5 w-5 ${
                  location.pathname === "/wishlist"
                    ? "fill-neutral-950 text-neutral-950"
                    : ""
                }`}
              />
              {wishlistCount > 0 && (
                <span className="hidden text-xs font-semibold text-neutral-700 sm:inline">
                  ({wishlistCount})
                </span>
              )}
            </button>

            {/* Notification Bell (Logged-in only) */}
            {isLoggedIn && (
              <div className="notification-dropdown relative shrink-0">
                <button
                  type="button"
                  onClick={handleToggleNotifications}
                  className={`notification-button relative inline-flex items-center justify-center rounded-full p-2.5 text-neutral-800 transition hover:bg-neutral-100 ${
                    isNotificationOpen ? "bg-neutral-100" : ""
                  }`}
                  title="Thông báo"
                  aria-label="Thông báo"
                >
                  <Bell className="h-5 w-5 shrink-0" />
                  {unreadCount > 0 && (
                    <span className="absolute right-1 top-1 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-neutral-950 px-1 text-[10px] font-bold leading-none text-white">
                      {unreadCount > 99 ? "99+" : unreadCount}
                    </span>
                  )}
                </button>

                {isNotificationOpen && (
                  <div className="notification-dropdown absolute right-0 top-full z-50 mt-3 w-80 overflow-hidden rounded-xl border border-[#EAE8E3] bg-[#FFFFFF] shadow-xl sm:w-96">
                    <div className="flex items-center justify-between border-b border-[#EAE8E3] px-4 py-3">
                      <span className="text-xs font-bold uppercase tracking-[0.12em] text-neutral-950">
                        THÔNG BÁO
                      </span>
                      <button
                        type="button"
                        onClick={handleMarkAllAsRead}
                        disabled={unreadCount === 0 || isMarkingAllRead}
                        className="text-xs font-medium text-neutral-700 underline-offset-2 transition hover:text-neutral-950 hover:underline disabled:cursor-not-allowed disabled:text-neutral-300 disabled:no-underline"
                      >
                        Đánh dấu đã đọc
                      </button>
                    </div>

                    <div className="max-h-96 divide-y divide-[#EAE8E3] overflow-y-auto">
                      {isLoadingNotifications && notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-neutral-500">
                          Đang tải thông báo...
                        </div>
                      ) : notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-neutral-500">
                          Bạn chưa có thông báo nào.
                        </div>
                      ) : (
                        notifications.map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => handleNotificationClick(item)}
                            className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-neutral-50 ${
                              item.isRead ? "bg-[#FFFFFF]" : "bg-[#FAF9F6]"
                            }`}
                          >
                            <span
                              className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                                item.isRead ? "bg-transparent" : "bg-neutral-950"
                              }`}
                            />
                            <div className="min-w-0 flex-1">
                              <p
                                className={`text-xs leading-snug ${
                                  item.isRead
                                    ? "font-medium text-neutral-500"
                                    : "font-bold text-neutral-950"
                                }`}
                              >
                                {item.title}
                              </p>
                              <p
                                className={`mt-0.5 line-clamp-2 text-xs leading-relaxed ${
                                  item.isRead ? "text-neutral-400" : "text-neutral-700"
                                }`}
                              >
                                {item.message}
                              </p>
                              <span className="mt-1 block text-[11px] text-neutral-400">
                                {formatNotificationTime(item.createdAt, renderedAtMs)}
                              </span>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* User Account */}
            <div className="user-dropdown relative shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (!isLoggedIn) {
                    navigate("/auth");
                  } else {
                    setIsNotificationOpen(false);
                    setIsDropdownOpen(!isDropdownOpen);
                  }
                }}
                className={`user-button inline-flex items-center justify-center rounded-full p-2.5 text-neutral-800 transition hover:bg-neutral-100 ${
                  isDropdownOpen ? "bg-neutral-100" : ""
                }`}
                title="Tài khoản"
                aria-label="Tài khoản"
              >
                <User className="h-5 w-5 shrink-0" />
              </button>

              {isLoggedIn && isDropdownOpen && (
                <div className="user-dropdown absolute right-0 top-full z-50 mt-3 w-48 overflow-hidden rounded-xl border border-neutral-100 bg-white py-2 shadow-xl">
                  <button
                    type="button"
                    onClick={() => {
                      setIsDropdownOpen(false);
                      try {
                        const raw = sessionStorage.getItem("auth");
                        const parsed = raw
                          ? (JSON.parse(raw) as { user?: { role?: string } })
                          : null;
                        const isAdmin =
                          parsed?.user?.role?.toLowerCase() === "admin";
                        navigate(isAdmin ? "/admin/profile" : "/profile");
                      } catch {
                        navigate("/profile");
                      }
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
              className="inline-flex shrink-0 flex-nowrap items-center gap-2 whitespace-nowrap rounded-full bg-neutral-950 px-4 py-2.5 text-white shadow-xs transition hover:bg-neutral-800 active:scale-95 sm:px-5"
            >
              <ShoppingBag className="h-4 w-4 shrink-0" />
              <span className="hidden whitespace-nowrap text-xs font-bold uppercase tracking-[0.08em] sm:inline">
                GIỎ HÀNG{cartCount > 0 ? ` (${cartCount})` : ""}
              </span>
            </button>
          </div>
        </div>

        {/* Desktop Full-Width Mega Menu for Products */}
        {isProductsDropdownOpen && (
          <div className="hidden border-t border-neutral-200 bg-white shadow-xl lg:block">
            <div className="mx-auto grid max-w-[1440px] grid-cols-12 gap-10 px-12 py-9">
              {/* 01 / DANH MỤC */}
              <div className="col-span-3 border-r border-neutral-100 pr-6">
                <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  01 / DANH MỤC
                </p>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  SẢN PHẨM CHÍNH
                </p>
                <ul className="space-y-3 text-sm">
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        navigate("/products");
                        setIsProductsDropdownOpen(false);
                      }}
                      className="flex items-center gap-3 font-bold text-neutral-950 hover:underline"
                    >
                      <span className="font-mono text-xs text-neutral-400">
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
                        <span className="font-mono text-xs text-neutral-400">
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
                <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  02 / BỘ SƯU TẬP
                </p>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  CÁC DÒNG SẢN PHẨM
                </p>
                <ul className="space-y-3 text-sm">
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

        {/* Desktop Full-Width Mega Menu for News */}
        {isNewsDropdownOpen && (
          <div className="hidden border-t border-neutral-200 bg-white shadow-xl lg:block">
            <div className="mx-auto grid max-w-[1440px] grid-cols-12 gap-10 px-12 py-9">
              {/* 01 / CHUYÊN MỤC */}
              <div className="col-span-3 border-r border-neutral-100 pr-6">
                <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  01 / CHUYÊN MỤC
                </p>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  TẠP CHÍ &amp; TIN TỨC
                </p>
                <ul className="space-y-3 text-sm">
                  <li>
                    <button
                      type="button"
                      onClick={() => {
                        navigate("/news");
                        setIsNewsDropdownOpen(false);
                      }}
                      className="flex items-center gap-3 font-bold text-neutral-950 hover:underline"
                    >
                      <span className="font-mono text-xs text-neutral-400">
                        01
                      </span>
                      <span>Tất cả bài viết</span>
                    </button>
                  </li>
                  {newsCategories.map((cat, index) => (
                    <li key={cat}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(`/news?category=${encodeURIComponent(cat)}`);
                          setIsNewsDropdownOpen(false);
                        }}
                        className="flex items-center gap-3 font-medium text-neutral-700 transition hover:text-black hover:underline"
                      >
                        <span className="font-mono text-xs text-neutral-400">
                          {String(index + 2).padStart(2, "0")}
                        </span>
                        <span>{cat}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 02 / BÀI VIẾT MỚI NHẤT */}
              <div className="col-span-3 pr-4">
                <p className="mb-4 text-[11px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  02 / BÀI VIẾT MỚI NHẤT
                </p>
                <p className="mb-3 text-[11px] font-semibold uppercase tracking-wider text-neutral-400">
                  H&amp;Q JOURNAL
                </p>
                <ul className="space-y-3 text-sm">
                  {newsTitles?.slice(0, 5).map((news) => (
                    <li key={news.id}>
                      <button
                        type="button"
                        onClick={() => {
                          navigate(`/news/${news.id}`);
                          setIsNewsDropdownOpen(false);
                        }}
                        className="group w-full text-left"
                      >
                        <p className="line-clamp-1 font-semibold text-neutral-900 group-hover:underline">
                          {news.title}
                        </p>
                        <p className="mt-0.5 text-[10px] font-medium uppercase tracking-wider text-neutral-400">
                          {news.category}
                        </p>
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              {/* 03 / BÀI VIẾT NỔI BẬT */}
              <div className="col-span-3">
                <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  03 / BÀI VIẾT NỔI BẬT
                </p>
                <div
                  onClick={() => {
                    navigate("/news");
                    setIsNewsDropdownOpen(false);
                  }}
                  className="group relative h-56 cursor-pointer overflow-hidden rounded-xl bg-neutral-100"
                >
                  <img
                    src="/design-2.jpg"
                    onError={handleProductImageError}
                    alt="H&Q Editorial Journal"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <p className="text-xs font-extrabold uppercase tracking-wider">
                      H&amp;Q JOURNAL
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-white/85 underline underline-offset-4">
                      <span>Khám phá xu hướng &amp; chất liệu</span>
                      <ArrowRight className="h-3 w-3" />
                    </p>
                  </div>
                </div>
              </div>

              {/* 04 / SỰ KIỆN & SHOWROOM */}
              <div className="col-span-3">
                <p className="mb-4 text-[10px] font-bold uppercase tracking-[0.16em] text-neutral-400">
                  04 / SỰ KIỆN &amp; SHOWROOM
                </p>
                <div
                  onClick={() => {
                    navigate("/aboutus");
                    setIsNewsDropdownOpen(false);
                  }}
                  className="group relative h-56 cursor-pointer overflow-hidden rounded-xl bg-neutral-100"
                >
                  <img
                    src="/design-4.jpg"
                    onError={handleProductImageError}
                    alt="H&Q Store Events"
                    className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                  />
                  <div className="absolute inset-0 bg-linear-to-t from-black/75 via-black/15 to-transparent" />
                  <div className="absolute bottom-4 left-4 right-4 text-white">
                    <p className="text-xs font-extrabold uppercase tracking-wider">
                      KHÔNG GIAN CỬA HÀNG
                    </p>
                    <p className="mt-1 inline-flex items-center gap-1 text-[11px] text-white/85 underline underline-offset-4">
                      <span>Xem sự kiện &amp; hệ thống Store</span>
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
