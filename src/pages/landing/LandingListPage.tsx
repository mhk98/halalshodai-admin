import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Copy, ExternalLink, Pencil, Plus, Trash2 } from 'lucide-react';
import { landingApi, type LandingPage } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatDate, formatNumber } from '../../lib/format';
import { STORE_URL } from '../../lib/constants';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { Badge, Button, ConfirmDialog, PageHeader, Select } from '../../components/ui';

const DEFAULTS = { search: '', status: '' };

export const landingUrl = (slug: string) => `${STORE_URL}/l/${slug}`;

export default function LandingListPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const { params, set, page } = useListParams(DEFAULTS);
  const [confirm, setConfirm] = useState<LandingPage | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['landing-pages', params],
    queryFn: () => landingApi.list({ ...params, page, limit: 20 }),
    placeholderData: keepPreviousData,
  });

  const remove = useMutation({
    mutationFn: (id: number) => landingApi.remove(id),
    onSuccess: () => {
      toast.success(t('landing.deleted'));
      setConfirm(null);
      qc.invalidateQueries({ queryKey: ['landing-pages'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const duplicate = useMutation({
    mutationFn: async (p: LandingPage) => {
      const full = await landingApi.get(p.id);
      return landingApi.create({
        title: `${full.title} (copy)`,
        status: 'draft',
        products: full.products,
        sections: full.sections,
        options: full.options ?? undefined,
        metaTitle: full.metaTitle,
        metaDescription: full.metaDescription,
        ogImage: full.ogImage,
      });
    },
    onSuccess: (row) => {
      toast.success(t('landing.duplicated'));
      navigate(`/landing-pages/${row.id}`);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const copyLink = (slug: string) => {
    navigator.clipboard?.writeText(landingUrl(slug)).then(() => toast.success(t('landing.linkCopied')), () => {});
  };

  const columns: Column<LandingPage>[] = [
    {
      key: 'title',
      header: t('landing.page'),
      render: (p) => (
        <div className="min-w-[200px]">
          <Link to={`/landing-pages/${p.id}`} className="font-medium text-gray-900 hover:text-brand-700">{p.title}</Link>
          <p className="font-mono text-xs text-gray-500">/l/{p.slug}</p>
        </div>
      ),
    },
    {
      key: 'status',
      header: t('common.status'),
      render: (p) => <Badge color={p.status === 'published' ? 'green' : 'gray'}>{t(p.status === 'published' ? 'landing.published' : 'landing.draft')}</Badge>,
    },
    { key: 'views', header: t('landing.views'), hideOnMobile: true, render: (p) => formatNumber(p.viewCount, lang) },
    { key: 'orders', header: t('landing.orders'), render: (p) => <span className="font-semibold">{formatNumber(p.orderCount ?? 0, lang)}</span> },
    {
      key: 'rate',
      header: t('landing.conversion'),
      hideOnMobile: true,
      render: (p) => (p.viewCount > 0 ? `${(((p.orderCount ?? 0) / p.viewCount) * 100).toFixed(1)}%` : '—'),
    },
    { key: 'updatedAt', header: t('common.updated'), hideOnMobile: true, render: (p) => formatDate(p.updatedAt, lang) },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (p) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          {p.status === 'published' && (
            <>
              <a href={landingUrl(p.slug)} target="_blank" rel="noopener noreferrer" className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" title={t('landing.open')}>
                <ExternalLink className="h-4 w-4" />
              </a>
              <button type="button" onClick={() => copyLink(p.slug)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" title={t('landing.copyLink')}>
                <Copy className="h-4 w-4" />
              </button>
            </>
          )}
          <button type="button" onClick={() => duplicate.mutate(p)} className="rounded-lg px-2 text-xs text-gray-500 hover:bg-gray-100" title={t('landing.duplicate')}>
            {t('landing.duplicate')}
          </button>
          <Link to={`/landing-pages/${p.id}`} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100" title={t('common.edit')}>
            <Pencil className="h-4 w-4" />
          </Link>
          <button type="button" onClick={() => setConfirm(p)} className="rounded-lg p-2 text-red-500 hover:bg-red-50" title={t('common.delete')}>
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader
        title={t('nav.landingPages')}
        subtitle={t('landing.subtitle')}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => navigate('/landing-pages/new')}>{t('landing.new')}</Button>}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <div className="sm:w-72"><SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('landing.search')} /></div>
        <Select value={params.status} onChange={(e) => set({ status: e.target.value })} className="sm:w-44">
          <option value="">{t('landing.allStatuses')}</option>
          <option value="published">{t('landing.published')}</option>
          <option value="draft">{t('landing.draft')}</option>
        </Select>
      </div>
      <DataTable
        columns={columns}
        rows={data?.rows}
        loading={isLoading}
        rowKey={(r) => r.id}
        onRowClick={(r) => navigate(`/landing-pages/${r.id}`)}
        meta={data?.meta}
        onPageChange={(p) => set({ page: p })}
      />
      <ConfirmDialog
        open={!!confirm}
        title={t('common.delete')}
        message={t('landing.deleteConfirm', { title: confirm?.title ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={remove.isPending}
        onConfirm={() => confirm && remove.mutate(confirm.id)}
        onCancel={() => setConfirm(null)}
      />
    </div>
  );
}
