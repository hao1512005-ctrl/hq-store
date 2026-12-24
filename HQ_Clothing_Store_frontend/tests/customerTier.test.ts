import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  computeCustomerTier,
  getCustomerTierMeta,
  summarizeCustomerOrders,
} from "../src/utils/customerTier.ts";

describe("customer tier classification", () => {
  it("excludes cancelled orders when summarizing valid orders and spent amount", () => {
    const summary = summarizeCustomerOrders([
      { status: "Success", totalAmount: 650_000 },
      { status: "Cancel", totalAmount: 2_000_000 },
      { status: "Pending", totalAmount: 350_000 },
    ]);

    assert.equal(summary.validOrdersCount, 2);
    assert.equal(summary.totalSpent, 1_000_000);
    assert.equal(
      computeCustomerTier(summary.validOrdersCount, summary.totalSpent),
      "Bạc"
    );
  });

  it("classifies Thành viên, Bạc, and Vàng using Admin thresholds", () => {
    assert.equal(computeCustomerTier(0, 0), "Thành viên");
    assert.equal(getCustomerTierMeta("Thành viên").displayLabel, "Hạng Thành viên");

    assert.equal(computeCustomerTier(1, 200_000), "Bạc");
    assert.equal(computeCustomerTier(0, 500_000), "Bạc");
    assert.equal(getCustomerTierMeta("Bạc").displayLabel, "Hạng Bạc");

    assert.equal(computeCustomerTier(3, 600_000), "Vàng");
    assert.equal(computeCustomerTier(1, 1_500_000), "Vàng");
    assert.equal(getCustomerTierMeta("Vàng").displayLabel, "Hạng Vàng");
  });
});
