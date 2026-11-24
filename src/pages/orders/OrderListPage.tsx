import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Send, Tag, X } from 'lucide-react';
import { BulkSendToCourierDialog } from './BulkSendToCourier';
import { OrderStatusCell } from './OrderStatusCell';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { RefreshCw } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { usePermission } from '../../hooks/usePermission';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { orderApi } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { ORDER_STATUSES, PERMISSIONS } from '../../lib/constants';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { PaymentStatusBadge } from '../../components/StatusBadge';
import { Badge, Button, Input, PageHeader, Select } from '../../components/ui';
import type { Order } from '../../types';

const DEFAULTS = { search: '', status: '', paymentStatus: '', paymentMethod: '', from: '', to: '' };

export default function OrderListPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const { params, set, page } = useListParams(DEFAULTS);
  const canManage = usePermission(PERMISSIONS.ORDERS_MANAGE);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [sending, setSending] = useState<Order[] | null>(null);
  const qc = useQueryClient();
  const syncAll = useMutation({
    mutationFn: orderApi.courierSyncAll,
    onSuccess: (r) => {
      toast.success(t('orders.syncDone', { checked: r.checked, delivered: r.delivered, returned: r.returned }));
      if (r.failed) toast.error(t('orders.syncFailed', { n: r.failed }));
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const { data, isLoading } = useQuery({
    queryKey: ['orders', params],
    queryFn: () =>
      orderApi.list({
        ...params,
        // Date inputs are local days; send Dhaka day boundaries.
        from: params.from ? `${params.from}T00:00:00+06:00` : undefined,
        to: params.to ? `${params.to}T23:59:59+06:00` : undefined,
        page,
        limit: 20,
      }),
    placeholderData: keepPreviousData,
    refetchInterval: 60_000,
  });

  const columns: Column<Order>[] = [
    {
      key: 'order',
      header: t('orders.order'),
      render: (o) => (
        <div className="min-w-[150px]">
          <p className="font-medium text-gray-900">{o.orderNumber}</p>
          <p className="text-xs text-gray-500">{formatDate(o.createdAt, lang)}</p>
        </div>
      ),
    },
    {
      key: 'customer',
      header: t('orders.customer'),
      render: (o) => (
        <div className="min-w-[140px]">
          <p className="text-gray-800">{o.customerName}</p>
          <p className="text-xs text-gray-500">{o.customerPhone}{!o.userId && <span className="ml-1 text-gray-400">· {t('orders.guest')}</span>}</p>
        </div>
      ),
    },
    { key: 'zone', header: t('orders.zone'), hideOnMobile: true, render: (o) => o.deliveryZoneName ?? '—' },
    { key: 'items', header: t('orders.items'), hideOnMobile: true, render: (o) => formatNumber(o.itemCount, lang) },
    { key: 'total', header: t('orders.total'), render: (o) => <span className="whitespace-nowrap font-semibold">{formatMoney(o.total, lang)}</span> },
    {
      key: 'payment',
      header: t('orders.payment'),
      hideOnMobile: true,
      render: (o) => (
        <div className="flex flex-col items-start gap-1">
          <Badge>{t(`method.${o.paymentMethod}` as TKey)}</Badge>
          <PaymentStatusBadge status={o.paymentStatus} />
        </div>
      ),
    },
    {
      key: 'courier',
      header: t('orders.consignment'),
      hideOnMobile: true,
      render: (o) =>
        o.trackingCode ? (
          <div className="min-w-[110px]">
            <p className="text-gray-800">{o.courierName}</p>
            <p className="font-mono text-xs text-gray-500">{o.trackingCode}</p>
          </div>
        ) : (
          <span className="text-gray-300">—</span>
        ),
    },
    { key: 'status', header: t('common.status'), render: (o) => <OrderStatusCell order={o} canManage={canManage} /> },
  ];
  // Selection is per page: changing filters or page clears it.
  const paramsKey = JSON.stringify(params);
  useEffect(() => setSelected(new Set()), [paramsKey]);
  const chosen = (data?.rows ?? []).filter((o) => selected.has(o.id));
  const toSend = chosen.filter((o) => o.status === 'processing');
  const toPrint = chosen.filter((o) => o.trackingCode);

  return (
    <div>
      <PageHeader
        title={t('nav.orders')}
        subtitle={data ? t('common.totalItems', { n: formatNumber(data.meta.total, lang) }) : undefined}
        actions={
          canManage && (
            <Button variant="outline" size="sm" icon={<RefreshCw className="h-4 w-4" />} loading={syncAll.isPending} onClick={() => syncAll.mutate()} title={t('orders.syncHint')}>
              {t('orders.syncAll')}
            </Button>
          )
        }
      />

      <div className="mb-4 flex gap-1 overflow-x-auto pb-1">
        {['', ...ORDER_STATUSES].map((s) => (
          <button
            key={s || 'all'}
            type="button"
            onClick={() => set({ status: s })}
            className={clsx(
              'whitespace-nowrap rounded-full px-3 py-1.5 text-sm transition',
              params.status === s ? 'bg-brand-600 text-white' : 'bg-white text-gray-600 ring-1 ring-gray-200 hover:bg-gray-50',
            )}
          >
            {s ? t(`status.${s}` as TKey) : t('common.all')}
          </button>
        ))}
      </div>

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('orders.searchPlaceholder')} />
        <Select className="sm:w-40" value={params.paymentStatus} onChange={(e) => set({ paymentStatus: e.target.value })}>
          <option value="">{t('orders.anyPayment')}</option>
          {(['unpaid', 'pending', 'paid', 'failed', 'refunded'] as const).map((p) => <option key={p} value={p}>{t(`payment.${p}`)}</option>)}
        </Select>
        <Select className="sm:w-40" value={params.paymentMethod} onChange={(e) => set({ paymentMethod: e.target.value })}>
          <option value="">{t('orders.anyMethod')}</option>
          {(['cod', 'bkash', 'sslcommerz'] as const).map((m) => <option key={m} value={m}>{t(`method.${m}`)}</option>)}
        </Select>
        <div className="flex items-center gap-2">
          <Input type="date" className="sm:w-40" value={params.from} onChange={(e) => set({ from: e.target.value })} aria-label={t('common.from')} />
          <span className="text-gray-400">–</span>
          <Input type="date" className="sm:w-40" value={params.to} onChange={(e) => set({ to: e.target.value })} aria-label={t('common.to')} />
        </div>
      </div>

      {chosen.length > 0 && (
        <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm shadow-sm" data-testid="bulk-bar">
          <span className="font-medium text-brand-900">{t('orders.selected', { n: formatNumber(chosen.length, lang) })}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {canManage && (
              <Button size="sm" icon={<Send className="h-4 w-4" />} disabled={!toSend.length} onClick={() => setSending(toSend)} title={toSend.length ? undefined : t('courier.onlyProcessing')}>
                {t('courier.sendSelected', { n: formatNumber(toSend.length, lang) })}
              </Button>
            )}
            {toPrint.length > 0 ? (
              <Link
                to={`/orders/stickers?ids=${toPrint.map((o) => o.id).join(',')}`}
                target="_blank"
                className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-1.5 text-sm font-medium text-gray-700 hover:bg-gray-50"
              >
                <Tag className="h-4 w-4" />{t('sticker.printPage', { n: formatNumber(toPrint.length, lang) })}
              </Link>
            ) : (
              <Button size="sm" variant="outline" icon={<Tag className="h-4 w-4" />} disabled title={t('sticker.needConsignment')}>{t('sticker.printPage', { n: formatNumber(0, lang) })}</Button>
            )}
            <Button size="sm" variant="ghost" icon={<X className="h-4 w-4" />} onClick={() => setSelected(new Set())}>{t('orders.clearSelection')}</Button>
          </div>
          {chosen.length > toSend.length && toSend.length > 0 && canManage && (
            <p className="w-full text-xs text-brand-800">{t('courier.skipNotProcessing', { n: formatNumber(chosen.length - toSend.length, lang) })}</p>
          )}
        </div>
      )}

      {sending && (
        <BulkSendToCourierDialog orders={sending} onClose={() => setSending(null)} />
      )}

      <DataTable
        selection={{ selected, onChange: setSelected, label: (o) => o.orderNumber }}
        columns={columns}
        rows={data?.rows}
        loading={isLoading}
        rowKey={(o) => o.id}
        onRowClick={(o) => navigate(`/orders/${o.id}`)}
        meta={data?.meta}
        onPageChange={(p) => set({ page: p })}
      />
    </div>
  );
}
