import { useEffect, useRef, useState } from 'react';
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import clsx from 'clsx';
import toast from 'react-hot-toast';
import {
  LayoutDashboard, ShoppingBag, Package, FolderTree, Tag, Star, Users, TicketPercent, Truck, Image, Newspaper,
  FileText, Settings, ShieldCheck, KeyRound, Menu, X, LogOut, UserCircle, ChevronDown, ChevronRight, Leaf, Megaphone, Facebook, Music2, Target, Network, PackageCheck, CreditCard, Warehouse, History, Contact, PieChart, ReceiptText, Wallet, Tags, LayoutGrid, ListOrdered, PhoneMissed, PanelsTopLeft, type LucideIcon,
} from 'lucide-react';
import { useAuthStore, hasPermission } from '../store/auth';
import { useUiStore } from '../store/ui';
import { authApi, incompleteApi } from '../api/services';
import { useQuery } from '@tanstack/react-query';
import { useT, type TKey } from '../i18n';
import { APP_NAME, PERMISSIONS as P } from '../lib/constants';

/** An item with `children` is an expandable menu (its `to` is the common path prefix of its pages). */
interface NavItem {
  to: string;
  label: TKey;
  icon: LucideIcon;
  permission?: string;
  children?: NavItem[];
  /** Menus: other path prefixes that also belong to this menu (keeps it open there). */
  alsoAt?: string[];
  /** Count shown next to the item (e.g. open incomplete orders). */
  badge?: 'incomplete';
  /** Highlight only on this exact path (not on its sub-pages). */
  end?: boolean;
}
interface NavGroup { label?: TKey; items: NavItem[] }

const NAV: NavGroup[] = [
  { items: [{ to: '/', label: 'nav.dashboard', icon: LayoutDashboard, permission: P.DASHBOARD }] },
  {
    label: 'nav.group.sales',
    items: [
      {
        to: '/orders',
        label: 'nav.orders',
        icon: ShoppingBag,
        alsoAt: ['/incomplete-orders'],
        badge: 'incomplete',
        children: [
          { to: '/orders', label: 'nav.allOrders', icon: ListOrdered, permission: P.ORDERS_VIEW },
          { to: '/incomplete-orders', label: 'nav.incompleteOrders', icon: PhoneMissed, permission: P.ORDERS_VIEW, badge: 'incomplete' },
        ],
      },
      { to: '/customers', label: 'nav.customers', icon: Users, permission: P.CUSTOMERS_VIEW },
      { to: '/reviews', label: 'nav.reviews', icon: Star, permission: P.REVIEWS },
    ],
  },
  {
    label: 'nav.group.catalog',
    items: [
      { to: '/products', label: 'nav.products', icon: Package, permission: P.PRODUCTS },
      { to: '/categories', label: 'nav.categories', icon: FolderTree, permission: P.CATEGORIES },
      { to: '/brands', label: 'nav.brands', icon: Tag, permission: P.BRANDS },
    ],
  },
  {
    label: 'nav.group.inventory',
    items: [
      { to: '/inventory', label: 'nav.stock', icon: Warehouse, permission: P.INVENTORY, end: true },
      { to: '/inventory/movements', label: 'nav.stockHistory', icon: History, permission: P.INVENTORY },
      { to: '/inventory/purchases', label: 'nav.purchases', icon: Truck, permission: P.INVENTORY },
      { to: '/inventory/suppliers', label: 'nav.suppliers', icon: Contact, permission: P.INVENTORY },
    ],
  },
  {
    label: 'nav.group.accounts',
    items: [
      { to: '/accounts', label: 'nav.accountsOverview', icon: PieChart, permission: P.ACCOUNTS, end: true },
      { to: '/accounts/transactions', label: 'nav.transactions', icon: ReceiptText, permission: P.ACCOUNTS },
      { to: '/accounts/money-accounts', label: 'nav.moneyAccounts', icon: Wallet, permission: P.ACCOUNTS },
      { to: '/accounts/categories', label: 'nav.financeCategories', icon: Tags, permission: P.ACCOUNTS },
    ],
  },
  {
    label: 'nav.group.marketing',
    items: [
      { to: '/coupons', label: 'nav.coupons', icon: TicketPercent, permission: P.COUPONS },
      { to: '/banners', label: 'nav.banners', icon: Image, permission: P.BANNERS },
      { to: '/landing-pages', label: 'nav.landingPages', icon: PanelsTopLeft, permission: P.MARKETING },
      {
        to: '/marketing',
        label: 'nav.marketingTools',
        icon: Megaphone,
        children: [
          { to: '/marketing/facebook', label: 'nav.facebookPixel', icon: Facebook, permission: P.MARKETING },
          { to: '/marketing/facebook-catalog', label: 'nav.facebookCatalog', icon: LayoutGrid, permission: P.MARKETING },
          { to: '/marketing/tiktok', label: 'nav.tiktokPixel', icon: Music2, permission: P.MARKETING },
          { to: '/marketing/google', label: 'nav.googleAds', icon: Target, permission: P.MARKETING },
        ],
      },
    ],
  },
  {
    label: 'nav.group.content',
    items: [
      { to: '/blog', label: 'nav.blog', icon: Newspaper, permission: P.BLOG },
      { to: '/pages', label: 'nav.pages', icon: FileText, permission: P.PAGES },
    ],
  },
  {
    label: 'nav.group.system',
    items: [
      { to: '/delivery-zones', label: 'nav.deliveryZones', icon: Truck, permission: P.ZONES },
      { to: '/settings', label: 'nav.settings', icon: Settings, permission: P.SETTINGS },
      {
        to: '/api-gateway',
        label: 'nav.apiGateway',
        icon: Network,
        children: [
          { to: '/api-gateway/payments', label: 'nav.paymentGateway', icon: CreditCard, permission: P.API_GATEWAY },
          { to: '/api-gateway/couriers', label: 'nav.courierApi', icon: PackageCheck, permission: P.API_GATEWAY },
        ],
      },
      { to: '/admins', label: 'nav.admins', icon: ShieldCheck, permission: P.ADMINS },
      { to: '/roles', label: 'nav.roles', icon: KeyRound, permission: P.ADMINS },
    ],
  },
];

const linkClass = ({ isActive }: { isActive: boolean }) =>
  clsx(
    'flex items-center gap-3 rounded-lg px-3 py-2 text-sm transition',
    isActive ? 'bg-white/15 font-medium text-white' : 'text-brand-100/80 hover:bg-white/10 hover:text-white',
  );

/** Expandable menu: opens on click, and stays open while one of its pages is showing. */
function Badge({ n }: { n: number }) {
  return <span className="ml-auto rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-bold leading-none text-gray-900" data-testid="nav-badge">{n > 99 ? '99+' : n}</span>;
}

function NavMenu({ item, children, badges }: { item: NavItem; children: NavItem[]; badges: Partial<Record<NonNullable<NavItem['badge']>, number>> }) {
  const { t } = useT();
  const { pathname } = useLocation();
  const toggle = useUiStore((s) => s.toggleSidebar);
  const inside = [item.to, ...(item.alsoAt ?? [])].some((p) => pathname.startsWith(p));
  const [open, setOpen] = useState(inside);
  useEffect(() => {
    if (inside) setOpen(true);
  }, [inside]);

  return (
    <li>
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        className={clsx('flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm transition', inside ? 'text-white' : 'text-brand-100/80 hover:bg-white/10 hover:text-white')}
      >
        <item.icon className="h-4 w-4 shrink-0" />
        <span className="flex-1 text-left">{t(item.label)}</span>
        {!open && item.badge && badges[item.badge] ? <Badge n={badges[item.badge]!} /> : null}
        <ChevronRight className={clsx('h-4 w-4 transition', open && 'rotate-90')} />
      </button>
      {open && (
        <ul className="ml-5 mt-0.5 space-y-0.5 border-l border-white/10 pl-2">
          {children.map((child) => (
            <li key={child.to}>
              <NavLink to={child.to} onClick={() => toggle(false)} className={linkClass}>
                <child.icon className="h-4 w-4 shrink-0" />
                {t(child.label)}
                {child.badge && badges[child.badge] ? <Badge n={badges[child.badge]!} /> : null}
              </NavLink>
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Sidebar() {
  const { t } = useT();
  const admin = useAuthStore((s) => s.admin);
  const toggle = useUiStore((s) => s.toggleSidebar);
  // Menus show only the pages this admin may open, and disappear when there are none.
  const visibleChildren = (i: NavItem) => (i.children ?? []).filter((c) => hasPermission(admin, c.permission));
  const visible = (i: NavItem) => (i.children ? visibleChildren(i).length > 0 : hasPermission(admin, i.permission));
  // Open incomplete orders (checkouts left after typing a phone number), refreshed every minute.
  const incomplete = useQuery({
    queryKey: ['incomplete-orders', 'counts'],
    queryFn: incompleteApi.counts,
    enabled: hasPermission(admin, P.ORDERS_VIEW),
    refetchInterval: 60_000,
  });
  const badges = { incomplete: incomplete.data?.open ?? 0 };

  return (
    <nav className="flex h-full flex-col">
      <div className="flex h-16 items-center gap-2 border-b border-brand-800/40 px-5">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-brand-500/30"><Leaf className="h-5 w-5 text-brand-100" /></span>
        <span className="truncate font-semibold text-white">{APP_NAME}</span>
      </div>
      <div className="flex-1 space-y-5 overflow-y-auto px-3 py-4">
        {NAV.map((group, gi) => {
          const items = group.items.filter(visible);
          if (!items.length) return null;
          return (
            <div key={gi}>
              {group.label && <p className="mb-1 px-3 text-[11px] font-semibold uppercase tracking-wider text-brand-300/70">{t(group.label)}</p>}
              <ul className="space-y-0.5">
                {items.map((item) =>
                  item.children ? (
                    <NavMenu key={item.to} item={item} children={visibleChildren(item)} badges={badges} />
                  ) : (
                    <li key={item.to}>
                      <NavLink to={item.to} end={item.end || item.to === '/'} onClick={() => toggle(false)} className={linkClass}>
                        <item.icon className="h-4 w-4 shrink-0" />
                        {t(item.label)}
                      </NavLink>
                    </li>
                  ),
                )}
              </ul>
            </div>
          );
        })}
      </div>
    </nav>
  );
}

function UserMenu() {
  const { t } = useT();
  const navigate = useNavigate();
  const { admin, clear } = useAuthStore();
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => ref.current && !ref.current.contains(e.target as Node) && setOpen(false);
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  async function logout() {
    try {
      await authApi.logout();
    } catch {
      /* ignore */
    }
    clear();
    toast.success(t('auth.loggedOut'));
    navigate('/login', { replace: true });
  }

  return (
    <div className="relative" ref={ref}>
      <button type="button" onClick={() => setOpen((o) => !o)} className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-100">
        <span className="flex h-8 w-8 items-center justify-center rounded-full bg-brand-100 text-sm font-semibold text-brand-800">
          {admin?.name?.[0]?.toUpperCase()}
        </span>
        <span className="hidden text-left sm:block">
          <span className="block text-sm font-medium leading-4 text-gray-800">{admin?.name}</span>
          <span className="block text-xs text-gray-500">{admin?.role?.displayName}</span>
        </span>
        <ChevronDown className="h-4 w-4 text-gray-400" />
      </button>
      {open && (
        <div className="absolute right-0 z-30 mt-2 w-48 overflow-hidden rounded-xl border border-gray-100 bg-white py-1 shadow-lg">
          <button type="button" onClick={() => { setOpen(false); navigate('/profile'); }} className="flex w-full items-center gap-2 px-4 py-2 text-sm text-gray-700 hover:bg-gray-50">
            <UserCircle className="h-4 w-4" /> {t('nav.profile')}
          </button>
          <button type="button" onClick={logout} className="flex w-full items-center gap-2 px-4 py-2 text-sm text-red-600 hover:bg-red-50">
            <LogOut className="h-4 w-4" /> {t('auth.logout')}
          </button>
        </div>
      )}
    </div>
  );
}

export default function AdminLayout() {
  const { sidebarOpen, toggleSidebar, lang, setLang } = useUiStore();
  const location = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [location.pathname]);

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside className="fixed inset-y-0 left-0 z-30 hidden w-64 bg-brand-900 lg:block">
        <Sidebar />
      </aside>

      {/* Mobile drawer */}
      {sidebarOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-black/40" onClick={() => toggleSidebar(false)} />
          <aside className="absolute inset-y-0 left-0 w-72 bg-brand-900 shadow-xl">
            <button type="button" onClick={() => toggleSidebar(false)} className="absolute right-3 top-4 rounded p-1 text-white/80 hover:bg-white/10" aria-label="Close menu">
              <X className="h-5 w-5" />
            </button>
            <Sidebar />
          </aside>
        </div>
      )}

      <div className="lg:pl-64">
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-gray-200 bg-white/90 px-4 backdrop-blur sm:px-6">
          <button type="button" onClick={() => toggleSidebar()} className="rounded-lg p-2 text-gray-600 hover:bg-gray-100 lg:hidden" aria-label="Open menu">
            <Menu className="h-5 w-5" />
          </button>
          <div className="flex-1" />
          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-lg border border-gray-200 text-xs font-medium">
              {(['bn', 'en'] as const).map((l) => (
                <button key={l} type="button" onClick={() => setLang(l)} className={clsx('px-2.5 py-1.5', lang === l ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-50')}>
                  {l === 'bn' ? 'বাংলা' : 'EN'}
                </button>
              ))}
            </div>
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
