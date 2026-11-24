import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertTriangle, Boxes, History, PackageX, SlidersHorizontal, TrendingDown, Wallet } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { ADJUST_REASONS, inventoryApi, type AdjustReason, type StockRow } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatMoney, formatNumber } from '../../lib/format';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { Badge, Button, Field, Input, Modal, PageHeader, Select, Textarea } from '../../components/ui';
import { StatTile } from './StatTile';

const DEFAULTS = { search: '', status: '', sort: 'name', limit: '50' };

export const itemName = (r: { productName: string; variantName: string | null }) => (r.variantName ? `${r.productName} — ${r.variantName}` : r.productName);

export default function StockPage() {
  const { t, lang } = useT();
  const { params, set, page } = useListParams(DEFAULTS);
  const [adjusting, setAdjusting] = useState<StockRow | null>(null);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['inventory', 'stock', params],
    queryFn: () => inventoryApi.stock({ ...params, page, limit: Math.min(100, Number(params.limit) || 50) }),
    placeholderData: keepPreviousData,
  });
  const s = data?.summary;

  const statusBadge = (r: StockRow) => (
    <Badge color={r.status === 'out' ? 'red' : r.status === 'low' ? 'yellow' : 'green'}>{formatNumber(r.stock, lang)}</Badge>
  );

  const columns: Column<StockRow>[] = [
    {
      key: 'product',
      header: t('inv.product'),
      render: (r) => (
        <div className="min-w-[200px]">
          <Link to={`/products/${r.productId}`} className="font-medium text-gray-900 hover:text-brand-700">{r.productName}</Link>
          {r.variantName && <span className="ml-1 text-gray-500">— {r.variantName}</span>}
          {!r.isActive && <Badge className="ml-2">{t('common.inactive')}</Badge>}
          {r.sku && <p className="text-xs text-gray-500">{r.sku}</p>}
        </div>
      ),
    },
    { key: 'stock', header: t('inv.stock'), render: statusBadge },
    {
      key: 'cost',
      header: t('inv.cost'),
      render: (r) => (r.costPrice ? formatMoney(r.costPrice, lang) : <span className="text-amber-600">—</span>),
    },
    { key: 'price', header: t('inv.price'), hideOnMobile: true, render: (r) => formatMoney(r.price, lang) },
    { key: 'value', header: t('inv.value'), render: (r) => <span className="font-medium">{formatMoney(r.stockValue, lang)}</span> },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (r) => (
        <div className="flex justify-end gap-1">
          <Link
            to={`/inventory/movements?productId=${r.productId}${r.variantId ? `&variantId=${r.variantId}` : ''}`}
            className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-brand-700"
            title={t('inv.history')}
          >
            <History className="h-4 w-4" />
          </Link>
          <Button size="sm" variant="outline" icon={<SlidersHorizontal className="h-4 w-4" />} onClick={() => setAdjusting(r)}>{t('inv.adjust')}</Button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title={t('nav.stock')} subtitle={t('inv.subtitle')} />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatTile icon={Wallet} label={t('inv.stockValue')} value={s ? formatMoney(s.stockValue, lang) : '…'} />
        <StatTile icon={Boxes} label={t('inv.items')} value={s ? formatNumber(s.items, lang) : '…'} sub={s ? t('inv.units', { n: formatNumber(s.units, lang) }) : undefined} />
        <StatTile icon={TrendingDown} label={t('inv.low')} value={s ? formatNumber(s.low, lang) : '…'} tone={s?.low ? 'warn' : undefined} onClick={() => set({ status: 'low' })} />
        <StatTile icon={PackageX} label={t('inv.out')} value={s ? formatNumber(s.out, lang) : '…'} tone={s?.out ? 'bad' : undefined} onClick={() => set({ status: 'out' })} />
      </div>

      {s && s.missingCost > 0 && (
        <p className="mb-4 flex items-start gap-2 rounded-lg bg-amber-50 p-3 text-sm text-amber-800">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
          {t('inv.missingCost', { n: formatNumber(s.missingCost, lang) })}
        </p>
      )}

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('products.searchPlaceholder')} />
        <Select className="sm:w-40" value={params.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">{t('inv.allStatus')}</option>
          {(['in', 'low', 'out'] as const).map((k) => <option key={k} value={k}>{t(`inv.status.${k}`)}</option>)}
        </Select>
        <Select className="sm:w-48" value={params.sort} onChange={(e) => set({ sort: e.target.value })}>
          {(['name', 'stock_asc', 'stock_desc', 'value_desc'] as const).map((k) => <option key={k} value={k}>{t(`inv.sort.${k}`)}</option>)}
        </Select>
      </div>

      <DataTable
        columns={columns}
        rows={data?.rows}
        loading={isLoading || (isFetching && !data)}
        rowKey={(r) => r.key}
        meta={data?.meta}
        onPageChange={(p) => set({ page: p })}
        onPageSizeChange={(n) => set({ limit: n === 50 ? '' : n })}
        pageSizeOptions={[20, 50, 100]}
      />

      <AdjustModal row={adjusting} onClose={() => setAdjusting(null)} />
    </div>
  );
}

type Mode = 'add' | 'remove' | 'set';

export function AdjustModal({ row, onClose }: { row: StockRow | null; onClose: () => void }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const [mode, setMode] = useState<Mode>('add');
  const [qty, setQty] = useState('');
  const [reason, setReason] = useState<AdjustReason>('count');
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (row) {
      setMode('add');
      setQty('');
      setReason('count');
      setNote('');
    }
  }, [row]);

  if (!row) return null;
  const n = Number(qty);
  const valid = qty !== '' && Number.isInteger(n) && (mode === 'set' ? n >= 0 : n > 0);
  const next = !valid ? null : mode === 'add' ? row.stock + n : mode === 'remove' ? row.stock - n : n;
  const tooMuch = next !== null && next < 0;

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || tooMuch) return;
    setSaving(true);
    try {
      await inventoryApi.adjust({
        productId: row.productId,
        variantId: row.variantId,
        ...(mode === 'set' ? { setTo: n } : { quantity: mode === 'add' ? n : -n }),
        reason,
        note: note.trim() || null,
      });
      toast.success(t('inv.adjusted'));
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      open
      onClose={onClose}
      title={t('inv.adjustTitle', { name: itemName(row) })}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form="adjust-form" loading={saving} disabled={!valid || tooMuch}>{t('common.save')}</Button>
        </>
      }
    >
      <form id="adjust-form" onSubmit={submit} className="space-y-4">
        <p className="text-sm text-gray-600">{t('inv.current', { n: formatNumber(row.stock, lang) })}</p>
        <div className="grid grid-cols-3 gap-2">
          {(['add', 'remove', 'set'] as const).map((m) => (
            <button
              key={m}
              type="button"
              onClick={() => setMode(m)}
              className={`rounded-lg border px-3 py-2 text-sm font-medium transition ${mode === m ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
            >
              {t(`inv.mode.${m}`)}
            </button>
          ))}
        </div>
        <Field label={mode === 'set' ? t('inv.countedStock') : t('inv.quantity')} required>
          <Input type="number" min={mode === 'set' ? 0 : 1} step={1} inputMode="numeric" value={qty} onChange={(e) => setQty(e.target.value)} autoFocus invalid={tooMuch} />
        </Field>
        {next !== null && (
          <p className={`text-sm font-medium ${tooMuch ? 'text-red-600' : 'text-gray-800'}`}>{t('inv.newStock', { n: formatNumber(next, lang) })}</p>
        )}
        <Field label={t('inv.reason')} required>
          <Select value={reason} onChange={(e) => setReason(e.target.value as AdjustReason)}>
            {ADJUST_REASONS.map((r) => <option key={r} value={r}>{t(`inv.reason.${r}` as TKey)}</option>)}
          </Select>
        </Field>
        <Field label={t('inv.note')}>
          <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
        </Field>
      </form>
    </Modal>
  );
}
