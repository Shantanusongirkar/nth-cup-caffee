'use client';

import * as React from 'react';
import { useCartStore } from '@/store/cart-store';
import { Separator } from '@/components/ui/separator';
import { Receipt } from 'lucide-react';
import { formatPaiseToRupees } from '@/utils/whatsapp';

export function OrderSummary() {
  const items = useCartStore((state) => state.items);
  const getSubtotal = useCartStore((state) => state.getSubtotal);
  const getTax = useCartStore((state) => state.getTax);
  const getTotal = useCartStore((state) => state.getTotal);
  const taxRate = useCartStore((state) => state.taxRate);

  const subtotal = getSubtotal();
  const tax = getTax();
  const total = getTotal();

  return (
    <div className="rounded-2xl border border-border bg-card p-5 space-y-4 shadow-sm">
      <div className="flex items-center gap-2 font-heading font-bold text-base text-foreground pb-2 border-b border-border/40">
        <Receipt className="w-4 h-4 text-primary" />
        <span>Order Summary</span>
      </div>

      {/* Item List Brief */}
      <div className="space-y-2 max-h-48 overflow-y-auto pr-1">
        {items.map(({ item, quantity }) => (
          <div key={item.id} className="flex justify-between text-xs text-muted-foreground">
            <span className="truncate pr-2">
              <strong className="text-foreground font-semibold">{quantity}x</strong> {item.name}
            </span>
            <span className="font-medium text-foreground shrink-0">{formatPaiseToRupees((item.priceInPaise ?? Math.round(item.price * 100)) * quantity)}</span>
          </div>
        ))}
      </div>

      <Separator />

      {/* Breakdown */}
      <div className="space-y-2 text-sm">
        <div className="flex justify-between text-muted-foreground">
          <span>Subtotal</span>
          <span className="font-semibold text-foreground">{formatPaiseToRupees(subtotal)}</span>
        </div>

        <div className="flex justify-between text-muted-foreground items-center">
          <span className="flex items-center gap-1">
            Tax ({taxRate}%)
          </span>
          <span className="font-semibold text-foreground">{formatPaiseToRupees(tax)}</span>
        </div>
      </div>

      <Separator />

      {/* Total */}
      <div className="flex justify-between items-center text-base pt-1">
        <span className="font-bold text-foreground font-heading">Total Amount</span>
        <span className="font-extrabold text-lg text-primary">{formatPaiseToRupees(total)}</span>
      </div>
    </div>
  );
}
