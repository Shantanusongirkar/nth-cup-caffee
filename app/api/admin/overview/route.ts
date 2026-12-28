import { NextRequest, NextResponse } from 'next/server';
import { requireAdminSession } from '@/lib/require-role';
import { getPrisma } from '@/lib/prisma';
import { istDateKey, istPeriodBounds } from '@/lib/dates';
import { serializeTopProducts } from '@/lib/analytics';

function periodBounds(period: string): { start: Date; end: Date } {
  return istPeriodBounds(period === 'today' ? 1 : period === 'week' ? 7 : 30);
}

export async function GET(req: NextRequest) {
  const auth = await requireAdminSession({ requireRole: 'OWNER' });
  if (auth instanceof NextResponse) {
    return auth;
  }
  const session = auth;
  const user = session.user as { cafeId?: string; role?: string };
  const cafeId = user.cafeId;
  if (!cafeId) return NextResponse.json({ error: 'No cafeId' }, { status: 403 });

  const period = req.nextUrl.searchParams.get('period') ?? 'month';
  const { start, end } = periodBounds(period);

  const prisma = getPrisma();

  // Run queries in parallel
  const [
    totalOrders,
    completedOrders,
    newCustomers,
    recentOrders,
    topProducts,
    dailyRevenue,
  ] = await Promise.all([
    // Total orders in period
    prisma.order.count({
      where: { cafeId, createdAt: { gte: start, lte: end } },
    }),
    // Completed orders in period (for revenue)
    prisma.order.aggregate({
      where: { cafeId, status: 'COMPLETED', paymentStatus: 'PAID', createdAt: { gte: start, lte: end } },
      _sum: { totalInPaise: true },
      _count: { id: true },
    }),
    // New customers in period
    prisma.customer.count({
      where: { cafeId, createdAt: { gte: start, lte: end } },
    }),
    // Recent 10 orders (any status)
    prisma.order.findMany({
      where: { cafeId },
      orderBy: { createdAt: 'desc' },
      take: 10,
      include: {
        customer: { select: { name: true } },
        items: { select: { quantity: true } },
      },
    }),
    // Top products by quantity sold (all time scoped to cafe)
    prisma.$queryRaw<Array<{ productId: string; productName: string; unitsSold: bigint; revenueInPaise: bigint }>>`
      SELECT oi."productId", p."name" AS "productName",
        SUM(oi."quantity")::bigint AS "unitsSold",
        SUM(oi."unitPriceInPaise"::bigint * oi."quantity"::bigint) AS "revenueInPaise"
      FROM "OrderItem" oi
      INNER JOIN "Order" o ON o."id" = oi."orderId"
      INNER JOIN "Product" p ON p."id" = oi."productId" AND p."cafeId" = o."cafeId"
      WHERE o."cafeId" = ${cafeId}
        AND o."status" = 'COMPLETED'::"OrderStatus"
        AND o."paymentStatus" = 'PAID'::"OrderPaymentStatus"
      GROUP BY oi."productId", p."name"
      ORDER BY SUM(oi."quantity") DESC, SUM(oi."unitPriceInPaise"::bigint * oi."quantity"::bigint) DESC
      LIMIT 6
    `,
    // Daily revenue for chart
    prisma.order.findMany({
      where: { cafeId, status: 'COMPLETED', paymentStatus: 'PAID', createdAt: { gte: start, lte: end } },
      select: { totalInPaise: true, createdAt: true },
      orderBy: { createdAt: 'asc' },
    }),
  ]);

  const revenueInPaise = completedOrders._sum.totalInPaise ?? 0;
  const completedCount = completedOrders._count.id ?? 0;
  const avgOrderValueInPaise = completedCount > 0 ? Math.floor(revenueInPaise / completedCount) : 0;

  // Group daily revenue by date
  const dailyMap = new Map<string, { revenueInPaise: number; orderCount: number }>();
  for (const o of dailyRevenue) {
    const dateKey = istDateKey(o.createdAt);
    const existing = dailyMap.get(dateKey) ?? { revenueInPaise: 0, orderCount: 0 };
    dailyMap.set(dateKey, {
      revenueInPaise: existing.revenueInPaise + o.totalInPaise,
      orderCount: existing.orderCount + 1,
    });
  }
  // Fill in zero-revenue days
  const dailyChart: { date: string; revenueInPaise: number; orderCount: number }[] = [];
  const cursor = new Date(start);
  while (cursor <= end) {
    const key = istDateKey(cursor);
    dailyChart.push({ date: key, ...(dailyMap.get(key) ?? { revenueInPaise: 0, orderCount: 0 }) });
    cursor.setTime(cursor.getTime() + 86400000);
  }

  // Enrich top products with image from product table
  const topProductRows = serializeTopProducts(topProducts);
  const productIds = topProductRows.map((p) => p.productId);
  const productDetails = await prisma.product.findMany({
    where: { id: { in: productIds } },
    select: { id: true, imageUrl: true, category: true },
  });
  const productDetailMap = new Map(productDetails.map((p) => [p.id, p]));

  const topProductsEnriched = topProductRows.map((p) => ({
    productId: p.productId,
    productName: p.productName,
    imageUrl: productDetailMap.get(p.productId)?.imageUrl ?? null,
    category: productDetailMap.get(p.productId)?.category ?? '',
    unitsSold: p.unitsSold,
    revenueInPaise: p.revenueInPaise,
  }));

  const recentOrdersSerialized = recentOrders.map((o) => ({
    id: o.id,
    customerName: o.customer.name,
    itemCount: o.items.reduce((s, i) => s + i.quantity, 0),
    tableNumber: o.tableNumber,
    totalInPaise: o.totalInPaise,
    status: o.status,
    paymentStatus: o.paymentStatus,
    createdAt: o.createdAt.toISOString(),
  }));

  return NextResponse.json({
    kpis: { totalOrders, revenueInPaise, newCustomers, avgOrderValueInPaise },
    dailyChart,
    topProducts: topProductsEnriched,
    recentOrders: recentOrdersSerialized,
  });
}
