import { getPrisma } from "@/lib/prisma";

export type PlanTier = "BASIC" | "PREMIUM";

const PREMIUM = [
  "customizations", "nutrition", "badges", "specials",
  "combos", "branding", "coupons", "multiStaff",
] as const;

export type Feature = (typeof PREMIUM)[number];

export const PLAN_FEATURES: Record<PlanTier, readonly Feature[]> = {
  BASIC: [],
  PREMIUM,
};

export const featuresFor = (plan: PlanTier) => PLAN_FEATURES[plan];
export const hasFeature = (plan: PlanTier, feature: Feature) =>
  PLAN_FEATURES[plan].includes(feature);

// Use in Premium API routes: const blocked = await requireFeature(...); if (blocked) return blocked;
export async function requireFeature(
  where: { id: string } | { slug: string },
  feature: Feature
) {
  const cafe = await getPrisma().cafe.findUnique({ where, select: { planTier: true } });
  if (!cafe) return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  if (!hasFeature(cafe.planTier, feature)) {
    return Response.json({ error: "PREMIUM_REQUIRED" }, { status: 403 });
  }
  return null;
}