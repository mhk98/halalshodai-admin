import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import {
  ArrowDown, ArrowLeft, ArrowUp, ExternalLink, Film, HelpCircle, Image as ImageIcon, Images, ListChecks, Megaphone,
  MousePointerClick, Plus, ShoppingCart, Trash2, Type, X, type LucideIcon,
} from 'lucide-react';
import {
  landingApi, productApi, type LandingBackground, type LandingOptions, type LandingPage, type LandingProductEntry,
  type LandingSection, type LandingSectionType,
} from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT, type TKey } from '../../i18n';
import { useDebounce } from '../../hooks/useDebounce';
import { formatMoney } from '../../lib/format';
import { ImageUploader, SingleImageField } from '../../components/ImageUploader';
import { RichTextEditor } from '../../components/RichTextEditor';
import { Button, Card, Field, Input, PageHeader, PageLoader, Select, Switch, Textarea } from '../../components/ui';
import type { Product } from '../../types';
import { landingUrl } from './LandingListPage';

// ─── Section catalogue ────────────────────────────────────────────────

const SECTION_TYPES: { type: LandingSectionType; label: TKey; icon: LucideIcon }[] = [
  { type: 'hero', label: 'landing.type.hero', icon: Megaphone },
  { type: 'text', label: 'landing.type.text', icon: Type },
  { type: 'image', label: 'landing.type.image', icon: ImageIcon },
  { type: 'video', label: 'landing.type.video', icon: Film },
  { type: 'features', label: 'landing.type.features', icon: ListChecks },
  { type: 'gallery', label: 'landing.type.gallery', icon: Images },
  { type: 'faq', label: 'landing.type.faq', icon: HelpCircle },
  { type: 'cta', label: 'landing.type.cta', icon: MousePointerClick },
  { type: 'orderForm', label: 'landing.type.orderForm', icon: ShoppingCart },
];
const typeMeta = (type: LandingSectionType) => SECTION_TYPES.find((s) => s.type === type)!;

const uid = () => Math.random().toString(36).slice(2, 10);

function newSection(type: LandingSectionType): LandingSection {
  const s: LandingSection = { id: uid(), type };
  switch (type) {
    case 'hero': return { ...s, heading: '', subheading: '', image: null, buttonText: 'এখনই অর্ডার করুন', background: 'tinted' };
    case 'text': return { ...s, heading: '', body: '' };
    case 'image': return { ...s, image: null, caption: '' };
    case 'video': return { ...s, heading: '', url: '' };
    case 'features': return { ...s, heading: '', items: [''] };
    case 'gallery': return { ...s, heading: '', images: [] };
    case 'faq': return { ...s, heading: 'সচরাচর জিজ্ঞাসা', items: [{ q: '', a: '' }] };
    case 'cta': return { ...s, heading: '', text: '', buttonText: 'অর্ডার করতে চাই', background: 'dark' };
    default: return s;
  }
}

/** A sensible starting layout for a new page. */
const starterSections = (): LandingSection[] => [
  { ...newSection('hero'), heading: '' },
  { ...newSection('features'), heading: 'কেন আমাদের পণ্য?' },
  newSection('video'),
  newSection('gallery'),
  newSection('cta'),
  newSection('orderForm'),
  newSection('faq'),
];

interface Draft {
  title: string;
  slug: string;
  status: 'draft' | 'published';
  products: LandingProductEntry[];
  sections: LandingSection[];
  options: LandingOptions;
  metaTitle: string;
  metaDescription: string;
  ogImage: string | null;
}

const emptyDraft = (): Draft => ({
  title: '',
  slug: '',
  status: 'draft',
  products: [],
  sections: starterSections(),
  options: { primaryColor: '#136a3a', orderFormTitle: 'অর্ডার করতে নিচের তথ্যগুলো দিন', orderButtonText: 'অর্ডার কনফার্ম করুন', multiSelect: false, showSiteHeader: false },
  metaTitle: '',
  metaDescription: '',
  ogImage: null,
});

const fromPage = (p: LandingPage): Draft => ({
  title: p.title,
  slug: p.slug,
  status: p.status,
  products: p.products ?? [],
  sections: p.sections ?? [],
  options: p.options ?? {},
  metaTitle: p.metaTitle ?? '',
  metaDescription: p.metaDescription ?? '',
  ogImage: p.ogImage ?? null,
});

const nn = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** Drop empty list rows and blank optional text so the API gets clean data. */
function cleanSection(s: LandingSection): LandingSection {
  const out: LandingSection = { ...s };
  for (const k of ['heading', 'subheading', 'text', 'caption', 'buttonText'] as const) if (k in out) out[k] = nn(out[k] as string);
  if (s.type === 'features') out.items = (s.items as string[] ?? []).map((x) => x.trim()).filter(Boolean);
  if (s.type === 'faq') out.items = (s.items as { q: string; a: string }[] ?? []).filter((x) => x.q.trim()).map((x) => ({ q: x.q.trim(), a: x.a.trim() }));
  if (s.type === 'video') out.url = (s.url ?? '').trim();
  return out;
}

function toPayload(d: Draft, isNew: boolean) {
  return {
    title: d.title.trim(),
    ...(d.slug.trim() || !isNew ? { slug: d.slug.trim().toLowerCase() } : {}),
    status: d.status,
    products: d.products,
    sections: d.sections.map(cleanSection),
    options: {
      ...d.options,
      primaryColor: nn(d.options.primaryColor),
      orderFormTitle: nn(d.options.orderFormTitle),
      orderButtonText: nn(d.options.orderButtonText),
      hotline: nn(d.options.hotline),
      notice: nn(d.options.notice),
    },
    metaTitle: nn(d.metaTitle),
    metaDescription: nn(d.metaDescription),
    ogImage: d.ogImage,
  };
}

/** Client-side checks that match the API, with a readable message. */
function problems(d: Draft, t: (k: TKey, v?: Record<string, string | number>) => string): string | null {
  if (d.title.trim().length < 2) return t('landing.err.title');
  if (d.slug.trim() && !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(d.slug.trim().toLowerCase())) return t('landing.err.slug');
  if (d.status === 'published' && !d.products.length) return t('landing.err.products');
  for (const [i, s] of d.sections.entries()) {
    const n = i + 1;
    if (s.type === 'hero' && !s.heading?.trim()) return t('landing.err.heading', { n });
    if (s.type === 'image' && !s.image) return t('landing.err.image', { n });
    if (s.type === 'video' && !/^https:\/\/\S+$/i.test((s.url ?? '').trim())) return t('landing.err.video', { n });
  }
  return null;
}

// ─── Small editors ────────────────────────────────────────────────────

function StringList({ value, onChange, placeholder }: { value: string[]; onChange: (v: string[]) => void; placeholder?: string }) {
  const { t } = useT();
  return (
    <div className="space-y-2">
      {value.map((item, i) => (
        <div key={i} className="flex gap-2">
          <Input value={item} placeholder={placeholder} onChange={(e) => onChange(value.map((x, j) => (j === i ? e.target.value : x)))} />
          <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={t('common.delete')}>
            <X className="h-4 w-4" />
          </button>
        </div>
      ))}
      <Button size="sm" variant="outline" icon={<Plus className="h-4 w-4" />} onClick={() => onChange([...value, ''])}>{t('landing.addPoint')}</Button>
    </div>
  );
}

function FaqList({ value, onChange }: { value: { q: string; a: string }[]; onChange: (v: { q: string; a: string }[]) => void }) {
  const { t } = useT();
  const patch = (i: number, p: Partial<{ q: string; a: string }>) => onChange(value.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="space-y-3">
      {value.map((item, i) => (
        <div key={i} className="space-y-2 rounded-lg border border-gray-200 p-3">
          <div className="flex gap-2">
            <Input value={item.q} placeholder={t('landing.question')} onChange={(e) => patch(i, { q: e.target.value })} />
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-lg p-2 text-gray-400 hover:bg-red-50 hover:text-red-600" aria-label={t('common.delete')}>
              <X className="h-4 w-4" />
            </button>
          </div>
          <Textarea rows={2} value={item.a} placeholder={t('landing.answer')} onChange={(e) => patch(i, { a: e.target.value })} />
        </div>
      ))}
      <Button size="sm" variant="outline" icon={<Plus className="h-4 w-4" />} onClick={() => onChange([...value, { q: '', a: '' }])}>{t('landing.addQuestion')}</Button>
    </div>
  );
}

function SectionFields({ s, onChange }: { s: LandingSection; onChange: (patch: Partial<LandingSection>) => void }) {
  const { t } = useT();
  const heading = (required = false, label: TKey = 'landing.heading') => (
    <Field label={t(label)} required={required}>
      <Input value={s.heading ?? ''} onChange={(e) => onChange({ heading: e.target.value })} />
    </Field>
  );

  switch (s.type) {
    case 'hero':
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-4">
            {heading(true, 'landing.headline')}
            <Field label={t('landing.subheading')}><Textarea rows={3} value={s.subheading ?? ''} onChange={(e) => onChange({ subheading: e.target.value })} /></Field>
            <Field label={t('landing.buttonText')} hint={t('landing.buttonHint')}><Input value={s.buttonText ?? ''} onChange={(e) => onChange({ buttonText: e.target.value })} /></Field>
          </div>
          <Field label={t('landing.image')}><SingleImageField value={s.image} onChange={(url) => onChange({ image: url })} folder="banners" /></Field>
        </div>
      );
    case 'text':
      return (
        <div className="space-y-4">
          {heading()}
          <Field label={t('landing.body')}><RichTextEditor value={s.body} onChange={(html) => onChange({ body: html })} /></Field>
        </div>
      );
    case 'image':
      return (
        <div className="grid gap-4 md:grid-cols-2">
          <Field label={t('landing.image')} required><SingleImageField value={s.image} onChange={(url) => onChange({ image: url })} folder="banners" /></Field>
          <Field label={t('landing.caption')}><Input value={s.caption ?? ''} onChange={(e) => onChange({ caption: e.target.value })} /></Field>
        </div>
      );
    case 'video':
      return (
        <div className="grid gap-4 md:grid-cols-2">
          {heading()}
          <Field label={t('landing.videoUrl')} required hint={t('landing.videoHint')}>
            <Input value={s.url ?? ''} placeholder="https://www.youtube.com/watch?v=…" onChange={(e) => onChange({ url: e.target.value })} />
          </Field>
        </div>
      );
    case 'features':
      return (
        <div className="space-y-4">
          {heading()}
          <Field label={t('landing.points')}><StringList value={(s.items as string[]) ?? []} onChange={(items) => onChange({ items })} placeholder={t('landing.pointPlaceholder')} /></Field>
        </div>
      );
    case 'gallery':
      return (
        <div className="space-y-4">
          {heading()}
          <Field label={t('landing.images')} hint={t('landing.galleryHint')}>
            <ImageUploader value={(s.images ?? []).map((url) => ({ url }))} onChange={(imgs) => onChange({ images: imgs.map((i) => i.url) })} folder="banners" max={30} />
          </Field>
        </div>
      );
    case 'faq':
      return (
        <div className="space-y-4">
          {heading()}
          <FaqList value={(s.items as { q: string; a: string }[]) ?? []} onChange={(items) => onChange({ items })} />
        </div>
      );
    case 'cta':
      return (
        <div className="grid gap-4 md:grid-cols-2">
          {heading()}
          <Field label={t('landing.buttonText')}><Input value={s.buttonText ?? ''} onChange={(e) => onChange({ buttonText: e.target.value })} /></Field>
          <Field label={t('landing.ctaText')} className="md:col-span-2"><Textarea rows={2} value={s.text ?? ''} onChange={(e) => onChange({ text: e.target.value })} /></Field>
        </div>
      );
    case 'orderForm':
      return <p className="text-sm text-gray-500">{t('landing.orderFormHint')}</p>;
  }
}

function SectionCard({ s, index, count, onChange, onMove, onRemove }: {
  s: LandingSection; index: number; count: number;
  onChange: (patch: Partial<LandingSection>) => void; onMove: (dir: -1 | 1) => void; onRemove: () => void;
}) {
  const { t } = useT();
  const meta = typeMeta(s.type);
  return (
    <section className="rounded-xl border border-gray-200 bg-white shadow-card">
      <header className="flex flex-wrap items-center gap-2 border-b border-gray-100 px-4 py-2.5">
        <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-brand-50 text-brand-700"><meta.icon className="h-4 w-4" /></span>
        <p className="flex-1 text-sm font-semibold text-gray-800">{index + 1}. {t(meta.label)}</p>
        {s.type !== 'orderForm' && (
          <Select value={s.background ?? 'white'} onChange={(e) => onChange({ background: e.target.value as LandingBackground })} className="!w-auto !py-1 text-xs" aria-label={t('landing.background')}>
            <option value="white">{t('landing.bg.white')}</option>
            <option value="tinted">{t('landing.bg.tinted')}</option>
            <option value="dark">{t('landing.bg.dark')}</option>
          </Select>
        )}
        <button type="button" disabled={index === 0} onClick={() => onMove(-1)} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label={t('landing.moveUp')}><ArrowUp className="h-4 w-4" /></button>
        <button type="button" disabled={index === count - 1} onClick={() => onMove(1)} className="rounded-lg p-1.5 text-gray-500 hover:bg-gray-100 disabled:opacity-30" aria-label={t('landing.moveDown')}><ArrowDown className="h-4 w-4" /></button>
        <button type="button" onClick={onRemove} className="rounded-lg p-1.5 text-red-500 hover:bg-red-50" aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
      </header>
      <div className="p-4"><SectionFields s={s} onChange={onChange} /></div>
    </section>
  );
}

function AddSection({ onAdd }: { onAdd: (type: LandingSectionType) => void }) {
  const { t } = useT();
  return (
    <div className="rounded-xl border-2 border-dashed border-gray-300 p-4">
      <p className="mb-3 text-sm font-medium text-gray-700">{t('landing.addSection')}</p>
      <div className="flex flex-wrap gap-2">
        {SECTION_TYPES.map((s) => (
          <button key={s.type} type="button" onClick={() => onAdd(s.type)} className="inline-flex items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 py-1.5 text-sm text-gray-700 hover:border-brand-400 hover:text-brand-700">
            <s.icon className="h-4 w-4" /> {t(s.label)}
          </button>
        ))}
      </div>
    </div>
  );
}

// ─── Products ─────────────────────────────────────────────────────────

function ProductPicker({ value, onChange }: { value: LandingProductEntry[]; onChange: (v: LandingProductEntry[]) => void }) {
  const { t, lang } = useT();
  const [search, setSearch] = useState('');
  const q = useDebounce(search);
  const results = useQuery({ queryKey: ['products', 'pick', q], queryFn: () => productApi.list({ search: q, limit: 8 }), enabled: q.trim().length > 0 });
  // Details of the chosen products (names, images, variants).
  const ids = value.map((v) => v.productId);
  const chosen = useQuery({
    queryKey: ['products', 'byIds', ids],
    queryFn: async () => Promise.all([...new Set(ids)].map((id) => productApi.get(id).catch(() => null))),
    enabled: ids.length > 0,
  });
  const byId = new Map((chosen.data ?? []).filter((p): p is Product => !!p).map((p) => [p.id, p]));

  const patch = (i: number, p: Partial<LandingProductEntry>) => onChange(value.map((x, j) => (j === i ? { ...x, ...p } : x)));
  const add = (p: Product) => {
    const def = p.variants?.find((v) => v.isDefault) ?? p.variants?.[0];
    onChange([...value, { productId: p.id, variantId: p.hasVariants && def ? def.id : null, quantity: 1 }]);
    setSearch('');
  };

  return (
    <div className="space-y-3">
      {value.length === 0 && <p className="rounded-lg bg-amber-50 p-3 text-sm text-amber-800">{t('landing.noProducts')}</p>}
      {value.map((entry, i) => {
        const p = byId.get(entry.productId);
        const variants = p?.variants?.filter((v) => v.isActive !== false) ?? [];
        const variant = variants.find((v) => v.id === entry.variantId);
        const price = variant ? (variant.salePrice ?? variant.regularPrice) : p?.price;
        return (
          <div key={i} className="flex flex-wrap items-center gap-3 rounded-lg border border-gray-200 p-2.5">
            {p?.image ? <img src={p.image} alt="" className="h-10 w-10 rounded-md border object-cover" /> : <span className="h-10 w-10 rounded-md bg-gray-100" />}
            <div className="min-w-[140px] flex-1">
              <p className="text-sm font-medium text-gray-900">{p?.name ?? `#${entry.productId}`}</p>
              {price !== undefined && <p className="text-xs text-gray-500">{formatMoney(price, lang)}</p>}
            </div>
            {variants.length > 0 && (
              <Select value={entry.variantId ?? ''} onChange={(e) => patch(i, { variantId: e.target.value ? Number(e.target.value) : null })} className="!w-auto text-sm">
                {variants.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
              </Select>
            )}
            <label className="flex items-center gap-1 text-xs text-gray-500">
              {t('landing.qty')}
              <Input type="number" min={1} max={100} value={entry.quantity ?? 1} onChange={(e) => patch(i, { quantity: Math.max(1, Math.min(100, Number(e.target.value) || 1)) })} className="!w-16" />
            </label>
            <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded-lg p-2 text-red-500 hover:bg-red-50" aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
          </div>
        );
      })}
      <div className="relative">
        <Input value={search} onChange={(e) => setSearch(e.target.value)} placeholder={t('landing.searchProduct')} />
        {q.trim() && (
          <ul className="absolute z-20 mt-1 max-h-72 w-full overflow-y-auto rounded-lg border border-gray-200 bg-white py-1 shadow-lg">
            {results.isFetching && <li className="px-3 py-2 text-sm text-gray-500">…</li>}
            {results.data?.rows.length === 0 && <li className="px-3 py-2 text-sm text-gray-500">{t('landing.noMatch')}</li>}
            {results.data?.rows.map((p) => (
              <li key={p.id}>
                <button type="button" onClick={() => add(p)} className="flex w-full items-center gap-3 px-3 py-2 text-left text-sm hover:bg-brand-50">
                  {p.image ? <img src={p.image} alt="" className="h-8 w-8 rounded border object-cover" /> : <span className="h-8 w-8 rounded bg-gray-100" />}
                  <span className="flex-1 truncate">{p.name}</span>
                  <span className="text-xs text-gray-500">{formatMoney(p.price, lang)}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}

// ─── Page ─────────────────────────────────────────────────────────────

export default function LandingFormPage() {
  const { id } = useParams();
  const isNew = !id || id === 'new';
  const { t } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [dirty, setDirty] = useState(false);

  const existing = useQuery({ queryKey: ['landing-pages', 'one', id], queryFn: () => landingApi.get(id!), enabled: !isNew });
  useEffect(() => {
    if (existing.data) {
      setDraft(fromPage(existing.data));
      setDirty(false);
    }
  }, [existing.data]);

  // Warn before leaving with unsaved changes (tab close / reload).
  useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const update = (patch: Partial<Draft>) => {
    setDraft((d) => ({ ...d, ...patch }));
    setDirty(true);
  };
  const setOption = (patch: Partial<LandingOptions>) => update({ options: { ...draft.options, ...patch } });
  const setSection = (i: number, patch: Partial<LandingSection>) => update({ sections: draft.sections.map((s, j) => (j === i ? { ...s, ...patch } : s)) });
  const moveSection = (i: number, dir: -1 | 1) => {
    const next = [...draft.sections];
    const [s] = next.splice(i, 1);
    next.splice(i + dir, 0, s);
    update({ sections: next });
  };

  const save = useMutation({
    mutationFn: (body: ReturnType<typeof toPayload>) => (isNew ? landingApi.create(body) : landingApi.update(id!, body)),
    onSuccess: (row) => {
      toast.success(t('common.saved'));
      setDirty(false);
      qc.invalidateQueries({ queryKey: ['landing-pages'] });
      if (isNew) navigate(`/landing-pages/${row.id}`, { replace: true });
      else setDraft(fromPage(row));
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const submit = (status?: Draft['status']) => {
    const d = status ? { ...draft, status } : draft;
    const problem = problems(d, t);
    if (problem) return toast.error(problem);
    save.mutate(toPayload(d, isNew));
  };

  const hasOrderForm = useMemo(() => draft.sections.some((s) => s.type === 'orderForm'), [draft.sections]);

  if (!isNew && existing.isLoading) return <PageLoader />;

  const published = existing.data?.status === 'published';

  return (
    <div className="pb-24">
      <Link to="/landing-pages" className="mb-3 inline-flex items-center gap-1 text-sm text-gray-500 hover:text-brand-700"><ArrowLeft className="h-4 w-4" /> {t('nav.landingPages')}</Link>
      <PageHeader
        title={isNew ? t('landing.new') : draft.title || t('landing.edit')}
        subtitle={!isNew && existing.data ? <span className="font-mono text-xs">{landingUrl(existing.data.slug)}</span> : t('landing.formSubtitle')}
        actions={
          !isNew && published && existing.data ? (
            <a href={landingUrl(existing.data.slug)} target="_blank" rel="noopener noreferrer">
              <Button variant="outline" icon={<ExternalLink className="h-4 w-4" />}>{t('landing.open')}</Button>
            </a>
          ) : undefined
        }
      />

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Sections */}
        <div className="space-y-4 lg:col-span-2">
          {!hasOrderForm && <p className="rounded-lg bg-sky-50 p-3 text-sm text-sky-800">{t('landing.orderFormAuto')}</p>}
          {draft.sections.map((s, i) => (
            <SectionCard
              key={s.id}
              s={s}
              index={i}
              count={draft.sections.length}
              onChange={(patch) => setSection(i, patch)}
              onMove={(dir) => moveSection(i, dir)}
              onRemove={() => update({ sections: draft.sections.filter((_, j) => j !== i) })}
            />
          ))}
          <AddSection onAdd={(type) => update({ sections: [...draft.sections, newSection(type)] })} />
        </div>

        {/* Settings */}
        <div className="space-y-4">
          <Card title={t('landing.pageSettings')} bodyClassName="space-y-4">
            <Field label={t('landing.title')} required hint={t('landing.titleHint')}><Input value={draft.title} onChange={(e) => update({ title: e.target.value })} /></Field>
            <Field label={t('common.slug')} hint={t('landing.slugHint')}>
              <div className="flex items-center gap-1"><span className="text-sm text-gray-400">/l/</span><Input value={draft.slug} onChange={(e) => update({ slug: e.target.value })} placeholder="honey-offer" /></div>
            </Field>
            <Field label={t('common.status')}>
              <Select value={draft.status} onChange={(e) => update({ status: e.target.value as Draft['status'] })}>
                <option value="draft">{t('landing.draft')}</option>
                <option value="published">{t('landing.published')}</option>
              </Select>
            </Field>
          </Card>

          <Card title={t('landing.products')} bodyClassName="space-y-3">
            <p className="text-xs text-gray-500">{t('landing.productsHint')}</p>
            <ProductPicker value={draft.products} onChange={(products) => update({ products })} />
            <Switch checked={!!draft.options.multiSelect} onChange={(v) => setOption({ multiSelect: v })} label={t('landing.multiSelect')} />
          </Card>

          <Card title={t('landing.orderForm')} bodyClassName="space-y-4">
            <Field label={t('landing.formTitle')}><Input value={draft.options.orderFormTitle ?? ''} onChange={(e) => setOption({ orderFormTitle: e.target.value })} /></Field>
            <Field label={t('landing.formButton')}><Input value={draft.options.orderButtonText ?? ''} onChange={(e) => setOption({ orderButtonText: e.target.value })} /></Field>
            <Field label={t('landing.notice')} hint={t('landing.noticeHint')}><Input value={draft.options.notice ?? ''} onChange={(e) => setOption({ notice: e.target.value })} /></Field>
          </Card>

          <Card title={t('landing.look')} bodyClassName="space-y-4">
            <Field label={t('landing.color')}>
              <div className="flex items-center gap-2">
                <input type="color" value={draft.options.primaryColor || '#136a3a'} onChange={(e) => setOption({ primaryColor: e.target.value })} className="h-9 w-12 cursor-pointer rounded border border-gray-300" />
                <Input value={draft.options.primaryColor ?? ''} onChange={(e) => setOption({ primaryColor: e.target.value })} className="font-mono" />
              </div>
            </Field>
            <Field label={t('landing.hotline')} hint={t('landing.hotlineHint')}><Input value={draft.options.hotline ?? ''} onChange={(e) => setOption({ hotline: e.target.value })} placeholder="01XXXXXXXXX" /></Field>
            <Switch checked={!!draft.options.showSiteHeader} onChange={(v) => setOption({ showSiteHeader: v })} label={t('landing.showSiteHeader')} />
          </Card>

          <Card title={t('landing.seo')} bodyClassName="space-y-4">
            <Field label={t('seo.metaTitle')}><Input value={draft.metaTitle} onChange={(e) => update({ metaTitle: e.target.value })} /></Field>
            <Field label={t('seo.metaDescription')}><Textarea rows={2} value={draft.metaDescription} onChange={(e) => update({ metaDescription: e.target.value })} /></Field>
            <Field label={t('landing.shareImage')} hint={t('landing.shareImageHint')}><SingleImageField value={draft.ogImage} onChange={(url) => update({ ogImage: url })} folder="banners" /></Field>
          </Card>
        </div>
      </div>

      {/* Sticky save bar */}
      <div className="fixed inset-x-0 bottom-0 z-20 border-t border-gray-200 bg-white/95 backdrop-blur lg:left-64">
        <div className="mx-auto flex max-w-7xl items-center justify-end gap-2 px-4 py-3 sm:px-6">
          {dirty && <span className="mr-auto text-xs text-amber-700">{t('landing.unsaved')}</span>}
          <Button variant="outline" onClick={() => submit()} loading={save.isPending}>{t('common.save')}</Button>
          {draft.status !== 'published' && (
            <Button onClick={() => submit('published')} loading={save.isPending}>{t('landing.publish')}</Button>
          )}
        </div>
      </div>
    </div>
  );
}
