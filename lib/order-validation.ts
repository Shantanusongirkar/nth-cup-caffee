import { OrderStatus } from "@/types";
import { normalizePhone } from "@/lib/phone";

type OrderTypeInput = "DINE_IN" | "PARCEL";

export interface CreateOrderInput {
  cafeSlug: string;
  customer: { name: string; phone?: string; email?: string };
  items: Array<{ productSku: string; quantity: number }>;
  orderType: OrderTypeInput;
  tableNumber?: string;
  notes?: string;
  paymentMethod: "UPI" | "UPI_INTENT" | "CARD" | "CASH" | "PAYU";
  idempotencyKey?: string;
}

type ValidationResult =
  | { success: true; data: CreateOrderInput }
  | { success: false; errors: string[] };

type JsonRecord = Record<string, unknown>;

function isRecord(value: unknown): value is JsonRecord {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function requiredString(value: unknown, field: string, errors: string[], maxLength: number) {
  if (typeof value !== "string" || value.trim().length === 0) {
    errors.push(`${field} is required.`);
    return undefined;
  }

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    errors.push(`${field} must be at most ${maxLength} characters.`);
    return undefined;
  }

  return trimmed;
}

function optionalString(value: unknown, field: string, errors: string[], maxLength: number) {
  if (value === undefined || value === null || value === "") {
    return undefined;
  }

  if (typeof value !== "string") {
    errors.push(`${field} must be a string.`);
    return undefined;
  }

  const trimmed = value.trim();
  if (trimmed.length > maxLength) {
    errors.push(`${field} must be at most ${maxLength} characters.`);
    return undefined;
  }

  return trimmed || undefined;
}

const VALID_PAYMENT_METHODS = ["UPI", "UPI_INTENT", "CARD", "CASH", "PAYU"] as const;
type PaymentMethodInput = (typeof VALID_PAYMENT_METHODS)[number];

function parsePaymentMethod(value: unknown): PaymentMethodInput | null {
  if (typeof value === "string" && (VALID_PAYMENT_METHODS as readonly string[]).includes(value)) {
    return value as PaymentMethodInput;
  }
  return null;
}

/** Parses untrusted JSON at the HTTP boundary into a typed order request. */
export function validateCreateOrderInput(value: unknown): ValidationResult {
  const errors: string[] = [];

  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be a JSON object."] };
  }

  const cafeSlug = requiredString(value.cafeSlug, "cafeSlug", errors, 100);

  // Order type. If a client does not send one (old scripts), fall back to the old
  // behaviour: a table number means dine-in, no table means parcel.
  let explicitOrderType: OrderTypeInput | undefined;
  if (value.orderType !== undefined && value.orderType !== null) {
    if (value.orderType === "DINE_IN" || value.orderType === "PARCEL") {
      explicitOrderType = value.orderType;
    } else {
      errors.push("orderType must be DINE_IN or PARCEL.");
    }
  }

  let tableNumber: string | undefined;
  if (
    explicitOrderType !== "PARCEL" &&
    value.tableNumber !== undefined &&
    value.tableNumber !== null &&
    typeof value.tableNumber === "string" &&
    value.tableNumber.trim() !== ""
  ) {
    const trimmed = value.tableNumber.trim();
    // Validate: must be a whole number 1-99, no decimals, no leading zeros
    if (!/^(?:[1-9]|[1-9][0-9])$/.test(trimmed)) {
      errors.push("tableNumber must be a whole number between 1 and 99.");
    } else {
      tableNumber = trimmed;
    }
  }
  const notes = optionalString(value.notes, "notes", errors, 1_000);
  const paymentMethod = parsePaymentMethod(value.paymentMethod);
  if (!paymentMethod) errors.push(`paymentMethod must be one of: ${VALID_PAYMENT_METHODS.join(", ")}.`);
  let idempotencyKey: string | undefined;
  if (value.idempotencyKey !== undefined) {
    idempotencyKey = requiredString(value.idempotencyKey, "idempotencyKey", errors, 100);
  }
  if (paymentMethod === "UPI_INTENT" && !idempotencyKey) {
    errors.push("idempotencyKey is required for UPI intent orders.");
  }

  let customer: CreateOrderInput["customer"] | undefined;
  if (!isRecord(value.customer)) {
    errors.push("customer must be an object.");
  } else {
    const name = requiredString(value.customer.name, "customer.name", errors, 120);
    const phone = optionalString(value.customer.phone, "customer.phone", errors, 30);
    const email = optionalString(value.customer.email, "customer.email", errors, 254);

    if (email && !/^\S+@\S+\.\S+$/.test(email)) {
      errors.push("customer.email must be a valid email address.");
    }

    if (name) customer = { name, phone, email };
  }

  const orderType: OrderTypeInput = explicitOrderType ?? (tableNumber ? "DINE_IN" : "PARCEL");

  if (explicitOrderType === "DINE_IN" && !tableNumber) {
    errors.push("tableNumber is required for dine-in orders.");
  }
  if (orderType === "PARCEL") {
    if (!normalizePhone(customer?.phone ?? "")) {
      errors.push("A valid 10-digit phone number is required for parcel orders.");
    }
  }

  const items: CreateOrderInput["items"] = [];
  if (!Array.isArray(value.items) || value.items.length === 0) {
    errors.push("items must contain at least one item.");
  } else if (value.items.length > 20) {
    errors.push("items must contain at most 20 items.");
  } else {
    const productSkus = new Set<string>();

    value.items.forEach((item, index) => {
      if (!isRecord(item)) {
        errors.push(`items[${index}] must be an object.`);
        return;
      }

      const productSku = requiredString(item.productSku, `items[${index}].productSku`, errors, 100);
      if (
        typeof item.quantity !== "number" ||
        !Number.isInteger(item.quantity) ||
        item.quantity < 1 ||
        item.quantity > 50
      ) {
        errors.push(`items[${index}].quantity must be an integer between 1 and 50.`);
        return;
      }

      if (!productSku) return;
      if (productSkus.has(productSku)) {
        errors.push(`items[${index}].productSku must not be duplicated.`);
        return;
      }

      productSkus.add(productSku);
      items.push({ productSku, quantity: item.quantity });
    });
  }

  if (errors.length > 0 || !cafeSlug || !customer || !paymentMethod) {
    return { success: false, errors };
  }

  return {
    success: true,
    data: {
      cafeSlug,
      customer,
      items,
      orderType,
      tableNumber: orderType === "PARCEL" ? undefined : tableNumber,
      notes,
      paymentMethod,
      idempotencyKey,
    },
  };
}

const VALID_STATUSES: readonly OrderStatus[] = [
  "PENDING",
  "CONFIRMED",
  "COMPLETED",
  "CANCELLED",
] as const;

export function validateUpdateOrderStatusInput(
  value: unknown
):
  | { success: true; data: { status: OrderStatus; paymentReceived: boolean } }
  | { success: false; errors: string[] } {
  if (!isRecord(value)) {
    return { success: false, errors: ["Request body must be a JSON object."] };
  }

  if (typeof value.status !== "string" || !VALID_STATUSES.includes(value.status as OrderStatus)) {
    return {
      success: false,
      errors: [`status must be one of: ${VALID_STATUSES.join(", ")}`],
    };
  }

  if (value.paymentReceived !== undefined && typeof value.paymentReceived !== "boolean") {
    return { success: false, errors: ["paymentReceived must be a boolean."] };
  }
  return { success: true, data: { status: value.status as OrderStatus, paymentReceived: value.paymentReceived === true } };
}
