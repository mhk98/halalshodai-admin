import { useMutation, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { orderApi } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT, type TKey } from '../../i18n';
import { INLINE_STATUSES, manualNextStatuses } from '../../lib/constants';
import { OrderStatusBadge } from '../../components/StatusBadge';
import type { Order, OrderStatus } from '../../types';

const tone: Partial<Record<OrderStatus, string>> = {
  pending: 'border-amber-300 bg-amber-50 text-amber-800',
  confirmed: 'border-sky-300 bg-sky-50 text-sky-800',
  processing: 'border-violet-300 bg-violet-50 text-violet-800',
};

/**
 * Status in the order list. Pending / confirmed / processing orders can be moved on (or cancelled)
 * right here; shipped parcels show the courier's latest status instead.
 */
export function OrderStatusCell({ order, canManage }: { order: Order; canManage: boolean }) {
  const { t } = useT();
  const qc = useQueryClient();
  const change = useMutation({
    mutationFn: (status: OrderStatus) => orderApi.setStatus(order.id, { status }),
    onSuccess: (o) => {
      toast.success(t('orders.statusChanged', { status: t(`status.${o.status}` as TKey) }));
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['order', String(order.id)] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const next = manualNextStatuses(order);
  if (canManage && INLINE_STATUSES.includes(order.status) && next.length) {
    return (
      <select
        aria-label={t('common.status')}
        name={`status-${order.id}`}
        value={order.status}
        disabled={change.isPending}
        onClick={(e) => e.stopPropagation()}
        onChange={(e) => {
          const s = e.target.value as OrderStatus;
          if (s === 'cancelled' && !window.confirm(t('orders.cancelConfirm', { order: order.orderNumber }))) return;
          change.mutate(s);
        }}
        className={clsx('cursor-pointer rounded-full border py-0.5 pl-2.5 pr-7 text-xs font-medium focus:outline-none focus:ring-2 focus:ring-brand-500 disabled:opacity-60', tone[order.status])}
      >
        <option value={order.status}>{t(`status.${order.status}` as TKey)}</option>
        {next.map((s) => <option key={s} value={s}>→ {t(`status.${s}` as TKey)}</option>)}
      </select>
    );
  }
  return (
    <div className="flex flex-col items-start gap-0.5">
      <OrderStatusBadge status={order.status} />
      {order.courierBooking?.courierStatus && order.status === 'shipped' && (
        <span className="text-[11px] text-gray-500" title={t('orders.courierStatus')}>{order.courierName}: {order.courierBooking.courierStatus}</span>
      )}
    </div>
  );
}
