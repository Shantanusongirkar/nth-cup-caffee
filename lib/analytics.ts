export interface AggregatedProductRevenue {
  productId: string;
  productName: string;
  unitsSold: bigint;
  revenueInPaise: bigint;
}

export function serializeTopProducts(rows: AggregatedProductRevenue[]) {
  return rows.map((row) => {
    const unitsSold = Number(row.unitsSold);
    const revenueInPaise = Number(row.revenueInPaise);
    if (!Number.isSafeInteger(unitsSold) || !Number.isSafeInteger(revenueInPaise)) {
      throw new RangeError("Aggregated product totals exceed the safe integer range.");
    }
    return { productId: row.productId, productName: row.productName, unitsSold, revenueInPaise };
  });
}
