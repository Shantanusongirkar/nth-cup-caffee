import { NextResponse } from "next/server";
import bcrypt from "bcryptjs";
import { requireAdminSession } from "@/lib/require-role";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";

export async function GET() {
  const auth = await requireAdminSession({ requireRole: "OWNER" });
  if (auth instanceof NextResponse) return auth;
  const cafeId = (auth.user as { cafeId?: string }).cafeId;
  if (!cafeId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const staff = await getPrisma().user.findMany({ where: { cafeId, role: "STAFF" }, select: { id: true, name: true, email: true, createdAt: true }, orderBy: { createdAt: "desc" } });
  return Response.json({ staff });
}

export async function POST(request: Request) {
  const auth = await requireAdminSession({ requireRole: "OWNER" });
  if (auth instanceof NextResponse) return auth;
  const cafeId = (auth.user as { cafeId?: string }).cafeId;
  if (!cafeId) return Response.json({ error: "UNAUTHORIZED" }, { status: 401 });
  const body = await request.json().catch(() => null) as Record<string, unknown> | null;
  const name = typeof body?.name === "string" ? body.name.trim() : "";
  const email = typeof body?.email === "string" ? body.email.trim().toLowerCase() : "";
  const password = typeof body?.password === "string" ? body.password : "";
  if (name.length < 2 || name.length > 120 || !/^\S+@\S+\.\S+$/.test(email) || password.length < 12 || password.length > 128) {
    return Response.json({ error: "VALIDATION_ERROR", message: "Enter a valid name and email, and a password of 12 to 128 characters." }, { status: 400 });
  }
  const prisma = getPrisma();
  const passwordHash = await bcrypt.hash(password, 12);
  try {
    const user = await prisma.user.create({ data: { cafeId, name, email, passwordHash, role: "STAFF" }, select: { id: true, name: true, email: true, role: true, createdAt: true } });
    return Response.json({ user }, { status: 201 });
  } catch (error) {
    if (error && typeof error === "object" && "code" in error && error.code === "P2002") return Response.json({ error: "EMAIL_EXISTS", message: "An account already uses that email." }, { status: 409 });
    console.error("Failed to create staff account.");
    return Response.json({ error: "INTERNAL_ERROR", message: "Could not create staff account." }, { status: 500 });
  }
}
