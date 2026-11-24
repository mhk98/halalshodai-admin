import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Copy, ExternalLink, RefreshCw } from 'lucide-react';
import { marketingApi, type FbCatalogSettings } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT } from '../../i18n';
import { formatDate, formatNumber } from '../../lib/format';
import { useUiStore } from '../../store/ui';
import { Button, Card, Field, Input, PageHeader, PageLoader, Select, Switch } from '../../components/ui';

const KEY = ['marketing', 'facebook-catalog'];

/** Marketing Tools → Facebook Catalogue: product feed (CSV) for Meta Commerce Manager. */
export default function FacebookCatalogPage() {
  const { t } = useT();
  const lang = useUiStore((s) => s.lang);
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: KEY, queryFn: marketingApi.fbCatalog });
  const [form, setForm] = useState({ enabled: false, lang: 'bn' as 'bn' | 'en', inStockOnly: false, brand: '' });

  useEffect(() => {
    const s = settings.data;
    if (s) setForm({ enabled: s.enabled, lang: s.lang, inStockOnly: s.inStockOnly, brand: s.brand });
  }, [settings.data]);

  const apply = (data: FbCatalogSettings) => qc.setQueryData(KEY, data);
  const save = useMutation({
    mutationFn: () => marketingApi.saveFbCatalog({ ...form, brand: form.brand.trim() }),
    onSuccess: (d) => { apply(d); toast.success(t('px.saved')); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const rotate = useMutation({
    mutationFn: marketingApi.rotateFbCatalogToken,
    onSuccess: (d) => { apply(d); toast.success(t('fc.rotated')); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const copy = async (url: string) => {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('fc.copied'));
    } catch {
      window.prompt(t('fc.copy'), url);
    }
  };

  if (settings.isLoading) return <PageLoader />;
  const s = settings.data;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t('nav.facebookCatalog')} subtitle={t('fc.subtitle')} />

      <Card title={t('px.settings')}>
        <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); save.mutate(); }} noValidate>
          <div className="rounded-lg border border-gray-200 p-4">
            <Switch checked={form.enabled} onChange={(v) => setForm((f) => ({ ...f, enabled: v }))} label={<span className="font-medium">{t('fc.enabled')}</span>} />
            <p className="mt-2 text-xs text-gray-500">{t('fc.enabledHint')}</p>
          </div>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label={t('fc.lang')} hint={t('fc.langHint')}>
              <Select name="lang" value={form.lang} onChange={(e) => setForm((f) => ({ ...f, lang: e.target.value as 'bn' | 'en' }))}>
                <option value="bn">{t('fc.lang.bn')}</option>
                <option value="en">{t('fc.lang.en')}</option>
              </Select>
            </Field>
            <Field label={t('fc.brand')} hint={t('fc.brandHint')}>
              <Input name="brand" value={form.brand} maxLength={100} placeholder="Halal Shodai" onChange={(e) => setForm((f) => ({ ...f, brand: e.target.value }))} />
            </Field>
          </div>
          <div className="rounded-lg border border-gray-200 p-4">
            <Switch checked={form.inStockOnly} onChange={(v) => setForm((f) => ({ ...f, inStockOnly: v }))} label={<span className="font-medium">{t('fc.inStockOnly')}</span>} />
            <p className="mt-2 text-xs text-gray-500">{t('fc.inStockOnlyHint')}</p>
          </div>
          <Button type="submit" loading={save.isPending}>{t('common.save')}</Button>
        </form>
      </Card>

      <Card title={t('fc.feed')}>
        {s?.feedUrl ? (
          <div className="space-y-3">
            <div className="flex flex-col gap-2 sm:flex-row">
              <Input readOnly value={s.feedUrl} name="feedUrl" className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
              <div className="flex shrink-0 gap-2">
                <Button type="button" variant="outline" icon={<Copy className="h-4 w-4" />} onClick={() => copy(s.feedUrl!)}>{t('fc.copy')}</Button>
                <a href={s.feedUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-gray-700 hover:bg-gray-50">
                  <ExternalLink className="h-4 w-4" />{t('fc.open')}
                </a>
              </div>
            </div>
            <p className="text-xs text-amber-800">{t('fc.secret')}</p>
            <p className="text-sm text-gray-600">{t('fc.products', { n: formatNumber(s.productCount, lang) })}</p>
            <p className="text-sm text-gray-600" data-testid="last-fetch">{s.lastFetch ? t('fc.lastFetch', { when: formatDate(s.lastFetch.at, lang) }) : t('fc.neverFetched')}</p>
            <Button type="button" size="sm" variant="ghost" icon={<RefreshCw className="h-4 w-4" />} loading={rotate.isPending} onClick={() => window.confirm(t('fc.rotateConfirm')) && rotate.mutate()}>
              {t('fc.rotate')}
            </Button>
          </div>
        ) : (
          <p className="text-sm text-gray-600">{t('fc.feedOff')}</p>
        )}
      </Card>

      <Card title={t('fc.setup')}>
        <ol className="list-decimal space-y-2 pl-5 text-sm text-gray-700">
          <li>{t('fc.step1')}</li>
          <li>{t('fc.step2')}</li>
          <li>{t('fc.step3')}</li>
          <li>{t('fc.step4')}</li>
        </ol>
      </Card>
    </div>
  );
}
