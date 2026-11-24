import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Phone, ShoppingCart, Trash2 } from 'lucide-react';
import { incompleteApi, type IncompleteOrder, type IncompleteStatus } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT, type TKey } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { usePermission } from '../../hooks/usePermission';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { PERMISSIONS } from '../../lib/constants';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { Badge, Button, Field, Input, Modal, PageHeader, Select, Textarea } from '../../components/ui';

const STATUSES: IncompleteStatus[] = ['open', 'contacted', 'converted', 'dismissed'];
const DEFAULTS = { status: 'open', search: '' };

/**
 * Orders → Incomplete: visitors who typed a phone number at checkout but did not order. Call them,
 * note the result, and create the order for them, or dismiss.
 */
export default function IncompleteOrdersPage() {
  const { t, lang } = useT();
  const { params, set, page } = useListParams(DEFAULTS);
  const [openId, setOpenId] = useState<number | null>(null);
  const counts = useQuery({ queryKey: ['incomplete-orders', 'counts'], queryFn: incompleteApi.counts, refetchInterval: 60_000 });
  const { data, isLoading } = useQuery({
    queryKey: ['incomplete-orders', params],
    queryFn: () => incompleteApi.list({ ...params, page, limit: 20 }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });
  const current = data?.rows.find((r) => r.id === openId) ?? null;

  const itemsText = (r: IncompleteOrder) => {
    const [first, ...rest] = r.items;
    if (!first) return '—';
    const name = (lang === 'bn' && first.nameBn) || first.name;
    return `${name}${first.variantName ? ` (${first.variantName})` : ''} ×${formatNumber(first.quantity, lang)}${rest.length ? ` ${t('incomplete.more', { n: formatNumber(rest.length, lang) })}` : ''}`;
  };

  const columns: Column<IncompleteOrder>[] = [
    {
      key: 'customer',
      header: t('orders.customer'),
      render: (r) => (
        <div className="min-w-[150px]">
          <p className="flex items-center gap-2 font-medium text-gray-900">
            {r.customerName || <span className="text-gray-400">{t('incomplete.noName')}</span>}
            {r.active && <Badge color="yellow">{t('incomplete.active')}</Badge>}
          </p>
          <a href={`tel:${r.customerPhone}`} onClick={(e) => e.stopPropagation()} className="inline-flex items-center gap-1 text-sm text-brand-700 hover:underline">
            <Phone className="h-3.5 w-3.5" />{r.customerPhone}
          </a>
        </div>
      ),
    },
    { key: 'items', header: t('orders.items'), render: (r) => <span className="line-clamp-2 min-w-[160px] text-gray-700">{itemsText(r)}</span> },
    { key: 'subtotal', header: t('orders.subtotal'), render: (r) => <span className="whitespace-nowrap font-semibold">{formatMoney(r.subtotal, lang)}</span> },
    { key: 'address', header: t('incomplete.address'), hideOnMobile: true, render: (r) => <span className="line-clamp-2 max-w-[220px] text-gray-600">{r.shippingAddress || '—'}</span> },
    { key: 'when', header: t('incomplete.lastActivity'), hideOnMobile: true, render: (r) => <span className="whitespace-nowrap text-gray-600">{formatDate(r.lastActivityAt, lang)}</span> },
    {
      key: 'note',
      header: t('incomplete.note'),
      hideOnMobile: true,
      render: (r) =>
        r.status === 'converted' && r.orderId ? (
          <Link to={`/orders/${r.orderId}`} onClick={(e) => e.stopPropagation()} className="text-brand-700 hover:underline">{t('incomplete.viewOrder')}</Link>
        ) : (
          <span className="line-clamp-2 max-w-[200px] text-gray-600">{r.adminNote || '—'}</span>
        ),
    },
  ];

  return (
    <div>
      <PageHeader title={t('nav.incompleteOrders')} subtitle={t('incomplete.subtitle')} />

      <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {STATUSES.map((s) => (
          <button
            key={s}
            type="button"
            onClick={() => set({ status: s })}
            className={clsx(
              'flex items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition',
              params.status === s ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50',
            )}
          >
            {t(`incomplete.status.${s}` as TKey)}
            {counts.data && <span className={clsx('rounded-full px-1.5 text-xs', params.status === s ? 'bg-white/25' : 'bg-gray-100')}>{formatNumber(counts.data[s], lang)}</span>}
          </button>
        ))}
      </div>

      <div className="mb-4">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('incomplete.search')} />
      </div>

      <DataTable
        columns={columns}
        rows={data?.rows}
        loading={isLoading}
        rowKey={(r) => r.id}
        onRowClick={(r) => setOpenId(r.id)}
        meta={data?.meta}
        onPageChange={(p) => set({ page: p })}
      />

      {current && <IncompleteModal row={current} onClose={() => setOpenId(null)} />}
    </div>
  );
}

function IncompleteModal({ row, onClose }: { row: IncompleteOrder; onClose: () => void }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const canManage = usePermission(PERMISSIONS.ORDERS_MANAGE);
  const [note, setNote] = useState(row.adminNote ?? '');
  const [converting, setConverting] = useState(false);
  const refresh = () => qc.invalidateQueries({ queryKey: ['incomplete-orders'] });

  const update = useMutation({
    mutationFn: (body: Parameters<typeof incompleteApi.update>[1]) => incompleteApi.update(row.id, body),
    onSuccess: () => { toast.success(t('common.saved')); refresh(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: () => incompleteApi.remove(row.id),
    onSuccess: () => { toast.success(t('incomplete.deleted')); refresh(); onClose(); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (converting) return <ConvertModal row={row} onClose={() => setConverting(false)} onDone={onClose} />;
  const closed = row.status === 'converted';

  return (
    <Modal
      open
      onClose={onClose}
      size="lg"
      title={<span className="flex items-center gap-2">{row.customerName || row.customerPhone} <Badge>{t(`incomplete.status.${row.status}` as TKey)}</Badge></span>}
      footer={
        canManage && !closed ? (
          <div className="flex w-full flex-wrap items-center gap-2">
            <Button variant="ghost" icon={<Trash2 className="h-4 w-4" />} loading={remove.isPending} onClick={() => window.confirm(t('incomplete.deleteConfirm')) && remove.mutate()}>{t('common.delete')}</Button>
            <div className="ml-auto flex flex-wrap gap-2">
              {row.status === 'dismissed' ? (
                <Button variant="outline" loading={update.isPending} onClick={() => update.mutate({ status: 'open' })}>{t('incomplete.reopen')}</Button>
              ) : (
                <Button variant="outline" loading={update.isPending} onClick={() => update.mutate({ status: 'dismissed', adminNote: note })}>{t('incomplete.dismiss')}</Button>
              )}
              {row.status !== 'contacted' && (
                <Button variant="outline" loading={update.isPending} onClick={() => update.mutate({ status: 'contacted', adminNote: note })}>{t('incomplete.markContacted')}</Button>
              )}
              <Button icon={<ShoppingCart className="h-4 w-4" />} onClick={() => setConverting(true)}>{t('incomplete.createOrder')}</Button>
            </div>
          </div>
        ) : (
          <Button variant="outline" onClick={onClose}>{t('common.close')}</Button>
        )
      }
    >
      <div className="space-y-4 text-sm">
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <p className="text-xs text-gray-500">{t('checkoutForm.phone')}</p>
            <a href={`tel:${row.customerPhone}`} className="inline-flex items-center gap-1 text-base font-semibold text-brand-700 hover:underline"><Phone className="h-4 w-4" />{row.customerPhone}</a>
          </div>
          <div>
            <p className="text-xs text-gray-500">{t('incomplete.lastActivity')}</p>
            <p>{formatDate(row.lastActivityAt, lang)} {row.active && <Badge color="yellow">{t('incomplete.active')}</Badge>}</p>
          </div>
          {row.customerEmail && <div><p className="text-xs text-gray-500">Email</p><p>{row.customerEmail}</p></div>}
          <div className="sm:col-span-2"><p className="text-xs text-gray-500">{t('incomplete.address')}</p><p>{row.shippingAddress || '—'}</p></div>
        </div>

        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-200">
          {row.items.map((it, i) => (
            <li key={i} className="flex items-center gap-3 px-3 py-2">
              {it.image ? <img src={it.image} alt="" className="h-10 w-10 rounded border object-cover" /> : <span className="h-10 w-10 rounded bg-gray-100" />}
              <span className="flex-1">{(lang === 'bn' && it.nameBn) || it.name}{it.variantName && <span className="text-gray-500"> ({it.variantName})</span>}</span>
              <span className="whitespace-nowrap text-gray-500">{formatMoney(it.unitPrice, lang)} × {formatNumber(it.quantity, lang)}</span>
            </li>
          ))}
          <li className="flex justify-between px-3 py-2 font-semibold"><span>{t('orders.subtotal')}</span><span>{formatMoney(row.subtotal, lang)}</span></li>
        </ul>

        {closed ? (
          row.orderId && <Link to={`/orders/${row.orderId}`} className="font-medium text-brand-700 hover:underline">{t('incomplete.viewOrder')} →</Link>
        ) : (
          <Field label={t('incomplete.note')} hint={t('incomplete.noteHint')}>
            <Textarea rows={2} name="adminNote" value={note} disabled={!canManage} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
          </Field>
        )}
        {!closed && canManage && note !== (row.adminNote ?? '') && (
          <Button size="sm" variant="outline" loading={update.isPending} onClick={() => update.mutate({ adminNote: note })}>{t('incomplete.saveNote')}</Button>
        )}
      </div>
    </Modal>
  );
}

function ConvertModal({ row, onClose, onDone }: { row: IncompleteOrder; onClose: () => void; onDone: () => void }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const zones = useQuery({ queryKey: ['zones', 'public'], queryFn: incompleteApi.zones, staleTime: 300_000 });
  const [form, setForm] = useState({
    customerName: row.customerName ?? '',
    customerEmail: row.customerEmail ?? '',
    shippingAddress: row.shippingAddress ?? '',
    deliveryZoneId: row.deliveryZoneId ? String(row.deliveryZoneId) : '',
    customerNote: '',
  });
  useEffect(() => {
    if (!form.deliveryZoneId && zones.data?.length === 1) setForm((f) => ({ ...f, deliveryZoneId: String(zones.data![0].id) }));
  }, [zones.data, form.deliveryZoneId]);

  const convert = useMutation({
    mutationFn: () =>
      incompleteApi.convert(row.id, {
        customerName: form.customerName.trim(),
        customerEmail: form.customerEmail.trim() || undefined,
        shippingAddress: form.shippingAddress.trim(),
        deliveryZoneId: Number(form.deliveryZoneId),
        customerNote: form.customerNote.trim() || undefined,
      }),
    onSuccess: (d) => {
      toast.success(t('incomplete.orderCreated', { order: d.orderNumber }));
      qc.invalidateQueries({ queryKey: ['incomplete-orders'] });
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e), { duration: 6000 }),
  });
  const ok = form.customerName.trim().length >= 2 && form.shippingAddress.trim().length >= 5 && Boolean(form.deliveryZoneId);

  return (
    <Modal
      open
      onClose={onClose}
      title={t('incomplete.createOrderFor', { phone: row.customerPhone })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>{t('common.back')}</Button>
          <Button loading={convert.isPending} disabled={!ok} onClick={() => convert.mutate()}>{t('incomplete.createOrder')}</Button>
        </>
      }
    >
      <div className="space-y-4">
        <p className="rounded-lg bg-gray-50 p-3 text-xs text-gray-600">{t('incomplete.convertHint', { total: formatMoney(row.subtotal, lang) })}</p>
        <Field label={t('checkoutForm.name')}><Input name="customerName" value={form.customerName} onChange={(e) => setForm((f) => ({ ...f, customerName: e.target.value }))} /></Field>
        <Field label={t('incomplete.address')}><Textarea rows={2} name="shippingAddress" value={form.shippingAddress} onChange={(e) => setForm((f) => ({ ...f, shippingAddress: e.target.value }))} /></Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={t('orders.zone')}>
            <Select name="deliveryZoneId" value={form.deliveryZoneId} onChange={(e) => setForm((f) => ({ ...f, deliveryZoneId: e.target.value }))}>
              <option value="">{t('incomplete.chooseZone')}</option>
              {zones.data?.map((z) => <option key={z.id} value={z.id}>{(lang === 'bn' && z.nameBn) || z.name} — {formatMoney(z.charge, lang)}</option>)}
            </Select>
          </Field>
          <Field label="Email"><Input type="email" name="customerEmail" value={form.customerEmail} onChange={(e) => setForm((f) => ({ ...f, customerEmail: e.target.value }))} /></Field>
        </div>
        <Field label={t('orders.customerNote')}><Textarea rows={2} name="customerNote" value={form.customerNote} onChange={(e) => setForm((f) => ({ ...f, customerNote: e.target.value }))} /></Field>
      </div>
    </Modal>
  );
}
