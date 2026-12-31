import { createHash } from 'node:crypto';

export interface UpiIntentConfig {
  vpa: string;
  payeeName: string;
}

export const UPI_INTENT_INITIAL_ORDER_STATE = {
  status: 'PENDING',
  paymentStatus: 'UNPAID',
} as const;

export function fingerprintUpiIntentRequest(validatedRequest: unknown): string {
  return createHash('sha256').update(JSON.stringify(validatedRequest)).digest('hex');
}

export function getUpiIntentConfig(): UpiIntentConfig | null {
  const vpa = process.env.UPI_VPA?.trim() ?? '';
  const payeeName = process.env.UPI_PAYEE_NAME?.trim() ?? '';
  if (!/^[A-Za-z0-9._-]{2,128}@[A-Za-z0-9.-]{2,64}$/.test(vpa) || !payeeName) {
    return null;
  }
  return { vpa, payeeName };
}

export function formatPaiseForUpi(paise: number): string {
  if (!Number.isSafeInteger(paise) || paise <= 0) {
    throw new RangeError('UPI amount must be a positive integer number of paise.');
  }
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, '0')}`;
}

export function createUpiIntentTransactionReference(orderId: string): string {
  const compactId = orderId.replace(/[^a-zA-Z0-9]/g, '').toUpperCase();
  if (!compactId || compactId.length > 32) {
    throw new TypeError('Order ID cannot produce a valid UPI transaction reference.');
  }
  return `NC${compactId}`;
}

export function buildUpiIntentUrl(params: {
  config: UpiIntentConfig;
  amountInPaise: number;
  orderReference: string;
  transactionReference: string;
}): string {
  const url = new URL('upi://pay');
  url.search = new URLSearchParams({
    pa: params.config.vpa,
    pn: params.config.payeeName,
    am: formatPaiseForUpi(params.amountInPaise),
    cu: 'INR',
    tn: params.orderReference,
    tr: params.transactionReference,
  }).toString();
  return url.toString();
}

export function canStaffVerifyUpiIntent(params: {
  role: string | null | undefined;
  sessionCafeId: string | null | undefined;
  orderCafeId: string;
  paymentMethod: string;
  paymentStatus: string;
  orderStatus: string;
}): boolean {
  return (
    (params.role === 'OWNER' || params.role === 'STAFF') &&
    !!params.sessionCafeId &&
    params.sessionCafeId === params.orderCafeId &&
    params.paymentMethod === 'UPI_INTENT' &&
    params.paymentStatus === 'UNPAID' &&
    params.orderStatus !== 'CANCELLED'
  );
}

