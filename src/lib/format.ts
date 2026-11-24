import type { Lang } from '../store/ui';

const locale = (lang: Lang) => (lang === 'bn' ? 'bn-BD' : 'en-US');

export function formatMoney(value: number | null | undefined, lang: Lang = 'bn') {
  const n = Number(value ?? 0);
  return `৳${n.toLocaleString(locale(lang), { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
}

export function formatNumber(value: number | null | undefined, lang: Lang = 'bn') {
  return Number(value ?? 0).toLocaleString(locale(lang));
}

export function formatDate(value: string | Date | null | undefined, lang: Lang = 'bn', withTime = true) {
  if (!value) return '—';
  return new Date(value).toLocaleString(locale(lang), {
    timeZone: 'Asia/Dhaka',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
}

/** "" → null, trims strings. */
export const nullIfEmpty = (v: string | null | undefined) => (v && v.trim() ? v.trim() : null);

/** "" → null, numeric strings → number. */
export const numOrNull = (v: string | number | null | undefined) => (v === '' || v === null || v === undefined ? null : Number(v));
