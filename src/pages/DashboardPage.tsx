import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { AlertTriangle, Banknote, ShoppingBag, Users, Clock, type LucideIcon } from 'lucide-react';
import clsx from 'clsx';
import { dashboardApi } from '../api/services';
import { useT, type TKey } from '../i18n';
import { formatDate, formatMoney, formatNumber } from '../lib/format';
import { Card, PageHeader, PageLoader, Badge, EmptyState } from '../components/ui';
import { OrderStatusBadge } from '../components/StatusBadge';
import { ORDER_STATUSES } from '../lib/constants';

const RANGES = ['7d', '30d', '90d', '12m'] as const;

function Kpi({ icon: Icon, label, value, sub, tone = 'brand' }: { icon: LucideIcon; label: string; value: string; sub?: string; tone?: 'brand' | 'honey' | 'earth' | 'sky' }) {
  const tones = { brand: 'bg-brand-100 text-brand-700', honey: 'bg-amber-100 text-amber-700', earth: 'bg-earth-100 text-earth-700', sky: 'bg-sky-100 text-sky-700' };
  return (
    <div className="rounded-xl border border-gray-100 bg-white p-4 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <p className="text-sm text-gray-500">{label}</p>
          <p className="mt-1 truncate text-2xl font-semibold text-gray-900">{value}</p>
          {sub && <p className="mt-0.5 text-xs text-gray-500">{sub}</p>}
        </div>
        <span className={clsx('flex h-10 w-10 shrink-0 items-center justify-center rounded-lg', tones[tone])}><Icon className="h-5 w-5" /></span>
      </div>
    </div>
  );
}

export default function DashboardPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const [range, setRange] = useState<(typeof RANGES)[number]>('30d');

  const summary = useQuery({ queryKey: ['dashboard', 'summary'], queryFn: dashboardApi.summary, refetchInterval: 60_000 });
  const sales = useQuery({ queryKey: ['dashboard', 'sales', range], queryFn: () => dashboardApi.sales(range) });
  const top = useQuery({ queryKey: ['dashboard', 'top', range], queryFn: () => dashboardApi.topProducts(range) });

  if (summary.isLoading) return <PageLoader />;
  const s = summary.data;
  if (!s) return null;

  const labelFor = (d: string) =>
    sales.data?.unit === 'month'
      ? new Date(`${d}-01`).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { month: 'short' })
      : new Date(d).toLocaleDateString(lang === 'bn' ? 'bn-BD' : 'en-US', { day: 'numeric', month: 'short' });

  return (
    <div className="space-y-6">
      <PageHeader title={t('nav.dashboard')} subtitle={t('dashboard.subtitle')} />

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <Kpi icon={Banknote} label={t('dashboard.todayRevenue')} value={formatMoney(s.today.revenue, lang)} sub={t('dashboard.yesterday', { v: formatMoney(s.yesterday.revenue, lang) })} />
        <Kpi icon={ShoppingBag} tone="honey" label={t('dashboard.todayOrders')} value={formatNumber(s.today.orders, lang)} sub={t('dashboard.yesterday', { v: formatNumber(s.yesterday.orders, lang) })} />
        <Kpi icon={Banknote} tone="earth" label={t('dashboard.monthRevenue')} value={formatMoney(s.thisMonth.revenue, lang)} sub={t('dashboard.ordersCount', { n: formatNumber(s.thisMonth.orders, lang) })} />
        <Kpi icon={Users} tone="sky" label={t('dashboard.customers')} value={formatNumber(s.totals.customers, lang)} sub={t('dashboard.newThisMonth', { n: formatNumber(s.totals.newCustomersThisMonth, lang) })} />
      </div>

      {(s.totals.pendingOrders > 0 || s.totals.pendingReviews > 0) && (
        <div className="flex flex-wrap gap-3">
          {s.totals.pendingOrders > 0 && (
            <Link to="/orders?status=pending" className="inline-flex items-center gap-2 rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800 ring-1 ring-amber-200 hover:bg-amber-100">
              <Clock className="h-4 w-4" /> {t('dashboard.pendingOrders', { n: formatNumber(s.totals.pendingOrders, lang) })}
            </Link>
          )}
          {s.totals.pendingReviews > 0 && (
            <Link to="/reviews?status=pending" className="inline-flex items-center gap-2 rounded-lg bg-sky-50 px-3 py-2 text-sm text-sky-800 ring-1 ring-sky-200 hover:bg-sky-100">
              <Clock className="h-4 w-4" /> {t('dashboard.pendingReviews', { n: formatNumber(s.totals.pendingReviews, lang) })}
            </Link>
          )}
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card
          className="xl:col-span-2"
          title={t('dashboard.salesChart')}
          actions={
            <div className="flex overflow-hidden rounded-lg border border-gray-200 text-xs">
              {RANGES.map((r) => (
                <button key={r} type="button" onClick={() => setRange(r)} className={clsx('px-2.5 py-1', r === range ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-50')}>
                  {t(`range.${r}` as TKey)}
                </button>
              ))}
            </div>
          }
        >
          <div className="mb-3 flex gap-6 text-sm">
            <span>{t('dashboard.revenue')}: <strong>{formatMoney(sales.data?.totals.revenue, lang)}</strong></span>
            <span>{t('dashboard.orders')}: <strong>{formatNumber(sales.data?.totals.orders, lang)}</strong></span>
          </div>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={sales.data?.series ?? []} margin={{ left: 0, right: 8, top: 8 }}>
                <defs>
                  <linearGradient id="rev" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#478a40" stopOpacity={0.35} />
                    <stop offset="100%" stopColor="#478a40" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="#eef2ee" />
                <XAxis dataKey="date" tickFormatter={labelFor} tick={{ fontSize: 11 }} minTickGap={16} />
                <YAxis yAxisId="rev" tick={{ fontSize: 11 }} width={56} tickFormatter={(v) => `৳${Number(v) >= 1000 ? `${Math.round(v / 1000)}k` : v}`} />
                <YAxis yAxisId="ord" orientation="right" tick={{ fontSize: 11 }} width={30} allowDecimals={false} />
                <Tooltip
                  labelFormatter={(d) => labelFor(String(d))}
                  formatter={(v: number, name) => (name === 'revenue' ? [formatMoney(v, lang), t('dashboard.revenue')] : [formatNumber(v, lang), t('dashboard.orders')])}
                />
                <Area yAxisId="rev" type="monotone" dataKey="revenue" stroke="#136a3a" strokeWidth={2} fill="url(#rev)" />
                <Area yAxisId="ord" type="monotone" dataKey="orders" stroke="#e9a21b" strokeWidth={2} fill="transparent" />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </Card>

        <Card title={t('dashboard.ordersByStatus')}>
          <div className="h-72">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={ORDER_STATUSES.map((st) => ({ status: t(`status.${st}` as TKey), count: s.ordersByStatus[st] ?? 0, key: st }))} layout="vertical" margin={{ left: 8 }}>
                <XAxis type="number" hide allowDecimals={false} />
                <YAxis type="category" dataKey="status" width={80} tick={{ fontSize: 12 }} />
                <Tooltip formatter={(v: number) => formatNumber(v, lang)} />
                <Bar dataKey="count" fill="#67a65f" radius={[0, 4, 4, 0]} onClick={(d: { key?: string }) => d.key && navigate(`/orders?status=${d.key}`)} cursor="pointer" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-3">
        <Card title={t('dashboard.recentOrders')} className="xl:col-span-2" actions={<Link to="/orders" className="text-sm text-brand-700 hover:underline">{t('common.viewAll')}</Link>} bodyClassName="p-0">
          <ul className="divide-y divide-gray-100">
            {s.recentOrders.map((o) => (
              <li key={o.id}>
                <Link to={`/orders/${o.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-gray-50">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-medium text-gray-800">{o.orderNumber} · {o.customerName}</p>
                    <p className="text-xs text-gray-500">{formatDate(o.createdAt, lang)}</p>
                  </div>
                  <div className="flex shrink-0 items-center gap-3">
                    <span className="text-sm font-semibold">{formatMoney(o.total, lang)}</span>
                    <OrderStatusBadge status={o.status} />
                  </div>
                </Link>
              </li>
            ))}
          </ul>
          {!s.recentOrders.length && <EmptyState title={t('common.noData')} />}
        </Card>

        <div className="space-y-6">
          <Card title={<span className="flex items-center gap-2"><AlertTriangle className="h-4 w-4 text-amber-500" />{t('dashboard.lowStock')}</span>} bodyClassName="p-0">
            {s.lowStock.length ? (
              <ul className="divide-y divide-gray-100">
                {s.lowStock.slice(0, 8).map((item) => (
                  <li key={`${item.productId}-${item.variantId}`}>
                    <Link to={`/products/${item.productId}`} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm hover:bg-gray-50">
                      <span className="truncate text-gray-700">{item.name}</span>
                      <Badge color={item.stock === 0 ? 'red' : 'yellow'}>{formatNumber(item.stock, lang)}</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="px-5 py-4 text-sm text-gray-500">{t('dashboard.stockOk')}</p>
            )}
          </Card>

          <Card title={t('dashboard.topProducts')} bodyClassName="p-0">
            <ul className="divide-y divide-gray-100">
              {(top.data ?? []).slice(0, 6).map((p, i) => (
                <li key={p.productId ?? i} className="flex items-center justify-between gap-2 px-5 py-2.5 text-sm">
                  <span className="truncate text-gray-700">{i + 1}. {p.name}</span>
                  <span className="shrink-0 text-gray-500">{t('dashboard.sold', { n: formatNumber(p.quantity, lang) })}</span>
                </li>
              ))}
            </ul>
            {!top.data?.length && <p className="px-5 py-4 text-sm text-gray-500">{t('common.noData')}</p>}
          </Card>
        </div>
      </div>
    </div>
  );
}
