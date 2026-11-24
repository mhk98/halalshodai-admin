import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { Pencil, Plus, Trash2 } from 'lucide-react';
import { resourceApi } from '../../api/services';
import { errorMessage } from '../../api/client';
import { useT } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatNumber, nullIfEmpty, numOrNull } from '../../lib/format';
import { handleFormError, isNumStr } from '../../lib/form';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { SingleImageField } from '../../components/ImageUploader';
import { RichTextEditor } from '../../components/RichTextEditor';
import { Button, ConfirmDialog, Field, Input, Modal, PageHeader, Select, Switch, Textarea } from '../../components/ui';
import type { FieldDef, ResourceConfig, Row } from './types';

type FormValues = Record<string, unknown>;

/** ISO → value for <input type="datetime-local"> in the browser's timezone. */
function toLocalInput(iso: unknown) {
  if (!iso) return '';
  const d = new Date(String(iso));
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function toForm(fields: FieldDef[], row: Record<string, unknown> = {}): FormValues {
  const out: FormValues = {};
  for (const f of fields) {
    const v = row[f.name];
    switch (f.type) {
      case 'switch': out[f.name] = Boolean(v); break;
      case 'number':
      case 'money': out[f.name] = v === null || v === undefined ? '' : String(v); break;
      case 'datetime': out[f.name] = toLocalInput(v); break;
      case 'tags': out[f.name] = Array.isArray(v) ? v.join(', ') : ''; break;
      case 'image': out[f.name] = (v as string) ?? null; break;
      default: out[f.name] = (v as string) ?? '';
    }
  }
  return out;
}

function toPayload(fields: FieldDef[], values: FormValues) {
  const body: Record<string, unknown> = {};
  for (const f of fields) {
    const v = values[f.name];
    switch (f.type) {
      case 'switch': body[f.name] = Boolean(v); break;
      case 'number':
      case 'money': body[f.name] = numOrNull(v as string); break;
      case 'datetime': body[f.name] = v ? new Date(String(v)).toISOString() : null; break;
      case 'tags': body[f.name] = String(v ?? '').split(',').map((s) => s.trim()).filter(Boolean); break;
      case 'image': body[f.name] = v || null; break;
      case 'richtext': body[f.name] = v || null; break;
      case 'slug': if (String(v ?? '').trim()) body[f.name] = String(v).trim().toLowerCase(); break;
      case 'select': body[f.name] = v || undefined; break;
      default: body[f.name] = nullIfEmpty(v as string);
    }
  }
  return body;
}

export default function ResourcePage({ config }: { config: ResourceConfig }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const api = useMemo(() => resourceApi<Row>(config.api), [config.api]);
  const filterDefaults = useMemo(
    () => Object.fromEntries([['search', ''], ...(config.filters ?? []).map((f) => [f.name, ''])]) as Record<string, string>,
    [config.filters],
  );
  const { params, set, page } = useListParams(filterDefaults);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);

  const key = ['resource', config.api];
  const { data, isLoading } = useQuery({
    queryKey: [...key, params],
    queryFn: () => api.list({ ...params, page, limit: 20 }),
    placeholderData: keepPreviousData,
  });

  const { control, register, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<FormValues>();

  const open = (row: Row | 'new') => {
    setEditing(row);
    reset(toForm(config.fields, row === 'new' ? config.defaults : row));
  };
  const close = () => setEditing(null);

  const onSubmit = async (values: FormValues) => {
    const body = toPayload(config.fields, values);
    try {
      if (editing && editing !== 'new') await api.update(editing.id, body);
      else await api.create(body);
      toast.success(t('common.saved'));
      qc.invalidateQueries({ queryKey: key });
      close();
    } catch (err) {
      handleFormError(err, setError, config.fields.map((f) => f.name));
    }
  };

  const remove = useMutation({
    mutationFn: (id: number) => api.remove(id),
    onSuccess: () => { toast.success(t('common.deleted')); setDeleting(null); qc.invalidateQueries({ queryKey: key }); },
    onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
  });

  const columns: Column<Row>[] = [
    ...config.columns.map((c) => ({
      key: c.key,
      header: t(c.header),
      hideOnMobile: c.hideOnMobile,
      render: c.render ? (r: Row) => c.render!(r, { t, lang }) : undefined,
    })),
    {
      key: '_actions',
      header: '',
      className: 'text-right',
      render: (r: Row) => (
        <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
          <button type="button" onClick={() => open(r)} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-brand-700" title={t('common.edit')}><Pencil className="h-4 w-4" /></button>
          <button type="button" onClick={() => setDeleting(r)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600" title={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
        </div>
      ),
    },
  ];

  const renderField = (f: FieldDef) => {
    const err = errors[f.name]?.message as string | undefined;
    const rules = {
      ...(f.required && f.type !== 'switch' ? { required: t('validation.required') } : {}),
      ...(f.type === 'number' || f.type === 'money' ? { validate: (v: unknown) => isNumStr(v as string) || t('validation.number') } : {}),
    };
    const label = t(f.label);
    const hint = f.hint ? t(f.hint) : undefined;
    const cls = f.full || f.type === 'richtext' || f.type === 'image' ? 'sm:col-span-2' : undefined;

    switch (f.type) {
      case 'switch':
        return (
          <div key={f.name} className="flex items-end pb-2">
            <Controller control={control} name={f.name} render={({ field }) => <Switch checked={Boolean(field.value)} onChange={field.onChange} label={label} />} />
          </div>
        );
      case 'textarea':
        return <Field key={f.name} label={label} required={f.required} hint={hint} error={err} className={cls}><Textarea rows={3} {...register(f.name, rules)} invalid={!!err} /></Field>;
      case 'select':
        return (
          <Field key={f.name} label={label} required={f.required} hint={hint} error={err} className={cls}>
            <Select {...register(f.name, rules)} invalid={!!err}>
              {!f.required && <option value="">{t('common.none')}</option>}
              {f.options?.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
            </Select>
          </Field>
        );
      case 'image':
        return (
          <Field key={f.name} label={label} required={f.required} hint={hint} error={err} className={cls}>
            <Controller control={control} name={f.name} rules={rules} render={({ field }) => <SingleImageField value={field.value as string | null} onChange={field.onChange} folder={f.folder} />} />
          </Field>
        );
      case 'richtext':
        return (
          <Field key={f.name} label={label} required={f.required} hint={hint} error={err} className={cls}>
            <Controller control={control} name={f.name} rules={rules} render={({ field }) => <RichTextEditor value={field.value as string} onChange={field.onChange} minHeight={260} />} />
          </Field>
        );
      default:
        return (
          <Field key={f.name} label={label} required={f.required} hint={hint} error={err} className={cls}>
            <Input
              type={f.type === 'number' || f.type === 'money' ? 'number' : f.type === 'datetime' ? 'datetime-local' : 'text'}
              step={f.type === 'money' ? '0.01' : undefined}
              min={f.type === 'number' || f.type === 'money' ? 0 : undefined}
              placeholder={f.placeholder}
              {...register(f.name, rules)}
              invalid={!!err}
            />
          </Field>
        );
    }
  };

  return (
    <div>
      <PageHeader
        title={t(config.title)}
        subtitle={data ? t('common.totalItems', { n: formatNumber(data.meta.total, lang) }) : undefined}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => open('new')}>{t('common.addNew', { item: t(config.singular) })}</Button>}
      />

      {(config.searchable || config.filters?.length) && (
        <div className="mb-4 flex flex-col gap-2 sm:flex-row">
          {config.searchable && <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('common.search')} />}
          {config.filters?.map((f) => (
            <Select key={f.name} className="sm:w-44" value={params[f.name]} onChange={(e) => set({ [f.name]: e.target.value })}>
              <option value="">{t(f.label)}: {t('common.all')}</option>
              {f.options.map((o) => <option key={o.value} value={o.value}>{t(o.label)}</option>)}
            </Select>
          ))}
        </div>
      )}

      <DataTable columns={columns} rows={data?.rows} loading={isLoading} rowKey={(r) => r.id} onRowClick={(r) => open(r)} meta={data?.meta} onPageChange={(p) => set({ page: p })} />

      <Modal
        open={editing !== null}
        onClose={close}
        size={config.modalSize ?? 'md'}
        title={editing === 'new' ? t('common.addNew', { item: t(config.singular) }) : t('common.editItem', { item: t(config.singular) })}
        footer={
          <>
            <Button variant="outline" onClick={close}>{t('common.cancel')}</Button>
            <Button loading={isSubmitting} onClick={handleSubmit(onSubmit)}>{t('common.save')}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          {config.fields.map(renderField)}
          <button type="submit" hidden />
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title={t('common.deleteItem', { item: t(config.singular) })}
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
