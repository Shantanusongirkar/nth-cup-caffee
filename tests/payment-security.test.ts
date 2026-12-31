import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { canIssueRazorpayQr, isCollectedRevenueOrder } from "../lib/payment-security";
import { canStaffVerifyUpiIntent, fingerprintUpiIntentRequest } from "../lib/payments/upi-intent";
import { verifyPaymentSignature } from "../lib/payments/razorpay";
import { isPayuConfigured } from "../lib/payments/payu";

test("Razorpay QR rejects cancelled orders and does not mutate UPI intent orders", () => {
  assert.equal(canIssueRazorpayQr({ status: "CANCELLED", paymentMethod: "UPI", paymentStatus: "UNPAID" }), false);
  assert.equal(canIssueRazorpayQr({ status: "PENDING", paymentMethod: "UPI_INTENT", paymentStatus: "UNPAID" }), false);
  assert.equal(canIssueRazorpayQr({ status: "PENDING", paymentMethod: "UPI", paymentStatus: "UNPAID" }), true);
  assert.equal(canIssueRazorpayQr({ status: "PENDING", paymentMethod: "UPI", paymentStatus: "PAID" }), false);
});

test("only completed orders with paid status are collected revenue", () => {
  assert.equal(isCollectedRevenueOrder({ status: "COMPLETED", paymentStatus: "PAID" }), true);
  assert.equal(isCollectedRevenueOrder({ status: "COMPLETED", paymentStatus: "UNPAID" }), false);
  assert.equal(isCollectedRevenueOrder({ status: "PENDING", paymentStatus: "PAID" }), false);
  assert.equal(isCollectedRevenueOrder({ status: "CANCELLED", paymentStatus: "PAID" }), false);
});

test("UPI intent verification rejects unauthenticated or cross-café staff", () => {
  const order = {
    role: "STAFF",
    sessionCafeId: "cafe-a",
    orderCafeId: "cafe-a",
    paymentMethod: "UPI_INTENT",
    paymentStatus: "UNPAID",
    orderStatus: "PENDING",
  };
  assert.equal(canStaffVerifyUpiIntent(order), true);
  assert.equal(canStaffVerifyUpiIntent({ ...order, role: "CUSTOMER" }), false);
  assert.equal(canStaffVerifyUpiIntent({ ...order, sessionCafeId: "cafe-b" }), false);
  assert.equal(canStaffVerifyUpiIntent({ ...order, orderStatus: "CANCELLED" }), false);
});

test("a retry with the same UPI intent request fingerprint is recognized while a changed order is distinct", () => {
  const request = { cafeSlug: "cafe-a", idempotencyKey: "checkout-123", items: [{ productSku: "coffee-1", quantity: 2 }] };
  assert.equal(fingerprintUpiIntentRequest(request), fingerprintUpiIntentRequest({ ...request }));
  assert.notEqual(
    fingerprintUpiIntentRequest(request),
    fingerprintUpiIntentRequest({ ...request, items: [{ productSku: "coffee-1", quantity: 3 }] })
  );
});

test("existing Razorpay checkout signature verification remains intact", () => {
  const previous = process.env.RAZORPAY_KEY_SECRET;
  process.env.RAZORPAY_KEY_SECRET = "test-secret";
  try {
    const signature = createHmac("sha256", "test-secret").update("order-1|payment-1").digest("hex");
    assert.equal(verifyPaymentSignature({ razorpayOrderId: "order-1", razorpayPaymentId: "payment-1", signature }), true);
    assert.equal(verifyPaymentSignature({ razorpayOrderId: "order-1", razorpayPaymentId: "payment-2", signature }), false);
  } finally {
    if (previous === undefined) delete process.env.RAZORPAY_KEY_SECRET;
    else process.env.RAZORPAY_KEY_SECRET = previous;
  }
});

test("PayU production configuration requires explicit HTTPS callback and gateway URLs", () => {
  const keys = ["NODE_ENV", "PAYU_KEY", "PAYU_SALT", "PAYU_BASE_URL", "APP_URL", "NEXTAUTH_URL"] as const;
  const previous = Object.fromEntries(keys.map((key) => [key, process.env[key]]));
  try {
    Reflect.set(process.env, "NODE_ENV", "production");
    process.env.PAYU_KEY = "key";
    process.env.PAYU_SALT = "salt";
    delete process.env.PAYU_BASE_URL;
    delete process.env.APP_URL;
    delete process.env.NEXTAUTH_URL;
    assert.equal(isPayuConfigured(), false);
    process.env.PAYU_BASE_URL = "https://secure.payu.in";
    process.env.APP_URL = "https://orders.example.com";
    assert.equal(isPayuConfigured(), true);
    process.env.APP_URL = "http://localhost:3000";
    assert.equal(isPayuConfigured(), false);
  } finally {
    for (const key of keys) {
      const value = previous[key];
      if (value === undefined) delete process.env[key];
      else Reflect.set(process.env, key, value);
    }
  }
});
