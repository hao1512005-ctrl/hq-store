import { useEffect, useState, type FormEvent } from "react";
import { Link, Navigate, useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  ArrowRight,
  Award,
  Check,
  Lock,
  LogOut,
  MapPin,
  Package,
  Pencil,
  Ticket,
  User,
} from "lucide-react";
import PromotionCard from "../components/PromotionCard";
import { API_BASE, promotionsApi, type PromotionItem } from "../services/api";
import {
  computeCustomerTier,
  getCustomerTierMeta,
  summarizeCustomerOrders,
} from "../utils/customerTier";
import {
  formatPromotionDate,
  formatPromotionDiscount,
} from "../utils/promotionFormat";

interface StoredUser {
  id?: number;
  Id?: number;
  fullName?: string;
  full_name?: string;
  email?: string;
  phone?: string;
  Phone?: string;
  address?: string;
  Address?: string;
  role?: string;
  avatar?: string;
  avatar_url?: string;
  AvatarUrl?: string;
}

interface ProfileOrder {
  id: number;
  orderCode: string;
  orderDate: string;
  totalAmount: number;
  status: string;
}

type ActiveSection =
  | "profile"
  | "orders"
  | "address"
  | "promotions"
  | "security";

const DEFAULT_AVATAR =
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=500&q=80";

function readStoredUser(): StoredUser | null {
  const auth = sessionStorage.getItem("auth");
  if (!auth) return null;
  try {
    const parsed = JSON.parse(auth) as { user?: StoredUser };
    return parsed.user ?? null;
  } catch {
    return null;
  }
}

function getStatusBadge(status: string): { label: string; className: string } {
  switch (status) {
    case "Pending":
      return {
        label: "CHỜ XỬ LÝ",
        className: "bg-amber-100/90 text-amber-800",
      };
    case "Shipping":
      return {
        label: "ĐANG GIAO",
        className: "bg-sky-100 text-sky-800",
      };
    case "Success":
      return {
        label: "ĐÃ GIAO",
        className: "bg-emerald-100 text-emerald-800",
      };
    case "Cancel":
      return {
        label: "ĐÃ HỦY",
        className: "bg-red-100 text-red-700",
      };
    default:
      return {
        label: status.toUpperCase(),
        className: "bg-neutral-100 text-neutral-700",
      };
  }
}

const ProfilePage = () => {
  const navigate = useNavigate();
  const [user, setUser] = useState<StoredUser | null>(() => readStoredUser());
  const [orders, setOrders] = useState<ProfileOrder[]>([]);
  const [loadingOrders, setLoadingOrders] = useState(true);
  const [promotions, setPromotions] = useState<PromotionItem[]>([]);
  const [loadingPromotions, setLoadingPromotions] = useState(true);

  const [activeNav, setActiveNav] = useState<ActiveSection>("profile");
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [showEditProfile, setShowEditProfile] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  const [editFullName, setEditFullName] = useState(
    () => user?.fullName || user?.full_name || ""
  );
  const [editPhone, setEditPhone] = useState(
    () => user?.phone || user?.Phone || ""
  );
  const [editAddress, setEditAddress] = useState(
    () => user?.address || user?.Address || ""
  );

  const isAdminUser = user?.role?.toLowerCase() === "admin";

  useEffect(() => {
    if (!user) {
      navigate("/auth");
      return;
    }
    if (isAdminUser) {
      return;
    }

    let cancelled = false;
    const userId = user.id || user.Id;

    if (userId) {
      axios
        .get(`${API_BASE}/orders/user/${userId}`)
        .then((res) => {
          if (!cancelled) {
            setOrders(Array.isArray(res.data) ? res.data : []);
          }
        })
        .catch((error) => {
          console.error("Lỗi khi tải lịch sử mua hàng:", error);
        })
        .finally(() => {
          if (!cancelled) {
            setLoadingOrders(false);
          }
        });
    }

    promotionsApi
      .getAll()
      .then((list) => {
        if (!cancelled) {
          setPromotions(Array.isArray(list) ? list : []);
        }
      })
      .catch(() => {
        // Ignore promo fetch errors in dashboard
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingPromotions(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [navigate, user, isAdminUser]);

  if (isAdminUser) {
    return <Navigate to="/admin/profile" replace />;
  }

  const handlePasswordChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    if (newPassword !== confirmNewPassword) {
      toast.warning("Mật khẩu mới không khớp!");
      return;
    }

    try {
      const userId = user.id || user.Id;
      await axios.put(`${API_BASE}/users/${userId}/password`, {
        currentPassword,
        newPassword,
      });
      toast.success("Cập nhật mật khẩu thành công!");
      setShowChangePassword(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (error) {
      console.error("Lỗi khi đổi mật khẩu:", error);
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.error(message || "Đổi mật khẩu thất bại!");
    }
  };

  const handleProfileChange = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;

    try {
      const userId = user.id || user.Id;
      await axios.put(`${API_BASE}/users/${userId}/info`, {
        fullName: editFullName,
        phone: editPhone,
        address: editAddress,
      });
      toast.success("Cập nhật thông tin thành công!");

      setUser({
        ...user,
        fullName: editFullName,
        full_name: editFullName,
        phone: editPhone,
        address: editAddress,
      });
      const auth = JSON.parse(sessionStorage.getItem("auth") || "{}") as {
        user?: StoredUser;
      };
      if (auth.user) {
        auth.user.fullName = editFullName;
        auth.user.full_name = editFullName;
        auth.user.phone = editPhone;
        auth.user.address = editAddress;
        sessionStorage.setItem("auth", JSON.stringify(auth));
      }
      setShowEditProfile(false);
    } catch (error) {
      console.error("Lỗi khi cập nhật thông tin:", error);
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.error(message || "Cập nhật thông tin thất bại!");
    }
  };

  const handleLogout = () => {
    for (const key of ["auth", "token", "user", "userId"]) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    navigate("/logout");
  };

  const scrollToSection = (sectionId: string) => {
    const el = document.getElementById(sectionId);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  };

  const openEditSection = (nav: ActiveSection) => {
    setActiveNav(nav);
    setShowEditProfile(true);
    setShowChangePassword(false);
    window.setTimeout(() => scrollToSection("account-settings"), 40);
  };

  const openPasswordSection = () => {
    setActiveNav("security");
    setShowChangePassword(true);
    setShowEditProfile(false);
    window.setTimeout(() => scrollToSection("account-settings"), 40);
  };

  if (!user) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAF9F6]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-10 w-10 animate-spin rounded-full border-2 border-neutral-300 border-t-neutral-950" />
          <p className="text-xs font-medium uppercase tracking-widest text-neutral-500">
            Đang tải...
          </p>
        </div>
      </div>
    );
  }

  const displayName = user.fullName || user.full_name || "Khách hàng";
  const displayPhone = user.phone || user.Phone || "Chưa cập nhật";
  const displayAddress = user.address || user.Address || "Chưa cập nhật";
  const avatarSrc =
    user.avatar || user.avatar_url || user.AvatarUrl || DEFAULT_AVATAR;
  const { validOrdersCount, totalSpent } = summarizeCustomerOrders(orders);
  const customerTier = computeCustomerTier(validOrdersCount, totalSpent);
  const tierMeta = getCustomerTierMeta(customerTier);

  return (
    <div className="min-h-screen bg-[#FAF9F6] pb-16 text-neutral-900">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 md:py-10 lg:px-10">
        {/* Breadcrumb & Header */}
        <div className="mb-8 space-y-2">
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-1.5 text-xs text-neutral-500"
          >
            <Link to="/" className="transition hover:text-neutral-950">
              Trang chủ
            </Link>
            <span>/</span>
            <span>Tài khoản của tôi</span>
            <span>/</span>
            <span className="font-medium text-neutral-900">
              Thông tin cá nhân
            </span>
          </nav>

          <div>
            <h1 className="text-3xl font-extrabold uppercase tracking-tight text-neutral-950 sm:text-4xl">
              TÀI KHOẢN CỦA TÔI
            </h1>
            <p className="mt-0.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-neutral-400">
              H&amp;Q MEMBER DASHBOARD
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
          {/* Left Profile Sidebar */}
          <aside className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs lg:sticky lg:top-6 lg:col-span-3">
            <div className="flex flex-col items-center text-center">
              <div className="h-24 w-24 overflow-hidden rounded-full border-2 border-neutral-200 bg-neutral-100 shadow-xs">
                <img
                  src={avatarSrc}
                  alt={displayName}
                  referrerPolicy="no-referrer"
                  onError={(event) => {
                    if (event.currentTarget.src !== DEFAULT_AVATAR) {
                      event.currentTarget.src = DEFAULT_AVATAR;
                    }
                  }}
                  className="h-full w-full object-cover"
                />
              </div>

              <h2 className="mt-4 text-lg font-extrabold uppercase tracking-tight text-neutral-950">
                {displayName}
              </h2>
              <p className="mt-0.5 text-xs text-neutral-500">{user.email}</p>

              <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-neutral-950 px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white">
                <Award className="h-3 w-3" />
                <span>
                  {tierMeta.displayLabel.toUpperCase()} •{" "}
                  {(user.role || "CUSTOMER").toUpperCase()}
                </span>
              </span>
              <p className="mt-2 text-[11px] font-medium text-neutral-500">
                {validOrdersCount} đơn hợp lệ ·{" "}
                {totalSpent.toLocaleString("vi-VN")}đ
              </p>
            </div>

            <nav className="mt-6 space-y-1 border-t border-neutral-100 pt-4 text-xs">
              <button
                type="button"
                onClick={() => {
                  setActiveNav("profile");
                  scrollToSection("personal-info");
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  activeNav === "profile"
                    ? "bg-[#FAF9F6] font-bold text-neutral-950"
                    : "font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                }`}
              >
                <User className="h-4 w-4 shrink-0" />
                <span>Thông tin cá nhân</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav("orders");
                  scrollToSection("order-history");
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  activeNav === "orders"
                    ? "bg-[#FAF9F6] font-bold text-neutral-950"
                    : "font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                }`}
              >
                <Package className="h-4 w-4 shrink-0" />
                <span>Lịch sử mua hàng</span>
              </button>

              <button
                type="button"
                onClick={() => openEditSection("address")}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  activeNav === "address"
                    ? "bg-[#FAF9F6] font-bold text-neutral-950"
                    : "font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                }`}
              >
                <MapPin className="h-4 w-4 shrink-0" />
                <span>Sổ địa chỉ giao hàng</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setActiveNav("promotions");
                  scrollToSection("my-promotions");
                }}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  activeNav === "promotions"
                    ? "bg-[#FAF9F6] font-bold text-neutral-950"
                    : "font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                }`}
              >
                <Ticket className="h-4 w-4 shrink-0" />
                <span>Ưu đãi của tôi ({promotions.length})</span>
              </button>

              <button
                type="button"
                onClick={openPasswordSection}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left transition ${
                  activeNav === "security"
                    ? "bg-[#FAF9F6] font-bold text-neutral-950"
                    : "font-medium text-neutral-600 hover:bg-neutral-50 hover:text-neutral-950"
                }`}
              >
                <Lock className="h-4 w-4 shrink-0" />
                <span>Bảo mật &amp; Đổi mật khẩu</span>
              </button>
            </nav>

            <div className="mt-4 border-t border-neutral-100 pt-3">
              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-xs font-medium text-neutral-500 transition hover:bg-red-50 hover:text-red-600"
              >
                <LogOut className="h-4 w-4 shrink-0" />
                <span>Đăng xuất</span>
              </button>
            </div>
          </aside>

          {/* Right Dashboard Content */}
          <div className="space-y-6 lg:col-span-9">
            {/* Personal Info Card */}
            <section
              id="personal-info"
              className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold uppercase tracking-tight text-neutral-950">
                    THÔNG TIN CÁ NHÂN
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    Quản lý thông tin liên hệ và địa chỉ mặc định của bạn.
                  </p>
                </div>

                <div className="flex flex-col items-start gap-1 sm:items-end">
                  <span
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold ${tierMeta.profilePillClass}`}
                  >
                    <Award className="h-3.5 w-3.5" />
                    <span>{tierMeta.displayLabel}</span>
                  </span>
                  <p className="text-[11px] text-neutral-500">
                    {tierMeta.nextTierHint}
                  </p>
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-x-8 gap-y-5 sm:grid-cols-2">
                <div className="flex items-end justify-between gap-3 border-b border-neutral-200 pb-2.5">
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400">
                      Họ và tên
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-neutral-950">
                      {displayName}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditSection("profile")}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-neutral-600 transition hover:text-black"
                  >
                    <span>Chỉnh sửa</span>
                    <Pencil className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-end justify-between gap-3 border-b border-neutral-200 pb-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-neutral-400">
                      Email
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-neutral-950">
                      {user.email}
                    </p>
                  </div>
                  <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-emerald-700">
                    <Check className="h-3.5 w-3.5" />
                    <span>Đã xác thực</span>
                  </span>
                </div>

                <div className="flex items-end justify-between gap-3 border-b border-neutral-200 pb-2.5">
                  <div>
                    <p className="text-[11px] font-medium text-neutral-400">
                      Số điện thoại
                    </p>
                    <p className="mt-0.5 text-sm font-semibold text-neutral-950">
                      {displayPhone}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditSection("profile")}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-neutral-600 transition hover:text-black"
                  >
                    <span>Chỉnh sửa</span>
                    <Pencil className="h-3 w-3" />
                  </button>
                </div>

                <div className="flex items-end justify-between gap-3 border-b border-neutral-200 pb-2.5">
                  <div className="min-w-0">
                    <p className="text-[11px] font-medium text-neutral-400">
                      Địa chỉ mặc định
                    </p>
                    <p className="mt-0.5 truncate text-sm font-semibold text-neutral-950">
                      {displayAddress}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => openEditSection("address")}
                    className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-neutral-600 transition hover:text-black"
                  >
                    <span>Chỉnh sửa</span>
                    <Pencil className="h-3 w-3" />
                  </button>
                </div>
              </div>
            </section>

            {/* Order History Card */}
            <section
              id="order-history"
              className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <div className="mb-4 flex items-center justify-between gap-3">
                <h2 className="text-base font-extrabold uppercase tracking-tight text-neutral-950">
                  LỊCH SỬ MUA HÀNG
                </h2>
                <button
                  type="button"
                  onClick={() => navigate("/orders-history")}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-700 transition hover:text-black"
                >
                  <span>
                    Xem tất cả ({String(orders.length).padStart(2, "0")})
                  </span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
              </div>

              {loadingOrders ? (
                <div className="rounded-xl border border-neutral-200 bg-[#FAF9F6] p-8 text-center text-xs text-neutral-500">
                  Đang tải lịch sử mua hàng...
                </div>
              ) : orders.length === 0 ? (
                <div className="rounded-xl border border-neutral-200 bg-[#FAF9F6] p-8 text-center">
                  <p className="text-sm text-neutral-600">
                    Chưa có đơn hàng nào
                  </p>
                  <button
                    type="button"
                    onClick={() => navigate("/products")}
                    className="mt-4 rounded-full bg-neutral-950 px-6 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
                  >
                    Mua sắm ngay
                  </button>
                </div>
              ) : (
                <div className="max-h-96 overflow-auto rounded-xl border border-neutral-200/90">
                  <table className="w-full text-left text-xs sm:text-sm">
                    <thead className="sticky top-0 z-10 border-b border-neutral-200 bg-[#FAF9F6] text-[10px] font-semibold uppercase tracking-wider text-neutral-500">
                      <tr>
                        <th className="px-4 py-3">Mã đơn hàng</th>
                        <th className="px-4 py-3">Ngày đặt</th>
                        <th className="px-4 py-3">Tổng tiền</th>
                        <th className="px-4 py-3">Trạng thái</th>
                        <th className="px-4 py-3 text-right">Thao tác</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-neutral-100 bg-white">
                      {orders.map((order) => {
                        const badge = getStatusBadge(order.status);
                        return (
                          <tr
                            key={order.id}
                            className="transition-colors hover:bg-[#FAF9F6]/70"
                          >
                            <td className="px-4 py-3.5 font-mono text-xs font-semibold text-neutral-950">
                              {order.orderCode}
                            </td>
                            <td className="px-4 py-3.5 text-xs text-neutral-500">
                              {new Date(order.orderDate).toLocaleDateString(
                                "vi-VN"
                              )}
                            </td>
                            <td className="px-4 py-3.5 text-xs font-bold text-neutral-950 sm:text-sm">
                              {Number(order.totalAmount).toLocaleString(
                                "vi-VN"
                              )}
                              đ
                            </td>
                            <td className="px-4 py-3.5">
                              <span
                                className={`inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${badge.className}`}
                              >
                                {badge.label}
                              </span>
                            </td>
                            <td className="px-4 py-3.5 text-right">
                              <button
                                type="button"
                                onClick={() =>
                                  navigate(`/orders-history/${order.id}`)
                                }
                                className="inline-flex items-center gap-1 text-xs font-semibold text-neutral-800 transition hover:text-black"
                              >
                                <span>Chi tiết</span>
                                <ArrowRight className="h-3 w-3" />
                              </button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* My Promotions / Vouchers Section */}
            <section
              id="my-promotions"
              className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="text-base font-extrabold uppercase tracking-tight text-neutral-950">
                    ƯU ĐÃI CỦA TÔI ({promotions.length})
                  </h2>
                  <p className="mt-1 text-xs text-neutral-500">
                    Các mã giảm giá đang áp dụng cho tài khoản của bạn tại
                    H&amp;Q Store.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full border border-neutral-200 bg-[#FAF9F6] px-3 py-1 text-[11px] font-semibold text-neutral-700">
                  <Ticket className="h-3.5 w-3.5" />
                  <span>{promotions.length} mã khả dụng</span>
                </span>
              </div>

              {loadingPromotions ? (
                <div className="rounded-xl border border-neutral-200 bg-[#FAF9F6] p-8 text-center text-xs text-neutral-500">
                  Đang tải danh sách mã giảm giá...
                </div>
              ) : promotions.length === 0 ? (
                <div className="rounded-xl border border-neutral-200 bg-[#FAF9F6] p-8 text-center">
                  <p className="text-sm text-neutral-600">
                    Hiện tại chưa có mã giảm giá nào khả dụng.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
                  {promotions.map((promo) => (
                    <PromotionCard
                      key={promo.id}
                      variant="card"
                      code={promo.code}
                      title={promo.title ?? promo.code}
                      description={promo.description}
                      discountText={formatPromotionDiscount(promo)}
                      endDate={formatPromotionDate(promo.endDate)}
                    />
                  ))}
                </div>
              )}
            </section>

            {/* Account Settings Card */}
            <section
              id="account-settings"
              className="rounded-2xl border border-neutral-200/90 bg-white p-6 shadow-2xs"
            >
              <h2 className="text-base font-extrabold uppercase tracking-tight text-neutral-950">
                CÀI ĐẶT TÀI KHOẢN
              </h2>

              <div className="mt-4 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() => {
                    setShowChangePassword(!showChangePassword);
                    setShowEditProfile(false);
                    setActiveNav("security");
                  }}
                  className={`rounded-full border px-5 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    showChangePassword
                      ? "border-neutral-950 bg-neutral-950 text-white"
                      : "border-neutral-300 bg-white text-neutral-800 hover:border-neutral-950"
                  }`}
                >
                  ĐỔI MẬT KHẨU
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowEditProfile(!showEditProfile);
                    setShowChangePassword(false);
                    setActiveNav("profile");
                  }}
                  className={`rounded-full border px-5 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    showEditProfile && activeNav !== "address"
                      ? "border-neutral-950 bg-neutral-950 text-white"
                      : "border-neutral-300 bg-white text-neutral-800 hover:border-neutral-950"
                  }`}
                >
                  CẬP NHẬT THÔNG TIN
                </button>

                <button
                  type="button"
                  onClick={() => openEditSection("address")}
                  className={`rounded-full border px-5 py-2 text-xs font-bold uppercase tracking-wider transition ${
                    showEditProfile && activeNav === "address"
                      ? "border-neutral-950 bg-neutral-950 text-white"
                      : "border-neutral-300 bg-white text-neutral-800 hover:border-neutral-950"
                  }`}
                >
                  QUẢN LÝ SỔ ĐỊA CHỈ
                </button>
              </div>

              {showChangePassword && (
                <form
                  onSubmit={handlePasswordChange}
                  className="mt-6 max-w-md space-y-4 rounded-xl border border-neutral-200 bg-[#FAF9F6] p-5"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900">
                    Đổi mật khẩu bảo mật
                  </h3>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-neutral-700">
                      Mật khẩu hiện tại
                    </label>
                    <input
                      type="password"
                      value={currentPassword}
                      onChange={(e) => setCurrentPassword(e.target.value)}
                      required
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-neutral-700">
                      Mật khẩu mới
                    </label>
                    <input
                      type="password"
                      value={newPassword}
                      onChange={(e) => setNewPassword(e.target.value)}
                      required
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-neutral-700">
                      Xác nhận mật khẩu mới
                    </label>
                    <input
                      type="password"
                      value={confirmNewPassword}
                      onChange={(e) => setConfirmNewPassword(e.target.value)}
                      required
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-full bg-neutral-950 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
                  >
                    Xác nhận đổi mật khẩu
                  </button>
                </form>
              )}

              {showEditProfile && (
                <form
                  onSubmit={handleProfileChange}
                  className="mt-6 max-w-md space-y-4 rounded-xl border border-neutral-200 bg-[#FAF9F6] p-5"
                >
                  <h3 className="text-xs font-bold uppercase tracking-wider text-neutral-900">
                    Cập nhật thông tin &amp; địa chỉ mặc định
                  </h3>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-neutral-700">
                      Họ và tên
                    </label>
                    <input
                      type="text"
                      value={editFullName}
                      onChange={(e) => setEditFullName(e.target.value)}
                      required
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-neutral-700">
                      Số điện thoại
                    </label>
                    <input
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      required
                      className="w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs font-semibold text-neutral-700">
                      Địa chỉ mặc định
                    </label>
                    <textarea
                      value={editAddress}
                      onChange={(e) => setEditAddress(e.target.value)}
                      required
                      className="min-h-20 w-full rounded-lg border border-neutral-300 bg-white px-3 py-2 text-sm outline-none focus:border-neutral-950"
                    />
                  </div>
                  <button
                    type="submit"
                    className="w-full rounded-full bg-neutral-950 py-2.5 text-xs font-bold uppercase tracking-[0.12em] text-white transition hover:bg-neutral-800"
                  >
                    Lưu thông tin
                  </button>
                </form>
              )}
            </section>
          </div>
        </div>
      </div>
    </div>
  );
};

export default ProfilePage;
