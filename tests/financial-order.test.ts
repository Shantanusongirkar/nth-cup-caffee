import test from "node:test";
import assert from "node:assert/strict";
import { calculateOrderTotals } from "../lib/money";
import { validateCreateOrderInput, validateUpdateOrderStatusInput } from "../lib/order-validation";
import { istDateKey, istHour, istPeriodBounds } from "../lib/dates";
import { serializeTopProducts } from "../lib/analytics";
import { normalizePhone } from "../lib/phone";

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

test("retains staff cash-receipt validation on order status updates", () => {
  const valid = validateUpdateOrderStatusInput({ status: "COMPLETED", paymentReceived: true });
  assert.equal(valid.success, true);
  if (valid.success) assert.equal(valid.data.paymentReceived, true);
  assert.equal(validateUpdateOrderStatusInput({ status: "COMPLETED", paymentReceived: "yes" }).success, false);
});
