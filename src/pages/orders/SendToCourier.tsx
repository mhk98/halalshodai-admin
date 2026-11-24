import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Send } from 'lucide-react';
import { courierApi, orderApi, type BookableCourier, type CourierArea } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT, type TKey } from '../../i18n';
import { usePermission } from '../../hooks/usePermission';
import { formatMoney } from '../../lib/format';
import { PERMISSIONS } from '../../lib/constants';
import { Badge, Button, Field, Input, Modal, Select, Textarea } from '../../components/ui';
import type { Order } from '../../types';

/**
 * "Send to courier" for an order in processing: books the parcel through the courier's API
 * (credentials from API Gateway → Courier API). On success the order is shipped and has a
 * consignment ID, so its sticker can be printed.
 */
export function SendToCourierButton({ order }: { order: Order }) {
  const { t } = useT();
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button size="sm" icon={<Send className="h-4 w-4" />} onClick={() => setOpen(true)}>{t('courier.send')}</Button>
      {open && <SendToCourierDialog order={order} onClose={() => setOpen(false)} />}
    </>
  );
}

function SendToCourierDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const canConfigure = usePermission(PERMISSIONS.API_GATEWAY);
  const couriers = useQuery({ queryKey: ['couriers', 'bookable'], queryFn: courierApi.bookable });
  const [code, setCode] = useState<BookableCourier['code'] | ''>('');
  const selected = couriers.data?.find((c) => c.code === (code || couriers.data?.[0]?.code));
  const [weight, setWeight] = useState('0.5');
  const [note, setNote] = useState(order.customerNote ?? '');
  const [areaText, setAreaText] = useState('');
  const areas = useQuery({
    queryKey: ['couriers', selected?.code, 'areas'],
    queryFn: () => courierApi.areas(selected!.code),
    enabled: Boolean(selected?.needsArea),
    staleTime: 3600_000,
  });
  const area = useMemo<CourierArea | undefined>(() => areas.data?.find((a) => areaLabel(a) === areaText), [areas.data, areaText]);
  const codAmount = order.paymentStatus === 'paid' ? 0 : order.total;

  const send = useMutation({
    mutationFn: () =>
      orderApi.sendToCourier(order.id, {
        courier: selected!.code,
        weightKg: Number(weight) || 0.5,
        note: note.trim() || undefined,
        ...(selected?.needsArea && area ? { area: { id: area.id, name: area.name } } : {}),
      }),
    onSuccess: (o) => {
      qc.setQueryData(['order', String(order.id)], o);
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      toast.success(t('courier.sent', { courier: o.courierName ?? '', id: o.trackingCode ?? '' }));
      onClose();
    },
    onError: (e) => toast.error(errorMessage(e), { duration: 6000 }),
  });

  const none = couriers.isSuccess && couriers.data.length === 0;
  const weightOk = Number(weight) >= 0.1 && Number(weight) <= 30;
  const canSend = Boolean(selected) && weightOk && (!selected?.needsArea || Boolean(area));

  return (
    <Modal
      open
      onClose={onClose}
      title={t('courier.sendTitle', { order: order.orderNumber })}
      footer={
        <>
          <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
          {!none && <Button loading={send.isPending} disabled={!canSend} onClick={() => send.mutate()} icon={<Send className="h-4 w-4" />}>{t('courier.sendNow')}</Button>}
        </>
      }
    >
      {couriers.isLoading ? (
        <p className="text-sm text-gray-500">{t('common.loading')}</p>
      ) : none ? (
        <div className="space-y-2 text-sm text-gray-700">
          <p>{t('courier.noneReady')}</p>
          {canConfigure && <Link to="/api-gateway/couriers" className="font-medium text-brand-700 hover:underline">{t('courier.setUp')}</Link>}
          <p className="text-xs text-gray-500">{t('courier.manualHint')}</p>
        </div>
      ) : (
        <div className="space-y-4">
          <Field label={t('courier.courier')}>
            <Select value={selected?.code ?? ''} onChange={(e) => { setCode(e.target.value as BookableCourier['code']); setAreaText(''); }} name="courier">
              {couriers.data?.map((c) => (
                <option key={c.code} value={c.code}>{c.name}{c.mode ? ` — ${t(`cr.mode.${c.mode}` as TKey)}` : ''}</option>
              ))}
            </Select>
          </Field>
          {selected?.mode === 'sandbox' && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{t('courier.sandboxNote')}</p>}

          {selected?.needsArea && (
            <Field label={t('courier.area')} hint={areas.isError ? errorMessage(areas.error) : t('courier.areaHint')}>
              <Input list="courier-areas" name="area" value={areaText} onChange={(e) => setAreaText(e.target.value)} placeholder={areas.isLoading ? t('common.loading') : t('courier.areaPlaceholder')} invalid={Boolean(areaText) && !area} />
              <datalist id="courier-areas">{areas.data?.map((a) => <option key={a.id} value={areaLabel(a)} />)}</datalist>
            </Field>
          )}

          <div className="grid grid-cols-2 gap-4">
            <Field label={t('courier.weight')}>
              <Input type="number" step="0.1" min="0.1" max="30" name="weightKg" value={weight} onChange={(e) => setWeight(e.target.value)} invalid={!weightOk} />
            </Field>
            <Field label={t('courier.cod')}>
              <div className="flex h-[42px] items-center gap-2 text-lg font-semibold">
                {formatMoney(codAmount, lang)}
                {codAmount === 0 && <Badge color="green">{t('payment.paid')}</Badge>}
              </div>
            </Field>
          </div>
          <Field label={t('courier.note')} hint={t('courier.noteHint')}>
            <Textarea rows={2} name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} />
          </Field>
          <p className="text-xs text-gray-500">{t('courier.afterSend')}</p>
        </div>
      )}
    </Modal>
  );
}

const areaLabel = (a: CourierArea) => [a.name, a.district, a.postCode].filter(Boolean).join(' · ');
