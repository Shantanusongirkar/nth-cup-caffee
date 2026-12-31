import { NextResponse } from "next/server";
import { requireAdminSession } from "@/lib/require-role";
import { getPrisma } from "@/lib/prisma";
import { validateUpdateProductInput } from "@/lib/product-validation";
import { parseExtras, checkExtras } from "@/lib/product-extras";

export const runtime = "nodejs";

import type { Session } from "next-auth";

interface SessionUser {
  id?: string;
  role?: string;
  cafeId?: string;
}

function getSessionCafeId(session: Session | null | undefined): string | null {
  const user = session?.user as SessionUser | undefined;
  return user?.cafeId ?? null;
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (!id || typeof id !== "string") {
    return Response.json(
      { error: "INVALID_ID", message: "Product ID parameter is required." },
      { status: 400 }
    );
  }

  try {
    const auth = await requireAdminSession();
    if (auth instanceof NextResponse) {
      return auth;
    }
    const session = auth;
    const role = (session.user as SessionUser | undefined)?.role;
    const cafeId = getSessionCafeId(session);
    if (!cafeId) {
      return Response.json(
        { error: "UNAUTHORIZED", message: "Authentication required." },
        { status: 401 }
      );
    }

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "INVALID_JSON", message: "Request body must contain valid JSON." },
        { status: 400 }
      );
    }

    const parsed = validateUpdateProductInput(body);
    if (!parsed.success) {
      return Response.json(
        { error: "VALIDATION_ERROR", message: "Product update is invalid.", details: parsed.errors },
        { status: 400 }
      );
    }
    if (role !== "OWNER" && parsed.data.priceInPaise !== undefined) {
      return Response.json({ error: "FORBIDDEN", message: "Only owners can change product prices." }, { status: 403 });
    }

    const extras = parseExtras(body);
    if (extras.errors.length) {
      return Response.json(
        { error: "VALIDATION_ERROR", message: extras.errors[0], details: extras.errors },
        { status: 400 }
      );
    }
    const blocked = await checkExtras(cafeId, extras.data);
    if (blocked) return blocked;

    const prisma = getPrisma();

    // Verify the product belongs to this cafe
    const existing = await prisma.product.findFirst({
      where: { id, cafeId },
      select: { id: true, sku: true },
    });

    if (!existing) {
      return Response.json(
        { error: "NOT_FOUND", message: "Product not found in your cafe." },
        { status: 404 }
      );
    }

    // If SKU is changing, check uniqueness
    if (parsed.data.sku && parsed.data.sku !== existing.sku) {
      const skuConflict = await prisma.product.findUnique({
        where: { cafeId_sku: { cafeId, sku: parsed.data.sku } },
        select: { id: true },
      });

      if (skuConflict) {
        return Response.json(
          { error: "SKU_CONFLICT", message: `A product with SKU '${parsed.data.sku}' already exists in your cafe.` },
          { status: 409 }
        );
      }
    }

    const product = await prisma.product.update({
      where: { id },
      data: { ...parsed.data, ...extras.data },
      select: {
        id: true,
        cafeId: true,
        sku: true,
        name: true,
        description: true,
        priceInPaise: true,
        imageUrl: true,
        category: true,
        isAvailable: true,
        isVeg: true,
        calories: true,
        allergens: true,
        badge: true,
        createdAt: true,
        updatedAt: true,
      },
    });

    return Response.json({ product }, { status: 200 });
  } catch (error) {
    console.error(`Failed to update product ${id}:`, error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Failed to update product." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (!id || typeof id !== "string") {
    return Response.json(
      { error: "INVALID_ID", message: "Product ID parameter is required." },
      { status: 400 }
    );
  }

  try {
    const auth = await requireAdminSession({ requireRole: 'OWNER', forbiddenMessage: 'Only the owner can delete menu items.' });
    if (auth instanceof NextResponse) {
      return auth;
    }
    const session = auth;
    const cafeId = getSessionCafeId(session);
    if (!cafeId) {
      return Response.json(
        { error: "UNAUTHORIZED", message: "Authentication required." },
        { status: 401 }
      );
    }

    const prisma = getPrisma();

    // Verify the product belongs to this cafe
    const existing = await prisma.product.findFirst({
      where: { id, cafeId },
      select: { id: true },
    });

    if (!existing) {
      return Response.json(
        { error: "NOT_FOUND", message: "Product not found in your cafe." },
        { status: 404 }
      );
    }

    // Soft-delete: set isAvailable to false (hard-delete would break OrderItem FK)
    await prisma.product.update({
      where: { id },
      data: { isAvailable: false },
    });

    return Response.json(
      { success: true, message: "Product has been marked as unavailable." },
      { status: 200 }
    );
  } catch (error) {
    console.error(`Failed to delete product ${id}:`, error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Failed to delete product." },
      { status: 500 }
    );
  }
}