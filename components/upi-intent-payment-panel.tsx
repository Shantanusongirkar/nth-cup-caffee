'use client';

import * as React from 'react';
import { Button } from '@/components/ui/button';
import { ServerOrder } from '@/types';
import { formatPaiseToRupees } from '@/utils/whatsapp';
import { Check, Copy, ExternalLink } from 'lucide-react';
import { toast } from 'sonner';

interface UpiIntentPaymentPanelProps {
  order: ServerOrder;
  onChangeMethod: () => void;
}

export function UpiIntentPaymentPanel({ order, onChangeMethod }: UpiIntentPaymentPanelProps) {
  const [handoffAttempted, setHandoffAttempted] = React.useState(false);
  const [copied, setCopied] = React.useState(false);
  const intent = order.upiIntent;

  if (!intent) {
    return <div className="rounded-2xl border border-destructive/30 bg-destructive/5 p-5 text-sm">UPI payment details are unavailable. Please return to checkout and try again.</div>;
  }

  const copyVpa = async () => {
    try {
      await navigator.clipboard.writeText(intent.vpa);
      setCopied(true);
      toast.success('UPI ID copied.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      toast.error(`Copy this UPI ID: ${intent.vpa}`);
    }
  };

  return (
    <section className="mx-auto w-full max-w-xl rounded-2xl border border-border bg-card p-5 sm:p-7 space-y-5 shadow-sm">
      <div className="space-y-1">
        <h2 className="font-heading text-xl font-bold text-foreground">Google Pay / UPI</h2>
        <p className="text-sm text-muted-foreground">Opens your UPI app with the payment amount prefilled. Your order will be confirmed after payment verification.</p>
      </div>

      <div className="rounded-xl bg-muted/50 p-4 space-y-2 text-sm">
        <div className="flex justify-between gap-3"><span className="text-muted-foreground">Amount</span><strong>{formatPaiseToRupees(order.totalInPaise)}</strong></div>
        <div className="flex justify-between gap-3"><span className="text-muted-foreground">Order reference</span><strong className="font-mono">{order.orderReference}</strong></div>
        <div className="flex justify-between gap-3"><span className="text-muted-foreground">Transaction reference</span><strong className="font-mono break-all text-right">{intent.transactionReference}</strong></div>
      </div>

      <a
        href={intent.url}
        onClick={() => setHandoffAttempted(true)}
        className="flex min-h-12 w-full items-center justify-center gap-2 rounded-full bg-emerald-600 px-5 py-3 text-center text-sm font-bold text-white hover:bg-emerald-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-emerald-700"
      >
        <ExternalLink className="h-4 w-4" />
        Pay {formatPaiseToRupees(order.totalInPaise)} using UPI
      </a>

      <div className="rounded-xl border border-border p-4 space-y-3">
        <p className="text-xs font-semibold text-foreground">If the app does not open, pay this UPI ID manually</p>
        <div className="flex items-center justify-between gap-2">
          <code className="break-all text-sm">{intent.vpa}</code>
          <Button type="button" variant="outline" size="sm" onClick={copyVpa} className="shrink-0 gap-1.5">
            {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
            {copied ? 'Copied' : 'Copy UPI ID'}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">Enter exactly {formatPaiseToRupees(order.totalInPaise)} and include reference {intent.transactionReference} in the note.</p>
      </div>

      {handoffAttempted && (
        <p role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/5 p-3 text-sm font-medium text-amber-800 dark:text-amber-200">
          Payment verification pending. Please wait for confirmation.
        </p>
      )}
      <p className="text-xs text-muted-foreground">Payment is not confirmed when the UPI app opens or when you return here. Staff must verify the actual bank credit. Do not pay again while verification is pending.</p>
      <Button type="button" variant="outline" className="w-full" onClick={onChangeMethod}>Back to checkout</Button>
    </section>
  );
}
