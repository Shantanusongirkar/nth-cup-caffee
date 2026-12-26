import { getPrisma } from "@/lib/prisma";

export const runtime = "nodejs";

/**
 * Minimal PayU transaction status lookup by txnid.
 * Returns only order status, payment status, and amount (no customer details).
 */
export async function GET(request: Request) {
  const { searchParams } = new URL(request.url);
  const txnid = searchParams.get("txnid")?.trim() ?? "";

  if (!txnid || !/^[A-Za-z0-9_-]{4,40}$/.test(txnid)) {
    return Response.json(
      { error: "INVALID_TXNID", message: "A valid txnid query parameter is required." },
      { status: 400, headers: { "Cache-Control": "no-store" } }
    );
  }

  try {
    const prisma = getPrisma();
    const order = await prisma.order.findUnique({
      where: { payuTxnId: txnid },
      select: {
        status: true,
        paymentStatus: true,
        totalInPaise: true,
      },
    });

    if (!order) {
      return Response.json(
        { error: "NOT_FOUND", message: "Order not found." },
        { status: 404, headers: { "Cache-Control": "no-store" } }
      );
    }

    return Response.json(
      {
        status: order.status,
        paymentStatus: order.paymentStatus,
        amountInPaise: order.totalInPaise,
      },
      { status: 200, headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    console.error(`Failed to read PayU status for txnid ${txnid}:`, error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Failed to check PayU payment status." },
      { status: 500, headers: { "Cache-Control": "no-store" } }
    );
  }
}
