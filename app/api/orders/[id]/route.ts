import { getPrisma } from "@/lib/prisma";
import { validateUpdateOrderStatusInput } from "@/lib/order-validation";
import { formatOrderReference } from "../route";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import type { Session } from "next-auth";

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

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;

  if (!id || typeof id !== "string") {
    return Response.json(
      { error: "INVALID_ID", message: "Order ID parameter is required." },
      { status: 400 }
    );
  }

  // Authenticated — staff only
  const session = await getServerSession(authOptions);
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

  const parsed = validateUpdateOrderStatusInput(body);
  if (!parsed.success) {
    return Response.json(
      { error: "VALIDATION_ERROR", message: "Invalid status update payload.", details: parsed.errors },
      { status: 400 }
    );
  }

  try {
    const prisma = getPrisma();

    // Check the order exists AND belongs to the logged-in user's cafe.
    // Return 404 (not 403) so we don't leak existence of orders in other cafes.
    const existingOrder = await prisma.order.findFirst({
      where: { id, cafeId },
      // CHANGED: also read paymentMethod and paymentStatus (needed below)
      select: { id: true, status: true, paymentMethod: true, paymentStatus: true },
    });

    if (!existingOrder) {
      return Response.json(
        { error: "NOT_FOUND", message: `Order with ID '${id}' was not found.` },
        { status: 404 }
      );
    }

    if (parsed.data.paymentReceived && existingOrder.paymentMethod !== "CASH") {
      return Response.json({ error: "INVALID_PAYMENT_ACTION", message: "Staff cash receipt can only be recorded for cash orders." }, { status: 409 });
    }
    if (parsed.data.paymentReceived && existingOrder.status !== "CONFIRMED") {
      return Response.json({ error: "INVALID_ORDER_STATE", message: "Confirm the order before recording cash receipt." }, { status: 409 });
    }
    if (
      existingOrder.paymentMethod === "UPI_INTENT" &&
      existingOrder.paymentStatus !== "PAID" &&
      (parsed.data.status === "CONFIRMED" || parsed.data.status === "COMPLETED")
    ) {
      return Response.json(
        { error: "PAYMENT_VERIFICATION_REQUIRED", message: "Verify the actual UPI credit before accepting this order." },
        { status: 409 }
      );
    }
    const paymentStatus = parsed.data.paymentReceived ? "PAID" as const : existingOrder.paymentStatus;
    if (parsed.data.status === "COMPLETED" && paymentStatus !== "PAID") {
      return Response.json({ error: "PAYMENT_REQUIRED", message: "Only paid orders can be completed." }, { status: 409 });
    }

    const updatedOrder = await prisma.order.update({
      where: { id },
      data: {
        status: parsed.data.status,
        ...(parsed.data.paymentReceived ? { paymentStatus: "PAID" as const } : {}),
      },
      include: {
        customer: { select: { id: true, name: true, phone: true, email: true } },
        items: {
          select: {
            id: true,
            productId: true,
            productName: true,
            unitPriceInPaise: true,
            quantity: true,
          },
        },
      },
    });

    return Response.json(
      {
        success: true,
        order: {
          ...updatedOrder,
          orderReference: formatOrderReference(updatedOrder.id),
        },
      },
      { status: 200 }
    );
  } catch (error) {
    console.error(`Failed to update order ${id}:`, error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Failed to update order status." },
      { status: 500 }
    );
  }
}
