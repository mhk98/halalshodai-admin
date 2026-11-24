import { useMemo, useState } from 'react';
import { useForm, Controller } from 'react-hook-form';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { ChevronRight, FolderTree, Pencil, Plus, Trash2 } from 'lucide-react';
import { categoryApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useT } from '../i18n';
import { categoryOptions } from '../lib/categories';
import { handleFormError } from '../lib/form';
import { nullIfEmpty, numOrNull, formatNumber } from '../lib/format';
import { Badge, Button, ConfirmDialog, EmptyState, Field, Input, Modal, PageHeader, PageLoader, Select, Switch, Textarea } from '../components/ui';
import { SingleImageField } from '../components/ImageUploader';
import type { Category } from '../types';

interface FormValues {
  name: string; nameBn: string; slug: string; parentId: string; description: string; image: string | null;
  sortOrder: string; isActive: boolean; isFeatured: boolean; metaTitle: string; metaDescription: string;
}

const toForm = (c?: Partial<Category>): FormValues => ({
  name: c?.name ?? '', nameBn: c?.nameBn ?? '', slug: c?.slug ?? '', parentId: c?.parentId ? String(c.parentId) : '',
  description: c?.description ?? '', image: c?.image ?? null, sortOrder: String(c?.sortOrder ?? 0),
  isActive: c?.isActive ?? true, isFeatured: c?.isFeatured ?? false, metaTitle: c?.metaTitle ?? '', metaDescription: c?.metaDescription ?? '',
});

function TreeRow({ node, depth, onEdit, onDelete, onAddChild }: {
  node: Category; depth: number; onEdit: (c: Category) => void; onDelete: (c: Category) => void; onAddChild: (c: Category) => void;
}) {
  const { t, lang } = useT();
  const [open, setOpen] = useState(true);
  const kids = node.children ?? [];
  return (
    <>
      <li className="flex items-center gap-2 border-b border-gray-100 py-2.5 pr-2" style={{ paddingLeft: 12 + depth * 24 }}>
        <button type="button" onClick={() => setOpen((o) => !o)} className={clsx('rounded p-0.5 text-gray-400 hover:bg-gray-100', !kids.length && 'invisible')} aria-label="Toggle">
          <ChevronRight className={clsx('h-4 w-4 transition', open && 'rotate-90')} />
        </button>
        {node.image ? <img src={node.image} alt="" className="h-8 w-8 rounded object-cover" /> : <span className="h-8 w-8 rounded bg-brand-50" />}
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-gray-800">
            {lang === 'bn' && node.nameBn ? node.nameBn : node.name}
            <span className="ml-2 text-xs font-normal text-gray-400">/{node.slug}</span>
          </p>
        </div>
        <div className="hidden items-center gap-1 sm:flex">
          {node.isFeatured && <Badge color="green">{t('products.featured')}</Badge>}
          {!node.isActive && <Badge>{t('common.inactive')}</Badge>}
          <Badge color="blue">{t('categories.products', { n: formatNumber(node.productCount ?? 0, lang) })}</Badge>
        </div>
        <button type="button" onClick={() => onAddChild(node)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100" title={t('categories.addChild')}><Plus className="h-4 w-4" /></button>
        <button type="button" onClick={() => onEdit(node)} className="rounded p-1.5 text-gray-500 hover:bg-gray-100" title={t('common.edit')}><Pencil className="h-4 w-4" /></button>
        <button type="button" onClick={() => onDelete(node)} className="rounded p-1.5 text-gray-500 hover:bg-red-50 hover:text-red-600" title={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
      </li>
      {open && kids.map((k) => <TreeRow key={k.id} node={k} depth={depth + 1} onEdit={onEdit} onDelete={onDelete} onAddChild={onAddChild} />)}
    </>
  );
}

export default function CategoriesPage() {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const tree = useQuery({ queryKey: ['categories', 'tree'], queryFn: categoryApi.tree });
  const flat = useQuery({ queryKey: ['categories', 'flat'], queryFn: categoryApi.list });
  const [editing, setEditing] = useState<Partial<Category> | null>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);

  const { register, control, handleSubmit, reset, setError, formState: { errors, isSubmitting } } = useForm<FormValues>({ defaultValues: toForm() });

  const open = (c: Partial<Category>) => {
    setEditing(c);
    reset(toForm(c));
  };
  const close = () => setEditing(null);
  const invalidate = () => qc.invalidateQueries({ queryKey: ['categories'] });

  const parentOptions = useMemo(() => categoryOptions(flat.data ?? [], lang, editing?.id), [flat.data, lang, editing?.id]);

  const onSubmit = async (d: FormValues) => {
    const body = {
      name: d.name.trim(), nameBn: nullIfEmpty(d.nameBn), ...(d.slug.trim() ? { slug: d.slug.trim() } : {}),
      parentId: numOrNull(d.parentId), description: nullIfEmpty(d.description), image: d.image,
      sortOrder: Number(d.sortOrder || 0), isActive: d.isActive, isFeatured: d.isFeatured,
      metaTitle: nullIfEmpty(d.metaTitle), metaDescription: nullIfEmpty(d.metaDescription),
    };
    try {
      if (editing?.id) await categoryApi.update(editing.id, body);
      else await categoryApi.create(body);
      toast.success(t('common.saved'));
      invalidate();
      close();
    } catch (err) {
      handleFormError(err, setError);
    }
  };

  const remove = useMutation({
    mutationFn: (id: number) => categoryApi.remove(id),
    onSuccess: () => { toast.success(t('common.deleted')); setDeleting(null); invalidate(); },
    onError: (e) => { toast.error(errorMessage(e)); setDeleting(null); },
  });

  if (tree.isLoading) return <PageLoader />;

  return (
    <div>
      <PageHeader
        title={t('nav.categories')}
        subtitle={t('categories.subtitle')}
        actions={<Button icon={<Plus className="h-4 w-4" />} onClick={() => open({})}>{t('categories.add')}</Button>}
      />
      <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-card">
        {tree.data?.length ? (
          <ul>
            {tree.data.map((n) => (
              <TreeRow key={n.id} node={n} depth={0} onEdit={open} onDelete={setDeleting} onAddChild={(p) => open({ parentId: p.id })} />
            ))}
          </ul>
        ) : (
          <EmptyState title={t('common.noData')} action={<Button icon={<FolderTree className="h-4 w-4" />} onClick={() => open({})}>{t('categories.add')}</Button>} />
        )}
      </div>

      <Modal
        open={!!editing}
        onClose={close}
        size="lg"
        title={editing?.id ? t('categories.edit') : t('categories.add')}
        footer={
          <>
            <Button variant="outline" onClick={close}>{t('common.cancel')}</Button>
            <Button loading={isSubmitting} onClick={handleSubmit(onSubmit)}>{t('common.save')}</Button>
          </>
        }
      >
        <form onSubmit={handleSubmit(onSubmit)} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
          <Field label={t('products.nameEn')} required error={errors.name?.message}>
            <Input {...register('name', { required: t('validation.required') })} invalid={!!errors.name} />
          </Field>
          <Field label={t('products.nameBn')}>
            <Input {...register('nameBn')} />
          </Field>
          <Field label={t('categories.parent')} error={errors.parentId?.message}>
            <Select {...register('parentId')}>
              <option value="">{t('categories.topLevel')}</option>
              {parentOptions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
            </Select>
          </Field>
          <Field label={t('common.slug')} hint={t('common.slugHint')} error={errors.slug?.message}>
            <Input {...register('slug')} />
          </Field>
          <Field label={t('common.description')} className="sm:col-span-2">
            <Textarea rows={2} {...register('description')} />
          </Field>
          <Field label={t('common.image')} className="sm:col-span-2">
            <Controller control={control} name="image" render={({ field }) => <SingleImageField value={field.value} onChange={field.onChange} folder="categories" />} />
          </Field>
          <Field label={t('common.sortOrder')}>
            <Input type="number" {...register('sortOrder')} />
          </Field>
          <div className="flex flex-col justify-end gap-3 pb-1">
            <Controller control={control} name="isActive" render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label={t('common.active')} />} />
            <Controller control={control} name="isFeatured" render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label={t('categories.showOnHome')} />} />
          </div>
          <Field label={t('seo.metaTitle')}>
            <Input {...register('metaTitle')} />
          </Field>
          <Field label={t('seo.metaDescription')}>
            <Input {...register('metaDescription')} />
          </Field>
        </form>
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title={t('categories.deleteTitle')}
        message={t('categories.deleteMessage', { name: deleting?.name ?? '' })}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
