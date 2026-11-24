import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { keepPreviousData, useQuery, useQueryClient } from '@tanstack/react-query';
import toast from 'react-hot-toast';
import clsx from 'clsx';
import { ArrowLeftRight, Minus, Pencil, Plus, Trash2 } from 'lucide-react';
import { errorMessage } from '../../api/client';
import { accountsApi, type FinanceTransaction, type TxSource, type TxType } from '../../api/services';
import { useT, type TKey } from '../../i18n';
import { useListParams } from '../../hooks/useListParams';
import { formatDate, formatMoney } from '../../lib/format';
import { DataTable, type Column } from '../../components/DataTable';
import { SearchInput } from '../../components/SearchInput';
import { Badge, Button, ConfirmDialog, Field, Input, Modal, PageHeader, Select, Textarea } from '../../components/ui';

const DEFAULTS = { search: '', type: '', source: '', accountId: '', categoryId: '', from: '', to: '', limit: '50' };
const SOURCES: TxSource[] = ['manual', 'order', 'order_refund', 'purchase'];
const today = () => new Date().toISOString().slice(0, 10);

export default function TransactionsPage() {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const { params, set, page } = useListParams(DEFAULTS);
  const [editing, setEditing] = useState<{ type: TxType; tx?: FinanceTransaction } | null>(null);
  const [deleting, setDeleting] = useState<FinanceTransaction | null>(null);
  const [busy, setBusy] = useState(false);

  const { data, isLoading, isFetching } = useQuery({
    queryKey: ['transactions', params],
    queryFn: () => accountsApi.transactions({ ...params, page, limit: Math.min(100, Number(params.limit) || 50) }),
    placeholderData: keepPreviousData,
  });
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: accountsApi.accounts });
  const categories = useQuery({ queryKey: ['finance-categories'], queryFn: () => accountsApi.categories() });
  const catName = (c?: { name: string; nameBn: string | null } | null) => (c ? (lang === 'bn' && c.nameBn ? c.nameBn : c.name) : null);

  const remove = async () => {
    if (!deleting) return;
    setBusy(true);
    try {
      await accountsApi.removeTransaction(deleting.id);
      toast.success(t('tx.deleted'));
      setDeleting(null);
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['finance-accounts'] });
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const columns: Column<FinanceTransaction>[] = [
    { key: 'date', header: t('tx.date'), render: (x) => <span className="whitespace-nowrap">{formatDate(x.date, lang, false)}</span> },
    {
      key: 'what',
      header: t('tx.category'),
      render: (x) => (
        <div className="min-w-[160px]">
          <p className="font-medium text-gray-900">
            {x.type === 'transfer' ? t('tx.type.transfer') : catName(x.category) ?? t(`tx.src.${x.source}` as TKey)}
          </p>
          {x.note && <p className="max-w-xs truncate text-xs text-gray-500">{x.note}</p>}
        </div>
      ),
    },
    {
      key: 'account',
      header: t('tx.account'),
      render: (x) => <span className="text-gray-700">{x.account?.name}{x.type === 'transfer' && x.toAccount ? ` → ${x.toAccount.name}` : ''}</span>,
    },
    {
      key: 'amount',
      header: t('tx.amount'),
      render: (x) => (
        <span className={clsx('whitespace-nowrap font-semibold', x.type === 'income' ? 'text-green-700' : x.type === 'expense' ? 'text-red-600' : 'text-gray-700')}>
          {x.type === 'income' ? '+' : x.type === 'expense' ? '−' : ''} {formatMoney(x.amount, lang)}
        </span>
      ),
    },
    {
      key: 'source',
      header: t('tx.source'),
      hideOnMobile: true,
      render: (x) => {
        const badge = <Badge color={x.source === 'manual' ? 'gray' : x.source === 'order' ? 'green' : x.source === 'order_refund' ? 'red' : 'blue'}>{t(`tx.src.${x.source}` as TKey)}</Badge>;
        if (x.referenceType === 'order' && x.referenceId) return <Link to={`/orders/${x.referenceId}`}>{badge}</Link>;
        if (x.referenceType === 'purchase' && x.referenceId) return <Link to={`/inventory/purchases?open=${x.referenceId}`}>{badge}</Link>;
        return badge;
      },
    },
    {
      key: 'actions',
      header: '',
      className: 'text-right',
      render: (x) =>
        x.source === 'manual' ? (
          <div className="flex justify-end gap-1">
            <button type="button" onClick={() => setEditing({ type: x.type, tx: x })} className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 hover:text-brand-700" title={t('common.edit')}><Pencil className="h-4 w-4" /></button>
            <button type="button" onClick={() => setDeleting(x)} className="rounded-lg p-2 text-gray-500 hover:bg-red-50 hover:text-red-600" title={t('common.delete')}><Trash2 className="h-4 w-4" /></button>
          </div>
        ) : <span className="text-xs text-gray-400" title={t('tx.autoHint')}>auto</span>,
    },
  ];

  const totals = data?.totals;

  return (
    <div>
      <PageHeader
        title={t('nav.transactions')}
        subtitle={t('tx.subtitle')}
        actions={
          <>
            <Button icon={<Plus className="h-4 w-4" />} onClick={() => setEditing({ type: 'income' })}>{t('tx.addIncome')}</Button>
            <Button variant="danger" icon={<Minus className="h-4 w-4" />} onClick={() => setEditing({ type: 'expense' })}>{t('tx.addExpense')}</Button>
            <Button variant="outline" icon={<ArrowLeftRight className="h-4 w-4" />} onClick={() => setEditing({ type: 'transfer' })}>{t('tx.addTransfer')}</Button>
          </>
        }
      />

      <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
        <SearchInput value={params.search} onChange={(v) => set({ search: v })} placeholder={t('tx.note')} />
        <Select className="sm:w-36" value={params.type} onChange={(e) => set({ type: e.target.value })}>
          <option value="">{t('tx.allTypes')}</option>
          {(['income', 'expense', 'transfer'] as const).map((k) => <option key={k} value={k}>{t(`tx.type.${k}`)}</option>)}
        </Select>
        <Select className="sm:w-40" value={params.source} onChange={(e) => set({ source: e.target.value })}>
          <option value="">{t('tx.allSources')}</option>
          {SOURCES.map((k) => <option key={k} value={k}>{t(`tx.src.${k}` as TKey)}</option>)}
        </Select>
        <Select className="sm:w-40" value={params.accountId} onChange={(e) => set({ accountId: e.target.value })}>
          <option value="">{t('tx.allAccounts')}</option>
          {accounts.data?.rows.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
        </Select>
        <Select className="sm:w-44" value={params.categoryId} onChange={(e) => set({ categoryId: e.target.value })}>
          <option value="">{t('tx.allCategories')}</option>
          {categories.data?.rows.map((c) => <option key={c.id} value={c.id}>{catName(c)}</option>)}
        </Select>
        <div className="flex items-center gap-2">
          <Input type="date" className="sm:w-40" value={params.from} onChange={(e) => set({ from: e.target.value })} aria-label={t('common.from')} />
          <span className="text-gray-400">–</span>
          <Input type="date" className="sm:w-40" value={params.to} onChange={(e) => set({ to: e.target.value })} aria-label={t('common.to')} />
        </div>
      </div>

      {totals && (
        <div className="mb-4 flex flex-wrap gap-4 rounded-xl border border-gray-100 bg-white px-4 py-3 text-sm shadow-card">
          <span>{t('tx.totalIncome')}: <b className="text-green-700">{formatMoney(totals.income, lang)}</b></span>
          <span>{t('tx.totalExpense')}: <b className="text-red-600">{formatMoney(totals.expense, lang)}</b></span>
          <span>{t('tx.net')}: <b>{formatMoney(totals.income - totals.expense, lang)}</b></span>
        </div>
      )}

      <DataTable
        columns={columns}
        rows={data?.rows}
        loading={isLoading || (isFetching && !data)}
        rowKey={(x) => x.id}
        meta={data?.meta}
        onPageChange={(p) => set({ page: p })}
        onPageSizeChange={(n) => set({ limit: n === 50 ? '' : n })}
        pageSizeOptions={[20, 50, 100]}
      />

      {editing && <TxModal type={editing.type} tx={editing.tx} onClose={() => setEditing(null)} />}
      <ConfirmDialog
        open={!!deleting}
        title={t('tx.deleteTitle')}
        message={t('tx.deleteMsg')}
        confirmLabel={t('common.delete')}
        cancelLabel={t('common.cancel')}
        loading={busy}
        onConfirm={remove}
        onCancel={() => setDeleting(null)}
      />
    </div>
  );
}

function TxModal({ type: initialType, tx, onClose }: { type: TxType; tx?: FinanceTransaction; onClose: () => void }) {
  const { t, lang } = useT();
  const qc = useQueryClient();
  const accounts = useQuery({ queryKey: ['finance-accounts'], queryFn: accountsApi.accounts });
  const categories = useQuery({ queryKey: ['finance-categories'], queryFn: () => accountsApi.categories() });
  const [type] = useState<TxType>(initialType);
  const [date, setDate] = useState(tx?.date ?? today());
  const [amount, setAmount] = useState(tx ? String(tx.amount) : '');
  const [accountId, setAccountId] = useState(tx ? String(tx.accountId) : '');
  const [toAccountId, setToAccountId] = useState(tx?.toAccountId ? String(tx.toAccountId) : '');
  const [categoryId, setCategoryId] = useState(tx?.categoryId ? String(tx.categoryId) : '');
  const [note, setNote] = useState(tx?.note ?? '');
  const [saving, setSaving] = useState(false);

  const active = (accounts.data?.rows ?? []).filter((a) => a.isActive || String(a.id) === accountId || String(a.id) === toAccountId);
  const cats = (categories.data?.rows ?? []).filter((c) => c.type === type && (c.isActive || String(c.id) === categoryId));
  useEffect(() => {
    if (!accountId && active[0]) setAccountId(String(active[0].id));
  }, [active, accountId]);

  const valid = Number(amount) > 0 && accountId && (type === 'transfer' ? toAccountId && toAccountId !== accountId : categoryId);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    setSaving(true);
    const body = {
      date,
      type,
      amount: Number(amount),
      accountId: Number(accountId),
      toAccountId: type === 'transfer' ? Number(toAccountId) : null,
      categoryId: type === 'transfer' ? null : Number(categoryId),
      note: note.trim() || null,
    };
    try {
      if (tx) await accountsApi.updateTransaction(tx.id, body);
      else await accountsApi.createTransaction(body);
      toast.success(t('tx.saved'));
      qc.invalidateQueries({ queryKey: ['transactions'] });
      qc.invalidateQueries({ queryKey: ['accounts'] });
      qc.invalidateQueries({ queryKey: ['finance-accounts'] });
      onClose();
    } catch (err) {
      toast.error(errorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const noAccounts = accounts.isSuccess && !accounts.data.rows.some((a) => a.isActive);

  return (
    <Modal
      open
      onClose={onClose}
      title={tx ? t('tx.editTitle') : t(`tx.newTitle.${type}`)}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>{t('common.cancel')}</Button>
          <Button type="submit" form="tx-form" loading={saving} disabled={!valid}>{t('common.save')}</Button>
        </>
      }
    >
      {noAccounts ? (
        <p className="text-sm text-amber-700">{t('tx.needAccounts')} <Link to="/accounts/money-accounts" className="font-medium underline">{t('nav.moneyAccounts')}</Link></p>
      ) : (
        <form id="tx-form" onSubmit={submit} className="grid gap-4 sm:grid-cols-2">
          <Field label={t('tx.date')} required>
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <Field label={t('tx.amount')} required>
            <Input type="number" min={0.01} step="0.01" inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} autoFocus />
          </Field>
          {type !== 'transfer' && (
            <Field label={t('tx.category')} required>
              <Select value={categoryId} onChange={(e) => setCategoryId(e.target.value)} invalid={!categoryId}>
                <option value="">—</option>
                {cats.map((c) => <option key={c.id} value={c.id}>{lang === 'bn' && c.nameBn ? c.nameBn : c.name}</option>)}
              </Select>
            </Field>
          )}
          <Field label={type === 'transfer' ? t('common.from') : t('tx.account')} required>
            <Select value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              {active.map((a) => <option key={a.id} value={a.id}>{a.name} ({formatMoney(a.balance, lang)})</option>)}
            </Select>
          </Field>
          {type === 'transfer' && (
            <Field label={t('tx.toAccount')} required>
              <Select value={toAccountId} onChange={(e) => setToAccountId(e.target.value)} invalid={!toAccountId || toAccountId === accountId}>
                <option value="">—</option>
                {active.filter((a) => String(a.id) !== accountId).map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </Select>
            </Field>
          )}
          <div className="sm:col-span-2">
            <Field label={t('tx.note')}>
              <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} maxLength={500} />
            </Field>
          </div>
        </form>
      )}
    </Modal>
  );
}
