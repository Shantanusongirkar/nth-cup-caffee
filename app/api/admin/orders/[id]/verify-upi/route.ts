import { getPrisma } from '@/lib/prisma';
import { requireAdminSession } from '@/lib/require-role';
import { canStaffVerifyUpiIntent } from '@/lib/payments/upi-intent';
import { NextResponse } from 'next/server';

export const runtime = 'nodejs';

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireAdminSession();
  if (auth instanceof NextResponse) return auth;

  const user = auth.user as { id?: string; cafeId?: string; role?: string };
  if (!user.id || !user.cafeId) {
    return NextResponse.json({ error: 'UNAUTHORIZED', message: 'A café staff session is required.' }, { status: 401 });
  }

  const { id } = await context.params;
  if (!id) return NextResponse.json({ error: 'INVALID_ID', message: 'Order ID is required.' }, { status: 400 });

  try {
    const prisma = getPrisma();
    const order = await prisma.order.findFirst({
      where: { id, cafeId: user.cafeId },
      select: { id: true, cafeId: true, status: true, paymentMethod: true, paymentStatus: true },
    });
    if (!order) {
      return NextResponse.json({ error: 'NOT_FOUND', message: 'Order was not found.' }, { status: 404 });
    }

    if (!canStaffVerifyUpiIntent({
      role: user.role,
      sessionCafeId: user.cafeId,
      orderCafeId: order.cafeId,
      paymentMethod: order.paymentMethod,
      paymentStatus: order.paymentStatus,
      orderStatus: order.status,
    })) {
      return NextResponse.json(
        { error: 'INVALID_PAYMENT_ACTION', message: 'Only an unpaid, non-cancelled UPI intent order in your café can be verified.' },
        { status: 409 }
      );
    }

    const result = await prisma.order.updateMany({
      where: {
        id: order.id,
        cafeId: user.cafeId,
        paymentMethod: 'UPI_INTENT',
        paymentStatus: 'UNPAID',
        status: { not: 'CANCELLED' },
      },
      data: {
        paymentStatus: 'PAID',
        upiIntentVerifiedAt: new Date(),
        upiIntentVerifiedByUserId: user.id,
      },
    });

    if (result.count !== 1) {
      return NextResponse.json({ error: 'PAYMENT_STATE_CHANGED', message: 'The order payment state changed. Refresh and review it.' }, { status: 409 });
    }

    return NextResponse.json({ success: true, paymentStatus: 'PAID' }, { status: 200 });
  } catch (error) {
    console.error('Failed to record staff UPI verification:', error);
    return NextResponse.json({ error: 'INTERNAL_ERROR', message: 'Could not record payment verification.' }, { status: 500 });
  }
}
