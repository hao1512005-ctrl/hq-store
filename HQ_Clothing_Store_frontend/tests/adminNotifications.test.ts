import test from "node:test";
import assert from "node:assert/strict";
import {
  INITIAL_ADMIN_NOTIFICATIONS,
  filterAdminNotifications,
  getUnreadAdminNotificationCount,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from "../src/utils/adminNotifications.ts";

test("Admin notifications include all 4 required categories and exact target routes", () => {
  const categories = new Set(INITIAL_ADMIN_NOTIFICATIONS.map((n) => n.category));
  assert.deepEqual(
    Array.from(categories).sort(),
    ["appointments", "inventory", "orders", "promotions"]
  );

  const routes = new Set(INITIAL_ADMIN_NOTIFICATIONS.map((n) => n.route));
  assert.ok(routes.has("/admin/orders"));
  assert.ok(routes.has("/admin/appointments"));
  assert.ok(routes.has("/admin/inventory"));
  assert.ok(routes.has("/admin/promotions"));
});

test("markAdminNotificationRead marks a single notification read and reduces unread count", () => {
  const initialUnread = getUnreadAdminNotificationCount(
    INITIAL_ADMIN_NOTIFICATIONS
  );
  assert.ok(initialUnread > 0);

  const firstUnread = INITIAL_ADMIN_NOTIFICATIONS.find((n) => !n.isRead);
  assert.ok(firstUnread);

  const updated = markAdminNotificationRead(
    INITIAL_ADMIN_NOTIFICATIONS,
    firstUnread.id
  );
  assert.equal(getUnreadAdminNotificationCount(updated), initialUnread - 1);
  assert.equal(
    updated.find((n) => n.id === firstUnread.id)?.isRead,
    true
  );
});

test("markAllAdminNotificationsRead clears unread count and filters unread list cleanly", () => {
  const unreadOnlyBefore = filterAdminNotifications(
    INITIAL_ADMIN_NOTIFICATIONS,
    "unread"
  );
  assert.equal(
    unreadOnlyBefore.length,
    getUnreadAdminNotificationCount(INITIAL_ADMIN_NOTIFICATIONS)
  );

  const cleared = markAllAdminNotificationsRead(INITIAL_ADMIN_NOTIFICATIONS);
  assert.equal(getUnreadAdminNotificationCount(cleared), 0);
  assert.equal(filterAdminNotifications(cleared, "unread").length, 0);
  assert.equal(
    filterAdminNotifications(cleared, "all").length,
    INITIAL_ADMIN_NOTIFICATIONS.length
  );
});
