import React from "react";
import { useLocation, useNavigate } from "react-router-dom";
import {
  getPendingAppointmentsCount,
} from "../utils/appointments";
import {
  BarChart3,
  Building2,
  Calendar,
  FileText,
  LayoutDashboard,
  LogOut,
  Package,
  Shirt,
  ShoppingBag,
  Tag,
  User,
  Users,
} from "lucide-react";

interface AdminSidebarProps {
  sidebarOpen: boolean;
  setSidebarOpen: (open: boolean) => void;
  pendingOrdersCount?: number;
  pendingConsultationsCount?: number;
}

interface SidebarNavItem {
  label: string;
  path: string;
  aliases?: string[];
  icon: React.ComponentType<{ className?: string }>;
  badge?: number;
}

interface SidebarSection {
  title: string;
  items: SidebarNavItem[];
}

const AdminSidebar: React.FC<AdminSidebarProps> = ({
  sidebarOpen,
  setSidebarOpen,
  pendingOrdersCount,
  pendingConsultationsCount,
}) => {
  const navigate = useNavigate();
  const location = useLocation();
  const consultationBadge =
    pendingConsultationsCount ?? getPendingAppointmentsCount();

  const sections: SidebarSection[] = [
    {
      title: "TỔNG QUAN",
      items: [
        { label: "Điều khiển", path: "/admin", icon: LayoutDashboard },
      ],
    },
    {
      title: "BÁN HÀNG",
      items: [
        {
          label: "Đơn hàng",
          path: "/orders",
          aliases: ["/admin/orders"],
          icon: ShoppingBag,
          badge: pendingOrdersCount,
        },
        { label: "Khách hàng", path: "/customers", icon: Users },
        {
          label: "Lịch tư vấn",
          path: "/admin/consultations",
          aliases: ["/admin/appointments"],
          icon: Calendar,
          badge: consultationBadge,
        },
        { label: "Khuyến mãi", path: "/admin/promotions", icon: Tag },
      ],
    },
    {
      title: "SẢN PHẨM",
      items: [
        { label: "Sản phẩm", path: "/admin/products", icon: Shirt },
        { label: "Kho", path: "/admin/inventory", icon: Package },
        { label: "Nhà cung cấp", path: "/suppliers", icon: Building2 },
      ],
    },
    {
      title: "NỘI DUNG & DỮ LIỆU",
      items: [
        { label: "Báo cáo thống kê", path: "/reports", icon: BarChart3 },
        { label: "Tin tức", path: "/admin/news", icon: FileText },
      ],
    },
  ];

  const handleNavigate = (path: string) => {
    navigate(path);
    if (window.innerWidth < 768) {
      setSidebarOpen(false);
    }
  };

  return (
    <>
      {sidebarOpen && (
        <div
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-xs md:hidden"
          onClick={() => setSidebarOpen(false)}
        />
      )}

      <aside
        className={`fixed z-50 flex h-full shrink-0 flex-col border-r border-white/10 bg-[#111318] text-neutral-300 transition-all duration-300 md:relative ${
          sidebarOpen
            ? "w-64 translate-x-0"
            : "w-64 -translate-x-full md:w-20 md:translate-x-0"
        }`}
      >
        {/* Top Brand Row */}
        <button
          type="button"
          onClick={() => handleNavigate("/admin")}
          className={`flex items-center gap-2.5 border-b border-white/10 px-5 py-5 text-left transition hover:bg-white/5 ${
            !sidebarOpen ? "md:justify-center md:px-2" : ""
          }`}
        >
          <span className="text-lg font-extrabold tracking-tight text-white">
            H&amp;Q
          </span>
          {sidebarOpen && (
            <span className="rounded-full border border-amber-500/30 bg-amber-500/15 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-amber-300">
              ADMIN
            </span>
          )}
        </button>

        {/* Categorized Menu */}
        <nav className="scrollbar-hide flex-1 space-y-5 overflow-y-auto px-3 py-5">
          {sections.map((section) => (
            <div key={section.title}>
              {sidebarOpen && (
                <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-neutral-500">
                  {section.title}
                </p>
              )}

              <div className="space-y-1">
                {section.items.map((item) => {
                  const Icon = item.icon;
                  const isActive =
                    location.pathname === item.path ||
                    (item.aliases?.includes(location.pathname) ?? false);
                  return (
                    <button
                      key={item.path}
                      type="button"
                      onClick={() => handleNavigate(item.path)}
                      title={!sidebarOpen ? item.label : undefined}
                      className={`flex w-full cursor-pointer items-center justify-between gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
                        isActive
                          ? "bg-[#1E2336] text-white shadow-xs"
                          : "text-neutral-400 hover:bg-white/5 hover:text-white"
                      } ${!sidebarOpen ? "md:justify-center md:px-2" : ""}`}
                    >
                      <span className="flex min-w-0 items-center gap-3">
                        <Icon
                          className={`h-4 w-4 shrink-0 ${
                            isActive ? "text-indigo-300" : "text-neutral-400"
                          }`}
                        />
                        {sidebarOpen && (
                          <span className="truncate text-[13px]">
                            {item.label}
                          </span>
                        )}
                      </span>

                      {sidebarOpen &&
                        typeof item.badge === "number" &&
                        item.badge > 0 && (
                          <span className="inline-flex h-5 min-w-[20px] items-center justify-center rounded-full bg-amber-500 px-1.5 text-[10px] font-bold text-neutral-950">
                            {item.badge}
                          </span>
                        )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Bottom Account & Logout */}
        <div className="space-y-1 border-t border-white/10 p-3">
          <button
            type="button"
            onClick={() => handleNavigate("/admin/profile")}
            title={!sidebarOpen ? "Tài khoản Admin" : undefined}
            className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-medium transition ${
              location.pathname === "/admin/profile"
                ? "bg-[#1E2336] text-white shadow-xs"
                : "text-neutral-400 hover:bg-white/5 hover:text-white"
            } ${!sidebarOpen ? "md:justify-center md:px-2" : ""}`}
          >
            <User
              className={`h-4 w-4 shrink-0 ${
                location.pathname === "/admin/profile"
                  ? "text-indigo-300"
                  : "text-neutral-400"
              }`}
            />
            {sidebarOpen && (
              <span className="text-[13px]">Tài khoản Admin</span>
            )}
          </button>

          <button
            type="button"
            onClick={() => navigate("/logout")}
            title={!sidebarOpen ? "Đăng xuất" : undefined}
            className={`flex w-full cursor-pointer items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium text-neutral-400 transition hover:bg-red-500/15 hover:text-red-300 ${
              !sidebarOpen ? "md:justify-center md:px-2" : ""
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {sidebarOpen && <span>Đăng xuất</span>}
          </button>
        </div>
      </aside>
    </>
  );
};

export default AdminSidebar;
