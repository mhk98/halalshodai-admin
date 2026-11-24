import { lazy, Suspense, type ReactNode } from 'react';
import { createBrowserRouter, Link } from 'react-router-dom';
import AdminLayout from '../layouts/AdminLayout';
import { RequireAuth, RequirePermission } from './guards';
import { PageLoader } from '../components/ui';
import { PERMISSIONS as P } from '../lib/constants';
import LoginPage from '../pages/LoginPage';
import { resources } from '../pages/resources/configs';

// Route-level code splitting keeps the initial bundle small.
const DashboardPage = lazy(() => import('../pages/DashboardPage'));
const ProductListPage = lazy(() => import('../pages/products/ProductListPage'));
const ProductFormPage = lazy(() => import('../pages/products/ProductFormPage'));
const CategoriesPage = lazy(() => import('../pages/CategoriesPage'));
const OrderListPage = lazy(() => import('../pages/orders/OrderListPage'));
const OrderDetailPage = lazy(() => import('../pages/orders/OrderDetailPage'));
const OrderPrintPage = lazy(() => import('../pages/orders/OrderPrintPage'));
const OrderStickerPage = lazy(() => import('../pages/orders/OrderStickerPage'));
const IncompleteOrdersPage = lazy(() => import('../pages/orders/IncompleteOrdersPage'));
const CustomerListPage = lazy(() => import('../pages/customers/CustomerListPage'));
const CustomerDetailPage = lazy(() => import('../pages/customers/CustomerDetailPage'));
const ReviewsPage = lazy(() => import('../pages/ReviewsPage'));
const ResourcePage = lazy(() => import('../pages/resources/ResourcePage'));
const SettingsPage = lazy(() => import('../pages/SettingsPage'));
const AdminUsersPage = lazy(() => import('../pages/AdminUsersPage'));
const RolesPage = lazy(() => import('../pages/RolesPage'));
const ProfilePage = lazy(() => import('../pages/ProfilePage'));
const ServerPixelPage = lazy(() => import('../pages/marketing/ServerPixelPage'));
const GoogleAdsPage = lazy(() => import('../pages/marketing/GoogleAdsPage'));
const FacebookCatalogPage = lazy(() => import('../pages/marketing/FacebookCatalogPage'));
const CourierApiPage = lazy(() => import('../pages/api-gateway/CourierApiPage'));
const PaymentGatewayPage = lazy(() => import('../pages/api-gateway/PaymentGatewayPage'));
const StockPage = lazy(() => import('../pages/inventory/StockPage'));
const MovementsPage = lazy(() => import('../pages/inventory/MovementsPage'));
const PurchaseListPage = lazy(() => import('../pages/inventory/PurchaseListPage'));
const PurchaseFormPage = lazy(() => import('../pages/inventory/PurchaseFormPage'));
const AccountsOverviewPage = lazy(() => import('../pages/accounts/AccountsOverviewPage'));
const TransactionsPage = lazy(() => import('../pages/accounts/TransactionsPage'));
const LandingListPage = lazy(() => import('../pages/landing/LandingListPage'));
const LandingFormPage = lazy(() => import('../pages/landing/LandingFormPage'));

const page = (el: ReactNode, permission?: string | string[]) => (
  <Suspense fallback={<PageLoader />}>
    <RequirePermission permission={permission}>{el}</RequirePermission>
  </Suspense>
);

function NotFound() {
  return (
    <div className="flex min-h-[50vh] flex-col items-center justify-center text-center">
      <p className="text-5xl font-bold text-brand-600">404</p>
      <Link to="/" className="mt-4 text-sm text-brand-700 underline">Dashboard</Link>
    </div>
  );
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  {
    element: <RequireAuth />,
    children: [
      // Printable invoice renders without the admin chrome.
      { path: '/orders/:id/print', element: page(<OrderPrintPage />, P.ORDERS_VIEW) },
      { path: '/orders/stickers', element: page(<OrderStickerPage />, P.ORDERS_VIEW) },
      {
        element: <AdminLayout />,
        children: [
          { index: true, element: page(<DashboardPage />, P.DASHBOARD) },
          { path: 'products', element: page(<ProductListPage />, P.PRODUCTS) },
          { path: 'products/new', element: page(<ProductFormPage />, P.PRODUCTS) },
          { path: 'products/:id', element: page(<ProductFormPage />, P.PRODUCTS) },
          { path: 'categories', element: page(<CategoriesPage />, P.CATEGORIES) },
          { path: 'orders', element: page(<OrderListPage />, P.ORDERS_VIEW) },
          { path: 'incomplete-orders', element: page(<IncompleteOrdersPage />, P.ORDERS_VIEW) },
          { path: 'orders/:id', element: page(<OrderDetailPage />, P.ORDERS_VIEW) },
          { path: 'customers', element: page(<CustomerListPage />, P.CUSTOMERS_VIEW) },
          { path: 'customers/:id', element: page(<CustomerDetailPage />, P.CUSTOMERS_VIEW) },
          { path: 'reviews', element: page(<ReviewsPage />, P.REVIEWS) },
          { path: 'inventory', element: page(<StockPage />, P.INVENTORY) },
          { path: 'inventory/movements', element: page(<MovementsPage />, P.INVENTORY) },
          { path: 'inventory/purchases', element: page(<PurchaseListPage />, P.INVENTORY) },
          { path: 'inventory/purchases/new', element: page(<PurchaseFormPage />, P.INVENTORY) },
          { path: 'accounts', element: page(<AccountsOverviewPage />, P.ACCOUNTS) },
          { path: 'accounts/transactions', element: page(<TransactionsPage />, P.ACCOUNTS) },
          ...resources.map((r) => ({ path: r.route, element: page(<ResourcePage key={r.route} config={r} />, r.permission) })),
          { path: 'settings', element: page(<SettingsPage />, P.SETTINGS) },
          { path: 'marketing/facebook', element: page(<ServerPixelPage key="facebook" platform="facebook" />, P.MARKETING) },
          { path: 'marketing/tiktok', element: page(<ServerPixelPage key="tiktok" platform="tiktok" />, P.MARKETING) },
          { path: 'marketing/google', element: page(<GoogleAdsPage />, P.MARKETING) },
          { path: 'marketing/facebook-catalog', element: page(<FacebookCatalogPage />, P.MARKETING) },
          { path: 'landing-pages', element: page(<LandingListPage />, P.MARKETING) },
          { path: 'landing-pages/new', element: page(<LandingFormPage key="new" />, P.MARKETING) },
          { path: 'landing-pages/:id', element: page(<LandingFormPage />, P.MARKETING) },
          { path: 'api-gateway/couriers', element: page(<CourierApiPage />, P.API_GATEWAY) },
          { path: 'api-gateway/payments', element: page(<PaymentGatewayPage />, P.API_GATEWAY) },
          { path: 'admins', element: page(<AdminUsersPage />, P.ADMINS) },
          { path: 'roles', element: page(<RolesPage />, P.ADMINS) },
          { path: 'profile', element: page(<ProfilePage />) },
          { path: '*', element: <NotFound /> },
        ],
      },
    ],
  },
]);
