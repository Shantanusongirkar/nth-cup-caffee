import { requireFeature } from "@/lib/entitlements";
import type { MenuBadge } from "@/types";

export function parseExtras(body: unknown) {
  const b = (body ?? {}) as Record<string, unknown>;
  const data: { isVeg?: boolean | null; calories?: number | null; allergens?: string[]; badge?: MenuBadge | null } = {};
  const errors: string[] = [];

  if (b.isVeg !== undefined) {
    if (b.isVeg === null || typeof b.isVeg === "boolean") data.isVeg = b.isVeg;
    else errors.push("isVeg must be true or false.");
  }
  if (b.calories !== undefined) {
    const c = b.calories;
    if (c === null || (typeof c === "number" && Number.isInteger(c) && c >= 0 && c <= 5000)) data.calories = c;
    else errors.push("Calories must be a whole number from 0 to 5000.");
  }
  if (b.allergens !== undefined) {
    const a = b.allergens;
    if (Array.isArray(a) && a.length <= 20 && a.every((x) => typeof x === "string")) data.allergens = a;
    else errors.push("Allergens must be a list of up to 20 names.");
  }
  if (b.badge !== undefined) {
    if (b.badge === null || b.badge === "BESTSELLER" || b.badge === "MUST_TRY" || b.badge === "NEW") data.badge = b.badge;
    else errors.push("Unknown badge.");
  }
  return { data, errors };
}

export async function checkExtras(cafeId: string, data: ReturnType<typeof parseExtras>["data"]) {
  if (data.badge !== undefined) {
    const blocked = await requireFeature({ id: cafeId }, "badges");
    if (blocked) return blocked;
  }
  if (data.isVeg !== undefined || data.calories !== undefined || data.allergens !== undefined) {
    return requireFeature({ id: cafeId }, "nutrition");
  }
  return null;
}