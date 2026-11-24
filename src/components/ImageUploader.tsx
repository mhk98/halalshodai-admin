import { useRef, useState } from 'react';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { ArrowLeft, ArrowRight, ImagePlus, Star, Trash2 } from 'lucide-react';
import { uploadApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useT } from '../i18n';
import { Spinner } from './ui';
import type { ProductImage } from '../types';

/** Multi-image uploader with reorder; the first image is the primary one. */
export function ImageUploader({ value, onChange, folder = 'products', max = 10 }: {
  value: ProductImage[]; onChange: (images: ProductImage[]) => void; folder?: string; max?: number;
}) {
  const { t } = useT();
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);

  async function handleFiles(files: FileList | null) {
    if (!files?.length) return;
    const room = max - value.length;
    if (room <= 0) return toast.error(t('upload.max', { n: max }));
    setBusy(true);
    try {
      const uploaded = await uploadApi.upload(Array.from(files).slice(0, room), folder);
      onChange([...value, ...uploaded.map((u) => ({ url: u.url, storageKey: u.key }))]);
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
      if (input.current) input.current.value = '';
    }
  }

  const move = (from: number, to: number) => {
    if (to < 0 || to >= value.length) return;
    const next = [...value];
    const [item] = next.splice(from, 1);
    next.splice(to, 0, item);
    onChange(next);
  };

  return (
    <div>
      <div className="grid grid-cols-3 gap-3 sm:grid-cols-4 lg:grid-cols-5">
        {value.map((img, i) => (
          <div key={img.id ?? img.url} className={clsx('group relative aspect-square overflow-hidden rounded-lg border bg-gray-50', i === 0 ? 'border-brand-500 ring-2 ring-brand-500/30' : 'border-gray-200')}>
            <img src={img.url} alt={img.alt ?? ''} className="h-full w-full object-cover" loading="lazy" />
            {i === 0 && (
              <span className="absolute left-1 top-1 inline-flex items-center gap-1 rounded bg-brand-600 px-1.5 py-0.5 text-[10px] font-medium text-white">
                <Star className="h-3 w-3" /> {t('upload.primary')}
              </span>
            )}
            <div className="absolute inset-x-0 bottom-0 flex justify-between bg-black/50 p-1 opacity-100 transition sm:opacity-0 sm:group-hover:opacity-100">
              <button type="button" onClick={() => move(i, i - 1)} className="rounded p-1 text-white hover:bg-white/20" aria-label="Move left"><ArrowLeft className="h-4 w-4" /></button>
              {i !== 0 && (
                <button type="button" onClick={() => move(i, 0)} className="rounded p-1 text-white hover:bg-white/20" title={t('upload.makePrimary')}><Star className="h-4 w-4" /></button>
              )}
              <button type="button" onClick={() => onChange(value.filter((_, j) => j !== i))} className="rounded p-1 text-white hover:bg-white/20" aria-label={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
              <button type="button" onClick={() => move(i, i + 1)} className="rounded p-1 text-white hover:bg-white/20" aria-label="Move right"><ArrowRight className="h-4 w-4" /></button>
            </div>
          </div>
        ))}
        {value.length < max && (
          <button
            type="button"
            onClick={() => input.current?.click()}
            disabled={busy}
            className="flex aspect-square flex-col items-center justify-center gap-1 rounded-lg border-2 border-dashed border-gray-300 text-gray-500 transition hover:border-brand-500 hover:text-brand-600"
          >
            {busy ? <Spinner /> : <ImagePlus className="h-6 w-6" />}
            <span className="text-xs">{busy ? t('upload.uploading') : t('upload.add')}</span>
          </button>
        )}
      </div>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp,image/gif,image/avif" multiple={max > 1} hidden onChange={(e) => handleFiles(e.target.files)} />
      <p className="mt-2 text-xs text-gray-500">{t('upload.hint')}</p>
    </div>
  );
}

/** Single image field (logo, banner, category image) storing just a URL. */
export function SingleImageField({ value, onChange, folder = 'misc' }: { value: string | null | undefined; onChange: (url: string | null) => void; folder?: string }) {
  return (
    <ImageUploader
      value={value ? [{ url: value }] : []}
      onChange={(imgs) => onChange(imgs[0]?.url ?? null)}
      folder={folder}
      max={1}
    />
  );
}
