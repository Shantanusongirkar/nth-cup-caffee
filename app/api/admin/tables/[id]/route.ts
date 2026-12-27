import { NextResponse } from "next/server";
import type { Session } from "next-auth";
import { requireAdminSession } from "@/lib/require-role";
import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";

interface SessionUser {
  id?: string;
  role?: string;
  cafeId?: string;
}

function getSessionCafeId(session: Session | null | undefined): string | null {
  const user = session?.user as SessionUser | undefined;
  return user?.cafeId ?? null;
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!id || typeof id !== "string") {
    return Response.json(
      { error: "INVALID_ID", message: "Table ID is required." },
      { status: 400 }
    );
  }

  try {
    const auth = await requireAdminSession();
    if (auth instanceof NextResponse) {
      return auth;
    }

    const cafeId = getSessionCafeId(auth);
    if (!cafeId) {
      return Response.json(
        { error: "UNAUTHORIZED", message: "Authentication required." },
        { status: 401 }
      );
    }

    const prisma = getPrisma();
    const existing = await prisma.cafeTable.findFirst({
      where: { id, cafeId },
      select: { id: true },
    });

    if (!existing) {
      return Response.json(
        { error: "NOT_FOUND", message: "Table not found." },
        { status: 404 }
      );
    }

    await prisma.cafeTable.delete({ where: { id } });

    return Response.json({ success: true }, { status: 200 });
  } catch (error) {
    console.error(`Failed to delete table ${id}:`, error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Failed to delete table." },
      { status: 500 }
    );
  }
}
