export interface RazorpayQrOrderState {
  status: string;
  paymentMethod: string;
  paymentStatus: string;
}

/** Razorpay QR is only available for an unpaid, non-cancelled UPI order. */
export function canIssueRazorpayQr(order: RazorpayQrOrderState): boolean {
  return order.status !== "CANCELLED" &&
    order.paymentStatus !== "PAID" &&
    order.paymentMethod !== "UPI_INTENT";
}

/** Collected revenue must come from a completed order with verified payment. */
export function isCollectedRevenueOrder(order: {
  status: string;
  paymentStatus: string;
}): boolean {
  return order.status === "COMPLETED" && order.paymentStatus === "PAID";
}
