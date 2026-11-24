import { useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { orderApi, settingsApi } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { formatDate, formatMoney } from '../../lib/format';
import { APP_NAME } from '../../lib/constants';
import { Button, PageLoader } from '../../components/ui';

/** Printable HTML invoice (supports Bangla). Opens the print dialog automatically. */
export default function OrderPrintPage() {
  const { id } = useParams();
  const { t, lang } = useT();
  const order = useQuery({ queryKey: ['order', id], queryFn: () => orderApi.get(id!) });
  const settings = useQuery({ queryKey: ['settings', 'public'], queryFn: settingsApi.public, retry: false });
  const flat = settings.data ?? {};
  const ready = order.data && !settings.isLoading;

  useEffect(() => {
    if (ready) {
      const id2 = setTimeout(() => window.print(), 400);
      return () => clearTimeout(id2);
    }
  }, [ready]);

  if (!ready) return <PageLoader />;
  const o = order.data!;
  const siteName = (flat.site_name as string) || APP_NAME;
  const address = (lang === 'bn' ? flat.address_bn : flat.address) as string | undefined;

  return (
    <div className="mx-auto max-w-3xl bg-white p-6 text-sm text-gray-800 sm:p-10">
      <div className="no-print mb-6 flex justify-end">
        <Button icon={<Printer className="h-4 w-4" />} onClick={() => window.print()}>{t('orders.print')}</Button>
      </div>

      <header className="flex items-start justify-between gap-6 border-b pb-5">
        <div>
          {flat.logo ? <img src={flat.logo as string} alt={siteName} className="mb-2 h-12" /> : <h1 className="text-2xl font-bold text-brand-700">{siteName}</h1>}
          <p className="text-gray-600">{address}</p>
          <p className="text-gray-600">{[flat.hotline || flat.phone, flat.email].filter(Boolean).join(' · ') as string}</p>
        </div>
        <div className="text-right">
          <h2 className="text-xl font-bold uppercase tracking-wide">{t('invoice.title')}</h2>
          <p className="mt-1"><span className="text-gray-500">{t('invoice.number')}:</span> {o.orderNumber}</p>
          <p><span className="text-gray-500">{t('invoice.date')}:</span> {formatDate(o.createdAt, lang)}</p>
          <p><span className="text-gray-500">{t('orders.payment')}:</span> {t(`method.${o.paymentMethod}` as TKey)} ({t(`payment.${o.paymentStatus}` as TKey)})</p>
        </div>
      </header>

      <section className="grid grid-cols-2 gap-6 py-5">
        <div>
          <h3 className="mb-1 font-semibold">{t('invoice.billTo')}</h3>
          <p>{o.customerName}</p>
          <p>{o.customerPhone}</p>
          {o.customerEmail && <p>{o.customerEmail}</p>}
          <p className="text-gray-600">{[o.shippingAddress, o.shippingArea, o.shippingCity, o.shippingDistrict].filter(Boolean).join(', ')}</p>
        </div>
        <div className="text-right">
          <h3 className="mb-1 font-semibold">{t('orders.zone')}</h3>
          <p>{o.deliveryZoneName}</p>
          {o.trackingCode && <p className="text-gray-600">{o.courierName}: {o.trackingCode}</p>}
        </div>
      </section>

      <table className="w-full border-collapse">
        <thead>
          <tr className="bg-brand-700 text-left text-white">
            <th className="px-3 py-2">#</th>
            <th className="px-3 py-2">{t('invoice.item')}</th>
            <th className="px-3 py-2 text-right">{t('invoice.qty')}</th>
            <th className="px-3 py-2 text-right">{t('invoice.unitPrice')}</th>
            <th className="px-3 py-2 text-right">{t('orders.total')}</th>
          </tr>
        </thead>
        <tbody>
          {o.items?.map((it, i) => (
            <tr key={it.id} className="border-b odd:bg-brand-50/40">
              <td className="px-3 py-2">{i + 1}</td>
              <td className="px-3 py-2">{it.productName}{it.variantName && <span className="text-gray-500"> ({it.variantName})</span>}</td>
              <td className="px-3 py-2 text-right">{it.quantity}</td>
              <td className="px-3 py-2 text-right">{formatMoney(it.unitPrice, lang)}</td>
              <td className="px-3 py-2 text-right">{formatMoney(it.total, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <div className="ml-auto mt-4 w-64 space-y-1">
        <div className="flex justify-between"><span>{t('orders.subtotal')}</span><span>{formatMoney(o.subtotal, lang)}</span></div>
        {o.discount > 0 && <div className="flex justify-between"><span>{t('orders.discount')}{o.couponCode ? ` (${o.couponCode})` : ''}</span><span>−{formatMoney(o.discount, lang)}</span></div>}
        <div className="flex justify-between"><span>{t('orders.deliveryCharge')}</span><span>{formatMoney(o.deliveryCharge, lang)}</span></div>
        <div className="flex justify-between border-t pt-1 text-base font-bold"><span>{t('orders.total')}</span><span>{formatMoney(o.total, lang)}</span></div>
        {o.paymentStatus !== 'paid' && <div className="flex justify-between font-semibold text-red-700"><span>{t('invoice.due')}</span><span>{formatMoney(o.total, lang)}</span></div>}
      </div>

      {o.customerNote && <p className="mt-6 rounded bg-gray-50 p-3"><strong>{t('orders.customerNote')}:</strong> {o.customerNote}</p>}
      <p className="mt-10 text-center text-xs text-gray-500">{t('invoice.thanks', { name: siteName })}</p>
    </div>
  );
}
