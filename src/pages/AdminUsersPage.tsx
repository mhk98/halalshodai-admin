import { useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { adminUserApi, roleApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useT } from '../i18n';
import { useAuthStore } from '../store/auth';
import { useListParams } from '../hooks/useListParams';
import { formatDate, nullIfEmpty } from '../lib/format';
import { handleFormError } from '../lib/form';
import { DataTable, type Column } from '../components/DataTable';
import { SearchInput } from '../components/SearchInput';
import { ActiveBadge } from '../components/StatusBadge';
import { Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, Select, Switch } from '../components/ui';
import type { AdminUser } from '../types';

interface FormValues { name: string; email: string; phone: string; roleId: string; password: string; isActive: boolean }
const DEFAULTS = { search: '', roleId: '' };

export default function AdminUsersPage() {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const me = useAuthStore((s) => s.admin);
  const { params, set, page } = useListParams(DEFAULTS);
  const [editing, setEditing] = useState<AdminUser | 'new' | null>(null);
  const [deleting, setDeleting] = useState<AdminUser | null>(null);

  const { data, isLoading } = useQuery({ queryKey: ['admins', params], queryFn: () => adminUserApi.list({ ...params, page }), placeholderData: keepPreviousData });
  const roles = useQuery({ queryKey: ['roles'], queryFn: roleApi.list });

  const { register, control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<FormValues>();
  const isNew = editing === 'new';

  const open = (a: AdminUser | 'new') => {
    setEditing(a);
    reset(a === 'new'
      ? { name: '', email: '', phone: '', roleId: String(roles.data?.find((r) => r.name === 'staff')?.id ?? ''), password: '', isActive: true }
      : { name: a.name, email: a.email, phone: a.phone ?? '', roleId: String(a.roleId), password: '', isActive: a.isActive });
  };

  const onSubmit = async (d: FormValues) => {
    const body = {
      name: d.name.trim(), email: d.email.trim(), phone: nullIfEmpty(d.phone), roleId: Number(d.roleId), isActive: d.isActive,
      ...(d.password ? { password: d.password } : {}),
    };
    try {
      if (isNew) await adminUserApi.create(body);
      else if (editing) await adminUserApi.update(editing.id, body);
      toast.success(t('common.saved'));
      qc.invalidateQueries({ queryKey: ['admins'] });
      qc.invalidateQueries({ queryKey: ['roles'] });
      setEditing(null);
    } catch (err) {
      handleFormError(err, setError, ['name', 'email', 'phone', 'roleId', 'password']);
    }
  };

  const remove = useMutation({
    mutationFn: (id: number) => adminUserApi.remove(id),
    onSuccess: () => { toast.success(t('common.deleted')); setDeleting(null); qc.invalidateQueries({ queryKey: ['admins'] }); },
    onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
  });

  const columns: Column<AdminUser>[] = [
    {
      key: 'name',
      header: t('common.name'),
      render: (a) => (
        <div>
          <p className="font-medium text-gray-900">{a.name} {a.id === me?.id && <Badge color="green">{t('admins.you')}</Badge>}</p>
          <p className="text-xs text-gray-500">{a.email}</p>
        </div>
      ),
    },
    { key: 'role', header: t('admins.role'), render: (a) => <Badge color={a.role?.name === 'super_admin' ? 'purple' : 'blue'}>{a.role?.displayName}</Badge> },
    { key: 'lastLogin', header: t('admins.lastLogin'), hideOnMobile: true, render: (a) => formatDate(a.lastLoginAt, lang) },
    { key: 'status', header: t('common.status'), render: (a) => <ActiveBadge active={a.isActive} /> },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (a) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => open(a)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100"><Pencil className="h-4 w-4" /></button>
          {a.id !== me?.id && <button type="button" onClick={() => setDeleting(a)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600"><Trash2 className="h-4 w-4" /></button>}
        </div>
      ),
    },
  ];

  return (
    <div>
      <PageHeader title={t('nav.admins')} actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => open('new')}>{t('admins.add')}</Button>} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('common.search')} />
        <Select className="sm:w-44" value={params.roleId} onChange={(e) => set({ roleId: e.target.value })}>
          <option value="">{t('admins.allRoles')}</option>
          {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
        </Select>
      </div>
      <DataTable columns={columns} rows={data?.rows} loading={isLoading} rowKey={(a) => a.id} onRowClick={open} meta={data?.meta} onPageChange={(p) => set({ page: p })} />

      <Modal
        open={editing !== null}
        onClose={() => setEditing(null)}
        title={isNew ? t('admins.add') : t('admins.edit')}
        footer={<><Button variant="outline" onClick={() => setEditing(null)}>{t('common.cancel')}</Button><Button loading={isSubmitting} onClick={handleSubmit(onSubmit)}>{t('common.save')}</Button></>}
      >
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label={t('common.name')} required error={errors.name?.message}><Input {...register('name', { required: t('validation.required') })} invalid={!!errors.name} /></Field>
          <Field label={t('auth.email')} required error={errors.email?.message}><Input type="email" {...register('email', { required: t('validation.required') })} invalid={!!errors.email} /></Field>
          <Field label={t('admins.phone')}><Input {...register('phone')} /></Field>
          <Field label={t('admins.role')} required error={errors.roleId?.message}>
            <Select {...register('roleId', { required: t('validation.required') })} disabled={!isNew && editing?.id === me?.id}>
              {roles.data?.map((r) => <option key={r.id} value={r.id}>{r.displayName}</option>)}
            </Select>
          </Field>
          <Field label={isNew ? t('auth.password') : t('admins.newPassword')} required={isNew} hint={isNew ? t('admins.passwordHint') : t('admins.keepPasswordHint')} error={errors.password?.message} className="sm:col-span-2">
            <Input type="password" autoComplete="new-password" {...register('password', { required: isNew ? t('validation.required') : false, minLength: { value: 8, message: t('admins.passwordHint') } })} invalid={!!errors.password} />
          </Field>
          {editing !== 'new' && editing?.id === me?.id ? null : (
            <Controller control={control} name="isActive" render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label={t('common.active')} />} />
          )}
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title={t('admins.deleteTitle')}
        message={t('admins.deleteMessage', { name: deleting?.name ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
