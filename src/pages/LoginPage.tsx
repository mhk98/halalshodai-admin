import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Leaf, Lock, Mail } from 'lucide-react';
import { authApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useAuthStore } from '../store/auth';
import { useUiStore } from '../store/ui';
import { useT } from '../i18n';
import { Button, Field, Input, PageLoader } from '../components/ui';
import { APP_NAME } from '../lib/constants';

export default function LoginPage() {
  const { t } = useT();
  const navigate = useNavigate();
  const location = useLocation();
  const { status, setSession } = useAuthStore();
  const { lang, setLang } = useUiStore();

  const schema = z.object({
    email: z.string().trim().email(t('validation.email')),
    password: z.string().min(1, t('validation.required')),
  });
  type Form = z.infer<typeof schema>;

  const { register, handleSubmit, formState: { errors, isSubmitting } } = useForm<Form>({ resolver: zodResolver(schema) });

  if (status === 'idle' || status === 'loading') return <PageLoader />;
  const from = (location.state as { from?: string } | null)?.from || '/';
  if (status === 'authenticated') return <Navigate to={from} replace />;

  const onSubmit = async (data: Form) => {
    try {
      const { admin, accessToken } = await authApi.login(data.email, data.password);
      setSession(admin, accessToken);
      toast.success(t('auth.welcome', { name: admin.name }));
      navigate(from, { replace: true });
    } catch (err) {
      toast.error(errorMessage(err));
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-gradient-to-br from-brand-900 via-brand-800 to-earth-800 px-4">
      <div className="w-full max-w-sm">
        <div className="mb-6 text-center text-white">
          <span className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-white/15"><Leaf className="h-7 w-7" /></span>
          <h1 className="text-2xl font-semibold">{APP_NAME}</h1>
          <p className="mt-1 text-sm text-brand-100/80">{t('auth.subtitle')}</p>
        </div>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4 rounded-2xl bg-white p-6 shadow-xl" noValidate>
          <Field label={t('auth.email')} error={errors.email?.message}>
            <div className="relative">
              <Mail className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input type="email" autoComplete="username" autoFocus className="pl-9" invalid={!!errors.email} {...register('email')} />
            </div>
          </Field>
          <Field label={t('auth.password')} error={errors.password?.message}>
            <div className="relative">
              <Lock className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-400" />
              <Input type="password" autoComplete="current-password" className="pl-9" invalid={!!errors.password} {...register('password')} />
            </div>
          </Field>
          <Button type="submit" className="w-full" loading={isSubmitting}>{t('auth.login')}</Button>
        </form>
        <div className="mt-4 text-center">
          <button type="button" onClick={() => setLang(lang === 'bn' ? 'en' : 'bn')} className="text-sm text-brand-100 underline-offset-2 hover:underline">
            {lang === 'bn' ? 'English' : 'বাংলা'}
          </button>
        </div>
      </div>
    </div>
  );
}
