import { validateCreateOrderInput } from "@/lib/order-validation";
import { getPrisma } from "@/lib/prisma";
import { formatOrderReference } from "@/app/api/orders/route";
import { checkRateLimit, getClientIp, rateLimitResponse } from "@/lib/rate-limit";
import {
  computePayuRequestHash,
  generatePayuTxnId,
  getPayuConfig,
  isPayuConfigured,
  paiseToPayuAmount,
  sanitizePayuField,
} from "@/lib/payments/payu";
import { calculateOrderTotals } from "@/lib/money";

export const runtime = "nodejs";


class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string
  ) {
    super(message);
  }
}

/**
 * Initiates a PayU Hosted Checkout payment:
 * - Calculates subtotal, tax, and total strictly from database product prices.
 * - Generates a unique txnid and creates a PENDING/UNPAID order.
 * - Computes the SHA-512 request hash on the server without exposing PAYU_SALT.
 */
export async function POST(request: Request) {
  const ip = getClientIp(request);
  const rl = checkRateLimit(`payu:initiate:${ip}`, 30, 60 * 1000);
  if (!rl.allowed) {
    return rateLimitResponse(rl.retryAfterSec);
  }

  if (!isPayuConfigured()) {
    return Response.json(
      {
        error: "PAYU_NOT_CONFIGURED",
        message: "PayU Hosted Checkout is not configured on the server.",
      },
      { status: 503 }
    );
  }

  try {
    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "INVALID_JSON", message: "Request body must contain valid JSON." },
        { status: 400 }
      );
    }

    const parsed = validateCreateOrderInput(body);
    if (!parsed.success) {
      return Response.json(
        {
          error: "VALIDATION_ERROR",
          message: "Order request is invalid.",
          details: parsed.errors,
        },
        { status: 400 }
      );
    }

    const customerEmail = parsed.data.customer.email?.trim() ?? "";
    const customerPhone = parsed.data.customer.phone?.trim() ?? "";
    const phoneDigits = customerPhone.replace(/\D/g, "");

    const payuValidationErrors: string[] = [];
    if (!customerEmail) {
      payuValidationErrors.push("customer.email is required for PayU checkout.");
    }
    if (!customerPhone || phoneDigits.length < 10) {
      payuValidationErrors.push(
        "customer.phone with at least 10 digits is required for PayU checkout."
      );
    }
    if (payuValidationErrors.length > 0) {
      return Response.json(
        {
          error: "VALIDATION_ERROR",
          message: "Customer email and phone are required for PayU checkout.",
          details: payuValidationErrors,
        },
        { status: 400 }
      );
    }

    const txnid = generatePayuTxnId();
    const prisma = getPrisma();

    const order = await prisma.$transaction(async (tx) => {
      const cafe = await tx.cafe.findUnique({
        where: { slug: parsed.data.cafeSlug },
        select: { id: true, name: true, phone: true, taxRate: true },
      });

      if (!cafe) {
        throw new ApiError(404, `Cafe '${parsed.data.cafeSlug}' not found.`);
      }

      // --- Order type: dine-in needs a table; parcel never stores one ---
      const orderType = parsed.data.orderType;
      let tableNumber: string | null = null;

      if (orderType === "DINE_IN") {
        const table = String(parsed.data.tableNumber ?? "").trim();
        if (!table) {
          throw new ApiError(422, "Table number is required for dine-in orders.");
        }

        // Only enforce table existence once the cafe has tables set up
        const tableCount = await tx.cafeTable.count({ where: { cafeId: cafe.id } });
        if (tableCount > 0) {
          const tableInt = Number.parseInt(table, 10);
          const exists =
            Number.isInteger(tableInt) &&
            (await tx.cafeTable.findUnique({
              where: { cafeId_tableNumber: { cafeId: cafe.id, tableNumber: tableInt } },
              select: { id: true },
            }));
          if (!exists) {
            throw new ApiError(422, `Table ${table} does not exist at this cafe.`);
          }
        }
        tableNumber = table;
      }

      // Fetch products strictly from database to prevent price manipulation
      const requestedSkus = parsed.data.items.map((item) => item.productSku);
      const products = await tx.product.findMany({
        where: {
          cafeId: cafe.id,
          sku: { in: requestedSkus },
          isAvailable: true,
        },
        select: { id: true, sku: true, name: true, priceInPaise: true },
      });

      if (products.length !== parsed.data.items.length) {
        throw new ApiError(
          422,
          "One or more products are unavailable or do not belong to this cafe."
        );
      }

      const productsBySku = new Map(products.map((p) => [p.sku, p]));
      const orderItems = parsed.data.items.map((item) => {
        const product = productsBySku.get(item.productSku);
        if (!product) {
          throw new ApiError(422, `Product ${item.productSku} is unavailable.`);
        }
        return {
          productId: product.id,
          productName: product.name,
          unitPriceInPaise: product.priceInPaise,
          quantity: item.quantity,
        };
      });

      const subtotalInPaise = orderItems.reduce(
        (sum, item) => sum + item.unitPriceInPaise * item.quantity,
        0
      );
      const { taxInPaise, totalInPaise } = calculateOrderTotals(subtotalInPaise, cafe.taxRate);

      if (totalInPaise <= 0) {
        throw new ApiError(400, "Order total must be greater than zero.");
      }

      const customer = await tx.customer.upsert({
        where: {
          cafeId_phone: { cafeId: cafe.id, phone: customerPhone },
        },
        update: {
          name: parsed.data.customer.name,
          email: customerEmail,
        },
        create: {
          cafeId: cafe.id,
          name: parsed.data.customer.name,
          phone: customerPhone,
          email: customerEmail,
        },
      });

      return tx.order.create({
        data: {
          cafeId: cafe.id,
          customerId: customer.id,
          status: "PENDING",
          paymentStatus: "UNPAID",
          paymentMethod: "PAYU",
          payuTxnId: txnid,
          orderType,
          tableNumber,
          notes: parsed.data.notes,
          subtotalInPaise,
          taxInPaise,
          totalInPaise,
          items: { create: orderItems },
        },
        include: {
          cafe: { select: { phone: true, taxRate: true } },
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
    });

    const config = getPayuConfig();
    const orderReference = formatOrderReference(order.id);
    const amount = paiseToPayuAmount(order.totalInPaise);
    const productinfo = sanitizePayuField(
      `Nth Cup Caffee Order ${orderReference}`,
      100
    );
    const firstname = sanitizePayuField(order.customer.name, 60);
    const email = sanitizePayuField(customerEmail, 100);
    const phone =
      phoneDigits.length === 12 && phoneDigits.startsWith("91")
        ? phoneDigits.slice(2)
        : phoneDigits;
    const surl = `${config.appUrl}/api/payu/success`;
    const furl = `${config.appUrl}/api/payu/failure`;

    const hash = computePayuRequestHash({
      key: config.key,
      txnid,
      amount,
      productinfo,
      firstname,
      email,
      salt: config.salt,
    });

    return Response.json(
      {
        order: {
          ...order,
          orderReference,
        },
        payu: {
          actionUrl: `${config.baseUrl}/_payment`,
          fields: {
            key: config.key,
            txnid,
            amount,
            productinfo,
            firstname,
            email,
            phone,
            surl,
            furl,
            hash,
          },
        },
      },
      { status: 201 }
    );
  } catch (error) {
    if (error instanceof ApiError) {
      return Response.json(
        { error: "PAYU_INITIATE_FAILED", message: error.message },
        { status: error.status }
      );
    }

    console.error("Failed to initiate PayU checkout:", error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Unable to start PayU checkout." },
      { status: 500 }
    );
  }
}
