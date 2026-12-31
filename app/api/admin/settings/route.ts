import { NextResponse } from "next/server";
import { getPrisma } from "@/lib/prisma";
import { requireAdminSession } from "@/lib/require-role";
import type { Session } from "next-auth";
import { normalizePhone } from "@/lib/phone";
import { featuresFor } from "@/lib/entitlements";

export const runtime = "nodejs";

interface SessionUser {
  role?: string;
  cafeId?: string;
}

function getSession(session: Session | null | undefined) {
  const user = session?.user as SessionUser | undefined;
  return { role: user?.role ?? null, cafeId: user?.cafeId ?? null };
}

const VALID_CHANNELS = ["STAFF_PORTAL", "WHATSAPP", "BOTH"] as const;

export async function GET() {
  const auth = await requireAdminSession({ requireRole: "OWNER" });
  if (auth instanceof NextResponse) {
    return auth;
  }
  const session = auth;
  const { cafeId } = getSession(session);

  if (!cafeId) {
    return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const prisma = getPrisma();
  const cafe = await prisma.cafe.findUnique({
    where: { id: cafeId },
    select: { orderNotificationChannel: true, taxRate: true, phone: true, planTier: true },
  });

  if (!cafe) {
    return Response.json({ error: "NOT_FOUND" }, { status: 404 });
  }

  return Response.json({
    orderNotificationChannel: cafe.orderNotificationChannel,
    taxRate: cafe.taxRate,
    phone: cafe.phone,
    planTier: cafe.planTier,
    features: featuresFor(cafe.planTier),
  });
}

export async function PATCH(request: Request) {
  const auth = await requireAdminSession({
    requireRole: "OWNER",
    forbiddenMessage: "Only the owner can change this setting.",
  });
  if (auth instanceof NextResponse) {
    return auth;
  }
  const session = auth;
  const { cafeId } = getSession(session);

  if (!cafeId) {
    return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  }

  const body = await request.json().catch(() => null);
  const channel = body?.orderNotificationChannel;
  const taxRate = body?.taxRate;
  const phoneInput = body?.phone;
  let phone: string | null | undefined;
  if (phoneInput !== undefined) {
    if (phoneInput !== null && typeof phoneInput !== "string") {
      return Response.json({ error: "VALIDATION_ERROR", message: "phone must be a valid phone number." }, { status: 400 });
    }
    if (typeof phoneInput === "string") {
      phone = normalizePhone(phoneInput);
      if (!phone) return Response.json({ error: "VALIDATION_ERROR", message: "phone must be a valid 10 to 15 digit phone number." }, { status: 400 });
    } else phone = null;
  }

  // Validate channel
  if (typeof channel !== "string" || !VALID_CHANNELS.includes(channel as typeof VALID_CHANNELS[number])) {
    return Response.json(
      { error: "VALIDATION_ERROR", message: `orderNotificationChannel must be one of: ${VALID_CHANNELS.join(", ")}` },
      { status: 400 }
    );
  }

  // Validate taxRate (1-20 percentage)
  if (taxRate !== undefined && (typeof taxRate !== "number" || taxRate < 1 || taxRate > 20)) {
    return Response.json(
      { error: "VALIDATION_ERROR", message: `taxRate must be a number between 1 and 20` },
      { status: 400 }
    );
  }

  const prisma = getPrisma();
  const updated = await prisma.cafe.update({
    where: { id: cafeId },
    data: {
      orderNotificationChannel: channel as typeof VALID_CHANNELS[number],
      taxRate: taxRate !== undefined ? Number(taxRate) : undefined,
      phone
    },
    select: { orderNotificationChannel: true, taxRate: true, phone: true },
  });

  return Response.json({ orderNotificationChannel: updated.orderNotificationChannel, taxRate: updated.taxRate, phone: updated.phone });
}