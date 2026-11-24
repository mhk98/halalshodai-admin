import { Badge, type BadgeColor } from './ui';
import { useT, type TKey } from '../i18n';
import type { OrderStatus, PaymentStatus, ReviewStatus } from '../types';

const orderColors: Record<OrderStatus, BadgeColor> = {
  pending: 'yellow',
  confirmed: 'blue',
  processing: 'purple',
  shipped: 'orange',
  delivered: 'green',
  cancelled: 'red',
  returned: 'gray',
};
const paymentColors: Record<PaymentStatus, BadgeColor> = {
  unpaid: 'gray',
  pending: 'yellow',
  paid: 'green',
  failed: 'red',
  refunded: 'purple',
};
const reviewColors: Record<ReviewStatus, BadgeColor> = { pending: 'yellow', approved: 'green', rejected: 'red' };

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const { t } = useT();
  return <Badge color={orderColors[status]}>{t(`status.${status}` as TKey)}</Badge>;
}

export function PaymentStatusBadge({ status }: { status: PaymentStatus }) {
  const { t } = useT();
  return <Badge color={paymentColors[status]}>{t(`payment.${status}` as TKey)}</Badge>;
}

export function ReviewStatusBadge({ status }: { status: ReviewStatus }) {
  const { t } = useT();
  return <Badge color={reviewColors[status]}>{t(`review.${status}` as TKey)}</Badge>;
}

export function ActiveBadge({ active }: { active: boolean }) {
  const { t } = useT();
  return <Badge color={active ? 'green' : 'gray'}>{active ? t('common.active') : t('common.inactive')}</Badge>;
}
