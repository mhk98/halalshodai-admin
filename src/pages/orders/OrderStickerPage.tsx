import { useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQueries, useQuery } from '@tanstack/react-query';
import { Printer } from 'lucide-react';
import { orderApi, settingsApi } from '../../api/services';
import { useT } from '../../i18n';
import { formatDate, formatMoney } from '../../lib/format';
import { APP_NAME } from '../../lib/constants';
import { Barcode } from '../../components/Barcode';
import { Button, PageLoader } from '../../components/ui';
import type { Order } from '../../types';

/**
 * Courier stickers (100 × 75 mm labels, one per page) for orders that have a consignment ID.
 * /orders/stickers?ids=1,2,3 — opens the print dialog automatically.
 */
export default function OrderStickerPage() {
  const { t } = useT();
  const [params] = useSearchParams();
  const ids = (params.get('ids') || '').split(',').map((s) => s.trim()).filter((s) => /^\d+$/.test(s)).slice(0, 100);
  const orders = useQueries({ queries: ids.map((id) => ({ queryKey: ['order', id], queryFn: () => orderApi.get(id) })) });
  const settings = useQuery({ queryKey: ['settings', 'public'], queryFn: settingsApi.public, retry: false });
  const loading = orders.some((q) => q.isLoading) || settings.isLoading;
  const list = orders.map((q) => q.data).filter((o): o is Order => Boolean(o));
  const printable = list.filter((o) => o.trackingCode);
  const skipped = list.filter((o) => !o.trackingCode);

  useEffect(() => {
    if (!loading && printable.length) {
      const timer = setTimeout(() => window.print(), 500);
      return () => clearTimeout(timer);
    }
  }, [loading, printable.length]);

  if (loading) return <PageLoader />;
  const flat = settings.data ?? {};
  const shop = {
    name: (flat.site_name as string) || APP_NAME,
    phone: (flat.hotline || flat.phone) as string | undefined,
    logo: flat.logo as string | undefined,
  };

  return (
    <div className="min-h-screen bg-gray-100 py-6 print:bg-white print:p-0">
      {/* Label paper: 100 × 75 mm, no margins. */}
      <style>{'@media print { @page { size: 100mm 75mm; margin: 0; } body { background: #fff; } }'}</style>
      <div className="no-print mx-auto mb-4 flex max-w-[100mm] flex-col gap-2">
        <Button icon={<Printer className="h-4 w-4" />} onClick={() => window.print()} disabled={!printable.length}>
          {t('sticker.print', { n: printable.length })}
        </Button>
        {skipped.length > 0 && <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-900">{t('sticker.skipped', { orders: skipped.map((o) => o.orderNumber).join(', ') })}</p>}
        {!ids.length && <p className="text-sm text-gray-600">{t('sticker.none')}</p>}
        <p className="text-xs text-gray-500">{t('sticker.paperHint')}</p>
      </div>
      {printable.map((o) => <Sticker key={o.id} order={o} shop={shop} />)}
    </div>
  );
}

function Sticker({ order: o, shop }: { order: Order; shop: { name: string; phone?: string; logo?: string } }) {
  const { t, lang } = useT();
  const cod = o.courierBooking ? o.courierBooking.codAmount : o.paymentStatus === 'paid' ? 0 : o.total;
  const address = [o.shippingAddress, o.shippingArea, o.shippingCity, o.shippingDistrict].filter(Boolean).join(', ');
  const qty = o.items?.reduce((n, i) => n + i.quantity, 0) ?? o.itemCount ?? 0;
  const area = o.courierBooking?.area?.name;

  return (
    <section
      className="sticker mx-auto mb-4 flex h-[75mm] w-[100mm] flex-col overflow-hidden border border-black bg-white p-[3mm] text-[9pt] leading-tight text-black shadow print:mb-0 print:border-0 print:shadow-none"
      style={{ breakAfter: 'page' }}
      data-order={o.orderNumber}
    >
      <header className="flex items-start justify-between gap-2 border-b border-black pb-[1.5mm]">
        <div className="min-w-0">
          {shop.logo ? <img src={shop.logo} alt={shop.name} className="h-[7mm] object-contain" /> : <p className="text-[11pt] font-bold">{shop.name}</p>}
          {shop.phone && <p className="text-[7.5pt]">{t('sticker.hotline')}: {shop.phone}</p>}
        </div>
        <div className="text-right">
          <p className="text-[12pt] font-extrabold uppercase">{o.courierName}</p>
          <p className="text-[7.5pt]">{formatDate(o.courierBooking?.bookedAt ?? o.createdAt, lang)}</p>
        </div>
      </header>

      <div className="flex flex-col items-center py-[1.5mm]">
        <Barcode value={o.trackingCode!} height={40} className="h-[12mm] w-[80mm]" />
        <p className="mt-[0.5mm] font-mono text-[10pt] font-bold tracking-wider">{o.trackingCode}</p>
      </div>

      <div className="flex flex-1 gap-[2mm] border-t border-black pt-[1.5mm]">
        <div className="min-w-0 flex-1">
          <p className="text-[7pt] uppercase text-gray-700">{t('sticker.to')}</p>
          <p className="truncate text-[10.5pt] font-bold">{o.customerName}</p>
          <p className="text-[10.5pt] font-bold">{o.customerPhone}</p>
          <p className="line-clamp-3 text-[8.5pt]">{address}</p>
          {area && <p className="text-[8pt] font-semibold">{t('courier.area')}: {area}</p>}
        </div>
        <div className="flex w-[30mm] shrink-0 flex-col items-center justify-center border-l border-black pl-[2mm] text-center">
          <p className="text-[7.5pt] font-semibold uppercase">{cod > 0 ? t('sticker.cod') : t('sticker.paid')}</p>
          <p className="text-[14pt] font-extrabold">{formatMoney(cod, lang)}</p>
        </div>
      </div>

      <footer className="mt-[1mm] flex justify-between gap-2 border-t border-black pt-[1mm] text-[7.5pt]">
        <span className="font-semibold">{o.orderNumber}</span>
        <span>{t('sticker.items', { n: qty })}{o.courierBooking?.weightKg ? ` · ${o.courierBooking.weightKg} kg` : ''}</span>
      </footer>
    </section>
  );
}
