import test from "node:test";
import assert from "node:assert/strict";
import { calculateOrderTotals } from "../lib/money";
import { validateCreateOrderInput, validateUpdateOrderStatusInput } from "../lib/order-validation";
import { istDateKey, istHour, istPeriodBounds } from "../lib/dates";
import { serializeTopProducts } from "../lib/analytics";
import { normalizePhone } from "../lib/phone";
import {
  buildUpiIntentUrl,
  canStaffVerifyUpiIntent,
  createUpiIntentTransactionReference,
  formatPaiseForUpi,
  UPI_INTENT_INITIAL_ORDER_STATE,
  fingerprintUpiIntentRequest,
} from "../lib/payments/upi-intent";
import { computePayuRequestHash, generatePayuTxnId, paiseToPayuAmount } from "../lib/payments/payu";
import { buildCafeOrderPath, buildCafeOrderUrl, getCafeSlugFromSearch } from "../lib/cafe-order-url";

test("café table QR URLs use the configured public origin and the café slug", () => {
  assert.equal(
    buildCafeOrderUrl("https://orders.example.com", "cafe with space", 7),
    "https://orders.example.com/?cafeSlug=cafe+with+space&table=7"
  );
  assert.equal(buildCafeOrderPath("cafe-a", 3), "/?cafeSlug=cafe-a&table=3");
  assert.notEqual(
    buildCafeOrderUrl("https://orders.example.com", "cafe-a", 3),
    buildCafeOrderUrl("https://orders.example.com", "cafe-b", 3)
  );
});

test("menu URL parsing accepts the existing café query conventions and rejects a bare root", () => {
  assert.equal(getCafeSlugFromSearch("?cafeSlug=cafe-a&table=1"), "cafe-a");
  assert.equal(getCafeSlugFromSearch("?cafe=cafe-b"), "cafe-b");
  assert.equal(getCafeSlugFromSearch(""), "");
});

test("café table QR URLs are withheld if required public context is missing or invalid", () => {
  assert.equal(buildCafeOrderUrl(undefined, "cafe-a", 1), null);
  assert.equal(buildCafeOrderUrl("not a URL", "cafe-a", 1), null);
  assert.equal(buildCafeOrderUrl("https://public.example.com/path", "cafe-a", 1), null);
  assert.equal(buildCafeOrderUrl("https://public.example.com", null, 1), null);
  assert.equal(buildCafeOrderUrl("https://public.example.com", "cafe-a", 0), null);
});

test("calculates tax and total in integer paise with café rate", () => {
  assert.deepEqual(calculateOrderTotals(101, 5), { subtotalInPaise: 101, taxInPaise: 5, totalInPaise: 106 });
  assert.deepEqual(calculateOrderTotals(101, 18), { subtotalInPaise: 101, taxInPaise: 18, totalInPaise: 119 });
});

test("rejects non-integer money and invalid tax rates", () => {
  assert.throws(() => calculateOrderTotals(1.5, 5), RangeError);
  assert.throws(() => calculateOrderTotals(100, 101), RangeError);
});

test("top product revenue uses each historical line price times quantity", () => {
  const products = serializeTopProducts([
    { productId: "a", productName: "Coffee", unitsSold: BigInt(5), revenueInPaise: BigInt(650) },
    { productId: "b", productName: "Tea", unitsSold: BigInt(1), revenueInPaise: BigInt(800) },
  ]);
  assert.deepEqual(products[0], { productId: "a", productName: "Coffee", unitsSold: 5, revenueInPaise: 650 });
  assert.equal(products[1].revenueInPaise, 800);
});

test("dine-in requires a table and parcel remains explicit", () => {
  const base = { cafeSlug: "cafe-a", customer: { name: "A" }, items: [{ productSku: "coffee-001", quantity: 1 }], paymentMethod: "CASH" };
  assert.equal(validateCreateOrderInput({ ...base, paymentMethod: "BANK_TRANSFER" }).success, false);
  assert.equal(validateCreateOrderInput({ ...base, orderType: "DINE_IN" }).success, false);
  const parcel = validateCreateOrderInput({ ...base, customer: { name: "A", phone: "7620413678" }, orderType: "PARCEL" });
  assert.equal(parcel.success, true);
  if (parcel.success) assert.equal(parcel.data.orderType, "PARCEL");
  const dineIn = validateCreateOrderInput({ ...base, orderType: "DINE_IN", tableNumber: "7" });
  assert.equal(dineIn.success, true);
  if (dineIn.success) assert.equal(dineIn.data.tableNumber, "7");
});

test("UPI intent orders require a retry-safe idempotency key", () => {
  const base = {
    cafeSlug: "cafe-a",
    customer: { name: "A" },
    items: [{ productSku: "coffee-001", quantity: 1 }],
    orderType: "DINE_IN",
    tableNumber: "2",
    paymentMethod: "UPI_INTENT",
  };
  assert.equal(validateCreateOrderInput(base).success, false);
  const result = validateCreateOrderInput({ ...base, idempotencyKey: "request-uuid" });
  assert.equal(result.success, true);
  if (result.success) {
    assert.equal(result.data.paymentMethod, "UPI_INTENT");
    assert.equal(result.data.idempotencyKey, "request-uuid");
    assert.equal(Object.hasOwn(result.data, "amountInPaise"), false);
    assert.equal(fingerprintUpiIntentRequest(result.data), fingerprintUpiIntentRequest(result.data));
    assert.notEqual(fingerprintUpiIntentRequest(result.data), fingerprintUpiIntentRequest({ ...result.data, items: [] }));
  }
});

test("date and hour reporting use India wall time", () => {
  const timestamp = new Date("2026-12-27T20:00:00.000Z");
  assert.equal(istDateKey(timestamp), "2026-12-28");
  assert.equal(istHour(timestamp), 1);
  const { start, end } = istPeriodBounds(1, timestamp);
  assert.equal(start.toISOString(), "2026-12-27T18:30:00.000Z");
  assert.equal(end.toISOString(), "2026-12-28T18:29:59.999Z");
});

test("normalizes and validates café WhatsApp numbers", () => {
  assert.equal(normalizePhone("7620413678"), "+917620413678");
  assert.equal(normalizePhone("+91 76204 13678"), "+917620413678");
  assert.equal(normalizePhone("07620413678"), "+917620413678");
  assert.equal(normalizePhone("123"), null);
});

test("builds a dynamic UPI intent with the configured merchant and exact INR amount", () => {
  const transactionReference = createUpiIntentTransactionReference("123e4567-e89b-12d3-a456-426614174000");
  const url = new URL(buildUpiIntentUrl({
    config: { vpa: "shantanusongirkar-1@okaxis", payeeName: "Shantanu Songirkar & Co" },
    amountInPaise: 12345,
    orderReference: "NC-A1B2C3D4 & Table 4",
    transactionReference,
  }));
  assert.equal(url.protocol, "upi:");
  assert.equal(url.hostname, "pay");
  assert.equal(url.searchParams.get("pa"), "shantanusongirkar-1@okaxis");
  assert.equal(url.searchParams.get("pn"), "Shantanu Songirkar & Co");
  assert.equal(url.searchParams.get("am"), "123.45");
  assert.equal(url.searchParams.get("cu"), "INR");
  assert.equal(url.searchParams.get("tn"), "NC-A1B2C3D4 & Table 4");
  assert.equal(url.searchParams.get("tr"), transactionReference);
  assert.equal(formatPaiseForUpi(1), "0.01");
  assert.equal(formatPaiseForUpi(100), "1.00");
});

test("UPI intent transaction references are unique per order and invalid amounts are rejected", () => {
  const first = createUpiIntentTransactionReference("order-a");
  const second = createUpiIntentTransactionReference("order-b");
  assert.notEqual(first, second);
  assert.throws(() => formatPaiseForUpi(0), RangeError);
  assert.throws(() => formatPaiseForUpi(10.5), RangeError);
  assert.deepEqual(UPI_INTENT_INITIAL_ORDER_STATE, { status: "PENDING", paymentStatus: "UNPAID" });
});

test("UPI intent verification requires authenticated staff in the order café", () => {
  const base = { role: "STAFF", sessionCafeId: "cafe-a", orderCafeId: "cafe-a", paymentMethod: "UPI_INTENT", paymentStatus: "UNPAID", orderStatus: "PENDING" };
  assert.equal(canStaffVerifyUpiIntent(base), true);
  assert.equal(canStaffVerifyUpiIntent({ ...base, role: "CUSTOMER" }), false);
  assert.equal(canStaffVerifyUpiIntent({ ...base, sessionCafeId: "cafe-b" }), false);
  assert.equal(canStaffVerifyUpiIntent({ ...base, paymentStatus: "PAID" }), false);
  assert.equal(canStaffVerifyUpiIntent({ ...base, orderStatus: "CANCELLED" }), false);
});

test("existing PayU request signing and amount formatting remain available", () => {
  const txnid = generatePayuTxnId();
  assert.match(txnid, /^[A-Z0-9]{1,25}$/);
  assert.equal(paiseToPayuAmount(12345), "123.45");
  assert.match(computePayuRequestHash({
    key: "test-key", txnid, amount: "123.45", productinfo: "Order", firstname: "A", email: "a@example.com", salt: "test-salt",
  }), /^[a-f0-9]{128}$/);
});

test("retains staff cash-receipt validation on order status updates", () => {
  const valid = validateUpdateOrderStatusInput({ status: "COMPLETED", paymentReceived: true });
  assert.equal(valid.success, true);
  if (valid.success) assert.equal(valid.data.paymentReceived, true);
  assert.equal(validateUpdateOrderStatusInput({ status: "COMPLETED", paymentReceived: "yes" }).success, false);
});
