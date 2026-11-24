import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Info, KeyRound } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { apiGatewayApi, type CourierCredentials, type CourierCredentialsInput } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { Badge, Button, Card, Field, Input, PageHeader, PageLoader, Select, Switch } from '../../components/ui';

const QUERY_KEY = ['api-gateway', 'couriers'];

/**
 * API Gateway → Courier API: merchant API credentials per courier. Secret fields are write-only:
 * the API only says whether each is saved (and its last 4 characters); leave blank to keep it.
 */
export default function CourierApiPage() {
  const { t } = useT();
  const couriers = useQuery({ queryKey: QUERY_KEY, queryFn: apiGatewayApi.couriers });

  if (couriers.isLoading) return <PageLoader />;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t('nav.courierApi')} subtitle={t('cr.subtitle')} />
      <p className="flex items-start gap-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0" /> {t('cr.note')}
      </p>
      {couriers.data?.map((c) => <CourierCard key={c.code} courier={c} />)}
    </div>
  );
}

function CourierCard({ courier: c }: { courier: CourierCredentials }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [enabled, setEnabled] = useState(c.enabled);
  const [mode, setMode] = useState(c.mode);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);

  // Reset the form from the saved state (secrets always start blank).
  useEffect(() => {
    setEnabled(c.enabled);
    setMode(c.mode);
    setValues(Object.fromEntries(c.fields.map((f) => [f.name, f.secret ? '' : c.values[f.name] ?? ''])));
  }, [c]);

  const save = async (body: CourierCredentialsInput, message: TKey) => {
    setSaving(true);
    try {
      const data = await apiGatewayApi.saveCourier(c.code, body);
      qc.setQueryData<CourierCredentials[]>(QUERY_KEY, (list) => list?.map((x) => (x.code === c.code ? data : x)));
      toast.success(t(message));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const out: Record<string, string> = {};
    for (const f of c.fields) {
      const v = (values[f.name] ?? '').trim();
      if (f.secret && !v) continue; // blank secret = keep the saved one
      out[f.name] = v;
    }
    save({ enabled, ...(c.modes ? { mode } : {}), values: out }, 'cr.saved');
  };

  const removeSecret = (field: string) => {
    if (window.confirm(t('cr.removeConfirm', { field: t(`cr.field.${field}` as TKey) }))) save({ values: { [field]: null } }, 'cr.removed');
  };

  const missing = c.fields.some((f) => (f.secret ? !c.secrets[f.name]?.set : !c.values[f.name]));

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {c.name}
          {c.enabled ? <Badge color="green">{t('cr.active')}</Badge> : <Badge color="gray">{t('cr.inactive')}</Badge>}
          {c.mode && <Badge color={c.mode === 'live' ? 'blue' : 'yellow'}>{t(`cr.mode.${c.mode}` as TKey)}</Badge>}
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate data-courier={c.code}>
        <p className="text-sm text-gray-600">{t(`cr.${c.code}.hint` as TKey)}</p>
        <div className="flex flex-wrap items-center gap-6">
          <Switch checked={enabled} onChange={setEnabled} label={<span className="font-medium">{t('cr.enabled')}</span>} />
          {c.modes && (
            <label className="flex items-center gap-2 text-sm">
              {t('cr.environment')}
              <Select value={mode ?? ''} onChange={(e) => setMode(e.target.value as 'sandbox' | 'live')} className="w-36">
                {c.modes.map((m) => <option key={m} value={m}>{t(`cr.mode.${m}` as TKey)}</option>)}
              </Select>
            </label>
          )}
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {c.fields.map((f) => {
            const label = t(`cr.field.${f.name}` as TKey);
            const secret = c.secrets[f.name];
            return (
              <Field key={f.name} label={label} hint={f.secret && secret?.set ? t('cr.keepHint') : undefined}>
                <div className="space-y-2">
                  {f.secret && (
                    secret?.set ? (
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <Badge color="green"><KeyRound className="mr-1 inline h-3 w-3" />{t('px.tokenSet', { last4: secret.last4 ?? '' })}</Badge>
                        <Button size="sm" variant="ghost" type="button" disabled={saving} onClick={() => removeSecret(f.name)}>{t('cr.remove')}</Button>
                      </div>
                    ) : (
                      <Badge color="gray">{t('px.tokenNotSet')}</Badge>
                    )
                  )}
                  <Input
                    name={f.name}
                    type={f.secret ? 'password' : 'text'}
                    autoComplete={f.secret ? 'new-password' : 'off'}
                    placeholder={f.secret && secret?.set ? t('px.tokenReplace') : ''}
                    value={values[f.name] ?? ''}
                    onChange={(e) => setValues((v) => ({ ...v, [f.name]: e.target.value }))}
                  />
                </div>
              </Field>
            );
          })}
        </div>

        {enabled && missing && <p className="text-sm text-amber-700">{t('cr.incomplete')}</p>}
        <Button type="submit" loading={saving}>{t('common.save')}</Button>
      </form>
    </Card>
  );
}
