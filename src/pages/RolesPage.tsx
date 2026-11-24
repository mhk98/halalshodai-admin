import { useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Lock, Pencil, Plus, Trash2 } from 'lucide-react';
import { roleApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useT, type TKey } from '../i18n';
import { handleFormError } from '../lib/form';
import { Badge, Button, Card, ConfirmDialog, Field, Input, Modal, PageHeader, PageLoader } from '../components/ui';
import type { Role } from '../types';

interface FormValues { name: string; displayName: string; description: string; permissions: string[] }

export default function RolesPage() {
  const { t } = useT();
  const qc = useQueryClient();
  const roles = useQuery({ queryKey: ['roles'], queryFn: roleApi.list });
  const perms = useQuery({ queryKey: ['permissions'], queryFn: roleApi.permissions, staleTime: Infinity });
  const [editing, setEditing] = useState<Role | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Role | null>(null);
  const { register, control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<FormValues>();
  const isNew = editing === 'new';

  const open = (r: Role | 'new') => {
    setEditing(r);
    reset(r === 'new' ? { name: '', displayName: '', description: '', permissions: ['dashboard.view'] } : { name: r.name, displayName: r.displayName, description: r.description ?? '', permissions: r.permissions });
  };

  const onSubmit = async (d: FormValues) => {
    try {
      const body = { displayName: d.displayName.trim(), description: d.description.trim() || null, permissions: d.permissions };
      if (isNew) await roleApi.create({ ...body, name: d.name.trim() });
      else if (editing) await roleApi.update(editing.id, body);
      toast.success(t('common.saved'));
      qc.invalidateQueries({ queryKey: ['roles'] });
      setEditing(null);
    } catch (err) {
      handleFormError(err, setError, ['name', 'displayName', 'description', 'permissions']);
    }
  };

  const remove = useMutation({
    mutationFn: (id: number) => roleApi.remove(id),
    onSuccess: () => { toast.success(t('common.deleted')); setDeleting(null); qc.invalidateQueries({ queryKey: ['roles'] }); },
    onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
  });

  if (roles.isLoading) return <PageLoader />;

  return (
    <div>
      <PageHeader title={t('nav.roles')} subtitle={t('roles.subtitle')} actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => open('new')}>{t('roles.add')}</Button>} />
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3">
        {roles.data?.map((r) => {
          const locked = r.name === 'super_admin';
          return (
            <Card
              key={r.id}
              title={<span className="flex items-center gap-2">{r.displayName}{r.isSystem && <Badge>{t('roles.builtIn')}</Badge>}</span>}
              actions={
                locked ? <Lock className="h-4 w-4 text-gray-400" /> : (
                  <div className="flex gap-1">
                    <button type="button" onClick={() => open(r)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100"><Pencil className="h-4 w-4" /></button>
                    {!r.isSystem && <button type="button" onClick={() => setDeleting(r)} className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
                  </div>
                )
              }
            >
              <p className="text-sm text-gray-600">{r.description}</p>
              <p className="mt-2 text-xs text-gray-500">{t('roles.adminCount', { n: r.adminCount ?? 0 })}</p>
              <div className="mt-3 flex flex-wrap gap-1">
                {r.permissions.includes('*') ? <Badge color="purple">{t('roles.allPermissions')}</Badge> : r.permissions.map((p) => <Badge key={p}>{t(`perm.${p}` as TKey)}</Badge>)}
              </div>
            </Card>
          );
        })}
      </div>

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        size="lg"
        title={isNew ? t('roles.add') : t('roles.edit')}
        footer={<><Button variant="outline" onClick={() => setEditing(null)}>{t('common.cancel')}</Button><Button loading={isSubmitting} onClick={handleSubmit(onSubmit)}>{t('common.save')}</Button></>}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Field label={t('roles.key')} required hint={t('roles.keyHint')} error={errors.name?.message}>
              <Input {...register('name', { required: isNew ? t('validation.required') : false, pattern: { value: /^[a-z_]+$/, message: t('roles.keyHint') } })} disabled={!isNew} invalid={!!errors.name} />
            </Field>
            <Field label={t('roles.displayName')} required error={errors.displayName?.message}>
              <Input {...register('displayName', { required: t('validation.required') })} invalid={!!errors.displayName} />
            </Field>
          </div>
          <Field label={t('common.description')}><Input {...register('description')} /></Field>
          <Field label={t('roles.permissions')} error={errors.permissions?.message}>
            <Controller
              control={control}
              name="permissions"
              render={({ field }) => (
                <div className="grid grid-cols-1 gap-2 rounded-lg border border-gray-200 p-3 sm:grid-cols-2">
                  {perms.data?.map((p) => (
                    <label key={p} className="flex items-center gap-2 text-sm text-gray-700">
                      <input
                        type="checkbox"
                        className="rounded text-brand-600 focus:ring-brand-500"
                        checked={field.value?.includes(p)}
                        onChange={(e) => field.onChange(e.target.checked ? [...field.value, p] : field.value.filter((x) => x !== p))}
                      />
                      {t(`perm.${p}` as TKey)}
                    </label>
                  ))}
                </div>
              )}
            />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title={t('roles.deleteTitle')}
        message={t('common.deleteConfirm')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
