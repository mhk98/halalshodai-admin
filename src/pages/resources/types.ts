import type { ReactNode } from 'react';
import type { TKey } from '../../i18n';
import type { Lang } from '../../store/ui';

export type FieldType = 'text' | 'textarea' | 'number' | 'money' | 'switch' | 'select' | 'datetime' | 'image' | 'richtext' | 'tags' | 'slug';

export interface FieldDef {
  name: string;
  label: TKey;
  type: FieldType;
  required?: boolean;
  options?: { value: string; label: TKey }[];
  hint?: TKey;
  /** Span both columns in the form grid */
  full?: boolean;
  folder?: string;
  placeholder?: string;
}

export type Row = Record<string, unknown> & { id: number };

export interface ColumnDef {
  key: string;
  header: TKey;
  render?: (row: Row, ctx: { t: (k: TKey, v?: Record<string, string | number>) => string; lang: Lang }) => ReactNode;
  hideOnMobile?: boolean;
}

export interface FilterDef {
  name: string;
  label: TKey;
  options: { value: string; label: TKey }[];
}

export interface ResourceConfig {
  /** Route path in the admin, e.g. "brands" */
  route: string;
  /** API path under /admin, e.g. "brands" */
  api: string;
  permission: string;
  title: TKey;
  singular: TKey;
  columns: ColumnDef[];
  fields: FieldDef[];
  filters?: FilterDef[];
  searchable?: boolean;
  /** Default values for a new record */
  defaults?: Record<string, unknown>;
  modalSize?: 'md' | 'lg' | 'xl';
}
