import { NextResponse } from "next/server";
import {
  getPayuConfig,
  isPayuConfigured,
  markPayuOrderPaid,
  parsePayuAmountToPaise,
  parsePayuCallbackBody,
  verifyPayuResponseHash,
} from "@/lib/payments/payu";

export const runtime = "nodejs";

/**
 * PayU Hosted Checkout success callback (`surl`).
 * Accepts cross-site POST form submissions from PayU without CSRF blocking,
 * verifies the reverse SHA-512 hash + key + txnid + server-stored amount,
 * marks the order PAID idempotently, and redirects to /success.
 */
export async function POST(request: Request) {
  const config = getPayuConfig();
  const failureRedirect = (reason: string, txnid?: string) => {
    const url = new URL("/checkout", config.appUrl);
    url.searchParams.set("payu", "failed");
    url.searchParams.set("reason", reason);
    if (txnid) url.searchParams.set("txnid", txnid);
    return NextResponse.redirect(url, { status: 303 });
  };

  if (!isPayuConfigured()) {
    return failureRedirect("not_configured");
  }

  let payload: Record<string, string>;
  try {
    payload = await parsePayuCallbackBody(request);
  } catch {
    return failureRedirect("invalid_payload");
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
    return failureRedirect("invalid_merchant", txnid || undefined);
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
    console.warn(`PayU success hash verification failed for txnid ${txnid}`);
    return failureRedirect("hash_mismatch", txnid);
  }

  const amountInPaise = parsePayuAmountToPaise(amount);
  if (amountInPaise === null) {
    return failureRedirect("invalid_amount", txnid);
  }

  if (status.trim().toLowerCase() !== "success") {
    return failureRedirect("payment_not_success", txnid);
  }

  try {
    const result = await markPayuOrderPaid({
      txnid,
      payuPaymentId: mihpayid || undefined,
      amountInPaise,
    });

    if (!result.ok) {
      console.warn(
        `PayU order reconciliation refused for txnid ${txnid}: ${result.reason}`
      );
      return failureRedirect("order_verification_failed", txnid);
    }

    const successUrl = new URL("/success", config.appUrl);
    successUrl.searchParams.set("txnid", txnid);
    return NextResponse.redirect(successUrl, { status: 303 });
  } catch (error) {
    console.error(`PayU success callback error for txnid ${txnid}:`, error);
    return failureRedirect("server_error", txnid);
  }
}
