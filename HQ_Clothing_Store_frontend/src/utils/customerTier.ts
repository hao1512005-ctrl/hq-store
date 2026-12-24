export type CustomerTier = "Vàng" | "Bạc" | "Thành viên";

export interface CustomerOrderLike {
  totalAmount?: number | string | null;
  status?: string | null;
}

export interface CustomerOrderSummary {
  validOrdersCount: number;
  totalSpent: number;
}

export interface CustomerTierMeta {
  tier: CustomerTier;
  displayLabel: string;
  adminBadgeClass: string;
  profilePillClass: string;
  nextTierHint: string;
}

export const SILVER_TIER_SPENT_THRESHOLD = 500_000;
export const SILVER_TIER_ORDERS_THRESHOLD = 1;
export const GOLD_TIER_SPENT_THRESHOLD = 1_500_000;
export const GOLD_TIER_ORDERS_THRESHOLD = 3;

/**
 * Summarizes valid (non-cancelled) orders and total spent for tier classification.
 */
export function summarizeCustomerOrders(
  orders: CustomerOrderLike[]
): CustomerOrderSummary {
  let validOrdersCount = 0;
  let totalSpent = 0;

  for (const order of orders) {
    if ((order.status || "").trim().toLowerCase() === "cancel") {
      continue;
    }
    validOrdersCount += 1;
    const amount = Number(order.totalAmount ?? 0);
    if (Number.isFinite(amount) && amount > 0) {
      totalSpent += amount;
    }
  }

  return { validOrdersCount, totalSpent };
}

/**
 * Computes customer membership tier using the same thresholds as Admin CustomerManager.
 */
export function computeCustomerTier(
  ordersCount: number,
  totalSpent: number
): CustomerTier {
  if (
    totalSpent >= GOLD_TIER_SPENT_THRESHOLD ||
    ordersCount >= GOLD_TIER_ORDERS_THRESHOLD
  ) {
    return "Vàng";
  }
  if (
    totalSpent >= SILVER_TIER_SPENT_THRESHOLD ||
    ordersCount >= SILVER_TIER_ORDERS_THRESHOLD
  ) {
    return "Bạc";
  }
  return "Thành viên";
}

/**
 * Returns display label, badge classes, and next-tier progression hint for a tier.
 */
export function getCustomerTierMeta(tier: CustomerTier): CustomerTierMeta {
  if (tier === "Vàng") {
    return {
      tier,
      displayLabel: "Hạng Vàng",
      adminBadgeClass: "border border-amber-200/80 bg-amber-50 text-amber-700",
      profilePillClass:
        "border border-amber-300 bg-amber-50 text-amber-800",
      nextTierHint: "Bạn đang đạt hạng thành viên cao nhất tại H&Q Store.",
    };
  }
  if (tier === "Bạc") {
    return {
      tier,
      displayLabel: "Hạng Bạc",
      adminBadgeClass: "border border-slate-200 bg-slate-100 text-slate-700",
      profilePillClass:
        "border border-slate-300 bg-slate-100 text-slate-800",
      nextTierHint: "Đạt 1.500.000đ hoặc 3 đơn hợp lệ để lên Hạng Vàng.",
    };
  }
  return {
    tier,
    displayLabel: "Hạng Thành viên",
    adminBadgeClass: "border border-[#EAE8E3] bg-[#FAF9F6] text-neutral-600",
    profilePillClass:
      "border border-neutral-200 bg-[#FAF9F6] text-neutral-700",
    nextTierHint: "Đạt 500.000đ hoặc 1 đơn hợp lệ để lên Hạng Bạc.",
  };
}
