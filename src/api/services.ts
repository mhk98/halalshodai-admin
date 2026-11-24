import { api } from './client';
import type {
  AdminUser, ApiResponse, Brand, Category, Customer, DashboardSummary, LowStockItem, Order, Paginated, Product,
  Review, Role, SalesSeries, SettingItem, TopProduct, UploadedFile,
} from '../types';

export type Params = Record<string, string | number | boolean | undefined | null>;

const clean = (p?: Params) =>
  p ? Object.fromEntries(Object.entries(p).filter(([, v]) => v !== undefined && v !== null && v !== '')) : undefined;

async function get<T>(url: string, params?: Params): Promise<T> {
  return (await api.get<ApiResponse<T>>(url, { params: clean(params) })).data.data;
}
async function list<T>(url: string, params?: Params): Promise<Paginated<T>> {
  const res = (await api.get<ApiResponse<T[]>>(url, { params: clean(params) })).data;
  return { rows: res.data, meta: res.meta! };
}
async function post<T>(url: string, body?: unknown): Promise<T> {
  return (await api.post<ApiResponse<T>>(url, body)).data.data;
}
async function put<T>(url: string, body?: unknown): Promise<T> {
  return (await api.put<ApiResponse<T>>(url, body)).data.data;
}
async function patch<T>(url: string, body?: unknown): Promise<T> {
  return (await api.patch<ApiResponse<T>>(url, body)).data.data;
}
async function del(url: string, body?: unknown): Promise<void> {
  await api.delete(url, { data: body });
}

// ─── Auth ─────────────────────────────────────────────────────────────
export const authApi = {
  login: (email: string, password: string) => post<{ admin: AdminUser; accessToken: string }>('/admin/auth/login', { email, password }),
  logout: () => post<null>('/admin/auth/logout'),
  me: () => get<{ admin: AdminUser }>('/admin/auth/me'),
  changePassword: (currentPassword: string, newPassword: string) =>
    post<null>('/admin/auth/change-password', { currentPassword, newPassword }),
};

// ─── Dashboard ────────────────────────────────────────────────────────
export const dashboardApi = {
  summary: () => get<DashboardSummary>('/admin/dashboard/summary'),
  sales: (range: string) => get<SalesSeries>('/admin/dashboard/sales', { range }),
  topProducts: (range: string) => get<TopProduct[]>('/admin/dashboard/top-products', { range }),
  lowStock: () => get<LowStockItem[]>('/admin/dashboard/low-stock'),
};

// ─── Catalog ──────────────────────────────────────────────────────────
export const productApi = {
  list: (p: Params) => list<Product>('/admin/products', p),
  get: (id: number | string) => get<Product>(`/admin/products/${id}`),
  create: (body: unknown) => post<Product>('/admin/products', body),
  update: (id: number | string, body: unknown) => put<Product>(`/admin/products/${id}`, body),
  setStatus: (id: number, isActive: boolean) => patch<Product>(`/admin/products/${id}/status`, { isActive }),
  remove: (id: number) => del(`/admin/products/${id}`),
  restore: (id: number) => post<Product>(`/admin/products/${id}/restore`),
  bulkRemove: (ids: number[]) => post<{ count: number }>('/admin/products/bulk-delete', { ids }),
};

export const categoryApi = {
  list: () => get<Category[]>('/admin/categories'),
  tree: () => get<Category[]>('/admin/categories/tree'),
  create: (body: unknown) => post<Category>('/admin/categories', body),
  update: (id: number, body: unknown) => put<Category>(`/admin/categories/${id}`, body),
  remove: (id: number) => del(`/admin/categories/${id}`),
};

export const brandApi = {
  all: () => list<Brand>('/admin/brands', { limit: 100 }),
};

/** Generic CRUD client for /admin/<resource> endpoints. */
export function resourceApi<T = Record<string, unknown>>(path: string) {
  return {
    list: (p: Params) => list<T>(`/admin/${path}`, p),
    get: (id: number) => get<T>(`/admin/${path}/${id}`),
    create: (body: unknown) => post<T>(`/admin/${path}`, body),
    update: (id: number, body: unknown) => put<T>(`/admin/${path}/${id}`, body),
    remove: (id: number) => del(`/admin/${path}/${id}`),
  };
}

// ─── Orders & customers ───────────────────────────────────────────────
export const orderApi = {
  list: (p: Params) => list<Order>('/admin/orders', p),
  get: (id: number | string) => get<Order>(`/admin/orders/${id}`),
  setStatus: (id: number, body: { status: string; note?: string; restock?: boolean }) => patch<Order>(`/admin/orders/${id}/status`, body),
  update: (id: number, body: unknown) => patch<Order>(`/admin/orders/${id}`, body),
  sendToCourier: (id: number, body: SendToCourierInput) => post<Order>(`/admin/orders/${id}/send-to-courier`, body),
  sendManyToCourier: (body: BulkSendInput) => post<BulkSendResult>('/admin/orders/send-to-courier', body),
  courierSync: (id: number) => post<{ ok: boolean; courierStatus: string | null; changedTo: string | null; error?: string; order: Order }>(`/admin/orders/${id}/courier-sync`),
  courierSyncAll: () => post<{ checked: number; delivered: number; returned: number; failed: number }>('/admin/orders/courier-sync'),
  /** Fetch the PDF with auth and open it in a new tab. */
  async openInvoice(id: number) {
    const res = await api.get(`/admin/orders/${id}/invoice`, { responseType: 'blob' });
    const url = URL.createObjectURL(new Blob([res.data], { type: 'application/pdf' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  },
};

export const customerApi = {
  list: (p: Params) => list<Customer>('/admin/customers', p),
  get: (id: number | string) => get<Customer>(`/admin/customers/${id}`),
  setStatus: (id: number, isActive: boolean) => patch<Customer>(`/admin/customers/${id}/status`, { isActive }),
};

export const reviewApi = {
  list: (p: Params) => list<Review>('/admin/reviews', p),
  moderate: (id: number, body: { status?: string; adminReply?: string | null }) => patch<Review>(`/admin/reviews/${id}`, body),
  remove: (id: number) => del(`/admin/reviews/${id}`),
};

// ─── Settings & uploads ───────────────────────────────────────────────
export const settingsApi = {
  /** Public storefront settings ({ key: value }); readable by any admin role. */
  public: () => get<Record<string, unknown>>('/settings'),
  all: () => get<Record<string, SettingItem[]>>('/admin/settings'),
  save: (settings: { key: string; value: unknown; group?: string; isPublic?: boolean }[]) =>
    put<Record<string, SettingItem[]>>('/admin/settings', { settings }),
};

export const uploadApi = {
  async upload(files: File[], folder = 'misc'): Promise<UploadedFile[]> {
    const fd = new FormData();
    files.forEach((f) => fd.append('files', f));
    return (await api.post<ApiResponse<UploadedFile[]>>('/admin/uploads', fd, { params: { folder } })).data.data;
  },
  remove: (key: string) => del('/admin/uploads', { key }),
};

// ─── Admin users & roles ──────────────────────────────────────────────
export const adminUserApi = {
  list: (p: Params) => list<AdminUser>('/admin/admins', p),
  create: (body: unknown) => post<AdminUser>('/admin/admins', body),
  update: (id: number, body: unknown) => put<AdminUser>(`/admin/admins/${id}`, body),
  remove: (id: number) => del(`/admin/admins/${id}`),
};

export const roleApi = {
  list: () => get<Role[]>('/admin/roles'),
  permissions: () => get<string[]>('/admin/roles/permissions'),
  create: (body: unknown) => post<Role>('/admin/roles', body),
  update: (id: number, body: unknown) => put<Role>(`/admin/roles/${id}`, body),
  remove: (id: number) => del(`/admin/roles/${id}`),
};

// ─── Marketing tools ─────────────────────────────────────────────────

export interface FacebookSettings {
  pixelId: string;
  browserEnabled: boolean;
  serverEnabled: boolean;
  tokenSet: boolean;
  tokenLast4: string | null;
  testEventCode: string;
  graphVersion?: string;
}
export interface FacebookSettingsInput {
  pixelId?: string;
  browserEnabled?: boolean;
  serverEnabled?: boolean;
  /** string sets it, null removes it, omitted keeps it */
  accessToken?: string | null;
  testEventCode?: string | null;
}
export interface MarketingEventRow {
  id: number;
  eventName: string;
  eventId: string | null;
  origin: 'browser' | 'order' | 'payment' | 'test';
  status: 'sent' | 'failed';
  httpStatus: number | null;
  message: string | null;
  test: boolean;
  createdAt: string;
}

/** Platforms with browser pixel + server-side events share one API shape. */
export type ServerPixelPlatform = 'facebook' | 'tiktok';
export type PixelSettings = FacebookSettings;
export type PixelSettingsInput = FacebookSettingsInput;
export interface PixelTestResult { ok: boolean; status: number | null; message: string; testEventCode: string | null }

export interface GoogleAdsSettings {
  enabled: boolean;
  conversionId: string;
  enhancedConversions: boolean;
  purchaseLabel: string;
  addToCartLabel: string;
  beginCheckoutLabel: string;
  leadLabel: string;
  signUpLabel: string;
}

export const marketingApi = {
  pixel: (p: ServerPixelPlatform) => get<PixelSettings>(`/admin/marketing/${p}`),
  savePixel: (p: ServerPixelPlatform, body: PixelSettingsInput) => put<PixelSettings>(`/admin/marketing/${p}`, body),
  testPixel: (p: ServerPixelPlatform) => post<PixelTestResult>(`/admin/marketing/${p}/test`),
  pixelEvents: (p: ServerPixelPlatform) => get<MarketingEventRow[]>(`/admin/marketing/${p}/events`, { limit: 50 }),
  google: () => get<GoogleAdsSettings>('/admin/marketing/google'),
  saveGoogle: (body: Partial<GoogleAdsSettings>) => put<GoogleAdsSettings>('/admin/marketing/google', body),
  fbCatalog: () => get<FbCatalogSettings>('/admin/marketing/facebook-catalog'),
  saveFbCatalog: (body: Partial<Pick<FbCatalogSettings, 'enabled' | 'lang' | 'inStockOnly' | 'brand'>>) => put<FbCatalogSettings>('/admin/marketing/facebook-catalog', body),
  rotateFbCatalogToken: () => post<FbCatalogSettings>('/admin/marketing/facebook-catalog/rotate-token'),
};

// ── API Gateway ──
export type CourierCode = 'steadfast' | 'pathao' | 'redx' | 'paperfly';
export interface CourierCredentials {
  code: CourierCode;
  name: string;
  modes: ('sandbox' | 'live')[] | null;
  fields: { name: string; secret: boolean }[];
  enabled: boolean;
  mode: 'sandbox' | 'live' | null;
  values: Record<string, string>;
  secrets: Record<string, { set: boolean; last4: string | null }>;
}
export interface CourierCredentialsInput {
  enabled?: boolean;
  mode?: 'sandbox' | 'live' | null;
  /** Secret fields: null removes, omitted keeps. Normal fields: '' clears. */
  values?: Record<string, string | null>;
}

export type PaymentGatewayCode = 'bkash' | 'sslcommerz';
export interface PaymentGatewayCredentials {
  code: PaymentGatewayCode;
  name: string;
  modes: ('sandbox' | 'live')[];
  fields: { name: string; secret: boolean }[];
  enabled: boolean;
  mode: 'sandbox' | 'live';
  values: Record<string, string>;
  secrets: Record<string, { set: boolean; last4: string | null }>;
  /** What checkout uses right now (null: hidden from customers). */
  active: { mode: 'sandbox' | 'live' | 'mock'; source: 'admin' | 'env' | 'mock' } | null;
  ready: boolean;
}
export interface PaymentMethodState {
  code: 'cod' | PaymentGatewayCode;
  name: string;
  /** The admin switch. */
  enabled: boolean;
  /** Has credentials (admin, server .env or the dev test page), so it can be offered. */
  ready: boolean;
  /** Customers see it at checkout now. */
  visible: boolean;
  mode: 'sandbox' | 'live' | 'mock' | null;
}
export interface PaymentGatewayInput {
  enabled?: boolean;
  mode?: 'sandbox' | 'live';
  /** Secret fields: null removes, omitted keeps. Normal fields: '' clears. */
  values?: Record<string, string | null>;
}

export const apiGatewayApi = {
  couriers: () => get<CourierCredentials[]>('/admin/api-gateway/couriers'),
  saveCourier: (code: CourierCode, body: CourierCredentialsInput) => put<CourierCredentials>(`/admin/api-gateway/couriers/${code}`, body),
  paymentGateways: () => get<PaymentGatewayCredentials[]>('/admin/api-gateway/payments'),
  savePaymentGateway: (code: PaymentGatewayCode, body: PaymentGatewayInput) => put<PaymentGatewayCredentials>(`/admin/api-gateway/payments/${code}`, body),
  paymentMethods: () => get<PaymentMethodState[]>('/admin/api-gateway/payments/methods'),
  setPaymentMethods: (body: Partial<Record<PaymentMethodState['code'], boolean>>) => put<PaymentMethodState[]>('/admin/api-gateway/payments/methods', body),
  testPaymentGateway: (code: PaymentGatewayCode) => post<{ ok: boolean; mode: string; message?: string }>(`/admin/api-gateway/payments/${code}/test`),
};

// ── Courier booking (orders) ──
export interface BookableCourier { code: 'steadfast' | 'pathao' | 'redx'; name: string; mode: 'sandbox' | 'live' | null; needsArea: boolean }
export interface CourierArea { id: number; name: string; district: string | null; postCode: number | string | null }
export interface SendToCourierInput { courier: BookableCourier['code']; note?: string; weightKg?: number; area?: { id: number; name: string } }

export const courierApi = {
  bookable: () => get<BookableCourier[]>('/admin/couriers/bookable'),
  areas: (code: BookableCourier['code']) => get<CourierArea[]>(`/admin/couriers/${code}/areas`),
};
export interface BulkSendInput {
  /** API courier code (steadfast | pathao | redx), or any courier name with manual: true. */
  courier: string;
  manual?: boolean;
  weightKg?: number;
  note?: string;
  orders: { id: number; area?: { id: number; name: string }; consignmentId?: string }[];
}
export interface BulkSendResult {
  sent: number;
  failed: number;
  results: { id: number; orderNumber: string | null; ok: boolean; courierName?: string; consignmentId?: string; error?: string }[];
}

export interface FbCatalogSettings {
  enabled: boolean;
  lang: 'bn' | 'en';
  inStockOnly: boolean;
  brand: string;
  /** Set once the catalogue is on. Secret: anyone with it can read the feed. */
  feedUrl: string | null;
  productCount: number;
  lastFetch: { at: string; userAgent: string } | null;
}

// ── Incomplete orders (checkouts left after typing a phone number) ──
export type IncompleteStatus = 'open' | 'contacted' | 'converted' | 'dismissed';
export interface IncompleteOrder {
  id: number;
  customerPhone: string;
  customerName: string | null;
  customerEmail: string | null;
  shippingAddress: string | null;
  deliveryZoneId: number | null;
  items: { productId: number; variantId: number | null; name: string; nameBn: string | null; variantName: string | null; unitPrice: number; quantity: number; image: string | null }[];
  subtotal: number;
  status: IncompleteStatus;
  orderId: number | null;
  adminNote: string | null;
  lastActivityAt: string;
  createdAt: string;
  /** Still on the checkout page (updated in the last few minutes). */
  active: boolean;
  user?: { id: number; name: string } | null;
}
export interface IncompleteConvertInput {
  customerName: string;
  customerEmail?: string;
  shippingAddress: string;
  deliveryZoneId: number;
  customerNote?: string;
}
export interface ZoneOption { id: number; name: string; nameBn?: string | null; charge: number }

export const incompleteApi = {
  list: (p: Params) => list<IncompleteOrder>('/admin/incomplete-orders', p),
  counts: () => get<Record<IncompleteStatus, number>>('/admin/incomplete-orders/counts'),
  update: (id: number, body: { status?: Exclude<IncompleteStatus, 'converted'>; adminNote?: string | null }) => patch<IncompleteOrder>(`/admin/incomplete-orders/${id}`, body),
  convert: (id: number, body: IncompleteConvertInput) => post<{ orderNumber: string; total: number; incomplete: IncompleteOrder }>(`/admin/incomplete-orders/${id}/convert`, body),
  remove: (id: number) => del(`/admin/incomplete-orders/${id}`),
  zones: () => get<ZoneOption[]>('/delivery-zones'),
};

// ── Landing pages (Marketing → Landing pages) ──
export type LandingSectionType = 'hero' | 'text' | 'image' | 'video' | 'features' | 'gallery' | 'faq' | 'cta' | 'orderForm';
export type LandingBackground = 'white' | 'tinted' | 'dark';
export interface LandingSection {
  id: string;
  type: LandingSectionType;
  background?: LandingBackground;
  heading?: string | null;
  subheading?: string | null;
  text?: string | null;
  body?: string | null;
  image?: string | null;
  caption?: string | null;
  buttonText?: string | null;
  url?: string;
  items?: string[] | { q: string; a: string }[];
  images?: string[];
}
export interface LandingProductEntry { productId: number; variantId?: number | null; quantity?: number }
export interface LandingOptions {
  primaryColor?: string | null;
  orderFormTitle?: string | null;
  orderButtonText?: string | null;
  hotline?: string | null;
  showSiteHeader?: boolean;
  multiSelect?: boolean;
  notice?: string | null;
}
export interface LandingPage {
  id: number;
  title: string;
  slug: string;
  status: 'draft' | 'published';
  products: LandingProductEntry[];
  sections: LandingSection[];
  options: LandingOptions | null;
  metaTitle: string | null;
  metaDescription: string | null;
  ogImage: string | null;
  viewCount: number;
  orderCount?: number;
  updatedAt: string;
}

export const landingApi = {
  list: (p: Params) => list<LandingPage>('/admin/landing-pages', p),
  get: (id: number | string) => get<LandingPage>(`/admin/landing-pages/${id}`),
  create: (body: unknown) => post<LandingPage>('/admin/landing-pages', body),
  update: (id: number | string, body: unknown) => put<LandingPage>(`/admin/landing-pages/${id}`, body),
  remove: (id: number) => del(`/admin/landing-pages/${id}`),
};

// ── Inventory ──
export type StockStatus = 'in' | 'low' | 'out';
export interface StockRow {
  key: string;
  productId: number;
  productName: string;
  productNameBn: string | null;
  variantId: number | null;
  variantName: string | null;
  sku: string | null;
  stock: number;
  lowStockThreshold: number;
  costPrice: number;
  price: number;
  stockValue: number;
  status: StockStatus;
  isActive: boolean;
  unit: string | null;
}
export interface StockSummary { items: number; units: number; stockValue: number; low: number; out: number; missingCost: number }
export type MovementType = 'sale' | 'cancel' | 'return' | 'purchase' | 'purchase_cancel' | 'adjustment' | 'product_edit' | 'opening';
export const ADJUST_REASONS = ['count', 'damaged', 'expired', 'lost', 'gift', 'found', 'other'] as const;
export type AdjustReason = (typeof ADJUST_REASONS)[number];
export interface StockMovement {
  id: number;
  productId: number;
  variantId: number | null;
  type: MovementType;
  quantity: number;
  stockAfter: number | null;
  unitCost: number | null;
  referenceType: 'order' | 'purchase' | null;
  referenceId: number | null;
  reason: AdjustReason | null;
  note: string | null;
  createdAt: string;
  product?: { id: number; name: string; nameBn: string | null; sku: string | null } | null;
  variant?: { id: number; name: string } | null;
  admin?: { id: number; name: string } | null;
}
export interface Supplier { id: number; name: string; phone: string | null; email: string | null; address: string | null; note: string | null; isActive: boolean; due?: number }
export interface PurchaseItem { id: number; productId: number | null; variantId: number | null; productName: string; variantName: string | null; quantity: number; unitCost: number; lineTotal: number }
export interface Purchase {
  id: number;
  purchaseNumber: string;
  supplierId: number | null;
  supplier?: { id: number; name: string; phone?: string | null } | null;
  purchaseDate: string;
  status: 'received' | 'cancelled';
  subtotal: number;
  discount: number;
  shippingCost: number;
  total: number;
  paidAmount: number;
  due: number;
  reference: string | null;
  note: string | null;
  createdAt: string;
  admin?: { id: number; name: string } | null;
  items?: PurchaseItem[];
  payments?: FinanceTransaction[];
}
export interface PurchaseInput {
  supplierId?: number | null;
  purchaseDate?: string;
  reference?: string | null;
  note?: string | null;
  discount?: number;
  shippingCost?: number;
  items: { productId: number; variantId?: number | null; quantity: number; unitCost: number }[];
  payment?: { amount: number; accountId?: number | null };
}

export const inventoryApi = {
  stock: async (p: Params) => {
    const res = (await api.get<ApiResponse<StockRow[]>>('/admin/inventory/stock', { params: clean(p) })).data;
    const { summary, ...meta } = res.meta as Paginated<StockRow>['meta'] & { summary: StockSummary };
    return { rows: res.data, meta, summary };
  },
  adjust: (body: { productId: number; variantId?: number | null; quantity?: number; setTo?: number; reason: AdjustReason; note?: string | null }) =>
    post<StockMovement>('/admin/inventory/adjust', body),
  movements: (p: Params) => list<StockMovement>('/admin/inventory/movements', p),
  suppliers: (p: Params) => list<Supplier>('/admin/suppliers', p),
  purchases: (p: Params) => list<Purchase>('/admin/purchases', p),
  purchase: (id: number) => get<Purchase>(`/admin/purchases/${id}`),
  createPurchase: (body: PurchaseInput) => post<Purchase>('/admin/purchases', body),
  payPurchase: (id: number, body: { amount: number; accountId: number; date?: string; note?: string | null }) => post<Purchase>(`/admin/purchases/${id}/payments`, body),
  cancelPurchase: (id: number) => post<Purchase>(`/admin/purchases/${id}/cancel`),
};

// ── Accounts ──
export type FinanceAccountType = 'cash' | 'bank' | 'mobile';
export interface FinanceAccount { id: number; name: string; type: FinanceAccountType; accountNumber: string | null; openingBalance: number; balance: number; isActive: boolean; sortOrder: number; note: string | null }
export interface FinanceCategory { id: number; name: string; nameBn: string | null; type: 'income' | 'expense'; isActive: boolean }
export type TxType = 'income' | 'expense' | 'transfer';
export type TxSource = 'manual' | 'order' | 'order_refund' | 'purchase';
export interface FinanceTransaction {
  id: number;
  date: string;
  type: TxType;
  categoryId: number | null;
  accountId: number;
  toAccountId: number | null;
  amount: number;
  source: TxSource;
  referenceType: 'order' | 'purchase' | null;
  referenceId: number | null;
  note: string | null;
  category?: { id: number; name: string; nameBn: string | null; type: string } | null;
  account?: { id: number; name: string; type: FinanceAccountType } | null;
  toAccount?: { id: number; name: string; type: FinanceAccountType } | null;
  admin?: { id: number; name: string } | null;
}
export interface TransactionInput { date?: string; type: TxType; categoryId?: number | null; accountId: number; toAccountId?: number | null; amount: number; note?: string | null }
export interface PnlLine { categoryId: number | null; name: string; nameBn: string | null; amount: number }
export interface AccountsReport {
  period: { from: string; to: string };
  orders: number;
  sales: number;
  deliveryIncome: number;
  cogs: number;
  grossProfit: number;
  expenses: PnlLine[];
  expenseTotal: number;
  otherIncome: PnlLine[];
  otherIncomeTotal: number;
  netProfit: number;
  unitsWithoutCost: number;
  cashFlow: { in: number; out: number; bySource: Record<string, number> };
  accounts: { id: number; name: string; type: FinanceAccountType; balance: number; isActive: boolean }[];
  totalBalance: number;
  supplierDue: number;
}
export type PaymentAccounts = { cod: number | null; bkash: number | null; sslcommerz: number | null };

export const accountsApi = {
  accounts: () => list<FinanceAccount>('/admin/finance-accounts', {}),
  categories: (p: Params = {}) => list<FinanceCategory>('/admin/finance-categories', { limit: 100, ...p }),
  transactions: async (p: Params) => {
    const res = (await api.get<ApiResponse<FinanceTransaction[]>>('/admin/transactions', { params: clean(p) })).data;
    const { totals, ...meta } = res.meta as Paginated<FinanceTransaction>['meta'] & { totals: Record<TxType, number> };
    return { rows: res.data, meta, totals };
  },
  createTransaction: (body: TransactionInput) => post<FinanceTransaction>('/admin/transactions', body),
  updateTransaction: (id: number, body: Partial<TransactionInput>) => put<FinanceTransaction>(`/admin/transactions/${id}`, body),
  removeTransaction: (id: number) => del(`/admin/transactions/${id}`),
  report: (from: string, to: string) => get<AccountsReport>('/admin/accounts/report', { from, to }),
  paymentAccounts: () => get<PaymentAccounts>('/admin/accounts/payment-accounts'),
  setPaymentAccounts: (body: Partial<PaymentAccounts>) => put<PaymentAccounts>('/admin/accounts/payment-accounts', body),
  syncOrders: () => post<{ checked: number; income: number; refunds: number }>('/admin/accounts/sync-orders'),
};
