import { useEffect, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { CheckCircle2, Info, KeyRound, PlugZap, XCircle } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { apiGatewayApi, type PaymentGatewayCredentials, type PaymentGatewayInput, type PaymentMethodState } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { Badge, Button, Card, Field, Input, PageHeader, PageLoader, Select, Switch } from '../../components/ui';

const QUERY_KEY = ['api-gateway', 'payments'];

/**
 * API Gateway → Payment Gateway: bKash / SSLCommerz merchant credentials. Once every field is saved
 * and the gateway is on, checkout offers it. Secret fields are write-only (only "saved" + last 4).
 */
export default function PaymentGatewayPage() {
  const { t } = useT();
  const gateways = useQuery({ queryKey: QUERY_KEY, queryFn: apiGatewayApi.paymentGateways });

  if (gateways.isLoading) return <PageLoader />;

  return (
    <div className="max-w-4xl space-y-6">
      <PageHeader title={t('nav.paymentGateway')} subtitle={t('pg.subtitle')} />
      <p className="flex items-start gap-2 rounded-lg bg-gray-50 p-3 text-xs text-gray-600">
        <Info className="mt-0.5 h-4 w-4 shrink-0" /> {t('pg.note')}
      </p>
      <MethodsCard />
      {gateways.data?.map((g) => <GatewayCard key={g.code} gateway={g} />)}
    </div>
  );
}

const METHODS_KEY = ['api-gateway', 'payment-methods'];

/** On/off switches for the three checkout options. */
function MethodsCard() {
  const { t } = useT();
  const qc = useQueryClient();
  const methods = useQuery({ queryKey: METHODS_KEY, queryFn: apiGatewayApi.paymentMethods });
  const [busy, setBusy] = useState<string | null>(null);

  const toggle = async (code: PaymentMethodState['code'], on: boolean) => {
    const list = methods.data ?? [];
    if (!on && !list.some((m) => m.code !== code && m.visible)) {
      toast.error(t('pm.lastOne'));
      return;
    }
    setBusy(code);
    try {
      const data = await apiGatewayApi.setPaymentMethods({ [code]: on });
      qc.setQueryData(METHODS_KEY, data);
      qc.invalidateQueries({ queryKey: QUERY_KEY });
      toast.success(t('pm.saved'));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(null);
    }
  };

  return (
    <Card title={t('pm.title')}>
      <p className="mb-4 text-sm text-gray-600">{t('pm.subtitle')}</p>
      {methods.isLoading ? (
        <PageLoader />
      ) : (
        <ul className="divide-y divide-gray-100 rounded-lg border border-gray-100">
          {methods.data?.map((m) => (
            <li key={m.code} className="flex flex-wrap items-center justify-between gap-3 px-4 py-3">
              <div className="min-w-0">
                <p className="font-medium text-gray-900">{t(`pm.${m.code}` as TKey)}</p>
                <p className="mt-0.5 text-xs">
                  {m.visible ? (
                    <span className="text-green-700">{t('pm.visible')}{m.mode === 'mock' ? ` · ${t('pm.testPage')}` : m.mode ? ` · ${t(`cr.mode.${m.mode}` as TKey)}` : ''}</span>
                  ) : m.enabled && !m.ready ? (
                    <span className="text-amber-700">{t('pm.needsSetup')}</span>
                  ) : (
                    <span className="text-gray-500">{t('pm.hidden')}</span>
                  )}
                </p>
              </div>
              <Switch checked={m.enabled} disabled={busy !== null} onChange={(on) => toggle(m.code, on)} />
            </li>
          ))}
        </ul>
      )}
    </Card>
  );
}

function StatusLine({ g }: { g: PaymentGatewayCredentials }) {
  const { t } = useT();
  const a = g.active;
  if (!a) return <p className="flex items-center gap-2 text-sm text-gray-500"><XCircle className="h-4 w-4" />{t('pg.status.off')}</p>;
  if (a.mode === 'mock') return <p className="flex items-center gap-2 text-sm text-amber-700"><Info className="h-4 w-4" />{t('pg.status.mock')}</p>;
  const mode = t(`cr.mode.${a.mode}` as TKey);
  return (
    <p className="flex items-center gap-2 text-sm text-green-700">
      <CheckCircle2 className="h-4 w-4" />
      {a.source === 'env' ? t('pg.status.env', { mode }) : t('pg.status.admin', { mode })}
    </p>
  );
}

function GatewayCard({ gateway: g }: { gateway: PaymentGatewayCredentials }) {
  const { t } = useT();
  const qc = useQueryClient();
  const [mode, setMode] = useState(g.mode);
  const [values, setValues] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [test, setTest] = useState<{ ok: boolean; text: string } | null>(null);

  // Reset the form from the saved state (secrets always start blank).
  useEffect(() => {
    setMode(g.mode);
    setValues(Object.fromEntries(g.fields.map((f) => [f.name, f.secret ? '' : g.values[f.name] ?? ''])));
  }, [g]);

  const save = async (body: PaymentGatewayInput, message: TKey) => {
    setSaving(true);
    try {
      const data = await apiGatewayApi.savePaymentGateway(g.code, body);
      qc.setQueryData<PaymentGatewayCredentials[]>(QUERY_KEY, (list) => list?.map((x) => (x.code === g.code ? data : x)));
      qc.invalidateQueries({ queryKey: METHODS_KEY });
      setTest(null);
      toast.success(t(message));
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  // A field counts as filled when typed now or already saved.
  const filled = (name: string, secret: boolean) => Boolean((values[name] ?? '').trim()) || (secret ? Boolean(g.secrets[name]?.set) : false);
  const missing = g.fields.some((f) => !filled(f.name, f.secret));
  const savedComplete = g.fields.every((f) => (f.secret ? g.secrets[f.name]?.set : g.values[f.name]));

  const onSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const out: Record<string, string> = {};
    for (const f of g.fields) {
      const v = (values[f.name] ?? '').trim();
      if (f.secret && !v) continue; // blank secret = keep the saved one
      out[f.name] = v;
    }
    save({ mode, values: out }, 'pg.saved');
  };

  const removeSecret = (field: string) => {
    if (!window.confirm(t('cr.removeConfirm', { field: t(`pg.field.${field}` as TKey) }))) return;
    // A gateway can't stay on without every credential.
    save({ values: { [field]: null }, ...(g.enabled ? { enabled: false } : {}) }, 'cr.removed');
  };

  const runTest = async () => {
    setTesting(true);
    setTest(null);
    try {
      const r = await apiGatewayApi.testPaymentGateway(g.code);
      const mode = t(`cr.mode.${r.mode}` as TKey);
      setTest(r.ok ? { ok: true, text: t('pg.testOk', { name: g.name, mode }) } : { ok: false, text: t('pg.testFail', { name: g.name, message: r.message ?? '' }) });
    } catch (err) {
      setTest({ ok: false, text: errorMessage(err) });
    } finally {
      setTesting(false);
    }
  };

  return (
    <Card
      title={
        <span className="flex items-center gap-2">
          {g.name}
          {g.enabled ? <Badge color="green">{t('cr.active')}</Badge> : <Badge color="gray">{t('cr.inactive')}</Badge>}
          <Badge color={g.mode === 'live' ? 'blue' : 'yellow'}>{t(`cr.mode.${g.mode}` as TKey)}</Badge>
        </span>
      }
    >
      <form onSubmit={onSubmit} className="space-y-5" noValidate data-gateway={g.code}>
        <p className="text-sm text-gray-600">{t(`pg.${g.code}.hint` as TKey)}</p>
        <StatusLine g={g} />

        <div className="flex flex-wrap items-center gap-6">
          <label className="flex items-center gap-2 text-sm">
            {t('cr.environment')}
            <Select value={mode} onChange={(e) => setMode(e.target.value as 'sandbox' | 'live')} className="w-36">
              {g.modes.map((m) => <option key={m} value={m}>{t(`cr.mode.${m}` as TKey)}</option>)}
            </Select>
          </label>
        </div>

        <div className="grid gap-4 sm:grid-cols-2">
          {g.fields.map((f) => {
            const secret = g.secrets[f.name];
            return (
              <Field key={f.name} label={t(`pg.field.${f.name}` as TKey)} hint={f.secret && secret?.set ? t('cr.keepHint') : undefined}>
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

        {g.enabled && missing && !g.ready && <p className="text-sm text-amber-700">{t('pg.incomplete')}</p>}

        {test && (
          <p className={`flex items-start gap-2 rounded-lg p-3 text-sm ${test.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-700'}`}>
            {test.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            {test.text}
          </p>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit" loading={saving}>{t('common.save')}</Button>
          <Button type="button" variant="outline" icon={<PlugZap className="h-4 w-4" />} loading={testing} disabled={!savedComplete || saving} onClick={runTest} title={t('pg.testHint')}>
            {t('pg.test')}
          </Button>
          <span className="text-xs text-gray-500">{t('pg.testHint')}</span>
        </div>
      </form>
    </Card>
  );
}
