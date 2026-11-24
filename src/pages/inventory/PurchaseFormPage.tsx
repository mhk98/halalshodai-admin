import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ImageOff, Info, Search, Trash2 } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { accountsApi, inventoryApi, productApi } from '../../api/services';
import { useT } from '../../i18n';
import { useDebounce } from '../../hooks/useDebounce';
import { formatMoney } from '../../lib/format';
import { Button, Card, Field, Input, PageHeader, Select, Textarea } from '../../components/ui';
import type { Product } from '../../types';

interface Line {
  uid: number;
  product: Product;
  variantId: string;
  quantity: string;
  unitCost: string;
}

const today = () => new Date().toISOString().slice(0, 10);
const num = (v: string) => (v === '' || Number.isNaN(Number(v)) ? 0 : Number(v));
const round2 = (n: number) => Math.round(n * 100) / 100;

export default function PurchaseFormPage() {
  const { t, lang } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const suppliers = useQuery({ queryKey: ['suppliers', 'all'], queryFn: () => inventoryApi.suppliers({ limit: 100, isActive: 'true' }) });
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: accountsApi.accounts });

  const [supplierId, setSupplierId] = useState('');
  const [date, setDate] = useState(today());
  const [reference, setReference] = useState('');
  const [note, setNote] = useState('');
  const [lines, setLines] = useState<Line[]>([]);
  const [discount, setDiscount] = useState('');
  const [shipping, setShipping] = useState('');
  const [paid, setPaid] = useState('');
  const [accountId, setAccountId] = useState('');
  const [saving, setSaving] = useState(false);
  const uid = useRef(0);

  const activeAccounts = (accounts.data?.rows ?? []).filter((a) => a.isActive);
  useEffect(() => {
    if (!accountId && activeAccounts[0]) setAccountId(String(activeAccounts[0].id));
  }, [activeAccounts, accountId]);

  const subtotal = round2(lines.reduce((s, l) => s + num(l.quantity) * num(l.unitCost), 0));
  const total = round2(subtotal - num(discount) + num(shipping));

  const addProduct = (p: Product) => {
    const variants = p.variants ?? [];
    const single = p.hasVariants && variants.length === 1 ? variants[0] : null;
    const cost = single?.costPrice || (!p.hasVariants ? p.costPrice : undefined);
    setLines((ls) => [...ls, { uid: ++uid.current, product: p, variantId: single ? String(single.id) : '', quantity: '1', unitCost: cost ? String(cost) : '' }]);
  };
  const update = (id: number, patch: Partial<Line>) => setLines((ls) => ls.map((l) => (l.uid === id ? { ...l, ...patch } : l)));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!lines.length) return toast.error(t('pur.noItems'));
    if (lines.some((l) => l.product.hasVariants && !l.variantId)) return toast.error(t('pur.needVariant'));
    if (num(paid) > 0 && !accountId) return toast.error(t('pur.needAccount'));
    setSaving(true);
    try {
      await inventoryApi.createPurchase({
        supplierId: supplierId ? Number(supplierId) : null,
        purchaseDate: date,
        reference: reference.trim() || null,
        note: note.trim() || null,
        discount: num(discount),
        shippingCost: num(shipping),
        items: lines.map((l) => ({ productId: l.product.id, variantId: l.variantId ? Number(l.variantId) : null, quantity: num(l.quantity), unitCost: num(l.unitCost) })),
        ...(num(paid) > 0 ? { payment: { amount: num(paid), accountId: Number(accountId) } } : {}),
      });
      toast.success(t('pur.saved'));
      qc.invalidateQueries({ queryKey: ['inventory'] });
      qc.invalidateQueries({ queryKey: ['purchases'] });
      qc.invalidateQueries({ queryKey: ['products'] });
      navigate('/inventory/purchases');
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} className="max-w-5xl space-y-5" noValidate>
      <PageHeader title={t('pur.new')} subtitle={t('pur.subtitle')} />

      <Card>
        <div className="grid gap-4 sm:grid-cols-3">
          <Field label={t('pur.supplier')}>
            <Select value={supplierId} onChange={(e) => setSupplierId(e.target.value)}>
              <option value="">{t('pur.noSupplier')}</option>
              {suppliers.data?.rows.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </Select>
          </Field>
          <Field label={t('pur.date')} required>
            <Input type="date" value={date} max={today()} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={t('pur.reference')}>
            <Input value={reference} onChange={(e) => setReference(e.target.value)} maxLength={100} />
          </Field>
        </div>
      </Card>

      <Card title={t('pur.items')}>
        <ProductPicker onPick={addProduct} />
        {lines.length > 0 && (
          <div className="mt-4 overflow-x-auto">
            <table className="min-w-full text-sm">
              <thead>
                <tr className="text-left text-xs uppercase tracking-wide text-gray-500">
                  <th className="pb-2 pr-3">{t('inv.product')}</th>
                  <th className="pb-2 pr-3">{t('pur.variant')}</th>
                  <th className="w-24 pb-2 pr-3">{t('pur.qty')}</th>
                  <th className="w-32 pb-2 pr-3">{t('pur.unitCost')}</th>
                  <th className="w-28 pb-2 pr-3 text-right">{t('pur.lineTotal')}</th>
                  <th className="w-10 pb-2" />
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {lines.map((l) => (
                  <tr key={l.uid}>
                    <td className="py-2 pr-3 font-medium text-gray-900">{l.product.name}</td>
                    <td className="py-2 pr-3">
                      {l.product.hasVariants ? (
                        <Select
                          value={l.variantId}
                          invalid={!l.variantId}
                          onChange={(e) => {
                            const v = l.product.variants?.find((x) => String(x.id) === e.target.value);
                            update(l.uid, { variantId: e.target.value, ...(v?.costPrice && !l.unitCost ? { unitCost: String(v.costPrice) } : {}) });
                          }}
                        >
                          <option value="">{t('pur.chooseVariant')}</option>
                          {l.product.variants?.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                        </Select>
                      ) : <span className="text-gray-400">—</span>}
                    </td>
                    <td className="py-2 pr-3"><Input type="number" min={1} step={1} inputMode="numeric" value={l.quantity} onChange={(e) => update(l.uid, { quantity: e.target.value })} invalid={num(l.quantity) < 1} /></td>
                    <td className="py-2 pr-3"><Input type="number" min={0} step="0.01" inputMode="decimal" value={l.unitCost} onChange={(e) => update(l.uid, { unitCost: e.target.value })} /></td>
                    <td className="py-2 pr-3 text-right font-medium">{formatMoney(round2(num(l.quantity) * num(l.unitCost)), lang)}</td>
                    <td className="py-2 text-right">
                      <button type="button" onClick={() => setLines((ls) => ls.filter((x) => x.uid !== l.uid))} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={t('common.delete')}>
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <Field label={t('pur.note')}>
            <Textarea rows={4} value={note} onChange={(e) => setNote(e.target.value)} maxLength={1000} />
          </Field>
          <p className="mt-3 flex items-start gap-2 text-xs text-gray-500"><Info className="mt-0.5 h-3.5 w-3.5 shrink-0" />{t('pur.landedHint')}</p>
        </Card>
        <Card>
          <dl className="space-y-3 text-sm">
            <div className="flex items-center justify-between"><dt className="text-gray-600">{t('pur.subtotal')}</dt><dd className="font-medium">{formatMoney(subtotal, lang)}</dd></div>
            <div className="flex items-center justify-between gap-4"><dt className="text-gray-600">{t('pur.discount')}</dt><dd className="w-36"><Input type="number" min={0} step="0.01" value={discount} onChange={(e) => setDiscount(e.target.value)} /></dd></div>
            <div className="flex items-center justify-between gap-4"><dt className="text-gray-600">{t('pur.shipping')}</dt><dd className="w-36"><Input type="number" min={0} step="0.01" value={shipping} onChange={(e) => setShipping(e.target.value)} /></dd></div>
            <div className="flex items-center justify-between border-t pt-3 text-base"><dt className="font-semibold">{t('pur.total')}</dt><dd className="font-bold">{formatMoney(total, lang)}</dd></div>
            <div className="flex items-center justify-between gap-4"><dt className="text-gray-600">{t('pur.payNow')}</dt><dd className="w-36"><Input type="number" min={0} max={total} step="0.01" value={paid} onChange={(e) => setPaid(e.target.value)} invalid={num(paid) > total} /></dd></div>
            {num(paid) > 0 && (
              <div className="flex items-center justify-between gap-4">
                <dt className="text-gray-600">{t('pur.payFrom')}</dt>
                <dd className="w-48">
                  <Select value={accountId} onChange={(e) => setAccountId(e.target.value)} invalid={!accountId}>
                    <option value="">—</option>
                    {activeAccounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
                  </Select>
                </dd>
              </div>
            )}
            <div className="flex items-center justify-between"><dt className="text-gray-600">{t('pur.due')}</dt><dd className="font-semibold text-red-600">{formatMoney(Math.max(0, round2(total - num(paid))), lang)}</dd></div>
          </dl>
          <Button type="submit" className="mt-5 w-full" loading={saving} disabled={!lines.length || total < 0 || num(paid) > total}>{t('pur.save')}</Button>
        </Card>
      </div>
    </form>
  );
}

/** Search products by name / SKU and pick one. */
function ProductPicker({ onPick }: { onPick: (p: Product) => void }) {
  const { t, lang } = useT();
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const term = useDebounce(q.trim(), 250);
  const box = useRef<HTMLDivElement>(null);
  const results = useQuery({
    queryKey: ['products', 'picker', term],
    queryFn: () => productApi.list({ search: term, limit: 8 }),
    enabled: term.length >= 1,
  });
  const rows = useMemo(() => results.data?.rows ?? [], [results.data]);

  useEffect(() => {
    const close = (e: MouseEvent) => { if (box.current && !box.current.contains(e.target as Node)) setOpen(false); };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  return (
    <div ref={box} className="relative">
      <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
      <Input className="pl-9" value={q} placeholder={t('pur.addProduct')} onChange={(e) => { setQ(e.target.value); setOpen(true); }} onFocus={() => setOpen(true)} />
      {open && term && (
        <ul className="absolute inset-x-0 top-full z-20 mt-1 max-h-80 overflow-y-auto rounded-lg border border-gray-100 bg-white shadow-lg">
          {rows.length === 0 && <li className="p-3 text-sm text-gray-500">{results.isFetching ? '…' : t('common.noData')}</li>}
          {rows.map((p) => (
            <li key={p.id}>
              <button
                type="button"
                onClick={() => { onPick(p); setQ(''); setOpen(false); }}
                className="flex w-full items-center gap-3 px-3 py-2 text-left hover:bg-brand-50"
              >
                {p.image ? <img src={p.image} alt="" className="h-9 w-9 rounded object-cover" /> : <span className="flex h-9 w-9 items-center justify-center rounded bg-gray-100"><ImageOff className="h-4 w-4 text-gray-400" /></span>}
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-gray-900">{p.name}</span>
                  <span className="block text-xs text-gray-500">{p.sku || ''}{p.hasVariants ? ` · ${p.variants?.length ?? 0} sizes` : ''} · {t('inv.stock')}: {p.stock}</span>
                </span>
                {!p.hasVariants && p.costPrice ? <span className="text-xs text-gray-500">{formatMoney(p.costPrice, lang)}</span> : null}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
