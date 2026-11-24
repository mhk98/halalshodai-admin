import { useNavigate } from 'react-router-dom';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { customerApi } from '../../api/services';
import { useT } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { ActiveBadge } from '../../components/StatusBadge';
import { PageHeader, Select } from '../../components/ui';
import type { Customer } from '../../types';

const DEFAULTS = { search: '', isActive: '' };

export default function CustomerListPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const { params, set, page } = useListParams(DEFAULTS);
  const { data, isLoading } = useQuery({
    queryKey: ['customers', params],
    queryFn: () => customerApi.list({ ...params, page, limit: 20 }),
    placeholderData: keepPreviousData,
  });

  const columns: Column<Customer>[] = [
    {
      key: 'name',
      header: t('customers.customer'),
      render: (c) => (
        <div className="flex min-w-[180px] items-center gap-3">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-earth-100 text-sm font-semibold text-earth-700">{c.name[0]?.toUpperCase()}</span>
          <div>
            <p className="font-medium text-gray-900">{c.name}</p>
            <p className="text-xs text-gray-500">{c.phone || c.email}</p>
          </div>
        </div>
      ),
    },
    { key: 'email', header: t('customers.email'), hideOnMobile: true, render: (c) => c.email ?? '—' },
    { key: 'orders', header: t('customers.orders'), render: (c) => formatNumber(c.orderCount, lang) },
    { key: 'spent', header: t('customers.totalSpent'), render: (c) => <span className="whitespace-nowrap">{formatMoney(c.totalSpent, lang)}</span> },
    { key: 'joined', header: t('customers.joined'), hideOnMobile: true, render: (c) => formatDate(c.createdAt, lang, false) },
    { key: 'status', header: t('common.status'), render: (c) => <ActiveBadge active={c.isActive} /> },
  ];

  return (
    <div>
      <PageHeader title={t('nav.customers')} subtitle={data ? t('common.totalItems', { n: formatNumber(data.meta.total, lang) }) : undefined} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('customers.searchPlaceholder')} />
        <Select className="sm:w-40" value={params.isActive} onChange={(e) => set({ isActive: e.target.value })}>
          <option value="">{t('common.allStatus')}</option>
          <option value="true">{t('common.active')}</option>
          <option value="false">{t('customers.blocked')}</option>
        </Select>
      </div>
      <DataTable columns={columns} rows={data?.rows} loading={isLoading} rowKey={(c) => c.id} onRowClick={(c) => navigate(`/customers/${c.id}`)} meta={data?.meta} onPageChange={(p) => set({ page: p })} />
    </div>
  );
}
