import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { AlertTriangle, Banknote, HandCoins, Landmark, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { accountsApi, type PaymentAccounts, type PnlLine } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { formatMoney, formatNumber } from '../../lib/format';
import { Button, Card, Input, PageHeader, PageLoader, Select } from '../../components/ui';
import { StatTile } from '../inventory/StatTile';

type Preset = 'thisMonth' | 'lastMonth' | 'thisYear' | 'custom';
const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

function rangeOf(p: Exclude<Preset, 'custom'>) {
  const now = new Date();
  if (p === 'thisMonth') return { from: iso(new Date(now.getFullYear(), now.getMonth(), 1)), to: iso(now) };
  if (p === 'lastMonth') return { from: iso(new Date(now.getFullYear(), now.getMonth() - 1, 1)), to: iso(new Date(now.getFullYear(), now.getMonth(), 0)) };
  return { from: iso(new Date(now.getFullYear(), 0, 1)), to: iso(now) };
}

export default function AccountsOverviewPage() {
  const { t, lang } = useT();
  const [preset, setPreset] = useState<Preset>('thisMonth');
  const [range, setRange] = useState(rangeOf('thisMonth'));

  const report = useQuery({ queryKey: ['accounts', 'report', range], queryFn: () => accountsApi.report(range.from, range.to) });
  const r = report.data;
  const money = (n: number) => formatMoney(n, lang);
  const name = (l: PnlLine) => (lang === 'bn' && l.nameBn ? l.nameBn : l.name);

  const choose = (p: Preset) => {
    setPreset(p);
    if (p !== 'custom') setRange(rangeOf(p));
  };

  return (
    <div className="space-y-5">
      <PageHeader title={t('nav.accountsOverview')} subtitle={t('acc.subtitle')} />

      <div className="flex flex-wrap items-center gap-2">
        {(['thisMonth', 'lastMonth', 'thisYear', 'custom'] as const).map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => choose(p)}
            className={clsx('rounded-full border px-3 py-1.5 text-sm', preset === p ? 'border-brand-600 bg-brand-600 text-white' : 'border-gray-200 bg-white text-gray-700 hover:bg-gray-50')}
          >
            {t(`acc.${p}` as TKey)}
          </button>
        ))}
        {preset === 'custom' && (
          <div className="flex items-center gap-2">
            <Input type="date" className="w-40" value={range.from} max={range.to} onChange={(e) => e.target.value && setRange((x) => ({ ...x, from: e.target.value }))} />
            <span className="text-gray-400">–</span>
            <Input type="date" className="w-40" value={range.to} min={range.from} onChange={(e) => e.target.value && setRange((x) => ({ ...x, to: e.target.value }))} />
          </div>
        )}
      </div>

      {!r ? <PageLoader /> : (
        <>
          <div className="grid grid-cols-2 gap-3 lg:grid-cols-5">
            <StatTile icon={r.netProfit >= 0 ? TrendingUp : TrendingDown} label={t('acc.netProfit')} value={money(r.netProfit)} tone={r.netProfit >= 0 ? 'good' : 'bad'} />
            <StatTile icon={Banknote} label={t('acc.sales')} value={money(r.sales)} sub={`${formatNumber(r.orders, lang)} ✓`} />
            <StatTile icon={HandCoins} label={t('acc.expenses')} value={money(r.expenseTotal)} />
            <StatTile icon={Landmark} label={t('acc.balance')} value={money(r.totalBalance)} tone={r.totalBalance < 0 ? 'bad' : undefined} />
            <StatTile icon={AlertTriangle} label={t('acc.supplierDue')} value={money(r.supplierDue)} tone={r.supplierDue > 0 ? 'warn' : undefined} />
          </div>

          {r.unitsWithoutCost > 0 && (
            <p className="flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />{t('acc.noCost', { n: formatNumber(r.unitsWithoutCost, lang) })}
            </p>
          )}

          <div className="grid gap-5 lg:grid-cols-3">
            <Card title={t('acc.pnl')} className="lg:col-span-2">
              <dl className="space-y-2 text-sm">
                <Line label={t('acc.pnl.sales', { n: formatNumber(r.orders, lang) })} value={money(r.sales)} />
                <Line label={t('acc.pnl.delivery')} value={money(r.deliveryIncome)} />
                <Line label={t('acc.pnl.cogs')} value={`− ${money(r.cogs)}`} />
                <Line label={t('acc.pnl.gross')} value={money(r.grossProfit)} strong border />
                <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{t('acc.pnl.expenses')}</p>
                {r.expenses.length ? r.expenses.map((e) => <Line key={`e${e.categoryId}`} label={name(e)} value={`− ${money(e.amount)}`} indent />) : <p className="pl-3 text-gray-400">{t('acc.pnl.none')}</p>}
                {r.otherIncome.length > 0 && (
                  <>
                    <p className="pt-2 text-xs font-semibold uppercase tracking-wide text-gray-500">{t('acc.pnl.otherIncome')}</p>
                    {r.otherIncome.map((e) => <Line key={`i${e.categoryId}`} label={name(e)} value={money(e.amount)} indent />)}
                  </>
                )}
                <Line label={t('acc.pnl.net')} value={money(r.netProfit)} strong border tone={r.netProfit >= 0 ? 'good' : 'bad'} />
              </dl>
              <p className="mt-4 text-xs text-gray-500">{t('acc.pnl.hint')}</p>
            </Card>

            <div className="space-y-5">
              <Card title={t('acc.accounts')} actions={<Link to="/accounts/money-accounts" className="text-xs font-medium text-brand-700 hover:underline">{t('common.edit')}</Link>}>
                <ul className="space-y-2 text-sm">
                  {r.accounts.filter((a) => a.isActive || a.balance !== 0).map((a) => (
                    <li key={a.id} className="flex justify-between gap-3">
                      <Link to={`/accounts/transactions?accountId=${a.id}`} className="text-gray-700 hover:text-brand-700">{a.name}</Link>
                      <span className={clsx('font-medium', a.balance < 0 ? 'text-red-600' : 'text-gray-900')}>{money(a.balance)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between gap-3 border-t pt-2 font-semibold"><span>{t('pur.total')}</span><span>{money(r.totalBalance)}</span></li>
                </ul>
              </Card>
              <Card title={t('acc.cashFlow')}>
                <ul className="space-y-1.5 text-sm">
                  {Object.entries(r.cashFlow.bySource).map(([k, v]) => (
                    <li key={k} className="flex justify-between gap-3">
                      <span className="text-gray-600">{t(`acc.src.${k}` as TKey)}</span>
                      <span className={k.startsWith('income') ? 'text-green-700' : 'text-red-600'}>{k.startsWith('income') ? '+' : '−'} {money(v)}</span>
                    </li>
                  ))}
                  <li className="flex justify-between gap-3 border-t pt-2 font-semibold">
                    <span>{t('tx.net')}</span><span>{money(r.cashFlow.in - r.cashFlow.out)}</span>
                  </li>
                </ul>
              </Card>
            </div>
          </div>
        </>
      )}

      <OrderAccountsCard />
    </div>
  );
}

function Line({ label, value, strong, border, indent, tone }: { label: string; value: string; strong?: boolean; border?: boolean; indent?: boolean; tone?: 'good' | 'bad' }) {
  return (
    <div className={clsx('flex justify-between gap-4', border && 'border-t pt-2', indent && 'pl-3')}>
      <dt className={clsx(strong ? 'font-semibold text-gray-900' : 'text-gray-600')}>{label}</dt>
      <dd className={clsx(strong && 'font-semibold', tone === 'good' ? 'text-green-700' : tone === 'bad' ? 'text-red-600' : 'text-gray-900')}>{value}</dd>
    </div>
  );
}

/** Which account receives order payments per method, and back-filling past orders. */
function OrderAccountsCard() {
  const { t } = useT();
  const qc = useQueryClient();
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: accountsApi.accounts });
  const saved = useQuery({ queryKey: ['accounts', 'payment-accounts'], queryFn: accountsApi.paymentAccounts });
  const [map, setMap] = useState<PaymentAccounts>({ cod: null, bkash: null, sslcommerz: null });
  const [busy, setBusy] = useState<'save' | 'sync' | null>(null);
  const active = useMemo(() => (accounts.data?.rows ?? []).filter((a) => a.isActive), [accounts.data]);

  useEffect(() => {
    if (saved.data) setMap(saved.data);
  }, [saved.data]);

  const save = async () => {
    setBusy('save');
    try {
      const data = await accountsApi.setPaymentAccounts(map);
      qc.setQueryData(['accounts', 'payment-accounts'], data);
      toast.success(t('acc.saved'));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  const sync = async () => {
    setBusy('sync');
    try {
      const r = await accountsApi.syncOrders();
      toast.success(t('acc.syncDone', { income: r.income, refunds: r.refunds }));
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['transactions'] });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title={t('acc.orderSettings')}>
      <p className="mb-4 text-sm text-gray-600">{t('acc.orderSettingsHint')}</p>
      <div className="grid gap-4 sm:grid-cols-3">
        {(['cod', 'bkash', 'sslcommerz'] as const).map((m) => (
          <label key={m} className="block text-sm">
            <span className="mb-1 block font-medium text-gray-700">{t(`acc.method.${m}`)}</span>
            <Select value={map[m] ?? ''} onChange={(e) => setMap((x) => ({ ...x, [m]: e.target.value ? Number(e.target.value) : null }))}>
              <option value="">{t('acc.auto')}</option>
              {active.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </Select>
          </label>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap gap-3">
        <Button onClick={save} loading={busy === 'save'}>{t('common.save')}</Button>
        <Button variant="outline" icon={<RefreshCw className="h-4 w-4" />} onClick={sync} loading={busy === 'sync'}>{t('acc.sync')}</Button>
      </div>
    </Card>
  );
}
