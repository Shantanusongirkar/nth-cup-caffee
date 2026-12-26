'use client';

import { useEffect } from 'react';
import { useCartStore } from '@/store/cart-store';

/**
 * Reads ?table=N from the URL on mount and stores it in the cart store.
 * Validates: trimmed, whole number 1-99, no decimals, no "0"-leading junk.
 * Invalid values are ignored and leave the stored value unchanged.
 * Mounted once inside app-shell.tsx.
 */
export function TableParamSync() {
  const { setTableNumber } = useCartStore();

  useEffect(() => {
    const search = window.location.search;
    const params = new URLSearchParams(search);
    const tableFromUrl = params.get('table');

    if (tableFromUrl) {
      const trimmed = tableFromUrl.trim();

      // Reject empty, just whitespace, or non-numeric
      if (!trimmed || isNaN(Number(trimmed))) {
        return;
      }

      // Reject decimals (contains a dot)
      if (trimmed.includes('.')) {
        return;
      }

      // Reject leading zero junk (e.g., "05", "007") but allow "0" itself
      // We want whole numbers 1-99 only
      const num = Number(trimmed);
      if (num === 0 || num < 1 || num > 99) {
        return;
      }

      // Reject if has leading zero (e.g., "05", "007")
      // Allow single digit numbers 1-9, and two-digit 10-99 without leading zero
      if (trimmed.length > 1 && trimmed.startsWith('0')) {
        return;
      }

      // Valid: whole number 1-99
      setTableNumber(trimmed);
    }
  }, [setTableNumber]);

  // This component does not render anything visible
  return null;
}
