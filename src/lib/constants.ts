import type { OrderStatus } from '../types';

export const APP_NAME = import.meta.env.VITE_APP_NAME || '[YOUR_BRAND] Admin';

/** Storefront base URL, used for "view in store" links. */
export const STORE_URL = (import.meta.env.VITE_STORE_URL || 'https://halalshodai.xyz').replace(/\/$/, '');

/** Mirrors the backend ORDER_STATUS_FLOW (duplicated on purpose: no shared code between projects). */
export const ORDER_STATUS_FLOW: Record<OrderStatus, OrderStatus[]> = {
  pending: ['confirmed', 'cancelled'],
  confirmed: ['processing', 'cancelled'],
  processing: ['shipped', 'cancelled'],
  shipped: ['delivered', 'returned'],
  delivered: ['returned'],
  cancelled: [],
  returned: [],
};

/**
 * Statuses staff may set by hand (mirrors the backend rules): up to "processing" or cancel.
 * "Shipped" only comes from sending to a courier; a parcel booked through a courier API then follows
 * the courier (delivered / returned). Parcels handed over by hand are closed by staff.
 */
export function manualNextStatuses(order: { status: OrderStatus; courierBooking?: unknown }): OrderStatus[] {
  const next = ORDER_STATUS_FLOW[order.status].filter((s) => s !== 'shipped');
  if (order.courierBooking && (order.status === 'shipped' || order.status === 'delivered')) return [];
  return next;
}

/** Statuses whose order can be changed right in the order list. */
export const INLINE_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'processing'];

export const ORDER_STATUSES: OrderStatus[] = ['pending', 'confirmed', 'processing', 'shipped', 'delivered', 'cancelled', 'returned'];

export const PERMISSIONS = {
  DASHBOARD: 'dashboard.view',
  PRODUCTS: 'products.manage',
  CATEGORIES: 'categories.manage',
  BRANDS: 'brands.manage',
  ORDERS_VIEW: 'orders.view',
  ORDERS_MANAGE: 'orders.manage',
  CUSTOMERS_VIEW: 'customers.view',
  CUSTOMERS_MANAGE: 'customers.manage',
  REVIEWS: 'reviews.manage',
  COUPONS: 'coupons.manage',
  ZONES: 'delivery_zones.manage',
  BANNERS: 'banners.manage',
  BLOG: 'blog.manage',
  PAGES: 'pages.manage',
  SETTINGS: 'settings.manage',
  MARKETING: 'marketing.manage',
  API_GATEWAY: 'api_gateway.manage',
  INVENTORY: 'inventory.manage',
  ACCOUNTS: 'accounts.manage',
  ADMINS: 'admins.manage',
} as const;

export const COURIERS = ['Steadfast', 'Pathao', 'RedX', 'Paperfly', 'Sundarban Courier', 'SA Paribahan'];
