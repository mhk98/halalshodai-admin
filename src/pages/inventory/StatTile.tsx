import clsx from 'clsx';
import type { LucideIcon } from 'lucide-react';

/** Small summary tile for the inventory / accounts pages. */
export function StatTile({ icon: Icon, label, value, sub, tone, onClick }: {
  icon: LucideIcon;
  label: string;
  value: string;
  sub?: string;
  tone?: 'good' | 'warn' | 'bad';
  onClick?: () => void;
}) {
  const Tag = onClick ? 'button' : 'div';
  return (
    <Tag
      type={onClick ? 'button' : undefined}
      onClick={onClick}
      className={clsx(
        'flex items-start gap-3 rounded-xl border border-gray-100 bg-white p-4 text-left shadow-card',
        onClick && 'transition hover:border-brand-200 hover:bg-brand-50/40',
      )}
    >
      <span
        className={clsx(
          'flex h-10 w-10 shrink-0 items-center justify-center rounded-lg',
          tone === 'bad' ? 'bg-red-50 text-red-600' : tone === 'warn' ? 'bg-amber-50 text-amber-600' : tone === 'good' ? 'bg-green-50 text-green-700' : 'bg-brand-50 text-brand-700',
        )}
      >
        <Icon className="h-5 w-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-xs text-gray-500">{label}</span>
        <span className={clsx('block truncate text-lg font-semibold', tone === 'bad' ? 'text-red-600' : 'text-gray-900')}>{value}</span>
        {sub && <span className="block text-xs text-gray-500">{sub}</span>}
      </span>
    </Tag>
  );
}
