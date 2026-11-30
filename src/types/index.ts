// API types for the admin panel (kept in this project; not shared with other folders).

export interface PaginationMeta {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
  hasNext: boolean;
  hasPrev: boolean;
}

export interface ApiResponse<T> {
  success: boolean;
  message?: string;
  data: T;
  meta?: PaginationMeta;
}

export interface Paginated<T> {
  rows: T[];
  meta: PaginationMeta;
}

export interface ApiFieldError {
  location?: string;
  path: string;
  message: string;
}

export type RoleName = 'super_admin' | 'admin' | 'staff' | string;

export interface Role {
  id: number;
  name: RoleName;
  displayName: string;
  description?: string | null;
  permissions: string[];
  isSystem: boolean;
  adminCount?: number;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  phone?: string | null;
  avatar?: string | null;
  isActive: boolean;
  lastLoginAt?: string | null;
  roleId: number;
  role: Pick<Role, 'id' | 'name' | 'displayName'> | null;
  permissions?: string[];
  createdAt: string;
}

export interface Category {
  id: number;
  parentId: number | null;
  name: string;
  nameBn?: string | null;
  slug: string;
  description?: string | null;
  image?: string | null;
  icon?: string | null;
  sortOrder: number;
  isActive: boolean;
  isFeatured: boolean;
  metaTitle?: string | null;
  metaDescription?: string | null;
  productCount?: number;
  children?: Category[];
}

export interface Brand {
  id: number;
  name: string;
  slug: string;
  logo?: string | null;
  description?: string | null;
  isActive: boolean;
  sortOrder: number;
}

export interface ProductVariant {
  id: number;
  name: string;
  nameBn?: string | null;
  sku?: string | null;
  regularPrice: number;
  salePrice: number | null;
  stock: number;
  costPrice?: number;
  weightGrams?: number | null;
  isDefault: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface ProductImage {
  id?: number;
  url: string;
  storageKey?: string | null;
  alt?: string | null;
  isPrimary?: boolean;
}

export interface Product {
  id: number;
  name: string;
  nameBn?: string | null;
  slug: string;
  sku?: string | null;
  categoryId: number | null;
  brandId: number | null;
  category?: Pick<Category, 'id' | 'name'> | null;
  brand?: Pick<Brand, 'id' | 'name'> | null;
  shortDescription?: string | null;
  description?: string | null;
  regularPrice: number;
  salePrice: number | null;
  price: number;
  stock: number;
  costPrice?: number;
  lowStockThreshold: number;
  unit?: string | null;
  hasVariants: boolean;
  isActive: boolean;
  isFeatured: boolean;
  isBestSeller: boolean;
  isNewArrival: boolean;
  isCombo: boolean;
  freeShipping?: boolean;
  isLowStock?: boolean;
  avgRating: number;
  reviewCount: number;
  soldCount: number;
  metaTitle?: string | null;
  metaDescription?: string | null;
  metaKeywords?: string | null;
  image?: string | null;
  images?: ProductImage[];
  variants?: ProductVariant[];
  deletedAt?: string | null;
  createdAt: string;
}

export type OrderStatus = 'pending' | 'confirmed' | 'processing' | 'shipped' | 'delivered' | 'cancelled' | 'returned';
export type PaymentStatus = 'unpaid' | 'pending' | 'paid' | 'failed' | 'refunded';
export type PaymentMethod = 'cod' | 'bkash' | 'sslcommerz';

export interface OrderItem {
  id: number;
  productId: number | null;
  variantId: number | null;
  productName: string;
  variantName?: string | null;
  sku?: string | null;
  image?: string | null;
  unitPrice: number;
  quantity: number;
  total: number;
}

export interface Payment {
  id: number;
  method: PaymentMethod;
  transactionRef: string;
  providerTransactionId?: string | null;
  amount: number;
  status: string;
  paidAt?: string | null;
  createdAt: string;
}

export interface StatusHistoryEntry {
  status: OrderStatus;
  note?: string;
  at: string;
  changedBy?: { type: string; id: number; name: string };
}

export interface Order {
  id: number;
  orderNumber: string;
  userId: number | null;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  shippingAddress: string;
  shippingArea?: string | null;
  shippingCity?: string | null;
  shippingDistrict?: string | null;
  deliveryZoneName?: string | null;
  couponCode?: string | null;
  subtotal: number;
  discount: number;
  deliveryCharge: number;
  total: number;
  paymentMethod: PaymentMethod;
  paymentStatus: PaymentStatus;
  status: OrderStatus;
  statusHistory?: StatusHistoryEntry[];
  customerNote?: string | null;
  adminNote?: string | null;
  courierName?: string | null;
  trackingCode?: string | null;
  /** Set when the parcel was booked through a courier API. */
  courierBooking?: CourierBooking | null;
  itemCount?: number;
  items?: OrderItem[];
  payments?: Payment[];
  user?: { id: number; name: string; phone?: string; email?: string } | null;
  createdAt: string;
}

export interface Address {
  id: number;
  label?: string | null;
  fullName: string;
  phone: string;
  addressLine: string;
  area?: string | null;
  city?: string | null;
  district?: string | null;
  isDefault: boolean;
}

export interface Customer {
  id: number;
  name: string;
  email?: string | null;
  phone?: string | null;
  isActive: boolean;
  phoneVerifiedAt?: string | null;
  createdAt: string;
  orderCount?: number;
  totalSpent?: number;
  lastOrderAt?: string | null;
  addresses?: Address[];
  stats?: { orderCount: number; totalSpent: number; lastOrderAt: string | null };
  recentOrders?: Order[];
}

export type ReviewStatus = 'pending' | 'approved' | 'rejected';

export interface Review {
  id: number;
  productId: number;
  name: string;
  rating: number;
  title?: string | null;
  comment?: string | null;
  status: ReviewStatus;
  isVerifiedPurchase: boolean;
  adminReply?: string | null;
  product?: { id: number; name: string; slug: string };
  user?: { id: number; name: string; phone?: string } | null;
  createdAt: string;
}

export interface LowStockItem {
  productId: number;
  variantId: number | null;
  name: string;
  sku?: string | null;
  stock: number;
  threshold: number;
}

export interface DashboardSummary {
  today: { orders: number; revenue: number };
  yesterday: { orders: number; revenue: number };
  thisMonth: { orders: number; revenue: number };
  totals: {
    revenue: number;
    orders: number;
    customers: number;
    newCustomersThisMonth: number;
    pendingReviews: number;
    pendingOrders: number;
  };
  ordersByStatus: Record<OrderStatus, number>;
  lowStock: LowStockItem[];
  recentOrders: Order[];
}

export interface SalesPoint {
  date: string;
  orders: number;
  revenue: number;
  cancelled: number;
}

export interface SalesSeries {
  range: string;
  unit: 'day' | 'month';
  series: SalesPoint[];
  totals: { orders: number; revenue: number };
}

export interface TopProduct {
  productId: number;
  name: string;
  quantity: number;
  revenue: number;
}

export interface SettingItem {
  key: string;
  value: unknown;
  isPublic: boolean;
}

export interface UploadedFile {
  url: string;
  key: string;
  width?: number;
  height?: number;
  size: number;
}

export interface CourierBooking {
  provider: 'steadfast' | 'pathao' | 'redx';
  mode: 'sandbox' | 'live' | null;
  consignmentId: string;
  trackingCode: string | null;
  courierStatus: string | null;
  deliveryFee: number | null;
  codAmount: number;
  weightKg: number;
  area: { id: number; name: string } | null;
  bookedAt: string;
  bookedBy?: { name: string } | null;
  lastSyncedAt?: string;
}
