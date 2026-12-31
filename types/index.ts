export interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  priceInPaise?: number;
  image?: string;
  category: MenuCategory;
  available: boolean;
  isVeg?: boolean | null;
  calories?: number | null;
  allergens?: string[];
  badge?: MenuBadge | null;
}

export type MenuCategory = 'coffee' | 'tea' | 'snacks' | 'desserts';
export type MenuBadge = 'BESTSELLER' | 'MUST_TRY' | 'NEW';
export type PaymentMethod = 'UPI' | 'UPI_INTENT' | 'CARD' | 'CASH' | 'PAYU';
export type OrderType = 'DINE_IN' | 'PARCEL';



export interface CartItem {
  item: MenuItem;
  quantity: number;
}

export interface OrderDetails {
  customerName: string;
  tableNumber?: string;
  phoneNumber?: string;
  email?: string;
  specialInstructions?: string;
}

export interface CartStore {
  items: CartItem[];
  tableNumber?: string;
  taxRate: number;
  cafeSlug: string;
  setCafeContext: (cafeSlug: string, taxRate: number, menuItems?: MenuItem[]) => void;
  orderType: OrderType;
  setOrderType: (value: OrderType) => void;
  addItem: (item: MenuItem) => void;
  removeItem: (itemId: string) => void;
  increaseQuantity: (itemId: string) => void;
  decreaseQuantity: (itemId: string) => void;
  clearCart: () => void;
  setTableNumber: (value: string) => void;
  clearTableNumber: () => void;
  getSubtotal: () => number;
  getTax: () => number;
  getTotal: () => number;
  getItemCount: () => number;
}

export type OrderStatus = 'PENDING' | 'CONFIRMED' | 'COMPLETED' | 'CANCELLED';

export type OrderPaymentStatus = 'UNPAID' | 'PAID' | 'FAILED' | 'REFUNDED';

export interface ServerCustomer {
  id?: string;
  name: string;
  phone?: string | null;
  email?: string | null;
}

export interface ServerOrderItem {
  id?: string;
  productId?: string;
  productName: string;
  unitPriceInPaise: number;
  quantity: number;
}

export interface ServerOrder {
  id: string;
  orderReference: string;
  cafeId?: string;
  customerId?: string;
  customer: ServerCustomer;
  status: OrderStatus;
  paymentStatus?: OrderPaymentStatus;
  paymentMethod?: PaymentMethod;
  razorpayOrderId?: string | null;
  razorpayPaymentId?: string | null;
  razorpayQrId?: string | null;
  payuTxnId?: string | null;
  payuPaymentId?: string | null;
  upiIntentTxnId?: string | null;
  upiIntentVerifiedAt?: string | Date | null;
  upiIntentVerifiedByUserId?: string | null;
  upiIntent?: { url: string; vpa: string; transactionReference: string };
  qrExpiresAt?: string | Date | null;
  payment?: { keyId?: string | null; orderId?: string | null };
  tableNumber?: string | null;
  notes?: string | null;
  subtotalInPaise: number;
  taxInPaise: number;
  totalInPaise: number;
  createdAt: string | Date;
  updatedAt?: string | Date;
  items: ServerOrderItem[];
  orderType?: OrderType;
  cafe?: { phone?: string | null; taxRate?: number };
}

export interface AdminOrderStats {
  todayOrders: number;
  pendingOrders: number;
  completedOrders: number;
  todayRevenueInPaise: number;
}

export interface AdminProduct {
  id: string;
  cafeId: string;
  sku: string;
  name: string;
  description: string;
  priceInPaise: number;
  imageUrl: string | null;
  category: string;
  isAvailable: boolean;
  createdAt: string | Date;
  updatedAt: string | Date;
  isVeg?: boolean | null;
  calories?: number | null;
  allergens?: string[];
  badge?: MenuBadge | null;
  _count?: { orderItems: number };
}

export interface AdminProductStats {
  totalProducts: number;
  availableProducts: number;
  unavailableProducts: number;
  categories: number;
}

// ===== Admin CRM Types =====

export interface AdminCustomer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  orderCount: number;
  lifetimeSpendInPaise: number;
  lastOrderAt: string | null;
  isDuplicatePhone: boolean;
}

export interface TopProduct {
  productId: string;
  productName: string;
  imageUrl: string | null;
  category: string;
  unitsSold: number;
  revenueInPaise: number;
}

export interface DailyRevenue {
  date: string; // ISO date string YYYY-MM-DD
  revenueInPaise: number;
  orderCount: number;
}

export interface HourlyOrders {
  hour: number; // 0–23
  orderCount: number;
}

export interface CategoryRevenue {
  category: string;
  revenueInPaise: number;
  unitsSold: number;
}

export interface StatusBreakdown {
  status: OrderStatus;
  count: number;
}

export interface OverviewKPIs {
  totalOrders: number;
  revenueInPaise: number;
  newCustomers: number;
  avgOrderValueInPaise: number;
}

export interface AdminCafeTable {
  id: string;
  cafeId: string;
  tableNumber: number;
  label: string | null;
  createdAt: string | Date;
  updatedAt: string | Date;
}
