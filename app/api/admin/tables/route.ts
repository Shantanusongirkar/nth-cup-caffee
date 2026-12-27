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

function parseTableNumber(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value >= 1 && value <= 99 ? value : null;
  }
  if (typeof value === "string") {
    const trimmed = value.trim();
    if (!/^(?:[1-9]|[1-9][0-9])$/.test(trimmed)) return null;
    return Number(trimmed);
  }
  return null;
}

export async function GET() {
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
    const [cafe, tables, orderTables] = await Promise.all([
      prisma.cafe.findUnique({
        where: { id: cafeId },
        select: { id: true, name: true, slug: true },
      }),
      prisma.cafeTable.findMany({
        where: { cafeId },
        orderBy: { tableNumber: "asc" },
      }),
      prisma.order.findMany({
        where: { cafeId, tableNumber: { not: null } },
        select: { tableNumber: true },
        distinct: ["tableNumber"],
      }),
    ]);

    if (!cafe) {
      return Response.json(
        { error: "NOT_FOUND", message: "Cafe not found." },
        { status: 404 }
      );
    }

    const configuredSet = new Set(tables.map((t) => t.tableNumber));
    const suggestedTableNumbers = Array.from(
      new Set(
        orderTables
          .map((o) => parseTableNumber(o.tableNumber))
          .filter((n): n is number => n !== null && !configuredSet.has(n))
      )
    ).sort((a, b) => a - b);

    return Response.json(
      { cafe, tables, suggestedTableNumbers },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to fetch tables:", error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Failed to load tables." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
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

    let body: unknown;
    try {
      body = await request.json();
    } catch {
      return Response.json(
        { error: "INVALID_JSON", message: "Request body must contain valid JSON." },
        { status: 400 }
      );
    }

    if (typeof body !== "object" || body === null || Array.isArray(body)) {
      return Response.json(
        { error: "VALIDATION_ERROR", message: "Request body must be a JSON object." },
        { status: 400 }
      );
    }

    const record = body as Record<string, unknown>;
    const prisma = getPrisma();

    // Optional bulk range creation: { from, to }
    if (record.from !== undefined || record.to !== undefined) {
      const from = parseTableNumber(record.from);
      const to = parseTableNumber(record.to);
      if (from === null || to === null || from > to) {
        return Response.json(
          {
            error: "VALIDATION_ERROR",
            message: "Range 'from' and 'to' must be whole numbers between 1 and 99 with from <= to.",
          },
          { status: 400 }
        );
      }

      const data = Array.from({ length: to - from + 1 }, (_, i) => ({
        cafeId,
        tableNumber: from + i,
      }));

      const result = await prisma.cafeTable.createMany({
        data,
        skipDuplicates: true,
      });

      const tables = await prisma.cafeTable.findMany({
        where: { cafeId },
        orderBy: { tableNumber: "asc" },
      });

      return Response.json(
        { createdCount: result.count, tables },
        { status: 201 }
      );
    }

    // Single table creation: { tableNumber, label? }
    const tableNumber = parseTableNumber(record.tableNumber);
    if (tableNumber === null) {
      return Response.json(
        {
          error: "VALIDATION_ERROR",
          message: "Table number must be a whole number between 1 and 99.",
        },
        { status: 400 }
      );
    }

    let label: string | null = null;
    if (record.label !== undefined && record.label !== null) {
      if (typeof record.label !== "string") {
        return Response.json(
          { error: "VALIDATION_ERROR", message: "Label must be a string." },
          { status: 400 }
        );
      }
      const trimmed = record.label.trim();
      if (trimmed.length > 40) {
        return Response.json(
          { error: "VALIDATION_ERROR", message: "Label must be at most 40 characters." },
          { status: 400 }
        );
      }
      label = trimmed || null;
    }

    const existing = await prisma.cafeTable.findUnique({
      where: { cafeId_tableNumber: { cafeId, tableNumber } },
      select: { id: true },
    });

    if (existing) {
      return Response.json(
        {
          error: "TABLE_EXISTS",
          message: `Table ${tableNumber} is already configured.`,
        },
        { status: 409 }
      );
    }

    const table = await prisma.cafeTable.create({
      data: { cafeId, tableNumber, label },
    });

    return Response.json({ table }, { status: 201 });
  } catch (error) {
    console.error("Failed to create table:", error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Failed to add table." },
      { status: 500 }
    );
  }
}
