import { useEffect, useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { settingsApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useT, type TKey } from '../i18n';
import { Button, Card, Field, Input, PageHeader, PageLoader, Select, Switch, Textarea } from '../components/ui';
import { SingleImageField } from '../components/ImageUploader';

type SettingType = 'text' | 'textarea' | 'image' | 'switch' | 'number' | 'lang';
interface SettingDef { key: string; type: SettingType; full?: boolean }

/** Known settings per group. Unknown keys stored in the DB are still shown as text fields. */
const GROUPS: Record<string, { label: TKey; isPublic: boolean; fields: SettingDef[] }> = {
  general: {
    label: 'settings.group.general',
    isPublic: true,
    fields: [
      { key: 'site_name', type: 'text' }, { key: 'default_language', type: 'lang' },
      { key: 'site_tagline', type: 'text' }, { key: 'site_tagline_bn', type: 'text' },
      { key: 'logo', type: 'image' }, { key: 'logo_dark', type: 'image' }, { key: 'favicon', type: 'image' },
      { key: 'payment_banner', type: 'image' }, { key: 'home_category_sections', type: 'text', full: true },
    ],
  },
  contact: {
    label: 'settings.group.contact',
    isPublic: true,
    fields: [
      { key: 'phone', type: 'text' }, { key: 'hotline', type: 'text' }, { key: 'email', type: 'text' },
      { key: 'whatsapp', type: 'text' }, { key: 'messenger', type: 'text' }, { key: 'business_hours', type: 'text' },
      { key: 'consultation_url', type: 'text' },
      { key: 'address', type: 'textarea', full: true }, { key: 'address_bn', type: 'textarea', full: true },
    ],
  },
  social: {
    label: 'settings.group.social',
    isPublic: true,
    fields: [{ key: 'facebook', type: 'text' }, { key: 'instagram', type: 'text' }, { key: 'youtube', type: 'text' }, { key: 'tiktok', type: 'text' }],
  },
  checkout: {
    label: 'settings.group.checkout',
    isPublic: true,
    fields: [
      // Payment methods (COD, bKash, SSLCommerz) are switched in API Gateway → Payment Gateway.
      { key: 'guest_checkout_enabled', type: 'switch' }, { key: 'min_order_amount', type: 'number' },
    ],
  },
  seo: {
    label: 'settings.group.seo',
    isPublic: true,
    fields: [{ key: 'meta_title', type: 'text', full: true }, { key: 'meta_description', type: 'textarea', full: true }, { key: 'og_image', type: 'image' }],
  },
  tracking: {
    label: 'settings.group.tracking',
    isPublic: true,
    // The Facebook Pixel is configured in Marketing Tools → Facebook Pixel.
    fields: [{ key: 'ga4_measurement_id', type: 'text' }],
  },
  notifications: {
    label: 'settings.group.notifications',
    isPublic: false,
    fields: [{ key: 'order_notification_email', type: 'text' }, { key: 'low_stock_alert_enabled', type: 'switch' }],
  },
};

const labelKey = (key: string) => `settings.key.${key}` as TKey;

export default function SettingsPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const [group, setGroup] = useState('general');
  const { data, isLoading } = useQuery({ queryKey: ['settings', 'all'], queryFn: settingsApi.all });

  const values = useMemo(() => Object.fromEntries(Object.values(data ?? {}).flat().map((s) => [s.key, s.value])), [data]);
  const def = GROUPS[group];
  // Extra keys saved in this group that the UI doesn't know about yet.
  const extra = useMemo(
    () => (data?.[group] ?? []).filter((s) => !def.fields.some((f) => f.key === s.key)).map((s) => ({ key: s.key, type: 'text' as SettingType })),
    [data, group, def],
  );
  const fields = [...def.fields, ...extra];

  const { control, register, handleSubmit, reset, formState: { isDirty, isSubmitting } } = useForm<Record<string, unknown>>();

  useEffect(() => {
    reset(Object.fromEntries(fields.map((f) => [f.key, f.type === 'switch' ? Boolean(values[f.key]) : (values[f.key] ?? (f.type === 'image' ? null : ''))])));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [values, group, reset]);

  const onSubmit = async (form: Record<string, unknown>) => {
    try {
      await settingsApi.save(
        fields.map((f) => ({
          key: f.key,
          group,
          isPublic: def.isPublic,
          value: f.type === 'number' ? Number(form[f.key] || 0) : f.type === 'switch' ? Boolean(form[f.key]) : form[f.key] ?? '',
        })),
      );
      toast.success(t('common.saved'));
      qc.invalidateQueries({ queryKey: ['settings'] });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  if (isLoading) return <PageLoader />;

  return (
    <div>
      <PageHeader title={t('nav.settings')} subtitle={t('settings.subtitle')} />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-4">
        <nav className="flex gap-1 overflow-x-auto lg:flex-col">
          {Object.entries(GROUPS).map(([g, d]) => (
            <button
              key={g}
              type="button"
              onClick={() => setGroup(g)}
              className={clsx('whitespace-nowrap rounded-lg px-3 py-2 text-left text-sm', g === group ? 'bg-brand-600 font-medium text-white' : 'text-gray-600 hover:bg-white')}
            >
              {t(d.label)}
            </button>
          ))}
        </nav>
        <Card className="lg:col-span-3" title={t(def.label)}>
          <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {fields.map((f) => {
              const label = t(labelKey(f.key)) === labelKey(f.key) ? f.key : t(labelKey(f.key));
              if (f.type === 'switch') {
                return (
                  <div key={f.key} className="sm:col-span-2">
                    <Controller control={control} name={f.key} render={({ field }) => <Switch checked={Boolean(field.value)} onChange={field.onChange} label={label} />} />
                  </div>
                );
              }
              if (f.type === 'image') {
                return (
                  <Field key={f.key} label={label}>
                    <Controller control={control} name={f.key} render={({ field }) => <SingleImageField value={field.value as string | null} onChange={field.onChange} folder="settings" />} />
                  </Field>
                );
              }
              if (f.type === 'lang') {
                return (
                  <Field key={f.key} label={label}>
                    <Select {...register(f.key)}><option value="bn">বাংলা</option><option value="en">English</option></Select>
                  </Field>
                );
              }
              return (
                <Field key={f.key} label={label} className={'full' in f && f.full ? 'sm:col-span-2' : undefined}>
                  {f.type === 'textarea' ? <Textarea rows={3} {...register(f.key)} /> : <Input type={f.type === 'number' ? 'number' : 'text'} {...register(f.key)} />}
                </Field>
              );
            })}
            <div className="sm:col-span-2">
              <Button type="submit" loading={isSubmitting} disabled={!isDirty}>{t('common.save')}</Button>
            </div>
          </form>
        </Card>
      </div>
    </div>
  );
}
