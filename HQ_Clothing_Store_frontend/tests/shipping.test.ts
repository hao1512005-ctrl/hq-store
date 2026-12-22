import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  calculateOrderTotal,
  calculateShippingFee,
  FLAT_SHIPPING_FEE,
  FREE_SHIPPING_THRESHOLD,
} from "../src/utils/shipping.ts";

describe("shipping policy calculation", () => {
  it("charges 30.000đ flat fee when product subtotal is below 500.000đ", () => {
    assert.equal(calculateShippingFee(250_000), FLAT_SHIPPING_FEE);
    assert.equal(calculateShippingFee(499_999), FLAT_SHIPPING_FEE);

    const summary = calculateOrderTotal(300_000, 50_000);
    assert.equal(summary.shippingFee, 30_000);
    assert.equal(summary.discountedSubtotal, 250_000);
    assert.equal(summary.totalAmount, 280_000);
  });

  it("grants free shipping when product subtotal is 500.000đ or above", () => {
    assert.equal(calculateShippingFee(FREE_SHIPPING_THRESHOLD), 0);
    assert.equal(calculateShippingFee(650_000), 0);

    const boundarySummary = calculateOrderTotal(500_000, 100_000);
    assert.equal(boundarySummary.shippingFee, 0);
    assert.equal(boundarySummary.totalAmount, 400_000);
  });

  it("returns 0đ shipping when subtotal is 0", () => {
    assert.equal(calculateShippingFee(0), 0);
    assert.equal(calculateShippingFee(-10_000), 0);
  });
});
