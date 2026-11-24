import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Ban, CheckCircle, Mail, MapPin, Phone } from 'lucide-react';
import { customerApi } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT } from '../../i18n';
import { usePermission } from '../../hooks/usePermission';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { PERMISSIONS } from '../../lib/constants';
import { Badge, Button, Card, ConfirmDialog, EmptyState, PageHeader, PageLoader } from '../../components/ui';
import { ActiveBadge, OrderStatusBadge } from '../../components/StatusBadge';

export default function CustomerDetailPage() {
  const { id } = useParams();
  const { t, lang } = useT();
  const qc = useQueryClient();
  const canManage = usePermission(PERMISSIONS.CUSTOMERS_MANAGE);
  const [confirm, setConfirm] = useState(false);
  const { data: c, isLoading } = useQuery({ queryKey: ['customer', id], queryFn: () => customerApi.get(id!) });

  const toggle = useMutation({
    mutationFn: () => customerApi.setStatus(c!.id, !c!.isActive),
    onSuccess: () => {
      toast.success(t('common.saved'));
      setConfirm(false);
      qc.invalidateQueries({ queryKey: ['customer', id] });
      qc.invalidateQueries({ queryKey: ['customers'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (isLoading || !c) return <PageLoader />;

  return (
    <div>
      <PageHeader
        title={<span className="flex items-center gap-3">{c.name} <ActiveBadge active={c.isActive} /></span>}
        subtitle={t('customers.memberSince', { date: formatDate(c.createdAt, lang, false) })}
        actions={
          <>
            <Link to="/customers" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100"><ArrowLeft className="h-4 w-4" />{t('common.back')}</Link>
            {canManage && (
              <Button variant={c.isActive ? 'danger' : 'primary'} icon={c.isActive ? <Ban className="h-4 w-4" /> : <CheckCircle className="h-4 w-4" />} onClick={() => setConfirm(true)}>
                {c.isActive ? t('customers.block') : t('customers.unblock')}
              </Button>
            )}
          </>
        }
      />

      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {[
          [t('customers.orders'), formatNumber(c.stats?.orderCount, lang)],
          [t('customers.totalSpent'), formatMoney(c.stats?.totalSpent, lang)],
          [t('customers.lastOrder'), formatDate(c.stats?.lastOrderAt, lang, false)],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-gray-100 bg-white p-4 shadow-card">
            <p className="text-sm text-gray-500">{label}</p>
            <p className="mt-1 text-xl font-semibold">{value}</p>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card title={t('customers.recentOrders')} className="lg:col-span-2" bodyClassName="p-0">
          {c.recentOrders?.length ? (
            <ul className="divide-y divide-gray-100">
              {c.recentOrders.map((o) => (
                <li key={o.id}>
                  <Link to={`/orders/${o.id}`} className="flex items-center justify-between gap-3 px-5 py-3 hover:bg-gray-50">
                    <div>
                      <p className="text-sm font-medium">{o.orderNumber}</p>
                      <p className="text-xs text-gray-500">{formatDate(o.createdAt, lang)}</p>
                    </div>
                    <div className="flex items-center gap-3">
                      <span className="text-sm font-semibold">{formatMoney(o.total, lang)}</span>
                      <OrderStatusBadge status={o.status} />
                    </div>
                  </Link>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState title={t('customers.noOrders')} />
          )}
        </Card>

        <div className="space-y-6">
          <Card title={t('customers.contact')}>
            <div className="space-y-2 text-sm">
              {c.phone && (
                <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-gray-400" /><a href={`tel:${c.phone}`} className="text-brand-700">{c.phone}</a>
                  {c.phoneVerifiedAt && <Badge color="green">{t('customers.verified')}</Badge>}
                </p>
              )}
              {c.email && <p className="flex items-center gap-2"><Mail className="h-4 w-4 text-gray-400" />{c.email}</p>}
            </div>
          </Card>
          <Card title={t('customers.addresses')}>
            {c.addresses?.length ? (
              <ul className="space-y-3 text-sm">
                {c.addresses.map((a) => (
                  <li key={a.id} className="flex gap-2">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" />
                    <div>
                      <p className="font-medium">{a.label} {a.isDefault && <Badge color="green">{t('customers.default')}</Badge>}</p>
                      <p className="text-gray-600">{a.fullName}, {a.phone}</p>
                      <p className="text-gray-600">{[a.addressLine, a.area, a.city, a.district].filter(Boolean).join(', ')}</p>
                    </div>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-sm text-gray-500">{t('common.noData')}</p>
            )}
          </Card>
        </div>
      </div>

      <ConfirmDialog
        open={confirm}
        danger={c.isActive}
        title={c.isActive ? t('customers.block') : t('customers.unblock')}
        message={c.isActive ? t('customers.blockMessage') : t('customers.unblockMessage')}
        confirmLabel={t('common.confirm')}
        cancelLabel={t('common.cancel')}
        loading={toggle.isPending}
        onConfirm={() => toggle.mutate()}
        onCancel={() => setConfirm(false)}
      />
    </div>
  );
}
