import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  Bell,
  Calendar,
  CalendarClock,
  CheckCheck,
  Clock,
  PackageX,
  RotateCcw,
  ShoppingBag,
  Tag,
  X,
} from "lucide-react";
import {
  filterAdminNotifications,
  getUnreadAdminNotificationCount,
  loadStoredAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
  persistAdminNotificationsState,
  type AdminNotificationFilterTab,
  type AdminNotificationItem,
  type AdminNotificationKind,
} from "../utils/adminNotifications";

interface AdminNotificationBellProps {
  pendingOrdersCount?: number;
}

function getNotificationIconMeta(kind: AdminNotificationKind): {
  Icon: typeof Bell;
  wrapperClass: string;
} {
  switch (kind) {
    case "order_new":
      return {
        Icon: ShoppingBag,
        wrapperClass: "bg-sky-50 text-sky-600 border border-sky-200/70",
      };
    case "order_vietqr_pending":
      return {
        Icon: Clock,
        wrapperClass: "bg-amber-50 text-amber-700 border border-amber-200/70",
      };
    case "order_cancelled":
      return {
        Icon: RotateCcw,
        wrapperClass: "bg-rose-50 text-rose-600 border border-rose-200/70",
      };
    case "appointment_new":
      return {
        Icon: Calendar,
        wrapperClass:
          "bg-violet-50 text-violet-600 border border-violet-200/70",
      };
    case "appointment_upcoming":
      return {
        Icon: CalendarClock,
        wrapperClass: "bg-amber-50 text-amber-700 border border-amber-200/70",
      };
    case "appointment_changed":
      return {
        Icon: Calendar,
        wrapperClass:
          "bg-indigo-50 text-indigo-600 border border-indigo-200/70",
      };
    case "inventory_low":
      return {
        Icon: AlertTriangle,
        wrapperClass:
          "bg-orange-50 text-orange-600 border border-orange-200/70",
      };
    case "inventory_out":
      return {
        Icon: PackageX,
        wrapperClass: "bg-red-50 text-red-600 border border-red-200/70",
      };
    case "promotion_expiring":
      return {
        Icon: Tag,
        wrapperClass:
          "bg-emerald-50 text-emerald-700 border border-emerald-200/70",
      };
  }
}

const AdminNotificationBell = ({
  pendingOrdersCount = 0,
}: AdminNotificationBellProps) => {
  const navigate = useNavigate();
  const containerRef = useRef<HTMLDivElement>(null);

  const [isOpen, setIsOpen] = useState(false);
  const [showAllModal, setShowAllModal] = useState(false);
  const [activeTab, setActiveTab] =
    useState<AdminNotificationFilterTab>("all");
  const [notifications, setNotifications] = useState<AdminNotificationItem[]>(
    () => loadStoredAdminNotifications()
  );

  // Sync notifications state if updated from another component or tab
  useEffect(() => {
    const sync = () => {
      setNotifications(loadStoredAdminNotifications());
    };
    window.addEventListener("hq-admin-notifications-updated", sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener("hq-admin-notifications-updated", sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  // Close dropdown on click outside or Escape key
  useEffect(() => {
    if (!isOpen) return;

    const handleMouseDown = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setIsOpen(false);
      }
    };

    document.addEventListener("mousedown", handleMouseDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleMouseDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [isOpen]);

  const unreadCount = useMemo(
    () => getUnreadAdminNotificationCount(notifications),
    [notifications]
  );

  const visibleNotifications = useMemo(
    () => filterAdminNotifications(notifications, activeTab),
    [notifications, activeTab]
  );

  const hasUnreadOrPending = unreadCount > 0 || pendingOrdersCount > 0;

  const handleMarkAllRead = () => {
    if (unreadCount === 0) return;
    const next = markAllAdminNotificationsRead(notifications);
    setNotifications(next);
    persistAdminNotificationsState(next);
  };

  const handleItemClick = (item: AdminNotificationItem) => {
    if (!item.isRead) {
      const next = markAdminNotificationRead(notifications, item.id);
      setNotifications(next);
      persistAdminNotificationsState(next);
    }
    setIsOpen(false);
    setShowAllModal(false);
    navigate(item.route);
  };

  return (
    <>
      <div ref={containerRef} className="relative">
        {/* Bell Button */}
        <button
          type="button"
          onClick={() => setIsOpen((prev) => !prev)}
          aria-label="Thông báo quản trị"
          aria-expanded={isOpen}
          title="Thông báo quản trị"
          className={`relative flex h-9 w-9 cursor-pointer items-center justify-center rounded-full border transition ${
            isOpen
              ? "border-[#141416] bg-[#FAF9F5] text-[#141416]"
              : "border-[#E6E4DE] bg-[#FFFFFF] text-[#141416] hover:border-[#141416]"
          }`}
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 ? (
            <span className="absolute -right-1 -top-1 inline-flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-[#F59E0B] px-1 text-[10px] font-extrabold text-white ring-2 ring-[#FAF9F6]">
              {unreadCount > 9 ? "9+" : unreadCount}
            </span>
          ) : (
            hasUnreadOrPending && (
              <span className="absolute right-1.5 top-1.5 h-2 w-2 rounded-full bg-[#F59E0B]" />
            )
          )}
        </button>

        {/* Dropdown Panel */}
        {isOpen && (
          <div
            role="region"
            aria-label="Danh sách thông báo quản trị"
            className="absolute right-0 top-full z-50 mt-2.5 w-[380px] max-w-[calc(100vw-24px)] overflow-hidden rounded-xl border border-[#E6E4DE] bg-[#FFFFFF] shadow-lg"
          >
            {/* Header */}
            <div className="flex items-center justify-between border-b border-[#E6E4DE] px-4 py-3.5">
              <h3 className="text-sm font-extrabold tracking-tight text-[#141416]">
                Thông báo
              </h3>
              <button
                type="button"
                disabled={unreadCount === 0}
                onClick={handleMarkAllRead}
                className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-semibold text-neutral-500 transition hover:text-[#141416] disabled:cursor-not-allowed disabled:opacity-40"
              >
                <CheckCheck className="h-3.5 w-3.5" />
                Đánh dấu tất cả đã đọc
              </button>
            </div>

            {/* Filter Tabs */}
            <div className="flex items-center gap-4 border-b border-[#E6E4DE] bg-[#FAF9F5]/60 px-4 pt-2">
              <button
                type="button"
                onClick={() => setActiveTab("all")}
                className={`cursor-pointer border-b-2 pb-2 text-xs transition ${
                  activeTab === "all"
                    ? "border-[#141416] font-bold text-[#141416]"
                    : "border-transparent font-medium text-neutral-500 hover:text-[#141416]"
                }`}
              >
                Tất cả ({notifications.length})
              </button>
              <button
                type="button"
                onClick={() => setActiveTab("unread")}
                className={`cursor-pointer border-b-2 pb-2 text-xs transition ${
                  activeTab === "unread"
                    ? "border-[#141416] font-bold text-[#141416]"
                    : "border-transparent font-medium text-neutral-500 hover:text-[#141416]"
                }`}
              >
                Chưa đọc ({unreadCount})
              </button>
            </div>

            {/* Notification Items Scroll Area */}
            <div className="max-h-[340px] divide-y divide-[#E6E4DE] overflow-y-auto">
              {visibleNotifications.length === 0 ? (
                <div className="px-6 py-10 text-center text-xs text-neutral-500">
                  Bạn đã đọc tất cả thông báo.
                </div>
              ) : (
                visibleNotifications.map((item) => {
                  const { Icon, wrapperClass } = getNotificationIconMeta(
                    item.kind
                  );

                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleItemClick(item)}
                      className={`flex w-full cursor-pointer items-start gap-3 px-4 py-3 text-left transition ${
                        !item.isRead
                          ? "bg-[#FAF9F5] hover:bg-[#F3F1EA]"
                          : "bg-[#FFFFFF] hover:bg-[#FAF9F6]"
                      }`}
                    >
                      <span
                        className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${wrapperClass}`}
                      >
                        <Icon className="h-4 w-4" />
                      </span>

                      <div className="min-w-0 flex-1">
                        <p className="text-[12.5px] leading-snug text-[#141416]">
                          <span>{item.prefixText}</span>
                          <strong className="font-bold text-[#141416]">
                            {item.highlightCode}
                          </strong>
                          <span>{item.suffixText}</span>
                        </p>
                        <span className="mt-1 block text-[11px] text-neutral-500">
                          {item.relativeTime}
                        </span>
                      </div>

                      {!item.isRead && (
                        <span
                          aria-label="Chưa đọc"
                          className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#F59E0B]"
                        />
                      )}
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer */}
            <div className="border-t border-[#E6E4DE] bg-[#FFFFFF] px-4 py-2.5 text-center">
              <button
                type="button"
                onClick={() => {
                  setIsOpen(false);
                  setShowAllModal(true);
                }}
                className="w-full cursor-pointer py-0.5 text-xs font-bold text-[#141416] transition hover:underline"
              >
                Xem tất cả thông báo
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Full Notifications Modal ("Xem tất cả thông báo") */}
      {showAllModal && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 p-4 backdrop-blur-xs"
          onClick={() => setShowAllModal(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[85vh] w-full max-w-[540px] flex-col overflow-hidden rounded-2xl border border-[#E6E4DE] bg-[#FFFFFF] shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-[#E6E4DE] px-6 py-4">
              <div>
                <h3 className="text-[15px] font-extrabold text-[#141416]">
                  Tất cả thông báo quản trị
                </h3>
                <p className="mt-0.5 text-xs text-neutral-500">
                  Còn {unreadCount} thông báo chưa đọc
                </p>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  disabled={unreadCount === 0}
                  onClick={handleMarkAllRead}
                  className="cursor-pointer text-xs font-semibold text-neutral-500 hover:text-[#141416] disabled:cursor-not-allowed disabled:opacity-40"
                >
                  Đánh dấu tất cả đã đọc
                </button>
                <button
                  type="button"
                  onClick={() => setShowAllModal(false)}
                  aria-label="Đóng"
                  className="cursor-pointer rounded-full p-1 text-neutral-400 hover:bg-neutral-100 hover:text-[#141416]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 divide-y divide-[#E6E4DE] overflow-y-auto">
              {notifications.map((item) => {
                const { Icon, wrapperClass } = getNotificationIconMeta(
                  item.kind
                );

                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => handleItemClick(item)}
                    className={`flex w-full cursor-pointer items-start gap-3.5 px-6 py-3.5 text-left transition ${
                      !item.isRead
                        ? "bg-[#FAF9F5] hover:bg-[#F3F1EA]"
                        : "bg-[#FFFFFF] hover:bg-[#FAF9F6]"
                    }`}
                  >
                    <span
                      className={`mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${wrapperClass}`}
                    >
                      <Icon className="h-4 w-4" />
                    </span>

                    <div className="min-w-0 flex-1">
                      <p className="text-[13px] leading-snug text-[#141416]">
                        <span>{item.prefixText}</span>
                        <strong className="font-bold text-[#141416]">
                          {item.highlightCode}
                        </strong>
                        <span>{item.suffixText}</span>
                      </p>
                      <span className="mt-1 block text-[11px] text-neutral-500">
                        {item.relativeTime}
                      </span>
                    </div>

                    {!item.isRead && (
                      <span className="mt-2 h-2 w-2 shrink-0 rounded-full bg-[#F59E0B]" />
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </>
  );
};

export default AdminNotificationBell;
