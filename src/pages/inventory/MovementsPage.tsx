import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import clsx from 'clsx';
import { X } from 'lucide-react';
import { inventoryApi, type MovementType, type StockMovement } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { Badge, Input, PageHeader, Select } from '../../components/ui';

const DEFAULTS = { search: '', type: '', from: '', to: '', productId: '', variantId: '', limit: '50' };
const TYPES: MovementType[] = ['sale', 'cancel', 'return', 'purchase', 'purchase_cancel', 'adjustment', 'product_edit', 'opening'];
const TYPE_COLOR: Record<MovementType, 'green' | 'red' | 'blue' | 'yellow' | 'gray'> = {
  sale: 'blue', cancel: 'gray', return: 'yellow', purchase: 'green', purchase_cancel: 'red', adjustment: 'yellow', product_edit: 'gray', opening: 'gray',
};

export default function MovementsPage() {
  const { t, lang } = useT();
  const { params, set, page } = useListParams(DEFAULTS);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['inventory', 'movements', params],
    queryFn: () => inventoryApi.movements({ ...params, page, limit: Math.min(100, Number(params.limit) || 50) }),
    placeholderData: keepPreviousData,
  });

  const columns: Column<StockMovement>[] = [
    { key: 'date', header: t('mv.date'), render: (m) => <span className="whitespace-nowrap text-xs text-gray-600">{formatDate(m.createdAt, lang)}</span> },
    {
      key: 'product',
      header: t('inv.product'),
      render: (m) => (
        <div className="min-w-[180px]">
          {m.product ? <Link to={`/products/${m.product.id}`} className="font-medium text-gray-900 hover:text-brand-700">{m.product.name}</Link> : '—'}
          {m.variant && <span className="ml-1 text-gray-500">— {m.variant.name}</span>}
        </div>
      ),
    },
    { key: 'type', header: t('mv.type'), render: (m) => <Badge color={TYPE_COLOR[m.type]}>{t(`mv.type.${m.type}` as TKey)}</Badge> },
    {
      key: 'qty',
      header: t('mv.qty'),
      render: (m) => <span className={clsx('font-semibold', m.quantity > 0 ? 'text-green-700' : 'text-red-600')}>{m.quantity > 0 ? '+' : '−'}{formatNumber(Math.abs(m.quantity), lang)}</span>,
    },
    { key: 'after', header: t('mv.after'), render: (m) => (m.stockAfter === null ? '—' : formatNumber(m.stockAfter, lang)) },
    {
      key: 'ref',
      header: t('mv.ref'),
      render: (m) => (
        <div className="max-w-[260px] text-xs">
          {m.referenceType === 'order' && m.referenceId ? (
            <Link to={`/orders/${m.referenceId}`} className="font-medium text-brand-700 hover:underline">{m.note || `#${m.referenceId}`}</Link>
          ) : m.referenceType === 'purchase' && m.referenceId ? (
            <Link to={`/inventory/purchases?open=${m.referenceId}`} className="font-medium text-brand-700 hover:underline">{m.note || `#${m.referenceId}`}</Link>
          ) : (
            <span className="text-gray-600">{[m.reason ? t(`inv.reason.${m.reason}` as TKey) : null, m.note].filter(Boolean).join(' · ') || '—'}</span>
          )}
          {m.unitCost ? <p className="text-gray-400">{formatMoney(m.unitCost, lang)} / pc</p> : null}
        </div>
      ),
    },
    { key: 'by', header: t('mv.by'), hideOnMobile: true, render: (m) => <span className="text-xs text-gray-500">{m.admin?.name ?? '—'}</span> },
  ];

  return (
    <div>
      <PageHeader title={t('nav.stockHistory')} subtitle={t('mv.subtitle')} />

      {params.productId && (
        <p className="mb-3 inline-flex items-center gap-2 rounded-full bg-brand-50 px-3 py-1 text-sm text-brand-800">
          {t('mv.filtered')}
          <button type="button" onClick={() => set({ productId: '', variantId: '' })} className="inline-flex items-center gap-1 font-medium hover:underline">
            <X className="h-3.5 w-3.5" />{t('mv.clear')}
          </button>
        </p>
      )}

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('products.searchPlaceholder')} />
        <Select className="sm:w-48" value={params.type} onChange={(e) => set({ type: e.target.value })}>
          <option value="">{t('mv.allTypes')}</option>
          {TYPES.map((k) => <option key={k} value={k}>{t(`mv.type.${k}` as TKey)}</option>)}
        </Select>
        <div className="flex items-center gap-2">
          <Input type="date" className="sm:w-40" value={params.from} onChange={(e) => set({ from: e.target.value })} aria-label={t('common.from')} />
          <span className="text-gray-400">–</span>
          <Input type="date" className="sm:w-40" value={params.to} onChange={(e) => set({ to: e.target.value })} aria-label={t('common.to')} />
        </div>
      </div>

      <DataTable
        columns={columns}
        rows={data?.rows}
        loading={isLoading || (isFetching && !data)}
        rowKey={(m) => m.id}
        meta={data?.meta}
        onPageChange={(p) => set({ page: p })}
        onPageSizeChange={(n) => set({ limit: n === 50 ? '' : n })}
        pageSizeOptions={[20, 50, 100]}
      />
    </div>
  );
}
