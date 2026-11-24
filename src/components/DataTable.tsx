import type { ReactNode } from 'react';
import clsx from 'clsx';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { PaginationMeta } from '../types';
import { EmptyState, Spinner } from './ui';
import { useT } from '../i18n';
import { formatNumber } from '../lib/format';

export interface Column<T> {
  key: string;
  header: ReactNode;
  render?: (row: T) => ReactNode;
  className?: string;
  /** Hide on small screens */
  hideOnMobile?: boolean;
}

interface Props<T> {
  columns: Column<T>[];
  rows: T[] | undefined;
  loading?: boolean;
  rowKey?: (row: T) => string | number;
  onRowClick?: (row: T) => void;
  meta?: PaginationMeta;
  onPageChange?: (page: number) => void;
  empty?: ReactNode;
  /** Checkbox column. Keys come from `rowKey`; the header box selects every row on the page. */
  /** Shows a "per page" picker in the footer. The API caps `limit` at 100. */
  onPageSizeChange?: (size: number) => void;
  pageSizeOptions?: number[];
  selection?: { selected: ReadonlySet<string | number>; onChange: (next: Set<string | number>) => void; label?: (row: T) => string };
}

export function DataTable<T>({ columns, rows, loading, rowKey, onRowClick, meta, onPageChange, empty, selection, onPageSizeChange, pageSizeOptions = [10, 20, 50, 100] }: Props<T>) {
  const { t, lang } = useT();
  const keyOf = (row: T, i: number) => (rowKey ? rowKey(row) : i);
  const pageKeys = (rows ?? []).map(keyOf);
  const allOnPage = pageKeys.length > 0 && pageKeys.every((k) => selection?.selected.has(k));
  const someOnPage = pageKeys.some((k) => selection?.selected.has(k));
  const toggle = (k: string | number) => {
    if (!selection) return;
    const next = new Set(selection.selected);
    if (next.has(k)) next.delete(k);
    else next.add(k);
    selection.onChange(next);
  };
  const toggleAll = () => {
    if (!selection) return;
    const next = new Set(selection.selected);
    pageKeys.forEach((k) => (allOnPage ? next.delete(k) : next.add(k)));
    selection.onChange(next);
  };
  const span = columns.length + (selection ? 1 : 0);
  return (
    <div className="overflow-hidden rounded-xl border border-gray-100 bg-white shadow-card">
      <div className="overflow-x-auto">
        <table className="min-w-full divide-y divide-gray-100 text-sm">
          <thead className="bg-gray-50/80">
            <tr>
              {selection && (
                <th className="w-10 px-4 py-3">
                  <input
                    type="checkbox"
                    aria-label={t('common.selectAll')}
                    checked={allOnPage}
                    ref={(el) => { if (el) el.indeterminate = someOnPage && !allOnPage; }}
                    onChange={toggleAll}
                    className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                  />
                </th>
              )}
              {columns.map((c) => (
                <th
                  key={c.key}
                  className={clsx('whitespace-nowrap px-4 py-3 text-left text-xs font-semibold uppercase tracking-wide text-gray-500', c.hideOnMobile && 'hidden md:table-cell', c.className)}
                >
                  {c.header}
                </th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-100">
            {loading && (
              <tr>
                <td colSpan={span} className="py-12 text-center">
                  <Spinner className="mx-auto" />
                </td>
              </tr>
            )}
            {!loading && rows?.length === 0 && (
              <tr>
                <td colSpan={span}>{empty ?? <EmptyState title={t('common.noData')} />}</td>
              </tr>
            )}
            {!loading &&
              rows?.map((row, i) => (
                <tr
                  key={keyOf(row, i)}
                  onClick={onRowClick ? () => onRowClick(row) : undefined}
                  className={clsx('transition', onRowClick && 'cursor-pointer hover:bg-brand-50/50', selection?.selected.has(keyOf(row, i)) && 'bg-brand-50/60')}
                >
                  {selection && (
                    <td className="w-10 px-4 py-3" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        aria-label={selection.label ? selection.label(row) : t('common.select')}
                        checked={selection.selected.has(keyOf(row, i))}
                        onChange={() => toggle(keyOf(row, i))}
                        className="h-4 w-4 rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                      />
                    </td>
                  )}
                  {columns.map((c) => (
                    <td key={c.key} className={clsx('px-4 py-3 align-middle text-gray-700', c.hideOnMobile && 'hidden md:table-cell', c.className)}>
                      {c.render ? c.render(row) : String((row as Record<string, unknown>)[c.key] ?? '—')}
                    </td>
                  ))}
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {meta && onPageChange && (meta.totalPages > 1 || (onPageSizeChange && meta.total > 0)) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-gray-100 px-4 py-3 text-sm text-gray-600">
          <span>
            {t('common.pageOf', { page: formatNumber(meta.page, lang), total: formatNumber(meta.totalPages, lang) })} ·{' '}
            {t('common.totalItems', { n: formatNumber(meta.total, lang) })}
          </span>
          <div className="flex items-center gap-3">
            {onPageSizeChange && (
              <label className="flex items-center gap-2">
                <span className="text-gray-500">{t('common.perPage')}</span>
                <select
                  value={meta.limit}
                  onChange={(e) => onPageSizeChange(Number(e.target.value))}
                  className="rounded-lg border border-gray-200 bg-white py-1 pl-2 pr-7 text-sm text-gray-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                >
                  {[...new Set([...pageSizeOptions, meta.limit])].sort((a, b) => a - b).map((n) => (
                    <option key={n} value={n}>{formatNumber(n, lang)}</option>
                  ))}
                </select>
              </label>
            )}
            <div className="flex gap-1">
              <button
                type="button"
                disabled={!meta.hasPrev}
                onClick={() => onPageChange(meta.page - 1)}
                className="rounded-lg border border-gray-200 p-1.5 hover:bg-gray-50 disabled:opacity-40"
                aria-label={t('common.previous')}
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button
                type="button"
                disabled={!meta.hasNext}
                onClick={() => onPageChange(meta.page + 1)}
                className="rounded-lg border border-gray-200 p-1.5 hover:bg-gray-50 disabled:opacity-40"
                aria-label={t('common.next')}
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
