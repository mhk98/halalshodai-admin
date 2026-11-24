import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';

/**
 * List filters/pagination stored in the URL (?page=2&status=pending) so they survive
 * reloads and can be shared. Changing any filter resets the page to 1.
 */
export function useListParams<T extends Record<string, string>>(defaults: T) {
  const [sp, setSp] = useSearchParams();

  const params = useMemo(() => {
    const out: Record<string, string> = { ...defaults };
    sp.forEach((v, k) => {
      out[k] = v;
    });
    return out as T & { page?: string };
  }, [sp, defaults]);

  const set = useCallback(
    (patch: Partial<Record<keyof T | 'page', string | number>>) => {
      setSp(
        (prev) => {
          const next = new URLSearchParams(prev);
          for (const [k, v] of Object.entries(patch)) {
            if (v === undefined || v === null || v === '') next.delete(k);
            else next.set(k, String(v));
          }
          if (!('page' in patch)) next.delete('page');
          return next;
        },
        { replace: true },
      );
    },
    [setSp],
  );

  return { params, set, page: Number(params.page || 1) };
}
