import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Ban, Plus } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { accountsApi, inventoryApi, type Purchase } from '../../api/services';
import { useT } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatDate, formatMoney } from '../../lib/format';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, PageLoader, Select, Switch } from '../../components/ui';

const DEFAULTS = { search: '', status: '', supplierId: '', due: '', from: '', to: '', open: '' };

export default function PurchaseListPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const { params, set, page } = useListParams(DEFAULTS);
  const { open, ...filters } = params;

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['purchases', filters, page],
    queryFn: () => inventoryApi.purchases({ ...filters, page, limit: 20 }),
    placeholderData: keepPreviousData,
  });
  const suppliers = useQuery({ queryKey: ['suppliers', 'all'], queryFn: () => inventoryApi.suppliers({ limit: 100 }) });

  const columns: Column<Purchase>[] = [
    { key: 'no', header: t('pur.number'), render: (p) => <span className="font-mono text-xs font-medium text-gray-900">{p.purchaseNumber}</span> },
    { key: 'date', header: t('pur.date'), render: (p) => formatDate(p.purchaseDate, lang, false) },
    { key: 'supplier', header: t('pur.supplier'), render: (p) => p.supplier?.name ?? <span className="text-gray-400">—</span> },
    { key: 'total', header: t('pur.total'), render: (p) => <span className="font-medium">{formatMoney(p.total, lang)}</span> },
    { key: 'paid', header: t('pur.paid'), hideOnMobile: true, render: (p) => formatMoney(p.paidAmount, lang) },
    {
      key: 'due',
      header: t('pur.due'),
      render: (p) => (p.status === 'cancelled' ? <Badge>{t('pur.status.cancelled')}</Badge> : p.due > 0 ? <Badge color="red">{formatMoney(p.due, lang)}</Badge> : <Badge color="green">✓</Badge>),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('nav.purchases')}
        subtitle={t('pur.subtitle')}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/inventory/purchases/new')}>{t('pur.new')}</Button>}
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('pur.number')} />
        <Select className="sm:w-48" value={params.supplierId} onChange={(e) => set({ supplierId: e.target.value })}>
          <option value="">{t('pur.supplier')}: {t('pur.allStatus')}</option>
          {suppliers.data?.rows.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </Select>
        <Select className="sm:w-36" value={params.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">{t('pur.allStatus')}</option>
          <option value="received">{t('pur.status.received')}</option>
          <option value="cancelled">{t('pur.status.cancelled')}</option>
        </Select>
        <div className="flex items-center gap-2">
          <Input type="date" className="sm:w-40" value={params.from} onChange={(e) => set({ from: e.target.value })} aria-label={t('common.from')} />
          <span className="text-gray-400">–</span>
          <Input type="date" className="sm:w-40" value={params.to} onChange={(e) => set({ to: e.target.value })} aria-label={t('common.to')} />
        </div>
        <Switch checked={params.due === 'true'} onChange={(v) => set({ due: v ? 'true' : '' })} label={t('pur.onlyDue')} />
      </div>

      <DataTable
        columns={columns}
        rows={data?.rows}
        loading={isLoading || (isFetching && !data)}
        rowKey={(p) => p.id}
        onRowClick={(p) => set({ open: String(p.id), page: page })}
        meta={data?.meta}
        onPageChange={(p) => set({ page: p })}
      />

      {open && <PurchaseDetail id={Number(open)} onClose={() => set({ open: '', page: page })} />}
    </div>
  );
}

function PurchaseDetail({ id, onClose }: { id: number; onClose: () => void }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const purchase = useQuery({ queryKey: ['purchases', 'detail', id], queryFn: () => inventoryApi.purchase(id) });
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: accountsApi.accounts });
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [busy, setBusy] = useState(false);
  const [confirmCancel, setConfirmCancel] = useState(false);
  const p = purchase.data;
  const activeAccounts = (accounts.data?.rows ?? []).filter((a) => a.isActive);

  useEffect(() => {
    if (p) setAmount(p.due > 0 ? String(p.due) : '');
  }, [p]);
  useEffect(() => {
    if (!accountId && activeAccounts[0]) setAccountId(String(activeAccounts[0].id));
  }, [activeAccounts, accountId]);

  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['purchases'] });
    qc.invalidateQueries({ queryKey: ['inventory'] });
    qc.invalidateQueries({ queryKey: ['suppliers'] });
  };

  const pay = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      await inventoryApi.payPurchase(id, { amount: Number(amount), accountId: Number(accountId) });
      toast.success(t('pur.paidOk'));
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const cancel = async () => {
    setBusy(true);
    try {
      await inventoryApi.cancelPurchase(id);
      toast.success(t('pur.cancelled'));
      setConfirmCancel(false);
      refresh();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal open onClose={onClose} size="xl" title={p ? t('pur.detail', { no: p.purchaseNumber }) : '…'}>
      {!p ? <PageLoader /> : (
        <div className="space-y-5 text-sm">
          <div className="grid gap-3 sm:grid-cols-4">
            <Info label={t('pur.date')} value={formatDate(p.purchaseDate, lang, false)} />
            <Info label={t('pur.supplier')} value={p.supplier?.name ?? '—'} />
            <Info label={t('pur.reference')} value={p.reference ?? '—'} />
            <Info label={t('common.status')} value={p.status === 'cancelled' ? t('pur.status.cancelled') : t('pur.status.received')} />
          </div>

          <table className="min-w-full">
            <thead>
              <tr className="border-b text-left text-xs uppercase tracking-wide text-gray-500">
                <th className="py-2 pr-3">{t('inv.product')}</th>
                <th className="py-2 pr-3 text-right">{t('pur.qty')}</th>
                <th className="py-2 pr-3 text-right">{t('pur.unitCost')}</th>
                <th className="py-2 text-right">{t('pur.lineTotal')}</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {p.items?.map((i) => (
                <tr key={i.id}>
                  <td className="py-2 pr-3">{i.productName}{i.variantName && <span className="text-gray-500"> — {i.variantName}</span>}</td>
                  <td className="py-2 pr-3 text-right">{i.quantity}</td>
                  <td className="py-2 pr-3 text-right">{formatMoney(i.unitCost, lang)}</td>
                  <td className="py-2 text-right font-medium">{formatMoney(i.lineTotal, lang)}</td>
                </tr>
              ))}
            </tbody>
          </table>

          <dl className="ml-auto max-w-xs space-y-1">
            <Row label={t('pur.subtotal')} value={formatMoney(p.subtotal, lang)} />
            {p.discount > 0 && <Row label={t('pur.discount')} value={`− ${formatMoney(p.discount, lang)}`} />}
            {p.shippingCost > 0 && <Row label={t('pur.shipping')} value={formatMoney(p.shippingCost, lang)} />}
            <Row label={t('pur.total')} value={formatMoney(p.total, lang)} strong />
            <Row label={t('pur.paid')} value={formatMoney(p.paidAmount, lang)} />
            <Row label={t('pur.due')} value={formatMoney(p.due, lang)} strong danger={p.due > 0} />
          </dl>

          {p.note && <p className="rounded-lg bg-gray-50 p-3 text-gray-700">{p.note}</p>}

          <div>
            <h4 className="mb-2 font-semibold text-gray-800">{t('pur.payments')}</h4>
            {p.payments?.length ? (
              <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
                {p.payments.map((x) => (
                  <li key={x.id} className="flex items-center justify-between px-3 py-2">
                    <span>{formatDate(x.date, lang, false)} · {x.account?.name}</span>
                    <span className="font-medium">{formatMoney(x.amount, lang)}</span>
                  </li>
                ))}
              </ul>
            ) : <p className="text-gray-500">{t('pur.noPayments')}</p>}
          </div>

          {p.status === 'received' && p.due > 0 && (
            <form onSubmit={pay} className="flex flex-wrap items-end gap-3 rounded-lg border border-brand-100 bg-brand-50/50 p-3">
              <Field label={t('pur.amount')}>
                <Input type="number" min={0.01} max={p.due} step="0.01" value={amount} onChange={(e) => setAmount(e.target.value)} className="w-36" />
              </Field>
              <Field label={t('pur.payFrom')}>
                <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} className="w-48">
                  {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                </Select>
              </Field>
              <Button type="submit" loading={busy} disabled={!(Number(amount) > 0) || Number(amount) > p.due || !accountId}>{t('pur.pay')}</Button>
            </form>
          )}

          {p.status === 'received' && (
            <div className="border-t pt-4">
              <Button variant="outline" icon={<Ban className="h-4 w-4" />} onClick={() => setConfirmCancel(true)}>{t('pur.cancel')}</Button>
            </div>
          )}
        </div>
      )}
      <ConfirmDialog
        open={confirmCancel}
        title={t('pur.cancelTitle')}
        message={t('pur.cancelMsg')}
        confirmLabel={t('pur.cancel')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        onConfirm={cancel}
        onCancel={() => setConfirmCancel(false)}
      />
    </Modal>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-gray-500">{label}</p>
      <p className="font-medium text-gray-900">{value}</p>
    </div>
  );
}

function Row({ label, value, strong, danger }: { label: string; value: string; strong?: boolean; danger?: boolean }) {
  return (
    <div className="flex justify-between gap-6">
      <dt className="text-gray-600">{label}</dt>
      <dd className={`${strong ? 'font-semibold' : ''} ${danger ? 'text-red-600' : 'text-gray-900'}`}>{value}</dd>
    </div>
  );
}
