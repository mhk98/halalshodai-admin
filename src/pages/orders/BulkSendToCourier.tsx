import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { CheckCircle2, Send, Tag, XCircle } from 'lucide-react';
import { courierApi, orderApi, type BulkSendResult, type CourierArea } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT } from '../../i18n';
import { usePermission } from '../../hooks/usePermission';
import { formatMoney } from '../../lib/format';
import { COURIERS, PERMISSIONS } from '../../lib/constants';
import { Button, Field, Input, Modal, Select, Textarea } from '../../components/ui';
import type { Order } from '../../types';

const areaLabel = (a: CourierArea) => [a.name, a.district, a.postCode].filter(Boolean).join(' · ');

/**
 * Send the selected "processing" orders to one courier from the order list.
 * API couriers (set up in API Gateway → Courier API) book every parcel automatically; any other
 * courier takes a consignment ID per order (booked on the courier's own panel).
 */
export function BulkSendToCourierDialog({ orders, onClose }: { orders: Order[]; onClose: () => void }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const canConfigure = usePermission(PERMISSIONS.API_GATEWAY);
  const bookable = useQuery({ queryKey: ['couriers', 'bookable'], queryFn: courierApi.bookable });

  // "api:steadfast" or "manual:Paperfly"
  const options = useMemo(() => {
    const api = (bookable.data ?? []).map((c) => ({ value: `api:${c.code}`, label: `${c.name}${c.mode === 'sandbox' ? ` — ${t('cr.mode.sandbox')}` : ''} · API`, needsArea: c.needsArea }));
    const apiNames = new Set((bookable.data ?? []).map((c) => c.name));
    const manual = COURIERS.filter((n) => !apiNames.has(n)).map((n) => ({ value: `manual:${n}`, label: `${n} · ${t('courier.byHand')}`, needsArea: false }));
    return [...api, ...manual];
  }, [bookable.data, t]);
  const [choice, setChoice] = useState('');
  const selected = options.find((o) => o.value === choice) ?? options[0];
  const manual = selected?.value.startsWith('manual:') ?? false;
  const courierValue = selected?.value.split(':').slice(1).join(':') ?? '';

  const areas = useQuery({
    queryKey: ['couriers', courierValue, 'areas'],
    queryFn: () => courierApi.areas(courierValue as 'redx'),
    enabled: Boolean(selected?.needsArea),
    staleTime: 3600_000,
  });
  const [areaText, setAreaText] = useState<Record<number, string>>({});
  const [consignment, setConsignment] = useState<Record<number, string>>({});
  const [weight, setWeight] = useState('0.5');
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<BulkSendResult | null>(null);

  const areaOf = (id: number) => areas.data?.find((a) => areaLabel(a) === areaText[id]);
  const missing = orders.filter((o) => (manual ? !consignment[o.id]?.trim() : selected?.needsArea ? !areaOf(o.id) : false));
  const weightOk = manual || (Number(weight) >= 0.1 && Number(weight) <= 30);
  const resultOf = (id: number) => result?.results.find((r) => r.id === id);

  const submit = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      const data = await orderApi.sendManyToCourier({
        courier: courierValue,
        ...(manual ? { manual: true } : { weightKg: Number(weight) || 0.5 }),
        note: note.trim() || undefined,
        orders: orders.map((o) => ({
          id: o.id,
          ...(manual ? { consignmentId: consignment[o.id]?.trim() } : {}),
          ...(selected.needsArea && areaOf(o.id) ? { area: { id: areaOf(o.id)!.id, name: areaOf(o.id)!.name } } : {}),
        })),
      });
      setResult(data);
      qc.invalidateQueries({ queryKey: ['orders'] });
      qc.invalidateQueries({ queryKey: ['order'] });
      qc.invalidateQueries({ queryKey: ['dashboard'] });
      if (data.failed) toast.error(t('courier.bulkPartial', { sent: data.sent, failed: data.failed }), { duration: 6000 });
      else toast.success(t('courier.bulkDone', { n: data.sent }));
    } catch (e) {
      toast.error(errorMessage(e), { duration: 6000 });
    } finally {
      setBusy(false);
    }
  };

  const sentIds = result?.results.filter((r) => r.ok).map((r) => r.id) ?? [];

  return (
    <Modal
      open
      onClose={onClose}
      size="xl"
      title={t('courier.bulkTitle', { n: orders.length })}
      footer={
        result ? (
          <>
            {sentIds.length > 0 && (
              <Link to={`/orders/stickers?ids=${sentIds.join(',')}`} target="_blank" className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-4 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50">
                <Tag className="h-4 w-4" />{t('sticker.printPage', { n: sentIds.length })}
              </Link>
            )}
            <Button onClick={onClose}>{t('common.close')}</Button>
          </>
        ) : (
          <>
            <Button variant="outline" onClick={onClose}>{t('common.cancel')}</Button>
            <Button icon={<Send className="h-4 w-4" />} loading={busy} disabled={bookable.isLoading || !selected || missing.length > 0 || !weightOk} onClick={submit}>
              {t('courier.sendN', { n: orders.length })}
            </Button>
          </>
        )
      }
    >
      <div className="space-y-4">
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('courier.courier')} className="sm:col-span-2">
            {bookable.isLoading ? (
              <Input disabled value={t('common.loading')} readOnly />
            ) : (
              <Select name="bulkCourier" value={selected?.value ?? ''} disabled={Boolean(result) || busy} onChange={(e) => setChoice(e.target.value)}>
                {options.map((o) => <option key={o.value} value={o.value}>{o.label}</option>)}
              </Select>
            )}
          </Field>
          {!manual && (
            <Field label={t('courier.weight')}>
              <Input type="number" step="0.1" min="0.1" max="30" name="weightKg" value={weight} disabled={Boolean(result)} onChange={(e) => setWeight(e.target.value)} invalid={!weightOk} />
            </Field>
          )}
        </div>
        <p className="text-xs text-gray-500">
          {manual ? t('courier.byHandHint') : t('courier.apiHint')}{' '}
          {!manual && bookable.isSuccess && canConfigure && <Link to="/api-gateway/couriers" className="text-brand-700 hover:underline">{t('courier.setUp')}</Link>}
        </p>
        {!manual && selected?.label.includes(t('cr.mode.sandbox')) && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{t('courier.sandboxNote')}</p>}

        <div className="overflow-x-auto rounded-lg border border-gray-200">
          <table className="min-w-full text-sm">
            <thead className="bg-gray-50 text-left text-xs uppercase text-gray-500">
              <tr>
                <th className="px-3 py-2">{t('orders.order')}</th>
                <th className="px-3 py-2">{t('orders.customer')}</th>
                <th className="px-3 py-2 text-right">{t('courier.cod')}</th>
                {(manual || selected?.needsArea) && <th className="px-3 py-2">{manual ? t('courier.consignment') : t('courier.area')}</th>}
                {result && <th className="px-3 py-2">{t('common.status')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {orders.map((o) => {
                const r = resultOf(o.id);
                return (
                  <tr key={o.id} data-order-id={o.id}>
                    <td className="whitespace-nowrap px-3 py-2 font-medium">{o.orderNumber}</td>
                    <td className="px-3 py-2"><span className="block">{o.customerName}</span><span className="text-xs text-gray-500">{o.customerPhone}</span></td>
                    <td className="whitespace-nowrap px-3 py-2 text-right">{formatMoney(o.paymentStatus === 'paid' ? 0 : o.total, lang)}</td>
                    {manual && (
                      <td className="px-3 py-2">
                        <Input name={`consignment-${o.id}`} value={consignment[o.id] ?? ''} disabled={Boolean(result)} onChange={(e) => setConsignment((c) => ({ ...c, [o.id]: e.target.value }))} placeholder={t('courier.consignment')} className="min-w-[150px]" />
                      </td>
                    )}
                    {!manual && selected?.needsArea && (
                      <td className="px-3 py-2">
                        <Input list="bulk-courier-areas" name={`area-${o.id}`} value={areaText[o.id] ?? ''} disabled={Boolean(result)} onChange={(e) => setAreaText((a) => ({ ...a, [o.id]: e.target.value }))} placeholder={areas.isLoading ? t('common.loading') : t('courier.areaPlaceholder')} invalid={Boolean(areaText[o.id]) && !areaOf(o.id)} className="min-w-[180px]" />
                      </td>
                    )}
                    {result && (
                      <td className="px-3 py-2 text-xs">
                        {r?.ok ? (
                          <span className="flex items-center gap-1 text-green-700"><CheckCircle2 className="h-4 w-4 shrink-0" /><span className="font-mono">{r.consignmentId}</span></span>
                        ) : (
                          <span className="flex items-start gap-1 text-red-700"><XCircle className="mt-0.5 h-4 w-4 shrink-0" />{r?.error}</span>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {selected?.needsArea && <datalist id="bulk-courier-areas">{areas.data?.map((a) => <option key={a.id} value={areaLabel(a)} />)}</datalist>}
        {areas.isError && <p className="text-sm text-red-600">{errorMessage(areas.error)}</p>}

        {!result && (
          <Field label={t('courier.note')} hint={t('courier.bulkNoteHint')}>
            <Textarea rows={2} name="note" value={note} onChange={(e) => setNote(e.target.value)} maxLength={250} />
          </Field>
        )}
        {!result && missing.length > 0 && selected && (manual || selected.needsArea) && (
          <p className="text-sm text-amber-700">{t(manual ? 'courier.needConsignments' : 'courier.needAreas', { n: missing.length })}</p>
        )}
      </div>
    </Modal>
  );
}

