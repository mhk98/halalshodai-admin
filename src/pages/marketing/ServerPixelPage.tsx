import { useEffect, useState } from 'react';
import { useForm } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { AlertTriangle, CheckCircle2, KeyRound, RefreshCw, Send, XCircle } from 'lucide-react';
import { marketingApi, type MarketingEventRow, type PixelSettingsInput, type ServerPixelPlatform } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { handleFormError } from '../../lib/form';
import { formatDate } from '../../lib/format';
import { useUiStore } from '../../store/ui';
import { Badge, Button, Card, EmptyState, Field, Input, PageHeader, PageLoader, Switch } from '../../components/ui';

interface FormValues {
  pixelId: string;
  accessToken: string;
  testEventCode: string;
}

/** Per-platform details; all wording comes from i18n keys with the platform's prefix (fb.*, tt.*). */
const PLATFORMS: Record<ServerPixelPlatform, { prefix: 'fb' | 'tt'; title: TKey; pixelPlaceholder: string; tokenPlaceholder: string; numeric: boolean }> = {
  facebook: { prefix: 'fb', title: 'nav.facebookPixel', pixelPlaceholder: '123456789012345', tokenPlaceholder: 'EAAB…', numeric: true },
  tiktok: { prefix: 'tt', title: 'nav.tiktokPixel', pixelPlaceholder: 'C4ABCD1234EFGH5678', tokenPlaceholder: '…', numeric: false },
};

/**
 * Marketing Tools → Facebook Pixel / TikTok Pixel: browser pixel + server-side events.
 * The access token is write-only: the API only says whether it's set (and its last 4 characters).
 */
export default function ServerPixelPage({ platform }: { platform: ServerPixelPlatform }) {
  const { t } = useT();
  const cfg = PLATFORMS[platform];
  const k = (key: string) => t(`${cfg.prefix}.${key}` as TKey);
  const lang = useUiStore((s) => s.lang);
  const qc = useQueryClient();
  const settingsKey = ['marketing', platform];
  const eventsKey = ['marketing', platform, 'events'];
  const settings = useQuery({ queryKey: settingsKey, queryFn: () => marketingApi.pixel(platform) });
  const events = useQuery({ queryKey: eventsKey, queryFn: () => marketingApi.pixelEvents(platform) });
  const [browserEnabled, setBrowserEnabled] = useState(true);
  const [serverEnabled, setServerEnabled] = useState(false);
  const { register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<FormValues>();

  useEffect(() => {
    if (!settings.data) return;
    reset({ pixelId: settings.data.pixelId, accessToken: '', testEventCode: settings.data.testEventCode });
    setBrowserEnabled(settings.data.browserEnabled);
    setServerEnabled(settings.data.serverEnabled);
  }, [settings.data, reset]);

  const saveWith = async (body: PixelSettingsInput) => {
    const data = await marketingApi.savePixel(platform, body);
    qc.setQueryData(settingsKey, data);
    return data;
  };

  const onSubmit = async (d: FormValues) => {
    try {
      await saveWith({
        pixelId: d.pixelId.trim(),
        browserEnabled,
        serverEnabled,
        testEventCode: d.testEventCode.trim() || null,
        ...(d.accessToken.trim() ? { accessToken: d.accessToken.trim() } : {}),
      });
      toast.success(t('px.saved'));
    } catch (err) {
      handleFormError(err, setError, ['pixelId', 'accessToken', 'testEventCode']);
    }
  };

  const removeToken = useMutation({
    mutationFn: () => saveWith({ accessToken: null }),
    onSuccess: () => toast.success(t('px.tokenRemoved')),
  });

  const test = useMutation({
    mutationFn: () => marketingApi.testPixel(platform),
    onSettled: () => qc.invalidateQueries({ queryKey: eventsKey }),
  });

  if (settings.isLoading) return <PageLoader />;
  const s = settings.data;
  const serverReady = Boolean(s?.pixelId && s?.tokenSet);

  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title={t(cfg.title)} subtitle={k('subtitle')} />

      {s?.testEventCode && (
        <div className="flex items-start gap-2 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" /> {t('px.testCodeWarning')}
        </div>
      )}

      <Card title={t('px.settings')}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-5" noValidate>
          <Field label={t('px.pixelId')} hint={k('pixelIdHint')} error={errors.pixelId?.message}>
            <Input inputMode={cfg.numeric ? 'numeric' : 'text'} placeholder={cfg.pixelPlaceholder} {...register('pixelId')} invalid={!!errors.pixelId} />
          </Field>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-gray-200 p-4">
              <Switch checked={browserEnabled} onChange={setBrowserEnabled} label={<span className="font-medium">{t('px.browser')}</span>} />
              <p className="mt-2 text-xs text-gray-500">{k('browserHint')}</p>
            </div>
            <div className="rounded-lg border border-gray-200 p-4">
              <Switch checked={serverEnabled} onChange={setServerEnabled} label={<span className="font-medium">{k('server')}</span>} />
              <p className="mt-2 text-xs text-gray-500">{k('serverHint')}</p>
            </div>
          </div>

          <Field label={k('token')} hint={s?.tokenSet ? t('px.tokenKeep') : k('tokenHint')} error={errors.accessToken?.message}>
            <div className="space-y-2">
              {s?.tokenSet ? (
                <div className="flex flex-wrap items-center gap-2 text-sm">
                  <Badge color="green"><KeyRound className="mr-1 inline h-3 w-3" />{t('px.tokenSet', { last4: s.tokenLast4 ?? '' })}</Badge>
                  <Button size="sm" variant="ghost" type="button" loading={removeToken.isPending} onClick={() => window.confirm(t('px.removeTokenConfirm')) && removeToken.mutate()}>
                    {t('px.removeToken')}
                  </Button>
                </div>
              ) : (
                <Badge color="gray">{t('px.tokenNotSet')}</Badge>
              )}
              <Input type="password" autoComplete="off" placeholder={s?.tokenSet ? t('px.tokenReplace') : cfg.tokenPlaceholder} {...register('accessToken')} invalid={!!errors.accessToken} />
            </div>
          </Field>

          <Field label={t('px.testCode')} hint={k('testCodeHint')} error={errors.testEventCode?.message}>
            <Input placeholder="TEST12345" {...register('testEventCode')} />
          </Field>

          {serverEnabled && !serverReady && <p className="text-sm text-amber-700">{t('px.serverNeedsToken')}</p>}

          <Button type="submit" loading={isSubmitting}>{t('common.save')}</Button>
        </form>
      </Card>

      <Card title={t('px.testTitle')}>
        <p className="mb-3 text-sm text-gray-600">{k('testHelp')}</p>
        <Button variant="outline" icon={<Send className="h-4 w-4" />} loading={test.isPending} disabled={!serverReady} onClick={() => test.mutate()}>
          {t('px.sendTest')}
        </Button>
        {test.data && (
          <div className={`mt-3 flex items-start gap-2 rounded-lg p-3 text-sm ${test.data.ok ? 'bg-green-50 text-green-800' : 'bg-red-50 text-red-800'}`}>
            {test.data.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <XCircle className="mt-0.5 h-4 w-4 shrink-0" />}
            <span>
              {test.data.ok ? k('testOk') : k('testFailed')} <span className="font-mono text-xs">({test.data.message})</span>
              {test.data.ok && test.data.testEventCode && <span className="block text-xs">{t(`${cfg.prefix}.testWhere` as TKey, { code: test.data.testEventCode })}</span>}
            </span>
          </div>
        )}
      </Card>

      <Card
        title={t('px.events')}
        actions={<Button size="sm" variant="ghost" icon={<RefreshCw className="h-4 w-4" />} loading={events.isFetching} onClick={() => events.refetch()}>{t('px.refresh')}</Button>}
      >
        {events.data?.length ? (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase text-gray-500">
                <tr>
                  <th className="py-2 pr-4">{t('px.col.time')}</th>
                  <th className="py-2 pr-4">{t('px.col.event')}</th>
                  <th className="py-2 pr-4">{t('px.col.origin')}</th>
                  <th className="py-2 pr-4">{t('px.col.status')}</th>
                  <th className="py-2">{k('colResult')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {events.data.map((e: MarketingEventRow) => (
                  <tr key={e.id}>
                    <td className="whitespace-nowrap py-2 pr-4 text-gray-600">{formatDate(e.createdAt, lang)}</td>
                    <td className="py-2 pr-4 font-medium">{e.eventName}{e.test && <Badge color="yellow" className="ml-1">test</Badge>}</td>
                    <td className="py-2 pr-4 text-gray-600">{t(`px.origin.${e.origin}` as TKey)}</td>
                    <td className="py-2 pr-4">{e.status === 'sent' ? <Badge color="green">{t('px.sent')}</Badge> : <Badge color="red">{t('px.failed')}</Badge>}</td>
                    <td className="max-w-md truncate py-2 font-mono text-xs text-gray-500" title={e.message ?? ''}>{e.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <EmptyState title={t('px.eventsEmpty')} />
        )}
      </Card>
    </div>
  );
}
