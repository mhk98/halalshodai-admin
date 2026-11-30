import { useEffect, useMemo } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import { ArrowLeft, Plus, Trash2, ExternalLink } from 'lucide-react';
import { brandApi, categoryApi, productApi } from '../../api/services';
import { useT } from '../../i18n';
import { categoryOptions } from '../../lib/categories';
import { handleFormError, isNumStr } from '../../lib/form';
import { nullIfEmpty, numOrNull } from '../../lib/format';
import { Button, Card, Field, Input, PageHeader, PageLoader, Select, Switch, Textarea } from '../../components/ui';
import { ImageUploader } from '../../components/ImageUploader';
import { RichTextEditor } from '../../components/RichTextEditor';
import type { Product, ProductImage } from '../../types';

import { STORE_URL } from '../../lib/constants';

const variantSchema = z.object({
  id: z.number().optional(),
  name: z.string(),
  nameBn: z.string(),
  sku: z.string(),
  regularPrice: z.string(),
  salePrice: z.string(),
  costPrice: z.string(),
  stock: z.string(),
  weightGrams: z.string(),
  isActive: z.boolean(),
});

const schema = z
  .object({
    name: z.string().trim().min(2),
    nameBn: z.string(),
    slug: z.string().trim().regex(/^([a-z0-9]+(?:-[a-z0-9]+)*)?$/, 'a-z, 0-9, -'),
    sku: z.string(),
    categoryId: z.string(),
    brandId: z.string(),
    shortDescription: z.string().max(1000),
    description: z.string(),
    unit: z.string(),
    regularPrice: z.string(),
    salePrice: z.string(),
    costPrice: z.string(),
    stock: z.string(),
    lowStockThreshold: z.string(),
    isActive: z.boolean(),
    isFeatured: z.boolean(),
    isBestSeller: z.boolean(),
    isNewArrival: z.boolean(),
    isCombo: z.boolean(),
    freeShipping: z.boolean(),
    metaTitle: z.string().max(255),
    metaDescription: z.string().max(500),
    metaKeywords: z.string().max(500),
    hasVariants: z.boolean(),
    defaultVariant: z.number(),
    variants: z.array(variantSchema),
    images: z.array(z.object({ id: z.number().optional(), url: z.string(), storageKey: z.string().nullable().optional(), alt: z.string().nullable().optional() })),
  })
  .superRefine((d, ctx) => {
    const num = (path: (string | number)[], v: string, required = false) => {
      if (required && v.trim() === '') ctx.addIssue({ code: 'custom', path, message: 'required' });
      else if (!isNumStr(v)) ctx.addIssue({ code: 'custom', path, message: 'number' });
    };
    const sale = (path: (string | number)[], regular: string, salePrice: string) => {
      if (salePrice !== '' && regular !== '' && Number(salePrice) > Number(regular)) ctx.addIssue({ code: 'custom', path, message: 'sale>regular' });
    };
    num(['lowStockThreshold'], d.lowStockThreshold);
    if (d.hasVariants) {
      if (!d.variants.length) ctx.addIssue({ code: 'custom', path: ['variants'], message: 'variants' });
      d.variants.forEach((v, i) => {
        if (v.name.trim() === '') ctx.addIssue({ code: 'custom', path: ['variants', i, 'name'], message: 'required' });
        num(['variants', i, 'regularPrice'], v.regularPrice, true);
        num(['variants', i, 'salePrice'], v.salePrice);
        num(['variants', i, 'costPrice'], v.costPrice);
        num(['variants', i, 'stock'], v.stock, true);
        num(['variants', i, 'weightGrams'], v.weightGrams);
        sale(['variants', i, 'salePrice'], v.regularPrice, v.salePrice);
      });
    } else {
      num(['regularPrice'], d.regularPrice, true);
      num(['salePrice'], d.salePrice);
      num(['costPrice'], d.costPrice);
      num(['stock'], d.stock, true);
      sale(['salePrice'], d.regularPrice, d.salePrice);
    }
  });

type FormValues = z.infer<typeof schema>;

const emptyVariant = (): FormValues['variants'][number] => ({ name: '', nameBn: '', sku: '', regularPrice: '', salePrice: '', costPrice: '', stock: '0', weightGrams: '', isActive: true });

const s = (v: unknown) => (v === null || v === undefined ? '' : String(v));

function toForm(p?: Product): FormValues {
  const variants = (p?.variants ?? []).map((v) => ({
    id: v.id, name: v.name, nameBn: s(v.nameBn), sku: s(v.sku), regularPrice: s(v.regularPrice), salePrice: s(v.salePrice),
    costPrice: v.costPrice ? s(v.costPrice) : '', stock: s(v.stock), weightGrams: s(v.weightGrams), isActive: v.isActive,
  }));
  return {
    name: p?.name ?? '', nameBn: s(p?.nameBn), slug: p?.slug ?? '', sku: s(p?.sku), categoryId: s(p?.categoryId), brandId: s(p?.brandId),
    shortDescription: s(p?.shortDescription), description: s(p?.description), unit: s(p?.unit),
    regularPrice: p && !p.hasVariants ? s(p.regularPrice) : '', salePrice: p && !p.hasVariants ? s(p.salePrice) : '',
    costPrice: p && !p.hasVariants && p.costPrice ? s(p.costPrice) : '',
    stock: p && !p.hasVariants ? s(p.stock) : '0', lowStockThreshold: s(p?.lowStockThreshold ?? 5),
    isActive: p?.isActive ?? true, isFeatured: p?.isFeatured ?? false, isBestSeller: p?.isBestSeller ?? false,
    isNewArrival: p?.isNewArrival ?? false, isCombo: p?.isCombo ?? false,
    freeShipping: p?.freeShipping ?? false,
    metaTitle: s(p?.metaTitle), metaDescription: s(p?.metaDescription), metaKeywords: s(p?.metaKeywords),
    hasVariants: p?.hasVariants ?? false,
    defaultVariant: Math.max(0, (p?.variants ?? []).findIndex((v) => v.isDefault)),
    variants: variants.length ? variants : [emptyVariant()],
    images: (p?.images ?? []).map((i) => ({ id: i.id, url: i.url, storageKey: i.storageKey, alt: i.alt })),
  };
}

function toPayload(d: FormValues) {
  const base = {
    name: d.name.trim(),
    nameBn: nullIfEmpty(d.nameBn),
    ...(d.slug.trim() ? { slug: d.slug.trim() } : {}),
    sku: nullIfEmpty(d.sku),
    categoryId: numOrNull(d.categoryId),
    brandId: numOrNull(d.brandId),
    shortDescription: nullIfEmpty(d.shortDescription),
    description: d.description || null,
    unit: nullIfEmpty(d.unit),
    lowStockThreshold: Number(d.lowStockThreshold || 5),
    isActive: d.isActive, isFeatured: d.isFeatured, isBestSeller: d.isBestSeller, isNewArrival: d.isNewArrival, isCombo: d.isCombo,
    freeShipping: d.freeShipping,
    metaTitle: nullIfEmpty(d.metaTitle), metaDescription: nullIfEmpty(d.metaDescription), metaKeywords: nullIfEmpty(d.metaKeywords),
    images: d.images.map((img, i) => ({ ...(img.id ? { id: img.id } : {}), url: img.url, storageKey: img.storageKey ?? null, alt: img.alt ?? null, isPrimary: i === 0 })),
  };
  if (d.hasVariants) {
    return {
      ...base,
      variants: d.variants.map((v, i) => ({
        ...(v.id ? { id: v.id } : {}),
        name: v.name.trim(), nameBn: nullIfEmpty(v.nameBn), sku: nullIfEmpty(v.sku),
        regularPrice: Number(v.regularPrice), salePrice: numOrNull(v.salePrice), costPrice: Number(v.costPrice || 0), stock: Number(v.stock),
        weightGrams: numOrNull(v.weightGrams), isActive: v.isActive, isDefault: i === d.defaultVariant, sortOrder: i,
      })),
    };
  }
  return { ...base, regularPrice: Number(d.regularPrice), salePrice: numOrNull(d.salePrice), costPrice: Number(d.costPrice || 0), stock: Number(d.stock), variants: [] };
}

export default function ProductFormPage() {
  const { id } = useParams();
  const isEdit = Boolean(id);
  const { t, lang } = useT();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const product = useQuery({ queryKey: ['product', id], queryFn: () => productApi.get(id!), enabled: isEdit });
  const categories = useQuery({ queryKey: ['categories', 'flat'], queryFn: categoryApi.list });
  const brands = useQuery({ queryKey: ['brands', 'all'], queryFn: brandApi.all });

  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: toForm() });
  const { register, control, handleSubmit, reset, watch, setValue, setError, formState: { errors, isSubmitting, isDirty } } = form;
  const variants = useFieldArray({ control, name: 'variants' });

  useEffect(() => {
    if (product.data) reset(toForm(product.data));
  }, [product.data, reset]);

  const hasVariants = watch('hasVariants');
  const defaultVariant = watch('defaultVariant');
  const metaTitle = watch('metaTitle');
  const metaDescription = watch('metaDescription');

  const save = useMutation({
    mutationFn: (payload: ReturnType<typeof toPayload>) => (isEdit ? productApi.update(id!, payload) : productApi.create(payload)),
    onSuccess: (saved) => {
      toast.success(isEdit ? t('products.updated') : t('products.created'));
      qc.invalidateQueries({ queryKey: ['products'] });
      qc.setQueryData(['product', String(saved.id)], saved);
      if (isEdit) reset(toForm(saved));
      else navigate(`/products/${saved.id}`, { replace: true });
    },
  });

  const onSubmit = async (d: FormValues) => {
    try {
      await save.mutateAsync(toPayload(d));
    } catch (err) {
      handleFormError(err, setError);
    }
  };

  const catOptions = useMemo(() => categoryOptions(categories.data ?? [], lang), [categories.data, lang]);
  const msg = (m?: string) => (m === 'required' ? t('validation.required') : m === 'number' ? t('validation.number') : m === 'sale>regular' ? t('validation.saleGtRegular') : m);

  if (isEdit && product.isLoading) return <PageLoader />;

  return (
    <form onSubmit={handleSubmit(onSubmit, () => toast.error(t('validation.fixErrors')))} noValidate>
      <PageHeader
        title={isEdit ? t('products.edit') : t('products.add')}
        subtitle={isEdit ? product.data?.name : undefined}
        actions={
          <>
            <Link to="/products" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100"><ArrowLeft className="h-4 w-4" />{t('common.back')}</Link>
            {isEdit && product.data && (
              <a href={`${STORE_URL}/products/${product.data.slug}`} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 rounded-lg px-3 py-2 text-sm text-gray-600 hover:bg-gray-100">
                <ExternalLink className="h-4 w-4" />{t('products.viewInStore')}
              </a>
            )}
            <Button type="submit" loading={isSubmitting} disabled={isEdit && !isDirty}>{t('common.save')}</Button>
          </>
        }
      />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card title={t('products.basicInfo')}>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Field label={t('products.nameEn')} required error={errors.name && t('validation.required')}>
                <Input {...register('name')} invalid={!!errors.name} />
              </Field>
              <Field label={t('products.nameBn')}>
                <Input {...register('nameBn')} />
              </Field>
              <Field label={t('common.slug')} hint={t('common.slugHint')} error={errors.slug?.message}>
                <Input {...register('slug')} placeholder="sundarban-honey" invalid={!!errors.slug} />
              </Field>
              <Field label="SKU" error={errors.sku?.message}>
                <Input {...register('sku')} />
              </Field>
              <Field label={t('products.shortDescription')} className="sm:col-span-2" error={errors.shortDescription?.message}>
                <Textarea rows={2} {...register('shortDescription')} />
              </Field>
              <Field label={t('products.description')} className="sm:col-span-2">
                <Controller control={control} name="description" render={({ field }) => <RichTextEditor value={field.value} onChange={field.onChange} />} />
              </Field>
            </div>
          </Card>

          <Card title={t('products.images')}>
            <Controller control={control} name="images" render={({ field }) => <ImageUploader value={field.value as ProductImage[]} onChange={field.onChange} />} />
          </Card>

          <Card
            title={t('products.pricingStock')}
            actions={<Controller control={control} name="hasVariants" render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label={t('products.hasVariants')} />} />}
          >
            {!hasVariants ? (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                <Field label={t('products.regularPrice')} required error={msg(errors.regularPrice?.message)}>
                  <Input type="number" min={0} step="0.01" inputMode="decimal" {...register('regularPrice')} invalid={!!errors.regularPrice} />
                </Field>
                <Field label={t('products.salePrice')} error={msg(errors.salePrice?.message)}>
                  <Input type="number" min={0} step="0.01" inputMode="decimal" {...register('salePrice')} invalid={!!errors.salePrice} />
                </Field>
                <Field label={t('products.costPrice')} hint={t('products.costPriceHint')} error={msg(errors.costPrice?.message)}>
                  <Input type="number" min={0} step="0.01" inputMode="decimal" {...register('costPrice')} invalid={!!errors.costPrice} />
                </Field>
                <Field label={t('products.stock')} required error={msg(errors.stock?.message)}>
                  <Input type="number" min={0} step="1" inputMode="numeric" {...register('stock')} invalid={!!errors.stock} />
                </Field>
              </div>
            ) : (
              <div className="space-y-3">
                <p className="text-sm text-gray-500">{t('products.variantsHint')}</p>
                {errors.variants?.message && <p className="text-sm text-red-600">{t('products.variantRequired')}</p>}
                {variants.fields.map((f, i) => {
                  const e = errors.variants?.[i];
                  return (
                    <div key={f.id} className="rounded-lg border border-gray-200 p-3">
                      <div className="mb-3 flex items-center justify-between gap-2">
                        <label className="flex items-center gap-2 text-sm">
                          <input type="radio" checked={defaultVariant === i} onChange={() => setValue('defaultVariant', i, { shouldDirty: true })} className="text-brand-600 focus:ring-brand-500" />
                          {t('products.defaultVariant')}
                        </label>
                        <div className="flex items-center gap-3">
                          <Controller control={control} name={`variants.${i}.isActive`} render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label={t('common.active')} />} />
                          {variants.fields.length > 1 && (
                            <button
                              type="button"
                              onClick={() => {
                                variants.remove(i);
                                if (defaultVariant >= i && defaultVariant > 0) setValue('defaultVariant', defaultVariant - 1, { shouldDirty: true });
                              }}
                              className="rounded p-1 text-gray-400 hover:bg-red-50 hover:text-red-600"
                              aria-label={t('common.delete')}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
                        <Field label={t('products.variantName')} required error={e?.name && t('validation.required')}>
                          <Input placeholder="500g" {...register(`variants.${i}.name`)} invalid={!!e?.name} />
                        </Field>
                        <Field label={t('products.variantNameBn')}>
                          <Input placeholder="৫০০ গ্রাম" {...register(`variants.${i}.nameBn`)} />
                        </Field>
                        <Field label={t('products.regularPrice')} required error={msg(e?.regularPrice?.message)}>
                          <Input type="number" min={0} step="0.01" {...register(`variants.${i}.regularPrice`)} invalid={!!e?.regularPrice} />
                        </Field>
                        <Field label={t('products.salePrice')} error={msg(e?.salePrice?.message)}>
                          <Input type="number" min={0} step="0.01" {...register(`variants.${i}.salePrice`)} invalid={!!e?.salePrice} />
                        </Field>
                        <Field label={t('products.costPrice')} error={msg(e?.costPrice?.message)}>
                          <Input type="number" min={0} step="0.01" {...register(`variants.${i}.costPrice`)} invalid={!!e?.costPrice} />
                        </Field>
                        <Field label={t('products.stock')} required error={msg(e?.stock?.message)}>
                          <Input type="number" min={0} step="1" {...register(`variants.${i}.stock`)} invalid={!!e?.stock} />
                        </Field>
                        <Field label="SKU" error={e?.sku?.message}>
                          <Input {...register(`variants.${i}.sku`)} placeholder={t('common.auto')} />
                        </Field>
                        <Field label={t('products.weight')} error={msg(e?.weightGrams?.message)}>
                          <Input type="number" min={0} step="1" {...register(`variants.${i}.weightGrams`)} />
                        </Field>
                      </div>
                    </div>
                  );
                })}
                <Button variant="outline" size="sm" icon={<Plus className="h-4 w-4" />} onClick={() => variants.append(emptyVariant())}>{t('products.addVariant')}</Button>
              </div>
            )}
            <div className="mt-4 grid grid-cols-1 gap-4 border-t pt-4 sm:grid-cols-3">
              <Field label={t('products.lowStockThreshold')} error={msg(errors.lowStockThreshold?.message)}>
                <Input type="number" min={0} {...register('lowStockThreshold')} />
              </Field>
              <Field label={t('products.unit')}>
                <Input placeholder="g / kg / ml / pcs" {...register('unit')} />
              </Field>
            </div>
          </Card>

          <Card title={t('products.seo')}>
            <div className="space-y-4">
              <Field label={t('seo.metaTitle')} hint={`${metaTitle.length}/60`} error={errors.metaTitle?.message}>
                <Input {...register('metaTitle')} />
              </Field>
              <Field label={t('seo.metaDescription')} hint={`${metaDescription.length}/160`} error={errors.metaDescription?.message}>
                <Textarea rows={2} {...register('metaDescription')} />
              </Field>
              <Field label={t('seo.metaKeywords')} hint={t('seo.keywordsHint')}>
                <Input {...register('metaKeywords')} />
              </Field>
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card title={t('common.status')}>
            <div className="space-y-3">
              {(['isActive', 'isFeatured', 'isBestSeller', 'isNewArrival', 'isCombo'] as const).map((k) => (
                <Controller key={k} control={control} name={k} render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label={t(`products.flag.${k}`)} />} />
              ))}
              <div className="border-t border-gray-100 pt-3">
                <Controller control={control} name="freeShipping" render={({ field }) => <Switch checked={field.value} onChange={field.onChange} label={t('products.flag.freeShipping')} />} />
                <p className="mt-1.5 text-xs text-gray-500">{t('products.freeShippingHint')}</p>
              </div>
            </div>
          </Card>
          <Card title={t('products.organization')}>
            <div className="space-y-4">
              <Field label={t('products.category')}>
                <Select {...register('categoryId')}>
                  <option value="">{t('common.none')}</option>
                  {catOptions.map((c) => <option key={c.id} value={c.id}>{c.label}</option>)}
                </Select>
              </Field>
              <Field label={t('products.brand')}>
                <Select {...register('brandId')}>
                  <option value="">{t('common.none')}</option>
                  {brands.data?.rows.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                </Select>
              </Field>
            </div>
          </Card>
          {isEdit && product.data && (
            <Card title={t('products.stats')}>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-gray-500">{t('products.sold')}</dt><dd className="font-semibold">{product.data.soldCount}</dd></div>
                <div><dt className="text-gray-500">{t('products.rating')}</dt><dd className="font-semibold">{product.data.avgRating} ({product.data.reviewCount})</dd></div>
              </dl>
            </Card>
          )}
        </div>
      </div>
    </form>
  );
}
