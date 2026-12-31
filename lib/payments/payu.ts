import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { getPrisma } from "@/lib/prisma";

export interface PayuConfig {
  key: string;
  salt: string;
  baseUrl: string;
  appUrl: string;
}

export interface PayuRequestHashParams {
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  udf1?: string;
  udf2?: string;
  udf3?: string;
  udf4?: string;
  udf5?: string;
  salt: string;
}

export interface PayuResponseHashParams {
  key: string;
  txnid: string;
  amount: string;
  productinfo: string;
  firstname: string;
  email: string;
  status: string;
  hash: string;
  udf1?: string;
  udf2?: string;
  udf3?: string;
  udf4?: string;
  udf5?: string;
  additionalCharges?: string;
  salt: string;
}

export interface PayuMarkResult {
  ok: boolean;
  alreadyPaid: boolean;
  reason?: "NOT_FOUND" | "TXNID_MISMATCH" | "AMOUNT_MISMATCH" | "NOT_UNPAID";
}

/** Reads PayU configuration from environment variables. */
export function getPayuConfig(): PayuConfig {
  const key = process.env.PAYU_KEY?.trim() ?? "";
  const salt = process.env.PAYU_SALT?.trim() ?? "";
  const baseUrl = (
    process.env.PAYU_BASE_URL?.trim() || "https://test.payu.in"
  ).replace(/\/+$/, "");
  const appUrl = (
    process.env.APP_URL?.trim() ||
    process.env.NEXTAUTH_URL?.trim() ||
    "http://localhost:3000"
  ).replace(/\/+$/, "");

  return { key, salt, baseUrl, appUrl };
}

/** Returns true when required PayU credentials and URLs are configured. */
export function isPayuConfigured(): boolean {
  const cfg = getPayuConfig();
  if (!cfg.key || !cfg.salt || !cfg.baseUrl || !cfg.appUrl) return false;

  // Defaults keep local development convenient, but must never silently send
  // a production checkout to localhost or PayU's test gateway.
  if (process.env.NODE_ENV === "production") {
    const explicitAppUrl = process.env.APP_URL?.trim() || process.env.NEXTAUTH_URL?.trim();
    const explicitBaseUrl = process.env.PAYU_BASE_URL?.trim();
    if (!explicitAppUrl || !explicitBaseUrl) return false;
    try {
      if (new URL(cfg.appUrl).protocol !== "https:" || new URL(cfg.baseUrl).protocol !== "https:") {
        return false;
      }
    } catch {
      return false;
    }
  }

  return true;
}

/** Generates a unique alphanumeric PayU txnid (<= 25 chars). */
export function generatePayuTxnId(): string {
  const ts = Date.now().toString(36).toUpperCase();
  const rand = randomBytes(5).toString("hex").toUpperCase();
  return `TXN${ts}${rand}`.slice(0, 25);
}

/** Formats integer paise to PayU's 2-decimal rupee string (e.g. "150.00"). */
export function paiseToPayuAmount(paise: number): string {
  return (paise / 100).toFixed(2);
}

/** Parses a PayU decimal rupee string (e.g. "150.00" or "150") into integer paise. */
export function parsePayuAmountToPaise(amountStr: string): number | null {
  const trimmed = amountStr.trim();
  if (!/^\d+(\.\d{1,2})?$/.test(trimmed)) {
    return null;
  }

  const [rupeesPart, paisePart = ""] = trimmed.split(".");
  const rupees = Number(rupeesPart);
  const paise = Number(paisePart.padEnd(2, "0"));
  const total = rupees * 100 + paise;

  return Number.isSafeInteger(total) ? total : null;
}

/**
 * Strips pipe characters and newlines so customer-supplied text cannot break
 * PayU's pipe-delimited hash input.
 */
export function sanitizePayuField(value: string, maxLength: number): string {
  return value
    .replace(/\|/g, " ")
    .replace(/[\r\n\t]+/g, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, maxLength);
}

/**
 * Computes PayU Hosted Checkout request SHA-512 hash:
 * key|txnid|amount|productinfo|firstname|email|udf1|udf2|udf3|udf4|udf5||||||SALT
 */
export function computePayuRequestHash(params: PayuRequestHashParams): string {
  const raw = [
    params.key,
    params.txnid,
    params.amount,
    params.productinfo,
    params.firstname,
    params.email,
    params.udf1 ?? "",
    params.udf2 ?? "",
    params.udf3 ?? "",
    params.udf4 ?? "",
    params.udf5 ?? "",
    "",
    "",
    "",
    "",
    "",
    params.salt,
  ].join("|");

  return createHash("sha512").update(raw, "utf8").digest("hex").toLowerCase();
}

/**
 * Verifies PayU response SHA-512 reverse hash:
 * SALT|status||||||udf5|udf4|udf3|udf2|udf1|email|firstname|productinfo|amount|txnid|key
 * Prefixed with `additionalCharges|` when `additionalCharges` is present.
 */
export function verifyPayuResponseHash(params: PayuResponseHashParams): boolean {
  if (!params.salt || !params.hash) return false;

  const base = [
    params.salt,
    params.status,
    "",
    "",
    "",
    "",
    "",
    params.udf5 ?? "",
    params.udf4 ?? "",
    params.udf3 ?? "",
    params.udf2 ?? "",
    params.udf1 ?? "",
    params.email,
    params.firstname,
    params.productinfo,
    params.amount,
    params.txnid,
    params.key,
  ].join("|");

  const hasAdditionalCharges =
    typeof params.additionalCharges === "string" &&
    params.additionalCharges.length > 0;
  const raw = hasAdditionalCharges ? `${params.additionalCharges}|${base}` : base;

  const expectedHex = createHash("sha512")
    .update(raw, "utf8")
    .digest("hex")
    .toLowerCase();
  const receivedHex = params.hash.trim().toLowerCase();

  try {
    const a = Buffer.from(expectedHex, "utf8");
    const b = Buffer.from(receivedHex, "utf8");
    return a.length === b.length && timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

/** Parses PayU's form-encoded or multipart POST callback into string key/values. */
export async function parsePayuCallbackBody(
  request: Request
): Promise<Record<string, string>> {
  const contentType = request.headers.get("content-type") ?? "";
  const out: Record<string, string> = {};

  if (contentType.includes("multipart/form-data")) {
    const formData = await request.formData();
    formData.forEach((value, key) => {
      if (typeof value === "string") {
        out[key] = value;
      }
    });
    return out;
  }

  const rawText = await request.text();
  const params = new URLSearchParams(rawText);
  params.forEach((value, key) => {
    out[key] = value;
  });
  return out;
}

/**
 * Atomically marks a PayU order PAID after verifying txnid and exact amount.
 * Idempotent: an already-PAID order returns `{ ok: true, alreadyPaid: true }`.
 */
export async function markPayuOrderPaid(opts: {
  txnid: string;
  payuPaymentId?: string;
  amountInPaise: number;
}): Promise<PayuMarkResult> {
  const prisma = getPrisma();

  const order = await prisma.order.findUnique({
    where: { payuTxnId: opts.txnid },
    select: {
      id: true,
      payuTxnId: true,
      totalInPaise: true,
      paymentStatus: true,
    },
  });

  if (!order) {
    return { ok: false, alreadyPaid: false, reason: "NOT_FOUND" };
  }
  if (order.payuTxnId !== opts.txnid) {
    return { ok: false, alreadyPaid: false, reason: "TXNID_MISMATCH" };
  }
  if (order.paymentStatus === "PAID") {
    return { ok: true, alreadyPaid: true };
  }
  if (opts.amountInPaise !== order.totalInPaise) {
    return { ok: false, alreadyPaid: false, reason: "AMOUNT_MISMATCH" };
  }

  const updated = await prisma.order.updateMany({
    where: {
      id: order.id,
      payuTxnId: opts.txnid,
      paymentStatus: { not: "PAID" },
    },
    data: {
      paymentStatus: "PAID",
      payuPaymentId: opts.payuPaymentId || opts.txnid,
    },
  });

  if (updated.count === 0) {
    const reread = await prisma.order.findUnique({
      where: { id: order.id },
      select: { paymentStatus: true },
    });
    if (reread?.paymentStatus === "PAID") {
      return { ok: true, alreadyPaid: true };
    }
    return { ok: false, alreadyPaid: false, reason: "NOT_UNPAID" };
  }

  return { ok: true, alreadyPaid: false };
}

/**
 * Marks an UNPAID PayU order FAILED after verifying txnid and amount.
 * Never downgrades an order that is already PAID.
 */
export async function markPayuOrderFailed(opts: {
  txnid: string;
  payuPaymentId?: string;
  amountInPaise: number;
}): Promise<PayuMarkResult> {
  const prisma = getPrisma();

  const order = await prisma.order.findUnique({
    where: { payuTxnId: opts.txnid },
    select: {
      id: true,
      payuTxnId: true,
      totalInPaise: true,
      paymentStatus: true,
    },
  });

  if (!order) {
    return { ok: false, alreadyPaid: false, reason: "NOT_FOUND" };
  }
  if (order.payuTxnId !== opts.txnid) {
    return { ok: false, alreadyPaid: false, reason: "TXNID_MISMATCH" };
  }
  if (order.paymentStatus === "PAID") {
    return { ok: true, alreadyPaid: true };
  }
  if (opts.amountInPaise !== order.totalInPaise) {
    return { ok: false, alreadyPaid: false, reason: "AMOUNT_MISMATCH" };
  }

  await prisma.order.updateMany({
    where: {
      id: order.id,
      payuTxnId: opts.txnid,
      paymentStatus: "UNPAID",
    },
    data: {
      paymentStatus: "FAILED",
      ...(opts.payuPaymentId ? { payuPaymentId: opts.payuPaymentId } : {}),
    },
  });

  return { ok: true, alreadyPaid: false };
}
