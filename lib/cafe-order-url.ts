/** Build the customer URL encoded into a café table QR code. */
export function getCafeSlugFromSearch(search: string): string {
  const params = new URLSearchParams(search);
  return (params.get('cafe') || params.get('cafeSlug') || '').trim();
}

export function buildCafeOrderPath(
  cafeSlug: string | null | undefined,
  tableNumber: number
): string | null {
  const slug = cafeSlug?.trim();
  if (!slug || !Number.isInteger(tableNumber) || tableNumber < 1) return null;

  const params = new URLSearchParams({ cafeSlug: slug, table: String(tableNumber) });
  return `/?${params.toString()}`;
}

/**
 * Resolve a café order path against the configured public app origin.
 * Deliberately has no browser-origin fallback: an admin may be using a
 * protected Vercel preview deployment, which must never become a customer QR.
 */
export function buildCafeOrderUrl(
  publicBaseUrl: string | null | undefined,
  cafeSlug: string | null | undefined,
  tableNumber: number
): string | null {
  const path = buildCafeOrderPath(cafeSlug, tableNumber);
  if (!path || !publicBaseUrl?.trim()) return null;

  try {
    const base = new URL(publicBaseUrl);
    if (
      !['http:', 'https:'].includes(base.protocol) ||
      base.username ||
      base.password ||
      base.pathname !== '/' ||
      base.search ||
      base.hash
    ) {
      return null;
    }

    return new URL(path, base).toString();
  } catch {
    return null;
  }
}
