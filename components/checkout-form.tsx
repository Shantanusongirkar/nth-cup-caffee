'use client';

import * as React from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useCartStore } from '@/store/cart-store';
import { buildWhatsAppUrlFromOrder } from '@/utils/whatsapp';
import { ServerOrder } from '@/types';
import { formatPaiseToRupees } from '@/utils/whatsapp';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { OrderTypeToggle } from '@/components/order-type-toggle';
import { normalizePhone } from '@/lib/phone';
import { Sparkles, Send, Loader2, Mail, Phone, MapPin, User, FileText } from 'lucide-react';
import { toast } from 'sonner';
import { UpiPaymentPanel } from '@/components/upi-payment-panel';
import { UpiIntentPaymentPanel } from '@/components/upi-intent-payment-panel';
import {
  loadRazorpayScript,
  openRazorpayCheckout,
  type PaymentOutcome,
} from '@/lib/razorpay-checkout';

interface OrderApiResponse {
  order?: ServerOrder;
  error?: string;
  message?: string;
  details?: string[];
}

interface PayuInitiateResponse {
  order?: ServerOrder;
  payu?: {
    actionUrl: string;
    fields: Record<string, string>;
  };
  error?: string;
  message?: string;
  details?: string[];
}

export function CheckoutForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const items = useCartStore((state) => state.items);
  const storedTableNumber = useCartStore((state) => state.tableNumber);
  const orderType = useCartStore((state) => state.orderType);
  const setOrderType = useCartStore((state) => state.setOrderType);
  const cafeSlug = useCartStore((state) => state.cafeSlug);
  const clearCart = useCartStore((state) => state.clearCart);

  const [customerName, setCustomerName] = React.useState('');
  const [tableNumber, setTableNumber] = React.useState(storedTableNumber || '');
  const [phoneNumber, setPhoneNumber] = React.useState('');
  const [email, setEmail] = React.useState('');
  const [specialInstructions, setSpecialInstructions] = React.useState('');
  const [isSubmitting, setIsSubmitting] = React.useState(false);
  const initialPayuFailed =
    searchParams.get('payu') === 'failed' || searchParams.get('payu') === 'error';
  const [payuFailureNotice, setPayuFailureNotice] = React.useState<string | null>(
    initialPayuFailed
      ? 'PayU payment was not completed. Your cart is still saved — you can retry or choose another payment method.'
      : null
  );
  const handledPayuParamRef = React.useRef(false);

  type PaymentUIOption = 'UPI' | 'UPI_INTENT' | 'DEBIT_CARD' | 'CREDIT_CARD' | 'PAYU' | 'CASH';

  const [paymentOption, setPaymentOption] = React.useState<PaymentUIOption>('UPI');
  const phoneRequired = orderType === 'PARCEL' || paymentOption === 'PAYU';
  const isValid =
    customerName.trim().length > 0 &&
    items.length > 0 &&
    cafeSlug.length > 0 &&
    (orderType !== 'DINE_IN' || tableNumber.trim().length > 0) &&
    (!phoneRequired || normalizePhone(phoneNumber) !== null);

  React.useEffect(() => {
    if (handledPayuParamRef.current) return;
    if (initialPayuFailed) {
      handledPayuParamRef.current = true;
      toast.error(
        'PayU payment was not completed. Your cart is still saved — you can retry or choose another payment method.',
        { duration: 5000 }
      );
      router.replace('/checkout');
    }
  }, [initialPayuFailed, router]);

  function toBackendPaymentMethod(
    option: PaymentUIOption
  ): 'UPI' | 'UPI_INTENT' | 'CARD' | 'CASH' | 'PAYU' {
    if (option === 'DEBIT_CARD' || option === 'CREDIT_CARD') return 'CARD';
    return option;
  }

  // Embedded UPI flow: the created order is kept in state and reused across
  // QR regeneration and "change method" trips, so going back and forth on
  // this page never creates duplicate orders. The cart is NOT cleared until
  // payment is confirmed or the customer chooses "pay at counter".
  const [createdOrder, setCreatedOrder] = React.useState<ServerOrder | null>(null);
  const [upiActive, setUpiActive] = React.useState(false);
  const [upiIntentActive, setUpiIntentActive] = React.useState(false);
  const intentIdempotencyRef = React.useRef<{ fingerprint: string; key: string } | null>(null);
  const orderFingerprint = React.useMemo(() => JSON.stringify({
    cafeSlug, orderType, tableNumber: tableNumber.trim(), items: items.map(({ item, quantity }) => [item.id, quantity]).sort(),
    customerName: customerName.trim(), phoneNumber: phoneNumber.trim(), email: email.trim(), notes: specialInstructions.trim(),
  }), [cafeSlug, orderType, tableNumber, items, customerName, phoneNumber, email, specialInstructions]);
  const createdFingerprint = React.useRef<string | null>(null);
  React.useEffect(() => {
    if (createdFingerprint.current !== orderFingerprint) {
      setCreatedOrder(null);
      setUpiActive(false);
      setUpiIntentActive(false);
      intentIdempotencyRef.current = null;
    }
  }, [orderFingerprint]);
  const cartTotal = useCartStore((state) => state.getTotal)();

  /** An existing order can be reused when it matches the chosen method (and
   *  already has a Razorpay Order for CARD popups). */
  function reusableOrderFor(
    order: ServerOrder | null,
    method: 'UPI' | 'CARD' | 'CASH'
  ): ServerOrder | null {
    if (!order) return null;
    if ((order.orderType ?? 'DINE_IN') !== orderType) return null;
    if ((order.paymentMethod ?? 'CASH') !== method) return null;
    if (method === 'CARD' && !order.razorpayOrderId) return null;
    return order;
  }

  async function createOrder(
    method: 'UPI' | 'UPI_INTENT' | 'CARD' | 'CASH'
  ): Promise<ServerOrder> {
    let idempotencyKey: string | undefined;
    if (method === 'UPI_INTENT') {
      if (intentIdempotencyRef.current?.fingerprint !== orderFingerprint) {
        intentIdempotencyRef.current = { fingerprint: orderFingerprint, key: crypto.randomUUID() };
      }
      idempotencyKey = intentIdempotencyRef.current.key;
    }
    const payload = {
      cafeSlug,
      orderType,
      customer: {
        name: customerName.trim(),
        phone: phoneNumber.trim() || undefined,
        email: email.trim() || undefined,
      },
      items: items.map((cartItem) => ({
        productSku: cartItem.item.id,
        quantity: cartItem.quantity,
      })),
      tableNumber: orderType === 'DINE_IN' ? tableNumber.trim() || undefined : undefined,
      notes: specialInstructions.trim() || undefined,
      paymentMethod: method,
      ...(idempotencyKey ? { idempotencyKey } : {}),
    };

    // Create the order on the server. Server computes verified prices and saves to Neon.
    const response = await fetch('/api/orders', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      body: JSON.stringify(payload),
    });

    // Safely parse JSON response if available
    let result: OrderApiResponse | null = null;
    const contentType = response.headers.get('content-type') || '';
    if (contentType.includes('application/json')) {
      try {
        result = await response.json();
      } catch {
        result = null;
      }
    }

    if (!response.ok) {
      let errorMsg = 'Failed to place order. Please try again.';
      if (result) {
        if (result.details && Array.isArray(result.details)) {
          errorMsg = result.details.join(', ');
        } else if (result.message) {
          errorMsg = result.message;
        } else if (result.error) {
          errorMsg = result.error;
        }
      } else if (response.status === 405 || response.status === 307) {
        errorMsg = 'Order creation temporarily unavailable. Please try again.';
      } else {
        errorMsg = `Server error (${response.status}). Please try again.`;
      }
      throw new Error(errorMsg);
    }

    if (!result || !result.order) {
      throw new Error('Received an unexpected response from the server. Please try again.');
    }

    createdFingerprint.current = orderFingerprint;
    return result.order;
  }

  /** Shared finish for UNPAID orders (cash / pay-at-counter): WhatsApp + success.
   *  Whether WhatsApp actually opens depends on the cafe's
   *  `orderNotificationChannel` setting (Staff Portal Only / WhatsApp / Both). */
  const finishUnpaidOrder = React.useCallback(
    async (serverOrder: ServerOrder, paymentOutcome: PaymentOutcome) => {
      // Generate WhatsApp message directly from the server-created order
      const { url, message, isTruncated } = buildWhatsAppUrlFromOrder(serverOrder);

      // Save verified server order to session storage for the confirmation page
      if (typeof window !== 'undefined') {
        sessionStorage.setItem(
          'latestOrder',
          JSON.stringify({
            serverOrder,
            fullMessage: message,
            isTruncated,
            whatsappUrl: url,
          })
        );
      }

      // Clear the client cart now that database order is created
      clearCart();

      if (paymentOutcome === 'paid') {
        toast.success('Payment received! Order confirmed. Connecting to WhatsApp...', {
          duration: 2500,
        });
      } else if (paymentOutcome === 'failed') {
        toast.error('Order placed, but payment failed. You can pay at the counter.', {
          duration: 4000,
        });
      } else if (paymentOutcome === 'unpaid' && serverOrder.payment?.keyId) {
        toast('Order placed. Payment pending — you can pay at the counter.', {
          duration: 3000,
        });
      } else {
        toast.success('Order placed successfully! Connecting to WhatsApp...', {
          duration: 2500,
        });
      }

      // Only open WhatsApp if the cafe's setting allows it.
      try {
        const settingsRes = await fetch(`/api/cafe-settings?cafeSlug=${encodeURIComponent(cafeSlug)}`);
        const settingsData = await settingsRes.json().catch(() => ({}));
        const channel = settingsData.orderNotificationChannel ?? 'BOTH';

        if (channel !== 'STAFF_PORTAL' && url) {
          window.open(url, '_blank');
        }
      } catch {
        // If the settings check fails, default to opening WhatsApp — safer fallback.
        try {
          if (!url) throw new Error('Cafe WhatsApp number is not configured.');
          window.open(url, '_blank');
        } catch {
          // Ignored if blocked by browser popup blocker
        }
      }

      router.push('/success');
    },
    [clearCart, router, cafeSlug]
  );

  /** Finish for UPI-paid orders. No `window.open`: this runs after async waits
   *  with no user gesture and would be popup-blocked — the success page has an
   *  "Open WhatsApp" button instead. */
  const finishPaidOrder = React.useCallback(
    (serverOrder: ServerOrder) => {
      const paidOrder: ServerOrder = { ...serverOrder, paymentStatus: 'PAID' };
      const { url, message, isTruncated } = buildWhatsAppUrlFromOrder(paidOrder);

      if (typeof window !== 'undefined') {
        sessionStorage.setItem(
          'latestOrder',
          JSON.stringify({
            serverOrder: paidOrder,
            fullMessage: message,
            isTruncated,
            whatsappUrl: url,
          })
        );
      }

      clearCart();
      toast.success('Payment received! Order confirmed.', { duration: 2500 });
      router.push('/success');
    },
    [clearCart, router]
  );

  function submitPayuForm(actionUrl: string, fields: Record<string, string>) {
    const form = document.createElement('form');
    form.method = 'POST';
    form.action = actionUrl;
    form.style.display = 'none';

    for (const [name, value] of Object.entries(fields)) {
      const input = document.createElement('input');
      input.type = 'hidden';
      input.name = name;
      input.value = value;
      form.appendChild(input);
    }

    document.body.appendChild(form);
    form.submit();
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isValid || isSubmitting) return;

    setIsSubmitting(true);
    setPayuFailureNotice(null);
    sessionStorage.removeItem('latestOrder');

    const method = toBackendPaymentMethod(paymentOption);

    try {
      // PayU Hosted Checkout: calculate totals & sign on server, keep cart
      // intact until /success confirms PAID, then POST form to PayU.
      if (method === 'PAYU') {
        const trimmedPhone = phoneNumber.trim();
        const trimmedEmail = email.trim();
        if (trimmedPhone.replace(/\D/g, '').length < 10 || !trimmedEmail) {
          throw new Error(
            'Please enter a valid 10-digit phone number and email address for PayU checkout.'
          );
        }

        const payload = {
          cafeSlug,
          orderType,
          customer: {
            name: customerName.trim(),
            phone: trimmedPhone,
            email: trimmedEmail,
          },
          items: items.map((cartItem) => ({
            productSku: cartItem.item.id,
            quantity: cartItem.quantity,
          })),
          tableNumber: orderType === 'DINE_IN' ? tableNumber.trim() || undefined : undefined,
          notes: specialInstructions.trim() || undefined,
          paymentMethod: 'PAYU' as const,
        };

        const response = await fetch('/api/payu/initiate', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Accept: 'application/json',
          },
          body: JSON.stringify(payload),
        });

        const result = (await response.json().catch(() => null)) as PayuInitiateResponse | null;
        if (!response.ok || !result?.order || !result.payu) {
          const msg =
            result?.details?.join(', ') ||
            result?.message ||
            'Unable to start PayU checkout. Please try again.';
          throw new Error(msg);
        }

        const { url, message, isTruncated } = buildWhatsAppUrlFromOrder(result.order);
        if (typeof window !== 'undefined' && result.payu.fields.txnid) {
          sessionStorage.setItem(
            `pendingPayuOrder_${result.payu.fields.txnid}`,
            JSON.stringify({
              serverOrder: result.order,
              fullMessage: message,
              isTruncated,
              whatsappUrl: url,
            })
          );
        }

        submitPayuForm(result.payu.actionUrl, result.payu.fields);
        return;
      }

      // UPI stays embedded: create (or reuse) the order, then swap the form
      // card for the payment panel in place. OrderSummary stays visible.
      if (method === 'UPI') {
        const order = createdFingerprint.current === orderFingerprint ? reusableOrderFor(createdOrder, 'UPI') ?? (await createOrder('UPI')) : await createOrder('UPI');
        setCreatedOrder(order);
        setUpiActive(true);
        setIsSubmitting(false);
        return;
      }

      if (method === 'UPI_INTENT') {
        const order = createdFingerprint.current === orderFingerprint &&
          createdOrder?.paymentMethod === 'UPI_INTENT' && createdOrder.upiIntent
          ? createdOrder
          : await createOrder('UPI_INTENT');
        if (order.paymentStatus === 'PAID') {
          finishPaidOrder(order);
          return;
        }
        if (order.status === 'CANCELLED') {
          throw new Error('This order was declined. Please review your cart and place a new order.');
        }
        if (!order.upiIntent) throw new Error('UPI payment details were not returned by the server.');
        setCreatedOrder(order);
        setUpiIntentActive(true);
        setIsSubmitting(false);
        return;
      }

      const serverOrder = createdFingerprint.current === orderFingerprint ? reusableOrderFor(createdOrder, method) ?? (await createOrder(method)) : await createOrder(method);
      setCreatedOrder(serverOrder);

      // CARD keeps the Razorpay popup flow; CASH skips it. The order is
      // ALREADY created (UNPAID), so a failed or abandoned payment never
      // blocks the order.
      let paymentOutcome: PaymentOutcome = 'unpaid';
      if (
        method === 'CARD' &&
        serverOrder.payment?.keyId &&
        serverOrder.razorpayOrderId
      ) {
        const scriptLoaded = await loadRazorpayScript();
        if (scriptLoaded) {
          paymentOutcome = await openRazorpayCheckout({
            order: serverOrder,
            keyId: serverOrder.payment.keyId,
            razorpayOrderId: serverOrder.razorpayOrderId,
            preferredMethod: 'card',
          });
        }
        if (paymentOutcome === 'paid') {
          finishPaidOrder(serverOrder);
          return;
        }
      }

      await finishUnpaidOrder(serverOrder, paymentOutcome);
    } catch (error) {
      console.error('Order creation failed:', error);
      toast.error(
        error instanceof Error
          ? error.message
          : 'Unable to place your order. Please try again.'
      );
      setIsSubmitting(false);
    }
  };

  const handleUpiPaid = React.useCallback(
    (paidOrder: ServerOrder) => {
      finishPaidOrder(paidOrder);
    },
    [finishPaidOrder]
  );

  const handlePayAtCounter = React.useCallback(async () => {
    if (!createdOrder) return;
    setUpiActive(false);
    await finishUnpaidOrder(createdOrder, 'unpaid');
  }, [createdOrder, finishUnpaidOrder, setUpiActive]);

  const presetNotes = [
    'Extra Sugar',
    'No Ice',
    'Less Milk',
    'Extra Hot',
    'Strong Coffee',
    'Oat Milk',
  ];

  const addPresetNote = (note: string) => {
    setSpecialInstructions((prev) => {
      if (!prev) return note;
      if (prev.includes(note)) return prev;
      return `${prev}, ${note}`;
    });
  };

  return (
    <>
      {upiIntentActive && createdOrder ? (
        <UpiIntentPaymentPanel
          key={createdOrder.id}
          order={createdOrder}
          onChangeMethod={() => setUpiIntentActive(false)}
        />
      ) : upiActive && createdOrder ? (
        <UpiPaymentPanel
          key={createdOrder.id}
          order={createdOrder}
          onChangeMethod={() => setUpiActive(false)}
          onPayAtCounter={handlePayAtCounter}
          onPaid={handleUpiPaid}
        />
      ) : (
        <form onSubmit={handleSubmit} className="space-y-6">
          {payuFailureNotice && (
            <div className="rounded-2xl border border-destructive/30 bg-destructive/10 p-4 text-xs text-destructive font-medium">
              {payuFailureNotice}
            </div>
          )}
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-4 shadow-sm">
            <h3 className="font-heading font-bold text-base text-foreground border-b border-border/40 pb-2.5 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-primary" />
              <span>Customer & Table Details</span>
            </h3>

            <OrderTypeToggle
              value={orderType}
              onChange={(value) => {
                setOrderType(value);
                if (value === 'PARCEL') setTableNumber('');
              }}
              disabled={isSubmitting}
            />

            {/* Customer Name */}
            <div className="space-y-1.5">
              <Label htmlFor="customerName" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <User className="w-3.5 h-3.5 text-primary" />
                <span>Customer Name</span> <span className="text-destructive">*</span>
              </Label>
              <Input
                id="customerName"
                type="text"
                required
                disabled={isSubmitting}
                placeholder="e.g. John Doe"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="rounded-xl border-border bg-background"
              />
            </div>

            {/* Table Number & Phone Number grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {orderType === 'DINE_IN' && (
                <div className="space-y-1.5">
                  <Label htmlFor="tableNumber" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                    <MapPin className="w-3.5 h-3.5 text-primary" />
                    <span>Table Number</span> <span className="text-destructive">*</span>
                  </Label>
                  <Input
                    id="tableNumber"
                    type="text"
                    inputMode="numeric"
                    maxLength={2}
                    required
                    disabled={isSubmitting}
                    placeholder="e.g. 5"
                    value={tableNumber}
                    onChange={(e) => {
                      const value = e.target.value.replace(/\D/g, '').slice(0, 2);
                      setTableNumber(value);
                    }}
                    className="rounded-xl border-border bg-background"
                  />
                </div>
              )}

              <div className="space-y-1.5">
                <Label htmlFor="phoneNumber" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                  <Phone className="w-3.5 h-3.5 text-primary" />
                  <span>Phone Number</span>{' '}
                  {phoneRequired ? (
                    <span className="text-destructive">*</span>
                  ) : (
                    <span className="text-muted-foreground font-normal text-[11px]">(Optional)</span>
                  )}
                </Label>
                <Input
                  id="phoneNumber"
                  type="tel"
                  required={phoneRequired}
                  disabled={isSubmitting}
                  placeholder="e.g. +91 98765 43210"
                  value={phoneNumber}
                  onChange={(e) => setPhoneNumber(e.target.value)}
                  className="rounded-xl border-border bg-background"
                />
              </div>
            </div>

            {/* Email Address */}
            <div className="space-y-1.5">
              <Label htmlFor="email" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Mail className="w-3.5 h-3.5 text-primary" />
                <span>Email Address</span>{' '}
                {paymentOption === 'PAYU' ? (
                  <span className="text-destructive">*</span>
                ) : (
                  <span className="text-muted-foreground font-normal text-[11px]">(Optional, for e-receipt)</span>
                )}
              </Label>
              <Input
                id="email"
                type="email"
                required={paymentOption === 'PAYU'}
                disabled={isSubmitting}
                placeholder="e.g. john@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="rounded-xl border-border bg-background"
              />
            </div>

            {/* Special Instructions */}
            <div className="space-y-1.5">
              <Label htmlFor="specialInstructions" className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <FileText className="w-3.5 h-3.5 text-primary" />
                <span>Special Instructions / Dietary Notes</span> <span className="text-muted-foreground font-normal text-[11px]">(Optional)</span>
              </Label>
              <Textarea
                id="specialInstructions"
                rows={3}
                disabled={isSubmitting}
                placeholder="Add any customization notes, ice preference, or sugar level here..."
                value={specialInstructions}
                onChange={(e) => setSpecialInstructions(e.target.value)}
                className="rounded-xl border-border bg-background resize-none text-xs"
              />

              {/* Quick presets */}
              <div className="flex flex-wrap gap-1.5 pt-1">
                <span className="text-[11px] text-muted-foreground self-center mr-1">Quick add:</span>
                {presetNotes.map((note) => (
                  <button
                    key={note}
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => addPresetNote(note)}
                    className="text-[11px] bg-muted hover:bg-primary/10 hover:text-primary text-muted-foreground px-2.5 py-0.5 rounded-full border border-border/50 transition-colors disabled:opacity-50"
                  >
                    + {note}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Payment Method Selector */}
          <div className="rounded-2xl border border-border bg-card p-5 sm:p-6 space-y-3 shadow-sm">
            <h3 className="font-heading font-bold text-base text-foreground border-b border-border/40 pb-2.5">
              Choose Payment Method
            </h3>
            <div className="space-y-2">
              {(
                [
                  { id: 'UPI', label: 'UPI QR (Razorpay)' },
                  { id: 'UPI_INTENT', label: 'Google Pay / UPI' },
                  { id: 'DEBIT_CARD', label: 'Debit Card' },
                  { id: 'CREDIT_CARD', label: 'Credit Card' },
                  { id: 'PAYU', label: 'PayU Hosted Checkout (Cards, UPI, NetBanking)' },
                  { id: 'CASH', label: 'Cash on Table' },
                ] as const
              ).map((option) => (
                <label
                  key={option.id}
                  className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                    paymentOption === option.id
                      ? 'border-primary bg-primary/5'
                      : 'border-border/50 hover:bg-muted/40'
                  }`}
                >
                  <input
                    type="radio"
                    name="paymentOption"
                    value={option.id}
                    checked={paymentOption === option.id}
                    onChange={() => setPaymentOption(option.id)}
                    disabled={isSubmitting}
                    className="accent-primary w-4 h-4"
                  />
                  <span className="flex flex-col text-sm font-medium text-foreground">
                    <span>{option.id === 'CASH' && orderType === 'PARCEL' ? 'Cash at Counter' : option.label}</span>
                    {option.id === 'UPI_INTENT' && <span className="mt-0.5 text-xs font-normal text-muted-foreground">Opens your UPI app with the payment amount prefilled. Your order will be confirmed after payment verification.</span>}
                  </span>
                </label>
              ))}
            </div>
          </div>

          {/* Place Order Button */}
          <Button
            type="submit"
            disabled={!isValid || isSubmitting}
            className="w-full py-6 rounded-full text-base font-bold gap-2 bg-emerald-600 hover:bg-emerald-700 text-white shadow-md shadow-emerald-600/20 transition-all active:scale-[0.99] disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Creating Order in System...</span>
              </>
            ) : paymentOption === 'UPI' ? (
              <>
                <Send className="w-5 h-5" />
                <span>Pay {formatPaiseToRupees(cartTotal)} with UPI</span>
              </>
            ) : paymentOption === 'UPI_INTENT' ? (
              <>
                <Send className="w-5 h-5" />
                <span>Pay {formatPaiseToRupees(cartTotal)} using UPI</span>
              </>
            ) : paymentOption === 'PAYU' ? (
              <>
                <Send className="w-5 h-5" />
                <span>Pay {formatPaiseToRupees(cartTotal)} with PayU</span>
              </>
            ) : (
              <>
                <Send className="w-5 h-5" />
                <span>Confirm & Send via WhatsApp</span>
              </>
            )}
          </Button>
        </form>
      )}
    </>
  );
}
