import { useForm } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import toast from 'react-hot-toast';
import { authApi } from '../api/services';
import { useAuthStore } from '../store/auth';
import { useT, type TKey } from '../i18n';
import { handleFormError } from '../lib/form';
import { Badge, Button, Card, Field, Input, PageHeader } from '../components/ui';

interface FormValues { currentPassword: string; newPassword: string; confirm: string }

export default function ProfilePage() {
  const { t } = useT();
  const navigate = useNavigate();
  const { admin, clear } = useAuthStore();
  const { register, handleSubmit, watch, setError, formState: { errors, isSubmitting } } = useForm<FormValues>();

  const onSubmit = async (d: FormValues) => {
    try {
      await authApi.changePassword(d.currentPassword, d.newPassword);
      toast.success(t('profile.passwordChanged'));
      clear();
      navigate('/login', { replace: true });
    } catch (err) {
      handleFormError(err, setError, ['currentPassword', 'newPassword']);
    }
  };

  return (
    <div className="max-w-2xl space-y-6">
      <PageHeader title={t('nav.profile')} />
      <Card title={t('profile.account')}>
        <dl className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
          <div><dt className="text-gray-500">{t('common.name')}</dt><dd className="font-medium">{admin?.name}</dd></div>
          <div><dt className="text-gray-500">{t('auth.email')}</dt><dd className="font-medium">{admin?.email}</dd></div>
          <div><dt className="text-gray-500">{t('admins.role')}</dt><dd><Badge color="purple">{admin?.role?.displayName}</Badge></dd></div>
          <div className="sm:col-span-2">
            <dt className="mb-1 text-gray-500">{t('roles.permissions')}</dt>
            <dd className="flex flex-wrap gap-1">
              {admin?.permissions?.includes('*') ? <Badge color="purple">{t('roles.allPermissions')}</Badge> : admin?.permissions?.map((p) => <Badge key={p}>{t(`perm.${p}` as TKey)}</Badge>)}
            </dd>
          </div>
        </dl>
      </Card>
      <Card title={t('profile.changePassword')}>
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <Field label={t('profile.currentPassword')} required error={errors.currentPassword?.message}>
            <Input type="password" autoComplete="current-password" {...register('currentPassword', { required: t('validation.required') })} invalid={!!errors.currentPassword} />
          </Field>
          <Field label={t('admins.newPassword')} required hint={t('admins.passwordHint')} error={errors.newPassword?.message}>
            <Input type="password" autoComplete="new-password" {...register('newPassword', { required: t('validation.required'), minLength: { value: 8, message: t('admins.passwordHint') } })} invalid={!!errors.newPassword} />
          </Field>
          <Field label={t('profile.confirmPassword')} required error={errors.confirm?.message}>
            <Input type="password" autoComplete="new-password" {...register('confirm', { validate: (v) => v === watch('newPassword') || t('profile.mismatch') })} invalid={!!errors.confirm} />
          </Field>
          <p className="text-xs text-gray-500">{t('profile.logoutNote')}</p>
          <Button type="submit" loading={isSubmitting}>{t('profile.changePassword')}</Button>
        </form>
      </Card>
    </div>
  );
}
