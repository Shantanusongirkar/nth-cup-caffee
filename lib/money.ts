/** Financial totals are represented as integer paise throughout the application. */
export function calculateOrderTotals(subtotalInPaise: number, taxRatePercent: number) {
  if (!Number.isSafeInteger(subtotalInPaise) || subtotalInPaise < 0) throw new RangeError("Subtotal must be a non-negative integer number of paise.");
  if (!Number.isInteger(taxRatePercent) || taxRatePercent < 0 || taxRatePercent > 100) throw new RangeError("Tax rate must be an integer percentage.");
  const taxInPaise = Math.round(subtotalInPaise * taxRatePercent / 100);
  return { subtotalInPaise, taxInPaise, totalInPaise: subtotalInPaise + taxInPaise };
}
