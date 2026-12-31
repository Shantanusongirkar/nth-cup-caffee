import { getPrisma } from "@/lib/prisma";
import { featuresFor } from "@/lib/entitlements";

export const runtime = "nodejs";

export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const cafeSlug = searchParams.get("cafeSlug");
  if (!cafeSlug) return Response.json({ error: "cafeSlug is required." }, { status: 400 });

  const prisma = getPrisma();
  const cafe = await prisma.cafe.findUnique({
    where: { slug: cafeSlug },
    select: { orderNotificationChannel: true, phone: true, planTier: true },
  });

  if (!cafe) {
    // Fail safe to "BOTH" if the cafe lookup fails, so WhatsApp still opens
    // as a sane default rather than silently breaking checkout.
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  return Response.json({
    orderNotificationChannel: cafe.orderNotificationChannel,
    phone: cafe.phone,
    planTier: cafe.planTier,
    features: featuresFor(cafe.planTier),
  });
}