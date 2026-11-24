import { ActiveBadge } from '../../components/StatusBadge';
import { Badge } from '../../components/ui';
import { formatDate, formatMoney, formatNumber } from '../../lib/format';
import { PERMISSIONS as P } from '../../lib/constants';
import type { TKey } from '../../i18n';
import type { ColumnDef, ResourceConfig, Row } from './types';

const thumb = (src: unknown, wide = false) =>
  src ? <img src={String(src)} alt="" className={wide ? 'h-10 w-20 rounded object-cover' : 'h-10 w-10 rounded object-contain'} loading="lazy" /> : <span className={wide ? 'block h-10 w-20 rounded bg-gray-100' : 'block h-10 w-10 rounded bg-gray-100'} />;

const statusCol: ColumnDef = { key: 'isActive', header: 'common.status', render: (r) => <ActiveBadge active={Boolean(r.isActive)} /> };
const activeFilter = { name: 'isActive', label: 'common.status' as TKey, options: [{ value: 'true', label: 'common.active' as TKey }, { value: 'false', label: 'common.inactive' as TKey }] };
const publishOptions = [{ value: 'draft', label: 'content.draft' as TKey }, { value: 'published', label: 'content.published' as TKey }];
const publishBadge = (r: Row) => <Badge color={r.status === 'published' ? 'green' : 'gray'}>{r.status === 'published' ? '✓ ' : ''}{String(r.status)}</Badge>;

const bannerPositions = (['hero', 'hero_side', 'offer', 'wide', 'category', 'popup'] as const).map((value) => ({ value, label: `banner.${value}` as TKey }));

export const resources: ResourceConfig[] = [
  {
    route: 'brands',
    api: 'brands',
    permission: P.BRANDS,
    title: 'nav.brands',
    singular: 'resource.brand',
    searchable: true,
    filters: [activeFilter],
    defaults: { isActive: true, sortOrder: 0 },
    columns: [
      { key: 'logo', header: 'common.image', render: (r) => thumb(r.logo) },
      { key: 'name', header: 'common.name', render: (r) => <div><p className="font-medium text-gray-900">{String(r.name)}</p><p className="text-xs text-gray-500">/{String(r.slug)}</p></div> },
      { key: 'sortOrder', header: 'common.sortOrder', hideOnMobile: true },
      statusCol,
    ],
    fields: [
      { name: 'name', label: 'common.name', type: 'text', required: true },
      { name: 'slug', label: 'common.slug', type: 'slug', hint: 'common.slugHint' },
      { name: 'logo', label: 'common.image', type: 'image', folder: 'brands', full: true },
      { name: 'description', label: 'common.description', type: 'textarea', full: true },
      { name: 'sortOrder', label: 'common.sortOrder', type: 'number' },
      { name: 'isActive', label: 'common.active', type: 'switch' },
    ],
  },
  {
    route: 'banners',
    api: 'banners',
    permission: P.BANNERS,
    title: 'nav.banners',
    singular: 'resource.banner',
    searchable: true,
    modalSize: 'lg',
    filters: [
      {
        name: 'position',
        label: 'banner.position',
        options: bannerPositions,
      },
      activeFilter,
    ],
    defaults: { position: 'hero', isActive: true, sortOrder: 0 },
    columns: [
      { key: 'image', header: 'common.image', render: (r) => thumb(r.image, true) },
      { key: 'title', header: 'banner.title', render: (r) => <div className="min-w-[160px]"><p className="font-medium text-gray-900">{String(r.title)}</p><p className="truncate text-xs text-gray-500">{String(r.subtitle ?? '')}</p></div> },
      { key: 'position', header: 'banner.position', render: (r, { t }) => <Badge color="blue">{t(`banner.${String(r.position)}` as TKey)}</Badge> },
      { key: 'schedule', header: 'banner.schedule', hideOnMobile: true, render: (r, { lang }) => (r.startsAt || r.endsAt ? <span className="text-xs">{formatDate(r.startsAt as string, lang, false)} → {formatDate(r.endsAt as string, lang, false)}</span> : '—') },
      { key: 'sortOrder', header: 'common.sortOrder', hideOnMobile: true },
      statusCol,
    ],
    fields: [
      { name: 'title', label: 'banner.title', type: 'text', required: true },
      { name: 'subtitle', label: 'banner.subtitle', type: 'text' },
      { name: 'image', label: 'banner.desktopImage', type: 'image', folder: 'banners', required: true, full: true, hint: 'banner.desktopHint' },
      { name: 'mobileImage', label: 'banner.mobileImage', type: 'image', folder: 'banners', full: true, hint: 'banner.mobileHint' },
      { name: 'link', label: 'banner.link', type: 'text', placeholder: '/category/honey' },
      { name: 'buttonText', label: 'banner.buttonText', type: 'text' },
      {
        name: 'position', label: 'banner.position', type: 'select', required: true,
        options: bannerPositions,
      },
      { name: 'sortOrder', label: 'common.sortOrder', type: 'number' },
      { name: 'startsAt', label: 'common.startsAt', type: 'datetime' },
      { name: 'endsAt', label: 'common.endsAt', type: 'datetime' },
      { name: 'isActive', label: 'common.active', type: 'switch' },
    ],
  },
  {
    route: 'coupons',
    api: 'coupons',
    permission: P.COUPONS,
    title: 'nav.coupons',
    singular: 'resource.coupon',
    searchable: true,
    modalSize: 'lg',
    filters: [activeFilter],
    defaults: { type: 'percentage', isActive: true, minOrderAmount: 0 },
    columns: [
      { key: 'code', header: 'coupon.code', render: (r) => <div><p className="font-mono font-semibold text-gray-900">{String(r.code)}</p><p className="max-w-[220px] truncate text-xs text-gray-500">{String(r.description ?? '')}</p></div> },
      { key: 'value', header: 'coupon.discount', render: (r, { lang }) => (r.type === 'percentage' ? `${formatNumber(r.value as number, lang)}%` : formatMoney(r.value as number, lang)) },
      { key: 'minOrderAmount', header: 'coupon.minOrder', hideOnMobile: true, render: (r, { lang }) => formatMoney(r.minOrderAmount as number, lang) },
      { key: 'usage', header: 'coupon.usage', render: (r, { lang }) => `${formatNumber(r.usedCount as number, lang)} / ${r.usageLimit ? formatNumber(r.usageLimit as number, lang) : '∞'}` },
      {
        key: 'expiresAt',
        header: 'coupon.expires',
        hideOnMobile: true,
        render: (r, { t, lang }) => {
          if (!r.expiresAt) return '—';
          const expired = new Date(String(r.expiresAt)) < new Date();
          return <span className={expired ? 'text-red-600' : ''}>{formatDate(r.expiresAt as string, lang, false)}{expired ? ` (${t('coupon.expired')})` : ''}</span>;
        },
      },
      statusCol,
    ],
    fields: [
      { name: 'code', label: 'coupon.code', type: 'text', required: true, placeholder: 'EID20' },
      {
        name: 'type', label: 'coupon.type', type: 'select', required: true,
        options: [{ value: 'percentage', label: 'coupon.percentage' }, { value: 'fixed', label: 'coupon.fixed' }],
      },
      { name: 'value', label: 'coupon.value', type: 'money', required: true },
      { name: 'maxDiscount', label: 'coupon.maxDiscount', type: 'money', hint: 'coupon.maxDiscountHint' },
      { name: 'minOrderAmount', label: 'coupon.minOrder', type: 'money' },
      { name: 'usageLimit', label: 'coupon.usageLimit', type: 'number', hint: 'coupon.unlimitedHint' },
      { name: 'usageLimitPerUser', label: 'coupon.perCustomer', type: 'number', hint: 'coupon.unlimitedHint' },
      { name: 'description', label: 'common.description', type: 'text' },
      { name: 'startsAt', label: 'common.startsAt', type: 'datetime' },
      { name: 'expiresAt', label: 'common.endsAt', type: 'datetime' },
      { name: 'isActive', label: 'common.active', type: 'switch' },
    ],
  },
  {
    route: 'delivery-zones',
    api: 'delivery-zones',
    permission: P.ZONES,
    title: 'nav.deliveryZones',
    singular: 'resource.zone',
    searchable: true,
    filters: [activeFilter],
    defaults: { isActive: true, sortOrder: 0 },
    columns: [
      { key: 'name', header: 'common.name', render: (r) => <div><p className="font-medium text-gray-900">{String(r.name)}</p><p className="text-xs text-gray-500">{String(r.nameBn ?? '')}</p></div> },
      { key: 'charge', header: 'zone.charge', render: (r, { lang }) => formatMoney(r.charge as number, lang) },
      { key: 'freeDeliveryThreshold', header: 'zone.freeAbove', render: (r, { lang }) => (r.freeDeliveryThreshold ? formatMoney(r.freeDeliveryThreshold as number, lang) : '—') },
      { key: 'estimatedDays', header: 'zone.estimate', hideOnMobile: true, render: (r) => String(r.estimatedDays ?? '—') },
      statusCol,
    ],
    fields: [
      { name: 'name', label: 'products.nameEn', type: 'text', required: true },
      { name: 'nameBn', label: 'products.nameBn', type: 'text' },
      { name: 'charge', label: 'zone.charge', type: 'money', required: true },
      { name: 'freeDeliveryThreshold', label: 'zone.freeAbove', type: 'money', hint: 'zone.freeAboveHint' },
      { name: 'estimatedDays', label: 'zone.estimate', type: 'text', placeholder: '1-2 days' },
      { name: 'slug', label: 'common.slug', type: 'slug', hint: 'common.slugHint' },
      { name: 'sortOrder', label: 'common.sortOrder', type: 'number' },
      { name: 'isActive', label: 'common.active', type: 'switch' },
    ],
  },
  {
    route: 'blog',
    api: 'blog-posts',
    permission: P.BLOG,
    title: 'nav.blog',
    singular: 'resource.post',
    searchable: true,
    modalSize: 'xl',
    filters: [{ name: 'status', label: 'common.status', options: publishOptions }],
    defaults: { status: 'draft', tags: [] },
    columns: [
      { key: 'coverImage', header: 'common.image', render: (r) => thumb(r.coverImage, true) },
      { key: 'title', header: 'content.title', render: (r) => <div className="min-w-[200px]"><p className="font-medium text-gray-900">{String(r.title)}</p><p className="text-xs text-gray-500">/{String(r.slug)}</p></div> },
      { key: 'status', header: 'common.status', render: publishBadge },
      { key: 'publishedAt', header: 'content.publishedAt', hideOnMobile: true, render: (r, { lang }) => formatDate(r.publishedAt as string, lang, false) },
      { key: 'author', header: 'content.author', hideOnMobile: true, render: (r) => String((r.author as { name?: string } | null)?.name ?? '—') },
    ],
    fields: [
      { name: 'title', label: 'content.title', type: 'text', required: true, full: true },
      { name: 'slug', label: 'common.slug', type: 'slug', hint: 'common.slugHint' },
      { name: 'status', label: 'common.status', type: 'select', options: publishOptions },
      { name: 'excerpt', label: 'content.excerpt', type: 'textarea', full: true },
      { name: 'coverImage', label: 'content.cover', type: 'image', folder: 'blog', full: true },
      { name: 'content', label: 'content.body', type: 'richtext', full: true },
      { name: 'tags', label: 'content.tags', type: 'tags', hint: 'content.tagsHint' },
      { name: 'publishedAt', label: 'content.publishedAt', type: 'datetime' },
      { name: 'metaTitle', label: 'seo.metaTitle', type: 'text' },
      { name: 'metaDescription', label: 'seo.metaDescription', type: 'text' },
    ],
  },
  {
    route: 'pages',
    api: 'pages',
    permission: P.PAGES,
    title: 'nav.pages',
    singular: 'resource.page',
    searchable: true,
    modalSize: 'xl',
    filters: [{ name: 'status', label: 'common.status', options: publishOptions }],
    defaults: { status: 'published' },
    columns: [
      { key: 'title', header: 'content.title', render: (r) => <p className="font-medium text-gray-900">{String(r.title)}</p> },
      { key: 'slug', header: 'common.slug', render: (r) => <span className="font-mono text-xs">/{String(r.slug)}</span> },
      { key: 'status', header: 'common.status', render: publishBadge },
      { key: 'updatedAt', header: 'common.updated', hideOnMobile: true, render: (r, { lang }) => formatDate(r.updatedAt as string, lang) },
    ],
    fields: [
      { name: 'title', label: 'content.title', type: 'text', required: true },
      { name: 'slug', label: 'common.slug', type: 'slug', hint: 'content.pageSlugHint' },
      { name: 'content', label: 'content.body', type: 'richtext', full: true },
      { name: 'status', label: 'common.status', type: 'select', options: publishOptions },
      { name: 'metaTitle', label: 'seo.metaTitle', type: 'text' },
      { name: 'metaDescription', label: 'seo.metaDescription', type: 'text', full: true },
    ],
  },
  // ── Inventory ──
  {
    route: 'inventory/suppliers',
    api: 'suppliers',
    permission: P.INVENTORY,
    title: 'nav.suppliers',
    singular: 'resource.supplier',
    searchable: true,
    filters: [activeFilter],
    defaults: { isActive: true },
    columns: [
      { key: 'name', header: 'common.name', render: (r) => <div><p className="font-medium text-gray-900">{String(r.name)}</p>{r.address ? <p className="text-xs text-gray-500">{String(r.address)}</p> : null}</div> },
      { key: 'phone', header: 'sup.phone', render: (r) => (r.phone ? String(r.phone) : '—') },
      { key: 'due', header: 'sup.due', render: (r, { lang }) => (Number(r.due) > 0 ? <Badge color="red">{formatMoney(Number(r.due), lang)}</Badge> : <span className="text-gray-400">—</span>) },
      statusCol,
    ],
    fields: [
      { name: 'name', label: 'common.name', type: 'text', required: true },
      { name: 'phone', label: 'sup.phone', type: 'text' },
      { name: 'email', label: 'sup.email', type: 'text' },
      { name: 'address', label: 'sup.address', type: 'text' },
      { name: 'note', label: 'sup.note', type: 'textarea', full: true },
      { name: 'isActive', label: 'common.active', type: 'switch' },
    ],
  },
  // ── Accounts ──
  {
    route: 'accounts/money-accounts',
    api: 'finance-accounts',
    permission: P.ACCOUNTS,
    title: 'nav.moneyAccounts',
    singular: 'resource.moneyAccount',
    defaults: { type: 'cash', openingBalance: 0, isActive: true, sortOrder: 0 },
    columns: [
      { key: 'name', header: 'common.name', render: (r, { t }) => <div><p className="font-medium text-gray-900">{String(r.name)}</p><p className="text-xs text-gray-500">{t(`fa.type.${String(r.type)}` as TKey)}{r.accountNumber ? ` · ${String(r.accountNumber)}` : ''}</p></div> },
      { key: 'openingBalance', header: 'fa.opening', hideOnMobile: true, render: (r, { lang }) => formatMoney(Number(r.openingBalance), lang) },
      { key: 'balance', header: 'fa.balance', render: (r, { lang }) => <span className={Number(r.balance) < 0 ? 'font-semibold text-red-600' : 'font-semibold text-gray-900'}>{formatMoney(Number(r.balance), lang)}</span> },
      statusCol,
    ],
    fields: [
      { name: 'name', label: 'common.name', type: 'text', required: true },
      { name: 'type', label: 'fa.type', type: 'select', required: true, options: (['cash', 'bank', 'mobile'] as const).map((value) => ({ value, label: `fa.type.${value}` as TKey })) },
      { name: 'accountNumber', label: 'fa.number', type: 'text' },
      { name: 'openingBalance', label: 'fa.opening', type: 'money' },
      { name: 'note', label: 'fa.note', type: 'text' },
      { name: 'sortOrder', label: 'common.sortOrder', type: 'number' },
      { name: 'isActive', label: 'common.active', type: 'switch' },
    ],
  },
  {
    route: 'accounts/categories',
    api: 'finance-categories',
    permission: P.ACCOUNTS,
    title: 'nav.financeCategories',
    singular: 'resource.financeCategory',
    searchable: true,
    filters: [
      { name: 'type', label: 'fc.type', options: [{ value: 'expense', label: 'fc.type.expense' }, { value: 'income', label: 'fc.type.income' }] },
      activeFilter,
    ],
    defaults: { type: 'expense', isActive: true },
    columns: [
      { key: 'name', header: 'common.name', render: (r) => <div><p className="font-medium text-gray-900">{String(r.name)}</p>{r.nameBn ? <p className="text-xs text-gray-500">{String(r.nameBn)}</p> : null}</div> },
      { key: 'type', header: 'fc.type', render: (r, { t }) => <Badge color={r.type === 'income' ? 'green' : 'red'}>{t(`fc.type.${String(r.type)}` as TKey)}</Badge> },
      statusCol,
    ],
    fields: [
      { name: 'name', label: 'common.name', type: 'text', required: true },
      { name: 'nameBn', label: 'fc.nameBn', type: 'text' },
      { name: 'type', label: 'fc.type', type: 'select', required: true, options: [{ value: 'expense', label: 'fc.type.expense' }, { value: 'income', label: 'fc.type.income' }] },
      { name: 'isActive', label: 'common.active', type: 'switch' },
    ],
  },
];
