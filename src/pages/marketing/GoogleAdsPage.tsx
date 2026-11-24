import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Info } from 'lucide-react';
import { marketingApi, type GoogleAdsSettings } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { handleFormError } from '../../lib/form';
import { Button, Card, Field, Input, PageHeader, PageLoader, Switch } from '../../components/ui';

type LabelField = 'purchaseLabel' | 'addToCartLabel' | 'beginCheckoutLabel' | 'leadLabel' | 'signUpLabel';
type FormValues = { conversionId: string } & Record<LabelField, string>;

const LABELS: { field: LabelField; label: TKey; hint?: TKey }[] = [
  { field: 'purchaseLabel', label: 'ga.purchase', hint: 'ga.purchaseHint' },
  { field: 'addToCartLabel', label: 'ga.addToCart' },
  { field: 'beginCheckoutLabel', label: 'ga.beginCheckout' },
  { field: 'leadLabel', label: 'ga.lead' },
  { field: 'signUpLabel', label: 'ga.signUp' },
];

/** Marketing Tools → Google Ads: Google tag conversions (browser) with Enhanced Conversions. No secrets. */
export default function GoogleAdsPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const settings = useQuery({ queryKey: ['marketing', 'google'], queryFn: marketingApi.google });
  const [enabled, setEnabled] = useState(false);
  const [enhanced, setEnhanced] = useState(true);
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<FormValues>();

  useEffect(() => {
    const s = settings.data;
    if (!s) return;
    reset({ conversionId: s.conversionId, purchaseLabel: s.purchaseLabel, addToCartLabel: s.addToCartLabel, beginCheckoutLabel: s.beginCheckoutLabel, leadLabel: s.leadLabel, signUpLabel: s.signUpLabel });
    setEnabled(s.enabled);
    setEnhanced(s.enhancedConversions);
  }, [settings.data, reset]);

  const onSubmit = async (d: FormValues) => {
    try {
      const body: Partial<GoogleAdsSettings> = { enabled, enhancedConversions: enhanced, conversionId: d.conversionId.trim() };
      for (const { field } of LABELS) body[field] = d[field].trim();
      qc.setQueryData(['marketing', 'google'], await marketingApi.saveGoogle(body));
      toast.success(t('px.saved'));
    } catch (err) {
      handleFormError(err, setError, ['conversionId', ...LABELS.map((l) => l.field)]);
    }
  };

  if (settings.isLoading) return <PageLoader />;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t('nav.googleAds')} subtitle={t('ga.subtitle')} />

      <form onSubmit={handleSubmit(onSubmit)} className="space-y-6" noValidate>
        <Card title={t('px.settings')}>
          <div className="space-y-5">
            <div className="rounded-lg border border-gray-200 p-4">
              <Switch checked={enabled} onChange={setEnabled} label={<span className="font-medium">{t('ga.enabled')}</span>} />
              <p className="mt-2 text-xs text-gray-500">{t('ga.enabledHint')}</p>
            </div>
            <Field label={t('ga.conversionId')} hint={t('ga.conversionIdHint')} error={errors.conversionId?.message}>
              <Input placeholder="AW-123456789" {...register('conversionId')} invalid={!!errors.conversionId} />
            </Field>
            <div className="rounded-lg border border-gray-200 p-4">
              <Switch checked={enhanced} onChange={setEnhanced} label={<span className="font-medium">{t('ga.enhanced')}</span>} />
              <p className="mt-2 text-xs text-gray-500">{t('ga.enhancedHint')}</p>
            </div>
          </div>
        </Card>

        <Card title={t('ga.labels')}>
          <p className="mb-4 text-sm text-gray-600">{t('ga.labelsHint')}</p>
          <div className="grid gap-4 sm:grid-cols-2">
            {LABELS.map(({ field, label, hint }) => (
              <Field key={field} label={t(label)} hint={hint ? t(hint) : undefined} error={errors[field]?.message}>
                <Input placeholder="AbC-D_efG" {...register(field)} invalid={!!errors[field]} />
              </Field>
            ))}
          </div>
        </Card>

        <Button type="submit" loading={isSubmitting}>{t('common.save')}</Button>
      </form>

      <Card title={t('ga.verify')}>
        <p className="text-sm text-gray-600">{t('ga.verifyText')}</p>
        <p className="mt-3 flex items-start gap-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
          <Info className="mt-0.5 h-4 w-4 shrink-0" /> {t('ga.serverNote')}
        </p>
      </Card>
    </div>
  );
}
