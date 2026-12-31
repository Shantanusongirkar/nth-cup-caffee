import { getPrisma } from "@/lib/prisma";
import { MenuItem, MenuCategory } from "@/types";
import { hasFeature } from "@/lib/entitlements";

export const runtime = "nodejs";

export async function GET(request: Request) {
  try {
    const { searchParams } = new URL(request.url);
    const cafeSlug = searchParams.get("cafeSlug");
    if (!cafeSlug) return Response.json({ error: "cafeSlug is required." }, { status: 400 });

    const prisma = getPrisma();
    const cafe = await prisma.cafe.findUnique({
      where: { slug: cafeSlug },
      select: { id: true, name: true, taxRate: true, phone: true, planTier: true },
    });

    if (!cafe) {
      return Response.json(
        { error: "NOT_FOUND", message: `Cafe '${cafeSlug}' not found.` },
        { status: 404 }
      );
    }

    const products = await prisma.product.findMany({
      where: { cafeId: cafe.id },
      select: {
        id: true,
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
      },
      orderBy: [{ category: "asc" }, { name: "asc" }],
    });

    const showBadges = hasFeature(cafe.planTier, "badges");
    const showNutrition = hasFeature(cafe.planTier, "nutrition");

    const items: MenuItem[] = products.map((product) => ({
      id: product.sku,
      name: product.name,
      description: product.description,
      price: product.priceInPaise / 100,
      priceInPaise: product.priceInPaise,
      image: product.imageUrl ?? undefined,
      category: product.category as MenuCategory,
      available: product.isAvailable,
      badge: showBadges ? product.badge : null,
      isVeg: showNutrition ? product.isVeg : null,
      calories: showNutrition ? product.calories : null,
      allergens: showNutrition ? product.allergens : [],
    }));

    return Response.json(
      { items, cafeName: cafe.name, cafeSlug, taxRate: cafe.taxRate, phone: cafe.phone },
      { status: 200 }
    );
  } catch (error) {
    console.error("Failed to fetch menu items:", error);
    return Response.json(
      { error: "INTERNAL_ERROR", message: "Failed to retrieve menu." },
      { status: 500 }
    );
  }
}