import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { ArrowLeft, FileDown, Printer, Phone, MapPin, User, Truck, CheckCircle2, Tag } from 'lucide-react';
import { SendToCourierButton } from './SendToCourier';
import { orderApi } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT, type TKey } from '../../i18n';
import { usePermission } from '../../hooks/usePermission';
import { formatDate, formatMoney, nullIfEmpty } from '../../lib/format';
import { COURIERS, ORDER_STATUS_FLOW, PERMISSIONS, manualNextStatuses } from '../../lib/constants';
import { Badge, Button, Card, Field, Input, Modal, PageHeader, PageLoader, Select, Switch, Textarea } from '../../components/ui';
import { OrderStatusBadge, PaymentStatusBadge } from '../../components/StatusBadge';
import type { Order, OrderStatus, PaymentStatus } from '../../types';

function StatusAction({ order, canManage }: { order: Order; canManage: boolean }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [target, setTarget] = useState<OrderStatus | null>(null);
  const [note, setNote] = useState('');
  const [restock, setRestock] = useState(true);
  const next = manualNextStatuses(order);
  const sync = useMutation({
    mutationFn: () => orderApi.courierSync(order.id),
    onSuccess: (r) => {
      qc.setQueryData(['order', String(order.id)], r.order);
      qc.invalidateQueries({ queryKey: ['orders'] });
      if (!r.ok) toast.error(r.error || t('orders.syncFailed', { n: 1 }));
      else if (r.changedTo) toast.success(t('orders.statusChanged', { status: t(`status.${r.changedTo}` as TKey) }));
      else toast.success(t('orders.courierSays', { status: r.courierStatus ?? '—' }));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const mutation = useMutation({
    mutationFn: () => orderApi.setStatus(order.id, { status: target!, note: note || undefined, restock }),
    onSuccess: (o) => {
      toast.success(t('orders.statusChanged', { status: t(`status.${o.status}` as TKey) }));
      qc.setQueryData(['order', String(order.id)], o);
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      setTarget(null);
      setNote('');
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  // Booked through a courier API: the courier decides delivered / returned.
  if (order.courierBooking && order.status === 'shipped') {
    return (
      <div className="flex flex-wrap items-center gap-2 text-sm text-gray-600" data-testid="courier-controlled">
        <span>{t('orders.courierControlled', { courier: order.courierName ?? '' })}{order.courierBooking.courierStatus ? ` — ${order.courierBooking.courierStatus}` : ''}</span>
        {canManage && <Button size="sm" variant="outline" loading={sync.isPending} onClick={() => sync.mutate()}>{t('orders.syncNow')}</Button>}
      </div>
    );
  }
  if (!canManage || !next.length) return null;
  const destructive = target === 'cancelled' || target === 'returned';

  return (
    <>
      <div className="flex flex-wrap gap-2">
        {next.map((s) => (
          <Button key={s} size="sm" variant={s === 'cancelled' || s === 'returned' ? 'outline' : 'primary'} onClick={() => setTarget(s)}>
            {t(`orders.action.${s}` as TKey)}
          </Button>
        ))}
      </div>
      <Modal
        open={!!target}
        onClose={() => setTarget(null)}
        size="sm"
        title={target ? t('orders.confirmStatus', { status: t(`status.${target}` as TKey) }) : ''}
        footer={
          <>
            <Button variant="outline" onClick={() => setTarget(null)}>{t('common.cancel')}</Button>
            <Button variant={destructive ? 'danger' : 'primary'} loading={mutation.isPending} onClick={() => mutation.mutate()}>{t('common.confirm')}</Button>
          </>
        }
      >
        <div className="space-y-3">
          <Field label={t('orders.note')} hint={t('orders.noteHint')}>
            <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} />
          </Field>
          {destructive && <Switch checked={restock} onChange={setRestock} label={t('orders.restock')} />}
        </div>
      </Modal>
    </>
  );
}

interface DetailsForm { courierName: string; trackingCode: string; adminNote: string; paymentStatus: PaymentStatus }

function DetailsCard({ order, canManage }: { order: Order; canManage: boolean }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const toForm = (o: Order): DetailsForm => ({ courierName: o.courierName ?? '', trackingCode: o.trackingCode ?? '', adminNote: o.adminNote ?? '', paymentStatus: o.paymentStatus });
  const { register, handleSubmit, reset, formState: { isDirty, isSubmitting } } = useForm<DetailsForm>({ defaultValues: toForm(order) });
  useEffect(() => {
    reset(toForm(order));
  }, [order, reset]);

  const onSubmit = async (d: DetailsForm) => {
    try {
      const o = await orderApi.update(order.id, {
        courierName: nullIfEmpty(d.courierName), trackingCode: nullIfEmpty(d.trackingCode), adminNote: nullIfEmpty(d.adminNote),
        ...(d.paymentStatus !== order.paymentStatus ? { paymentStatus: d.paymentStatus } : {}),
      });
      qc.setQueryData(['order', String(order.id)], o);
      qc.invalidateQueries({ queryKey: ['orders'] });
      toast.success(t('common.saved'));
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <Card title={<span className="flex items-center gap-2"><Truck className="h-4 w-4" />{t('orders.shipping')}</span>}>
      {order.courierBooking && (
        <div className="mb-4 space-y-1 rounded-lg bg-brand-50 p-3 text-sm text-brand-900" data-testid="courier-booking">
          <p className="font-medium">{t('courier.booked', { courier: order.courierName ?? '' })}{order.courierBooking.mode === 'sandbox' && <Badge color="yellow" className="ml-2">{t('cr.mode.sandbox')}</Badge>}</p>
          <p>{t('courier.consignment')}: <span className="font-mono font-semibold">{order.courierBooking.consignmentId}</span></p>
          {order.courierBooking.trackingCode && order.courierBooking.trackingCode !== order.courierBooking.consignmentId && <p>{t('orders.trackingCode')}: <span className="font-mono">{order.courierBooking.trackingCode}</span></p>}
          <p className="text-xs text-brand-800">{t('courier.cod')}: {formatMoney(order.courierBooking.codAmount, lang)} · {formatDate(order.courierBooking.bookedAt, lang)}{order.courierBooking.bookedBy?.name ? ` · ${order.courierBooking.bookedBy.name}` : ''}</p>
        </div>
      )}
      <form onSubmit={handleSubmit(onSubmit)} className="space-y-3">
        <fieldset disabled={!canManage} className="space-y-3">
          <Field label={t('orders.courier')}>
            <Input list="couriers" {...register('courierName')} />
            <datalist id="couriers">{COURIERS.map((c) => <option key={c} value={c} />)}</datalist>
          </Field>
          <Field label={t('orders.trackingCode')}>
            <Input {...register('trackingCode')} />
          </Field>
          <Field label={t('orders.paymentStatus')}>
            <Select {...register('paymentStatus')}>
              {(['unpaid', 'pending', 'paid', 'failed', 'refunded'] as const).map((p) => <option key={p} value={p}>{t(`payment.${p}`)}</option>)}
            </Select>
          </Field>
          <Field label={t('orders.adminNote')} hint={t('orders.adminNoteHint')}>
            <Textarea rows={3} {...register('adminNote')} />
          </Field>
        </fieldset>
        {canManage && <Button type="submit" size="sm" loading={isSubmitting} disabled={!isDirty}>{t('common.save')}</Button>}
      </form>
    </Card>
  );
}

export default function OrderDetailPage() {
  const { id } = useParams();
  const { t, lang } = useT();
  const canManage = usePermission(PERMISSIONS.ORDERS_MANAGE);
  const { data: order, isLoading } = useQuery({ queryKey: ['order', id], queryFn: () => orderApi.get(id!) });
  const [pdfBusy, setPdfBusy] = useState(false);

  if (isLoading || !order) return <PageLoader />;

  const openPdf = async () => {
    setPdfBusy(true);
    try {
      await orderApi.openInvoice(order.id);
    } catch (e) {
      toast.error(errorMessage(e));
    } finally {
      setPdfBusy(false);
    }
  };

  const address = [order.shippingAddress, order.shippingArea, order.shippingCity, order.shippingDistrict].filter(Boolean).join(', ');

  return (
    <div>
      <PageHeader
        title={<span className="flex flex-wrap items-center gap-3">{order.orderNumber} <OrderStatusBadge status={order.status} /></span>}
        subtitle={formatDate(order.createdAt, lang)}
        actions={
          <>
            <Link to="/orders" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100"><ArrowLeft className="h-4 w-4" />{t('common.back')}</Link>
            <Link to={`/orders/${order.id}/print`} target="_blank" className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
              <Printer className="h-4 w-4" />{t('orders.print')}
            </Link>
            {order.trackingCode && (
              <Link to={`/orders/stickers?ids=${order.id}`} target="_blank" className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                <Tag className="h-4 w-4" />{t('sticker.printOne')}
              </Link>
            )}
            <Button variant="outline" icon={<FileDown className="h-4 w-4" />} loading={pdfBusy} onClick={openPdf}>{t('orders.pdfInvoice')}</Button>
          </>
        }
      />

      <div className="mb-6 rounded-xl border border-gray-100 bg-white p-4 shadow-card">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-gray-600">{ORDER_STATUS_FLOW[order.status].length ? t('orders.nextStep') : t('orders.finalStatus')}</p>
          <div className="flex flex-wrap gap-2">
            {canManage && order.status === 'processing' && !order.courierBooking && <SendToCourierButton order={order} />}
            <StatusAction order={order} canManage={canManage} />
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={t('orders.items')} bodyClassName="p-0">
            <ul className="divide-y divide-gray-100">
              {order.items?.map((it) => (
                <li key={it.id} className="flex items-center gap-3 px-5 py-3">
                  {it.image ? <img src={it.image} alt="" className="h-12 w-12 rounded-lg border object-cover" /> : <span className="h-12 w-12 rounded-lg bg-gray-100" />}
                  <div className="min-w-0 flex-1">
                    {it.productId ? (
                      <Link to={`/products/${it.productId}`} className="font-medium text-gray-800 hover:text-brand-700">{it.productName}</Link>
                    ) : (
                      <p className="font-medium text-gray-800">{it.productName}</p>
                    )}
                    <p className="text-xs text-gray-500">{[it.variantName, it.sku].filter(Boolean).join(' · ')}</p>
                  </div>
                  <p className="whitespace-nowrap text-sm text-gray-500">{formatMoney(it.unitPrice, lang)} × {it.quantity}</p>
                  <p className="w-24 whitespace-nowrap text-right font-semibold">{formatMoney(it.total, lang)}</p>
                </li>
              ))}
            </ul>
            <dl className="space-y-1.5 border-t border-gray-100 px-5 py-4 text-sm">
              <div className="flex justify-between"><dt className="text-gray-500">{t('orders.subtotal')}</dt><dd>{formatMoney(order.subtotal, lang)}</dd></div>
              {order.discount > 0 && (
                <div className="flex justify-between text-brand-700"><dt>{t('orders.discount')} {order.couponCode && <Badge color="green">{order.couponCode}</Badge>}</dt><dd>−{formatMoney(order.discount, lang)}</dd></div>
              )}
              <div className="flex justify-between"><dt className="text-gray-500">{t('orders.deliveryCharge')} ({order.deliveryZoneName})</dt><dd>{formatMoney(order.deliveryCharge, lang)}</dd></div>
              <div className="flex justify-between border-t pt-2 text-base font-semibold"><dt>{t('orders.total')}</dt><dd>{formatMoney(order.total, lang)}</dd></div>
            </dl>
          </Card>

          <Card title={t('orders.history')}>
            <ol className="relative space-y-4 border-l border-gray-200 pl-5">
              {[...(order.statusHistory ?? [])].reverse().map((h, i) => (
                <li key={i} className="relative">
                  <span className={clsx('absolute -left-[27px] flex h-4 w-4 items-center justify-center rounded-full ring-4 ring-white', i === 0 ? 'bg-brand-600' : 'bg-gray-300')}>
                    {i === 0 && <CheckCircle2 className="h-3 w-3 text-white" />}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <OrderStatusBadge status={h.status} />
                    <span className="text-xs text-gray-500">{formatDate(h.at, lang)}</span>
                    {h.changedBy && <span className="text-xs text-gray-400">· {h.changedBy.name}</span>}
                  </div>
                  {h.note && <p className="mt-1 text-sm text-gray-600">{h.note}</p>}
                </li>
              ))}
            </ol>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={t('orders.customer')}>
            <div className="space-y-2.5 text-sm">
              <p className="flex items-start gap-2"><User className="mt-0.5 h-4 w-4 text-gray-400" />
                <span>
                  {order.customerName}
                  {order.user ? <Link to={`/customers/${order.user.id}`} className="ml-2 text-xs text-brand-700 hover:underline">{t('orders.viewCustomer')}</Link> : <Badge className="ml-2">{t('orders.guest')}</Badge>}
                </span>
              </p>
              <p className="flex items-center gap-2"><Phone className="h-4 w-4 text-gray-400" /><a href={`tel:${order.customerPhone}`} className="text-brand-700 hover:underline">{order.customerPhone}</a></p>
              {order.customerEmail && <p className="pl-6 text-gray-600">{order.customerEmail}</p>}
              <p className="flex items-start gap-2"><MapPin className="mt-0.5 h-4 w-4 shrink-0 text-gray-400" /><span>{address}</span></p>
              {order.customerNote && <p className="rounded-lg bg-amber-50 p-2 text-amber-900"><strong>{t('orders.customerNote')}:</strong> {order.customerNote}</p>}
            </div>
          </Card>

          <Card title={t('orders.payment')}>
            <div className="space-y-2 text-sm">
              <div className="flex items-center justify-between"><span className="text-gray-500">{t('orders.method')}</span><Badge>{t(`method.${order.paymentMethod}` as TKey)}</Badge></div>
              <div className="flex items-center justify-between"><span className="text-gray-500">{t('common.status')}</span><PaymentStatusBadge status={order.paymentStatus} /></div>
              {order.payments?.map((p) => (
                <div key={p.id} className="rounded-lg bg-gray-50 p-2 text-xs text-gray-600">
                  <div className="flex justify-between"><span>{p.transactionRef}</span><span className="font-medium">{p.status}</span></div>
                  {p.providerTransactionId && <div>TrxID: {p.providerTransactionId}</div>}
                  <div>{formatDate(p.paidAt || p.createdAt, lang)}</div>
                </div>
              ))}
            </div>
          </Card>

          <DetailsCard order={order} canManage={canManage} />
        </div>
      </div>
    </div>
  );
}
