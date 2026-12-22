export const FREE_SHIPPING_THRESHOLD = 500_000;
export const FLAT_SHIPPING_FEE = 30_000;

export function calculateShippingFee(subtotal: number): number {
  if (!Number.isFinite(subtotal) || subtotal <= 0) {
    return 0;
  }
  return subtotal >= FREE_SHIPPING_THRESHOLD ? 0 : FLAT_SHIPPING_FEE;
}

export function calculateOrderTotal(
  subtotal: number,
  discountAmount: number = 0
): {
  shippingFee: number;
  discountedSubtotal: number;
  totalAmount: number;
} {
  const safeSubtotal = Math.max(0, Number.isFinite(subtotal) ? subtotal : 0);
  const safeDiscount = Math.max(0, Number.isFinite(discountAmount) ? discountAmount : 0);
  const discountedSubtotal = Math.max(0, safeSubtotal - safeDiscount);
  const shippingFee = calculateShippingFee(safeSubtotal);
  return {
    shippingFee,
    discountedSubtotal,
    totalAmount: discountedSubtotal + shippingFee,
  };
}
