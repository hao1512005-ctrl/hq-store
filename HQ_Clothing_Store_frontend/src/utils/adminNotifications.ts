export type AdminNotificationCategory =
  | "orders"
  | "appointments"
  | "inventory"
  | "promotions";

export type AdminNotificationKind =
  | "order_new"
  | "order_vietqr_pending"
  | "order_cancelled"
  | "appointment_new"
  | "appointment_upcoming"
  | "appointment_changed"
  | "inventory_low"
  | "inventory_out"
  | "promotion_expiring";

export interface AdminNotificationItem {
  id: string;
  category: AdminNotificationCategory;
  kind: AdminNotificationKind;
  prefixText: string;
  highlightCode: string;
  suffixText: string;
  relativeTime: string;
  route: string;
  isRead: boolean;
}

export type AdminNotificationFilterTab = "all" | "unread";

export const ADMIN_NOTIFICATIONS_STORAGE_KEY =
  "hq_admin_notifications_state_v1";

export const INITIAL_ADMIN_NOTIFICATIONS: AdminNotificationItem[] = [
  {
    id: "notif-order-new-1",
    category: "orders",
    kind: "order_new",
    prefixText: "Đơn hàng mới ",
    highlightCode: "#HQ26122301",
    suffixText: " (650.000đ) vừa được tạo qua COD.",
    relativeTime: "5 phút trước",
    route: "/admin/orders",
    isRead: false,
  },
  {
    id: "notif-appt-new-1",
    category: "appointments",
    kind: "appointment_new",
    prefixText: "Lịch hẹn mới ",
    highlightCode: "#TV26122301",
    suffixText: " tại H&Q Cầu Giấy đang chờ xác nhận.",
    relativeTime: "8 phút trước",
    route: "/admin/appointments",
    isRead: false,
  },
  {
    id: "notif-order-vietqr-1",
    category: "orders",
    kind: "order_vietqr_pending",
    prefixText: "Đơn VietQR ",
    highlightCode: "#HQ26122214",
    suffixText: " chưa ghi nhận thanh toán sau 15 phút.",
    relativeTime: "15 phút trước",
    route: "/admin/orders",
    isRead: false,
  },
  {
    id: "notif-appt-upcoming-1",
    category: "appointments",
    kind: "appointment_upcoming",
    prefixText: "Nhắc lịch hẹn ",
    highlightCode: "#TV26122302",
    suffixText: " (Trần Thu Hà) sắp diễn ra trong 30 phút.",
    relativeTime: "22 phút trước",
    route: "/admin/appointments",
    isRead: false,
  },
  {
    id: "notif-inv-low-1",
    category: "inventory",
    kind: "inventory_low",
    prefixText: "Cảnh báo SKU ",
    highlightCode: "HQ-SM-BL-M",
    suffixText: " sắp hết hàng (còn 8 sản phẩm có thể bán).",
    relativeTime: "35 phút trước",
    route: "/admin/inventory",
    isRead: false,
  },
  {
    id: "notif-order-cancel-1",
    category: "orders",
    kind: "order_cancelled",
    prefixText: "Khách đã hủy đơn ",
    highlightCode: "#HQ26122209",
    suffixText: " — cần kiểm tra lại trạng thái hoàn kho.",
    relativeTime: "1 giờ trước",
    route: "/admin/orders",
    isRead: true,
  },
  {
    id: "notif-appt-changed-1",
    category: "appointments",
    kind: "appointment_changed",
    prefixText: "Khách đổi khung giờ lịch hẹn ",
    highlightCode: "#TV26122208",
    suffixText: " tại H&Q Đống Đa.",
    relativeTime: "1 giờ trước",
    route: "/admin/appointments",
    isRead: true,
  },
  {
    id: "notif-inv-out-1",
    category: "inventory",
    kind: "inventory_out",
    prefixText: "Sản phẩm SKU ",
    highlightCode: "HQ-TR-K-S",
    suffixText: " (Áo Khoác Trench Classic) đã hết hàng.",
    relativeTime: "2 giờ trước",
    route: "/admin/inventory",
    isRead: true,
  },
  {
    id: "notif-promo-expiring-1",
    category: "promotions",
    kind: "promotion_expiring",
    prefixText: "Mã giảm giá ",
    highlightCode: "SALE20",
    suffixText: " sắp hết hạn sử dụng trong 2 ngày tới.",
    relativeTime: "3 giờ trước",
    route: "/admin/promotions",
    isRead: true,
  },
];

export function markAdminNotificationRead(
  items: AdminNotificationItem[],
  id: string
): AdminNotificationItem[] {
  return items.map((item) =>
    item.id === id ? { ...item, isRead: true } : item
  );
}

export function markAllAdminNotificationsRead(
  items: AdminNotificationItem[]
): AdminNotificationItem[] {
  return items.map((item) => ({ ...item, isRead: true }));
}

export function getUnreadAdminNotificationCount(
  items: AdminNotificationItem[]
): number {
  return items.filter((item) => !item.isRead).length;
}

export function filterAdminNotifications(
  items: AdminNotificationItem[],
  tab: AdminNotificationFilterTab
): AdminNotificationItem[] {
  if (tab === "unread") {
    return items.filter((item) => !item.isRead);
  }
  return items;
}

export function loadStoredAdminNotifications(): AdminNotificationItem[] {
  if (typeof sessionStorage === "undefined") {
    return INITIAL_ADMIN_NOTIFICATIONS;
  }
  const raw = sessionStorage.getItem(ADMIN_NOTIFICATIONS_STORAGE_KEY);
  if (!raw) return INITIAL_ADMIN_NOTIFICATIONS;
  try {
    const readMap = JSON.parse(raw) as Record<string, boolean>;
    if (!readMap || typeof readMap !== "object") {
      return INITIAL_ADMIN_NOTIFICATIONS;
    }
    return INITIAL_ADMIN_NOTIFICATIONS.map((item) => ({
      ...item,
      isRead:
        typeof readMap[item.id] === "boolean" ? readMap[item.id] : item.isRead,
    }));
  } catch {
    return INITIAL_ADMIN_NOTIFICATIONS;
  }
}

export function persistAdminNotificationsState(
  items: AdminNotificationItem[]
): void {
  if (typeof sessionStorage === "undefined") return;
  try {
    const readMap: Record<string, boolean> = {};
    for (const item of items) {
      readMap[item.id] = item.isRead;
    }
    sessionStorage.setItem(
      ADMIN_NOTIFICATIONS_STORAGE_KEY,
      JSON.stringify(readMap)
    );
    if (typeof window !== "undefined") {
      window.dispatchEvent(new Event("hq-admin-notifications-updated"));
    }
  } catch {
    // Ignore storage quota errors
  }
}
