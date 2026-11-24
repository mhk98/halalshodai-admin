import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Pencil, Plus, RotateCcw, Trash2, ImageOff, X } from 'lucide-react';
import { categoryApi, productApi } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatMoney, formatNumber } from '../../lib/format';
import { categoryOptions } from '../../lib/categories';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { Badge, Button, ConfirmDialog, PageHeader, Select, Switch } from '../../components/ui';
import type { Product } from '../../types';

const DEFAULTS = { search: '', categoryId: '', status: '', stock: '', trashed: '', sort: 'newest', limit: '20' };

export default function ProductListPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { params, set, page } = useListParams(DEFAULTS);
  const [confirm, setConfirm] = useState<Product | null>(null);
  const [selected, setSelected] = useState<Set<string | number>>(new Set());
  const [confirmBulk, setConfirmBulk] = useState(false);
  const paramsKey = JSON.stringify(params);
  // A new filter, page or the trash toggle shows different rows: start a fresh selection.
  useEffect(() => setSelected(new Set()), [paramsKey]);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['products', params],
    queryFn: () => productApi.list({ ...params, page, limit: Math.min(100, Number(params.limit) || 20) }),
    placeholderData: keepPreviousData,
  });
  const categories = useQuery({ queryKey: ['categories', 'flat'], queryFn: categoryApi.list });

  const invalidate = () => qc.invalidateQueries({ queryKey: ['products'] });
  const toggle = useMutation({
    mutationFn: (p: Product) => productApi.setStatus(p.id, !p.isActive),
    onSuccess: () => { toast.success(t('common.saved')); invalidate(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: number) => productApi.remove(id),
    onSuccess: () => { toast.success(t('products.trashed')); setConfirm(null); invalidate(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const bulkRemove = useMutation({
    mutationFn: (ids: number[]) => productApi.bulkRemove(ids),
    onSuccess: (res) => {
      toast.success(t('products.bulkTrashed', { n: formatNumber(res.count, lang) }));
      setConfirmBulk(false);
      setSelected(new Set());
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const restore = useMutation({
    mutationFn: (id: number) => productApi.restore(id),
    onSuccess: () => { toast.success(t('products.restored')); invalidate(); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const trashed = params.trashed === 'true';

  const columns: Column<Product>[] = [
    {
      key: 'name',
      header: t('products.product'),
      render: (p) => (
        <div className="flex min-w-[220px] items-center gap-3">
          {p.image ? (
            <img src={p.image} alt="" className="h-11 w-11 rounded-lg border object-cover" loading="lazy" />
          ) : (
            <span className="flex h-11 w-11 items-center justify-center rounded-lg bg-gray-100"><ImageOff className="h-4 w-4 text-gray-400" /></span>
          )}
          <div className="min-w-0">
            <p className="truncate font-medium text-gray-900">{p.name}</p>
            <p className="truncate text-xs text-gray-500">{p.nameBn || p.sku}</p>
            <div className="mt-0.5 flex gap-1">
              {p.isFeatured && <Badge color="green">{t('products.featured')}</Badge>}
              {p.hasVariants && <Badge color="blue">{t('products.variantsCount', { n: p.variants?.length ?? 0 })}</Badge>}
            </div>
          </div>
        </div>
      ),
    },
    { key: 'category', header: t('products.category'), hideOnMobile: true, render: (p) => p.category?.name ?? '—' },
    {
      key: 'price',
      header: t('products.price'),
      render: (p) => (
        <div className="whitespace-nowrap">
          <span className="font-medium">{formatMoney(p.price, lang)}</span>
          {p.price < p.regularPrice && <span className="ml-1 text-xs text-gray-400 line-through">{formatMoney(p.regularPrice, lang)}</span>}
        </div>
      ),
    },
    {
      key: 'stock',
      header: t('products.stock'),
      render: (p) => <Badge color={p.stock === 0 ? 'red' : p.isLowStock ? 'yellow' : 'green'}>{formatNumber(p.stock, lang)}</Badge>,
    },
    { key: 'sold', header: t('products.sold'), hideOnMobile: true, render: (p) => formatNumber(p.soldCount, lang) },
    {
      key: 'status',
      header: t('common.status'),
      render: (p) => (trashed ? <Badge color="red">{t('products.inTrash')}</Badge> : (
        <span onClick={(e) => e.stopPropagation()}>
          <Switch checked={p.isActive} onChange={() => toggle.mutate(p)} disabled={toggle.isPending} />
        </span>
      )),
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (p) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {trashed ? (
            <Button size="sm" variant="outline" icon={<RotateCcw className="h-4 w-4" />} onClick={() => restore.mutate(p.id)} loading={restore.isPending && restore.variables === p.id}>
              {t('products.restore')}
            </Button>
          ) : (
            <>
              <Link to={`/products/${p.id}`} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-brand-700" title={t('common.edit')}><Pencil className="h-4 w-4" /></Link>
              <button type="button" onClick={() => setConfirm(p)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600" title={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
            </>
          )}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('nav.products')}
        subtitle={data ? t('common.totalItems', { n: formatNumber(data.meta.total, lang) }) : undefined}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/products/new')}>{t('products.add')}</Button>}
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('products.searchPlaceholder')} />
        <Select className="sm:w-48" value={params.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
          <option value="">{t('products.allCategories')}</option>
          {categoryOptions(categories.data ?? [], lang).map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
        </Select>
        <Select className="sm:w-36" value={params.status} onChange={(e) => set({ status: e.target.value })}>
          <option value="">{t('common.allStatus')}</option>
          <option value="active">{t('common.active')}</option>
          <option value="inactive">{t('common.inactive')}</option>
        </Select>
        <Select className="sm:w-36" value={params.stock} onChange={(e) => set({ stock: e.target.value })}>
          <option value="">{t('products.allStock')}</option>
          <option value="in">{t('products.inStock')}</option>
          <option value="low">{t('products.lowStock')}</option>
          <option value="out">{t('products.outOfStock')}</option>
        </Select>
        <Select className="sm:w-40" value={params.sort} onChange={(e) => set({ sort: e.target.value })}>
          <option value="newest">{t('sort.newest')}</option>
          <option value="oldest">{t('sort.oldest')}</option>
          <option value="name_asc">{t('sort.name')}</option>
          <option value="price_asc">{t('sort.priceLow')}</option>
          <option value="price_desc">{t('sort.priceHigh')}</option>
          <option value="stock_asc">{t('sort.stockLow')}</option>
          <option value="sold_desc">{t('sort.bestSelling')}</option>
        </Select>
        <div className="sm:ml-auto">
          <Switch checked={trashed} onChange={(v) => set({ trashed: v ? 'true' : '' })} label={t('products.showTrash')} />
        </div>
      </div>

      {!trashed && selected.size > 0 && (
        <div className="sticky top-16 z-10 mb-3 flex flex-wrap items-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-4 py-2.5 text-sm shadow-sm">
          <span className="font-medium text-brand-900">{t('orders.selected', { n: formatNumber(selected.size, lang) })}</span>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button size="sm" variant="danger" icon={<Trash2 className="h-4 w-4" />} onClick={() => setConfirmBulk(true)}>
              {t('products.bulkDelete')}
            </Button>
            <Button size="sm" variant="ghost" icon={<X className="h-4 w-4" />} onClick={() => setSelected(new Set())}>{t('orders.clearSelection')}</Button>
          </div>
        </div>
      )}

      <DataTable
        columns={columns}
        selection={trashed ? undefined : { selected, onChange: setSelected, label: (p) => p.name }}
        rows={data?.rows}
        loading={isLoading || (isFetching && !data)}
        rowKey={(p) => p.id}
        onRowClick={trashed ? undefined : (p) => navigate(`/products/${p.id}`)}
        meta={data?.meta}
        onPageChange={(p) => set({ page: p })}
        onPageSizeChange={(n) => set({ limit: n === 20 ? '' : n })}
      />

      <ConfirmDialog
        open={!!confirm}
        title={t('products.deleteTitle')}
        message={t('products.deleteMessage', { name: confirm?.name ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={remove.isPending}
        onConfirm={() => confirm && remove.mutate(confirm.id)}
        onCancel={() => setConfirm(null)}
      />

      <ConfirmDialog
        open={confirmBulk}
        title={t('products.bulkDeleteTitle', { n: formatNumber(selected.size, lang) })}
        message={t('products.bulkDeleteMessage')}
        confirmLabel={t('products.bulkDelete')}
        cancelLabel={t('common.cancel')}
        loading={bulkRemove.isPending}
        onConfirm={() => bulkRemove.mutate([...selected].map(Number))}
        onCancel={() => setConfirmBulk(false)}
      />
    </div>
  );
}
