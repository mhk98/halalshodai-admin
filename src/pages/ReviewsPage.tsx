import { useState } from 'react';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { Check, MessageSquareReply, Star, Trash2, X, BadgeCheck } from 'lucide-react';
import { reviewApi } from '../api/services';
import { errorMessage } from '../api/client';
import { useT, type TKey } from '../i18n';
import { useListParams } from '../hooks/useListParams';
import { formatDate, formatNumber } from '../lib/format';
import { SearchInput } from '../components/SearchInput';
import { ReviewStatusBadge } from '../components/StatusBadge';
import { Button, ConfirmDialog, EmptyState, Modal, PageHeader, PageLoader, Select, Textarea } from '../components/ui';
import type { Review } from '../types';

const DEFAULTS = { status: 'pending', rating: '', search: '' };

function Stars({ n }: { n: number }) {
  return (
    <span className="inline-flex">
      {[1, 2, 3, 4, 5].map((i) => <Star key={i} className={clsx('h-4 w-4', i <= n ? 'fill-honey-400 text-honey-400' : 'text-gray-300')} />)}
    </span>
  );
}

export default function ReviewsPage() {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const { params, set, page } = useListParams(DEFAULTS);
  const [replying, setReplying] = useState<Review | null>(null);
  const [reply, setReply] = useState('');
  const [deleting, setDeleting] = useState<Review | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['reviews', params],
    queryFn: () => reviewApi.list({ ...params, status: params.status === 'all' ? undefined : params.status, page, limit: 15 }),
    placeholderData: keepPreviousData,
  });

  const done = () => {
    qc.invalidateQueries({ queryKey: ['reviews'] });
    qc.invalidateQueries({ queryKey: ['dashboard'] });
  };
  const moderate = useMutation({
    mutationFn: ({ id, body }: { id: number; body: { status?: string; adminReply?: string | null } }) => reviewApi.moderate(id, body),
    onSuccess: () => { toast.success(t('common.saved')); setReplying(null); done(); },
    onError: (e) => toast.error(errorMessage(e)),
  });
  const remove = useMutation({
    mutationFn: (id: number) => reviewApi.remove(id),
    onSuccess: () => { toast.success(t('common.deleted')); setDeleting(null); done(); },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <div>
      <PageHeader title={t('nav.reviews')} subtitle={data ? t('common.totalItems', { n: formatNumber(data.meta.total, lang) }) : undefined} />
      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
        <div className="flex overflow-hidden rounded-lg border border-gray-200 bg-white text-sm">
          {(['pending', 'approved', 'rejected', 'all'] as const).map((s) => (
            <button key={s} type="button" onClick={() => set({ status: s })} className={clsx('px-3 py-2', params.status === s ? 'bg-brand-600 text-white' : 'text-gray-600 hover:bg-gray-50')}>
              {s === 'all' ? t('common.all') : t(`review.${s}` as TKey)}
            </button>
          ))}
        </div>
        <Select className="sm:w-36" value={params.rating} onChange={(e) => set({ rating: e.target.value })}>
          <option value="">{t('reviews.anyRating')}</option>
          {[5, 4, 3, 2, 1].map((r) => <option key={r} value={r}>{'★'.repeat(r)}</option>)}
        </Select>
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('reviews.searchPlaceholder')} />
      </div>

      {isLoading ? <PageLoader /> : !data?.rows.length ? (
        <div className="rounded-xl border border-gray-100 bg-white shadow-card"><EmptyState title={t('reviews.empty')} /></div>
      ) : (
        <div className="space-y-3">
          {data.rows.map((r) => (
            <article key={r.id} className="rounded-xl border border-gray-100 bg-white p-4 shadow-card">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Stars n={r.rating} />
                    <ReviewStatusBadge status={r.status} />
                    {r.isVerifiedPurchase && <span className="inline-flex items-center gap-1 text-xs text-brand-700"><BadgeCheck className="h-3.5 w-3.5" />{t('reviews.verified')}</span>}
                  </div>
                  <p className="mt-1 text-sm text-gray-500">
                    <strong className="text-gray-700">{r.name}</strong> · {r.product?.name} · {formatDate(r.createdAt, lang)}
                  </p>
                  {r.title && <p className="mt-2 font-medium text-gray-800">{r.title}</p>}
                  <p className="mt-1 whitespace-pre-line text-sm text-gray-700">{r.comment}</p>
                  {r.adminReply && (
                    <div className="mt-3 rounded-lg bg-brand-50 p-3 text-sm text-brand-900">
                      <span className="font-medium">{t('reviews.yourReply')}:</span> {r.adminReply}
                    </div>
                  )}
                </div>
                <div className="flex shrink-0 flex-wrap gap-1.5">
                  {r.status !== 'approved' && (
                    <Button size="sm" icon={<Check className="h-4 w-4" />} onClick={() => moderate.mutate({ id: r.id, body: { status: 'approved' } })}>{t('reviews.approve')}</Button>
                  )}
                  {r.status !== 'rejected' && (
                    <Button size="sm" variant="outline" icon={<X className="h-4 w-4" />} onClick={() => moderate.mutate({ id: r.id, body: { status: 'rejected' } })}>{t('reviews.reject')}</Button>
                  )}
                  <Button size="sm" variant="ghost" icon={<MessageSquareReply className="h-4 w-4" />} onClick={() => { setReplying(r); setReply(r.adminReply ?? ''); }}>{t('reviews.reply')}</Button>
                  <Button size="sm" variant="ghost" icon={<Trash2 className="h-4 w-4" />} onClick={() => setDeleting(r)} aria-label={t('common.delete')} />
                </div>
              </div>
            </article>
          ))}
          {data.meta.totalPages > 1 && (
            <div className="flex justify-center gap-2 pt-2">
              <Button size="sm" variant="outline" disabled={!data.meta.hasPrev} onClick={() => set({ page: page - 1 })}>{t('common.previous')}</Button>
              <span className="self-center text-sm text-gray-500">{t('common.pageOf', { page, total: data.meta.totalPages })}</span>
              <Button size="sm" variant="outline" disabled={!data.meta.hasNext} onClick={() => set({ page: page + 1 })}>{t('common.next')}</Button>
            </div>
          )}
        </div>
      )}

      <Modal
        open={!!replying}
        onClose={() => setReplying(null)}
        title={t('reviews.replyTitle')}
        footer={
          <>
            <Button variant="outline" onClick={() => setReplying(null)}>{t('common.cancel')}</Button>
            <Button loading={moderate.isPending} onClick={() => replying && moderate.mutate({ id: replying.id, body: { adminReply: reply.trim() || null } })}>{t('common.save')}</Button>
          </>
        }
      >
        <p className="mb-3 text-sm text-gray-600">“{replying?.comment}”</p>
        <Textarea rows={4} value={reply} onChange={(e) => setReply(e.target.value)} placeholder={t('reviews.replyPlaceholder')} />
      </Modal>

      <ConfirmDialog
        open={!!deleting}
        title={t('reviews.deleteTitle')}
        message={t('reviews.deleteMessage')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={remove.isPending}
        onConfirm={() => deleting && remove.mutate(deleting.id)}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}
