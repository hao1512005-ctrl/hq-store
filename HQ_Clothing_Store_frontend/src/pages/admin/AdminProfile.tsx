import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router-dom";
import axios from "axios";
import { toast } from "react-toastify";
import {
  ArrowLeft,
  Check,
  Lock,
  LogOut,
  Mail,
  MapPin,
  Menu,
  Pencil,
  Phone,
  ShieldCheck,
  User,
} from "lucide-react";
import AdminSidebar from "../../components/AdminSidebar";
import { API_BASE } from "../../services/api";

interface StoredAdminUser {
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

const DEFAULT_AVATAR =
  "https://images.unsplash.com/photo-1494790108377-be9c29b29330?auto=format&fit=crop&w=500&q=80";

function readStoredAdmin(): StoredAdminUser | null {
  const auth = sessionStorage.getItem("auth");
  if (!auth) return null;
  try {
    const parsed = JSON.parse(auth) as { user?: StoredAdminUser };
    return parsed.user ?? null;
  } catch {
    return null;
  }
}

const AdminProfile = () => {
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [pendingOrdersCount, setPendingOrdersCount] = useState(0);
  const [user, setUser] = useState<StoredAdminUser | null>(readStoredAdmin);

  const [showEditProfile, setShowEditProfile] = useState(false);
  const [showChangePassword, setShowChangePassword] = useState(false);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);

  const [editFullName, setEditFullName] = useState(
    () => user?.fullName || user?.full_name || ""
  );
  const [editPhone, setEditPhone] = useState(
    () => user?.phone || user?.Phone || ""
  );
  const [editAddress, setEditAddress] = useState(
    () => user?.address || user?.Address || ""
  );

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmNewPassword, setConfirmNewPassword] = useState("");

  useEffect(() => {
    if (!user) {
      navigate("/auth");
      return;
    }

    let cancelled = false;
    axios
      .get<{ status?: string }[]>(`${API_BASE}/orders/admin/all`)
      .then((res) => {
        if (cancelled) return;
        const ordersList = Array.isArray(res.data) ? res.data : [];
        setPendingOrdersCount(
          ordersList.filter(
            (order) => (order.status || "").toLowerCase() === "pending"
          ).length
        );
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [navigate, user]);

  const handleProfileSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const userId = user.id || user.Id;
    if (!userId) return;

    setSavingProfile(true);
    try {
      await axios.put(`${API_BASE}/users/${userId}/info`, {
        fullName: editFullName.trim(),
        phone: editPhone.trim(),
        address: editAddress.trim(),
      });

      const updatedUser: StoredAdminUser = {
        ...user,
        fullName: editFullName.trim(),
        full_name: editFullName.trim(),
        phone: editPhone.trim(),
        address: editAddress.trim(),
      };
      setUser(updatedUser);

      const authRaw = sessionStorage.getItem("auth");
      if (authRaw) {
        const auth = JSON.parse(authRaw) as { user?: StoredAdminUser };
        if (auth.user) {
          auth.user.fullName = updatedUser.fullName;
          auth.user.full_name = updatedUser.full_name;
          auth.user.phone = updatedUser.phone;
          auth.user.address = updatedUser.address;
          sessionStorage.setItem("auth", JSON.stringify(auth));
        }
      }

      toast.success("Cập nhật thông tin tài khoản Admin thành công!");
      setShowEditProfile(false);
    } catch (error) {
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.error(message || "Cập nhật thông tin thất bại!");
    } finally {
      setSavingProfile(false);
    }
  };

  const handlePasswordSave = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (newPassword !== confirmNewPassword) {
      toast.warning("Mật khẩu mới không khớp!");
      return;
    }

    const userId = user.id || user.Id;
    if (!userId) return;

    setSavingPassword(true);
    try {
      await axios.put(`${API_BASE}/users/${userId}/password`, {
        currentPassword,
        newPassword,
      });
      toast.success("Đổi mật khẩu Admin thành công!");
      setShowChangePassword(false);
      setCurrentPassword("");
      setNewPassword("");
      setConfirmNewPassword("");
    } catch (error) {
      const message = axios.isAxiosError(error)
        ? (error.response?.data as { message?: string } | undefined)?.message
        : undefined;
      toast.error(message || "Đổi mật khẩu thất bại!");
    } finally {
      setSavingPassword(false);
    }
  };

  const handleLogout = () => {
    for (const key of ["auth", "token", "user", "userId"]) {
      localStorage.removeItem(key);
      sessionStorage.removeItem(key);
    }
    navigate("/logout");
  };

  if (!user) {
    return null;
  }

  const displayName = user.fullName || user.full_name || "Quản trị viên";
  const displayPhone = user.phone || user.Phone || "Chưa cập nhật";
  const displayAddress = user.address || user.Address || "Chưa cập nhật";
  const avatarSrc =
    user.avatar || user.avatar_url || user.AvatarUrl || DEFAULT_AVATAR;

  return (
    <div className="flex h-screen overflow-hidden bg-[#FAF9F6] font-sans text-[#141414]">
      <AdminSidebar
        sidebarOpen={sidebarOpen}
        setSidebarOpen={setSidebarOpen}
        pendingOrdersCount={pendingOrdersCount}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Admin Top Bar (No Storefront Header/Footer) */}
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
                THÔNG TIN TÀI KHOẢN ADMIN
              </h1>
              <p className="mt-0.5 text-xs text-neutral-500">
                Hồ sơ quản trị viên, thông tin liên hệ và bảo mật hệ thống
                H&amp;Q Store
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate("/admin")}
            className="inline-flex cursor-pointer items-center gap-2 rounded-xl border border-[#EAE8E3] bg-white px-4 py-2 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Về bảng điều khiển
          </button>
        </header>

        {/* Main Workspace */}
        <main className="flex-1 overflow-y-auto px-5 py-6 lg:px-8">
          <div className="mx-auto grid max-w-5xl grid-cols-1 items-start gap-6 lg:grid-cols-12">
            {/* Left Admin Summary Card */}
            <aside className="rounded-2xl border border-[#EAE8E3] bg-white p-6 shadow-2xs lg:col-span-4">
              <div className="flex flex-col items-center text-center">
                <div className="h-24 w-24 overflow-hidden rounded-full border-2 border-[#EAE8E3] bg-[#FAF9F6]">
                  <img
                    src={avatarSrc}
                    alt={displayName}
                    onError={(event) => {
                      if (event.currentTarget.src !== DEFAULT_AVATAR) {
                        event.currentTarget.src = DEFAULT_AVATAR;
                      }
                    }}
                    className="h-full w-full object-cover"
                  />
                </div>

                <h2 className="mt-4 text-lg font-extrabold tracking-tight text-[#141414]">
                  {displayName}
                </h2>
                <p className="mt-0.5 text-xs text-neutral-500">{user.email}</p>

                <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#141414] px-3.5 py-1 text-[10px] font-bold uppercase tracking-[0.08em] text-white">
                  <ShieldCheck className="h-3.5 w-3.5 text-amber-300" />
                  H&amp;Q SYSTEM ADMIN
                </span>
              </div>

              <div className="mt-6 space-y-2 border-t border-[#EAE8E3] pt-4 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setShowEditProfile(true);
                    setShowChangePassword(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] px-3.5 py-2.5 font-semibold text-[#141414] transition hover:border-[#141414]"
                >
                  <User className="h-4 w-4 shrink-0" />
                  <span>Chỉnh sửa hồ sơ Admin</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShowChangePassword(true);
                    setShowEditProfile(false);
                  }}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 font-semibold text-[#141414] transition hover:border-[#141414]"
                >
                  <Lock className="h-4 w-4 shrink-0" />
                  <span>Bảo mật &amp; Đổi mật khẩu</span>
                </button>

                <button
                  type="button"
                  onClick={handleLogout}
                  className="flex w-full cursor-pointer items-center gap-3 rounded-xl px-3.5 py-2.5 font-semibold text-red-600 transition hover:bg-red-50"
                >
                  <LogOut className="h-4 w-4 shrink-0" />
                  <span>Đăng xuất hệ thống</span>
                </button>
              </div>
            </aside>

            {/* Right Admin Info & Security Sections */}
            <div className="space-y-6 lg:col-span-8">
              {/* Admin Personal Info */}
              <section className="rounded-2xl border border-[#EAE8E3] bg-white p-6 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#EAE8E3] pb-4">
                  <div>
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-[#141414]">
                      THÔNG TIN QUẢN TRỊ VIÊN
                    </h2>
                    <p className="mt-1 text-xs text-neutral-500">
                      Thông tin tài khoản quản trị và liên hệ nội bộ H&amp;Q
                      Store.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowEditProfile((prev) => !prev);
                      setShowChangePassword(false);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2 text-xs font-bold text-[#141414] transition hover:border-[#141414]"
                  >
                    <Pencil className="h-3.5 w-3.5" />
                    {showEditProfile ? "Đóng chỉnh sửa" : "Chỉnh sửa"}
                  </button>
                </div>

                <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-4">
                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      <User className="h-3.5 w-3.5" />
                      HỌ VÀ TÊN
                    </p>
                    <p className="mt-1.5 text-sm font-bold text-[#141414]">
                      {displayName}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-4">
                    <div className="flex items-center justify-between gap-2">
                      <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                        <Mail className="h-3.5 w-3.5" />
                        EMAIL ĐĂNG NHẬP
                      </p>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700">
                        <Check className="h-3.5 w-3.5" />
                        Đã xác thực
                      </span>
                    </div>
                    <p className="mt-1.5 truncate text-sm font-bold text-[#141414]">
                      {user.email}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-4">
                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      <Phone className="h-3.5 w-3.5" />
                      SỐ ĐIỆN THOẠI
                    </p>
                    <p className="mt-1.5 text-sm font-bold text-[#141414]">
                      {displayPhone}
                    </p>
                  </div>

                  <div className="rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-4">
                    <p className="flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-wider text-neutral-400">
                      <MapPin className="h-3.5 w-3.5" />
                      VĂN PHÒNG / ĐỊA CHỈ
                    </p>
                    <p className="mt-1.5 truncate text-sm font-bold text-[#141414]">
                      {displayAddress}
                    </p>
                  </div>
                </div>

                {showEditProfile && (
                  <form
                    onSubmit={handleProfileSave}
                    className="mt-5 space-y-4 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-5"
                  >
                    <h3 className="text-xs font-extrabold uppercase tracking-wider text-[#141414]">
                      Cập nhật hồ sơ Admin
                    </h3>

                    <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                          Họ và tên
                        </label>
                        <input
                          type="text"
                          required
                          value={editFullName}
                          onChange={(e) => setEditFullName(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                          Số điện thoại
                        </label>
                        <input
                          type="tel"
                          required
                          value={editPhone}
                          onChange={(e) => setEditPhone(e.target.value)}
                          className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
                        />
                      </div>
                    </div>

                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Địa chỉ
                      </label>
                      <input
                        type="text"
                        required
                        value={editAddress}
                        onChange={(e) => setEditAddress(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs font-medium text-[#141414] outline-none focus:border-[#141414]"
                      />
                    </div>

                    <div className="flex justify-end gap-2">
                      <button
                        type="button"
                        onClick={() => setShowEditProfile(false)}
                        className="cursor-pointer rounded-xl border border-[#EAE8E3] bg-white px-4 py-2 text-xs font-bold text-[#141414] hover:border-[#141414]"
                      >
                        Hủy
                      </button>
                      <button
                        type="submit"
                        disabled={savingProfile}
                        className="cursor-pointer rounded-xl bg-[#141414] px-5 py-2 text-xs font-bold text-white hover:bg-black disabled:opacity-50"
                      >
                        {savingProfile ? "Đang lưu..." : "Lưu thông tin"}
                      </button>
                    </div>
                  </form>
                )}
              </section>

              {/* Admin Password & Security */}
              <section className="rounded-2xl border border-[#EAE8E3] bg-white p-6 shadow-2xs">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h2 className="text-sm font-extrabold uppercase tracking-[0.06em] text-[#141414]">
                      BẢO MẬT &amp; ĐỔI MẬT KHẨU
                    </h2>
                    <p className="mt-1 text-xs text-neutral-500">
                      Cập nhật mật khẩu định kỳ để bảo vệ tài khoản quản trị
                      viên.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setShowChangePassword((prev) => !prev);
                      setShowEditProfile(false);
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl bg-[#141414] px-4 py-2 text-xs font-bold text-white transition hover:bg-black"
                  >
                    <Lock className="h-3.5 w-3.5" />
                    {showChangePassword ? "Đóng" : "Đổi mật khẩu"}
                  </button>
                </div>

                {showChangePassword && (
                  <form
                    onSubmit={handlePasswordSave}
                    className="mt-5 max-w-md space-y-3.5 rounded-xl border border-[#EAE8E3] bg-[#FAF9F6] p-5"
                  >
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Mật khẩu hiện tại
                      </label>
                      <input
                        type="password"
                        required
                        value={currentPassword}
                        onChange={(e) => setCurrentPassword(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-[#141414]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Mật khẩu mới
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={newPassword}
                        onChange={(e) => setNewPassword(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-[#141414]"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold uppercase tracking-wider text-neutral-500">
                        Xác nhận mật khẩu mới
                      </label>
                      <input
                        type="password"
                        required
                        minLength={6}
                        value={confirmNewPassword}
                        onChange={(e) => setConfirmNewPassword(e.target.value)}
                        className="mt-1.5 w-full rounded-xl border border-[#EAE8E3] bg-white px-3.5 py-2.5 text-xs outline-none focus:border-[#141414]"
                      />
                    </div>
                    <button
                      type="submit"
                      disabled={savingPassword}
                      className="w-full cursor-pointer rounded-xl bg-[#141414] py-2.5 text-xs font-bold text-white transition hover:bg-black disabled:opacity-50"
                    >
                      {savingPassword ? "Đang cập nhật..." : "Xác nhận đổi mật khẩu"}
                    </button>
                  </form>
                )}
              </section>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
};

export default AdminProfile;
