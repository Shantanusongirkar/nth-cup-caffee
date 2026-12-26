import { NextResponse } from "next/server";
import {
  getPayuConfig,
  isPayuConfigured,
  markPayuOrderFailed,
  parsePayuAmountToPaise,
  parsePayuCallbackBody,
  verifyPayuResponseHash,
} from "@/lib/payments/payu";

export const runtime = "nodejs";

/**
 * PayU Hosted Checkout failure/cancellation callback (`furl`).
 * Accepts cross-site POST form submissions from PayU, verifies the reverse
 * SHA-512 hash + key + txnid + amount, updates UNPAID -> FAILED (never
 * downgrading an already-PAID order), and redirects back to /checkout.
 */
export async function POST(request: Request) {
  const config = getPayuConfig();
  const redirectBack = (reason: string, txnid?: string) => {
    const url = new URL("/checkout", config.appUrl);
    url.searchParams.set("payu", "failed");
    url.searchParams.set("reason", reason);
    if (txnid) url.searchParams.set("txnid", txnid);
    return NextResponse.redirect(url, { status: 303 });
  };

  if (!isPayuConfigured()) {
    return redirectBack("not_configured");
  }

  let payload: Record<string, string>;
  try {
    payload = await parsePayuCallbackBody(request);
  } catch {
    return redirectBack("invalid_payload");
  }

  const key = payload.key ?? "";
  const txnid = payload.txnid ?? "";
  const amount = payload.amount ?? "";
  const productinfo = payload.productinfo ?? "";
  const firstname = payload.firstname ?? "";
  const email = payload.email ?? "";
  const status = payload.status ?? "";
  const hash = payload.hash ?? "";
  const mihpayid = payload.mihpayid ?? "";
  const additionalCharges = payload.additionalCharges;

  if (!txnid || key !== config.key) {
    return redirectBack("invalid_merchant", txnid || undefined);
  }

  const hashValid = verifyPayuResponseHash({
    key,
    txnid,
    amount,
    productinfo,
    firstname,
    email,
    status,
    hash,
    udf1: payload.udf1,
    udf2: payload.udf2,
    udf3: payload.udf3,
    udf4: payload.udf4,
    udf5: payload.udf5,
    additionalCharges,
    salt: config.salt,
  });

  if (!hashValid) {
    console.warn(`PayU failure hash verification failed for txnid ${txnid}`);
    return redirectBack("hash_mismatch", txnid);
  }

  const amountInPaise = parsePayuAmountToPaise(amount);
  if (amountInPaise === null) {
    return redirectBack("invalid_amount", txnid);
  }

  try {
    await markPayuOrderFailed({
      txnid,
      payuPaymentId: mihpayid || undefined,
      amountInPaise,
    });
  } catch (error) {
    console.error(`PayU failure callback error for txnid ${txnid}:`, error);
  }

  return redirectBack("payment_failed", txnid);
}
