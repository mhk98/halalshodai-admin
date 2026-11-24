import type { FieldValues, Path, UseFormSetError } from 'react-hook-form';
import toast from 'react-hot-toast';
import { errorMessage, fieldErrors } from '../api/client';

/**
 * Show API validation errors next to the matching form fields (paths like
 * "variants.0.salePrice" map 1:1 to react-hook-form names) and toast the summary.
 */
export function handleFormError<T extends FieldValues>(err: unknown, setError: UseFormSetError<T>, known?: string[]) {
  const errs = fieldErrors(err);
  let mapped = 0;
  for (const e of errs) {
    if (!e.path || (known && !known.some((k) => e.path === k || e.path.startsWith(`${k}.`)))) continue;
    setError(e.path as Path<T>, { type: 'server', message: e.message });
    mapped += 1;
  }
  toast.error(mapped && mapped === errs.length ? errs[0].message : errorMessage(err));
}

/** True for '' or a finite number ≥ 0 (form inputs keep numbers as strings). */
export const isNumStr = (v: string | undefined) => v === undefined || v === '' || (Number.isFinite(Number(v)) && Number(v) >= 0);
