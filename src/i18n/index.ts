import { useCallback } from 'react';
import { useUiStore } from '../store/ui';
import { en, type TKey } from './en';
import { bn } from './bn';

const dictionaries = { en, bn };

export type { TKey };

/** Translate with simple {var} interpolation. */
export function translate(lang: 'bn' | 'en', key: TKey, vars?: Record<string, string | number>) {
  let s: string = dictionaries[lang][key] ?? en[key] ?? key;
  if (vars) for (const [k, v] of Object.entries(vars)) s = s.replaceAll(`{${k}}`, String(v));
  return s;
}

export function useT() {
  const lang = useUiStore((s) => s.lang);
  const t = useCallback((key: TKey, vars?: Record<string, string | number>) => translate(lang, key, vars), [lang]);
  return { t, lang };
}
