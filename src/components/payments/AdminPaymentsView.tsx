'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  FileDown,
  IndianRupee,
  Plus,
  Search,
  Wallet,
} from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { PaginationControls, PaginationMeta } from '@/components/ui/PaginationControls';
import { BillingProfileDTO, DEFAULT_BILLING_PROFILE } from '@/lib/billing/billing-types';
import { downloadInvoicePdf } from '@/lib/pdf/billing-pdf-client';
import {
  PaymentRecordDTO,
  PaymentScopeFilter,
  PaymentSortOption,
  PaymentSummaryKPI,
} from '@/lib/payments/payment-helpers';
import {
  cn,
  formatDate,
  formatInr,
  handleRowKeyDown,
  triggerCsvDownload,
} from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { NumericBadge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { SortableTableHeader, TableSortDirection } from '@/components/ui/SortableTableHeader';
import { useToast } from '@/components/ui/Toast';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import { PaymentStatusBadge } from './PaymentStatusBadge';
import {
  AddInstallmentModal,
  CreatePaymentModal,
  EditPaymentModal,
  openWhatsAppReminder,
  PaymentClientOption,
  PaymentDetailDrawer,
  PaymentTaskOption,
} from './PaymentModals';

export function AdminPaymentsView({
  initialPayments,
  initialKpis,
  initialPagination,
  clients,
  tasks,
  billingProfile = DEFAULT_BILLING_PROFILE,
  isAdmin = true,
}: {
  initialPayments: PaymentRecordDTO[];
  initialKpis: PaymentSummaryKPI;
  initialPagination?: PaginationMeta;
  clients: PaymentClientOption[];
  tasks: PaymentTaskOption[];
  billingProfile?: BillingProfileDTO;
  isAdmin?: boolean;
}) {
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const [payments, setPayments] = useState<PaymentRecordDTO[]>(initialPayments);
  const [kpis, setKpis] = useState<PaymentSummaryKPI>(initialKpis);
  const [pagination, setPagination] = useState<PaginationMeta>(
    initialPagination ?? {
      page: 1,
      limit: 25,
      totalItems: initialKpis.totalCount,
      totalPages: Math.max(1, Math.ceil(initialKpis.totalCount / 25)),
    }
  );
  useEffect(() => {
    setPayments(initialPayments);
  }, [initialPayments]);
  useEffect(() => {
    setKpis(initialKpis);
  }, [initialKpis]);
  useEffect(() => {
    if (initialPagination) setPagination(initialPagination);
  }, [initialPagination]);

  const [scope, setScope] = useState<PaymentScopeFilter>('all');
  const [clientFilter, setClientFilter] = useState('all');
  const [linkedFilter, setLinkedFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sortBy, setSortBy] = useState<PaymentSortOption>('created_desc');
  const [colSort, setColSort] = useState<{
    key: 'code' | 'client' | 'task' | 'billed' | 'paid' | 'balance' | 'status' | 'dueDate';
    dir: TableSortDirection;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [loadingList, setLoadingList] = useState(false);

  const [createOpen, setCreateOpen] = useState(false);
  const [installmentTarget, setInstallmentTarget] = useState<PaymentRecordDTO | null>(null);
  const [editTarget, setEditTarget] = useState<PaymentRecordDTO | null>(null);
  const [drawerPaymentId, setDrawerPaymentId] = useState<string | null>(null);
  const [exporting, setExporting] = useState(false);

  const didMountRef = useRef(false);

  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery((prev) => {
        if (prev !== searchQuery) setPage(1);
        return searchQuery;
      });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  const fetchPaymentsPage = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingList(true);
      try {
        const sp = new URLSearchParams({
          scope,
          client: clientFilter,
          linked: linkedFilter,
          q: debouncedQuery,
          sort: sortBy,
          page: String(page),
          limit: '25',
        });
        const res = await fetch(`/api/payments?${sp.toString()}`, { signal });
        if (!res.ok) throw new Error('Failed to load invoices.');
        const data = await res.json();
        setPayments(data.payments || []);
        if (data.kpis) setKpis(data.kpis);
        if (data.pagination) setPagination(data.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        showToast(err instanceof Error ? err.message : 'Unable to refresh invoices.', 'error');
      } finally {
        setLoadingList(false);
      }
    },
    [scope, clientFilter, linkedFilter, debouncedQuery, sortBy, page, showToast]
  );

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const controller = new AbortController();
    fetchPaymentsPage(controller.signal);
    return () => controller.abort();
  }, [fetchPaymentsPage]);

  const displayedPayments = useMemo(() => {
    if (!colSort) return payments;
    const sign = colSort.dir === 'asc' ? 1 : -1;
    return [...payments].sort((a, b) => {
      switch (colSort.key) {
        case 'code':
          return `${a.code} ${a.title}`.localeCompare(`${b.code} ${b.title}`) * sign;
        case 'client':
          return a.clientName.localeCompare(b.clientName) * sign;
        case 'task':
          return (a.taskCode || 'General').localeCompare(b.taskCode || 'General') * sign;
        case 'billed':
          return (a.billedAmount - b.billedAmount) * sign;
        case 'paid':
          return (a.paidAmount - b.paidAmount) * sign;
        case 'balance':
          return (a.balanceAmount - b.balanceAmount) * sign;
        case 'status':
          return a.status.localeCompare(b.status) * sign;
        case 'dueDate': {
          const ta = a.dueDate ? new Date(a.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
          const tb = b.dueDate ? new Date(b.dueDate).getTime() : Number.MAX_SAFE_INTEGER;
          return (ta - tb) * sign;
        }
      }
    });
  }, [payments, colSort]);

  function handleColSort(
    key: 'code' | 'client' | 'task' | 'billed' | 'paid' | 'balance' | 'status' | 'dueDate'
  ) {
    setColSort((prev) => {
      if (prev?.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const defaultDir: TableSortDirection =
        key === 'billed' || key === 'paid' || key === 'balance' ? 'desc' : 'asc';
      return { key, dir: defaultDir };
    });
  }

  const drawerPayment = useMemo(
    () => payments.find((p) => p.id === drawerPaymentId) || null,
    [payments, drawerPaymentId]
  );

  const upsertPayment = (updated: PaymentRecordDTO) => {
    setPayments((prev) => {
      const exists = prev.some((p) => p.id === updated.id);
      if (exists) {
        return prev.map((p) => (p.id === updated.id ? updated : p));
      }
      return [updated, ...prev];
    });
    fetchPaymentsPage();
  };

  const handleDeleted = (paymentId: string) => {
    setPayments((prev) => prev.filter((p) => p.id !== paymentId));
    if (drawerPaymentId === paymentId) {
      setDrawerPaymentId(null);
    }
    fetchPaymentsPage();
  };

  const handleExportCsv = async () => {
    setExporting(true);
    try {
      const sp = new URLSearchParams({
        format: 'csv',
        scope,
        client: clientFilter,
        linked: linkedFilter,
        q: searchQuery,
        sort: sortBy,
      });
      const res = await fetch(`/api/payments?${sp.toString()}`);
      if (!res.ok) throw new Error('Failed to export payments CSV.');
      const csvText = await res.text();
      const dateStr = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata' }).format(
        new Date()
      );
      triggerCsvDownload(csvText, `ngo-payments-${dateStr}.csv`);
      showToast(`Exported ${pagination.totalItems} payment record(s).`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Export failed.', 'error');
    } finally {
      setExporting(false);
    }
  };

  const scopeTabs: { key: PaymentScopeFilter; label: string; count: number; dotClass?: string }[] = [
    { key: 'all', label: 'All', count: kpis.totalCount },
    { key: 'unpaid', label: 'Unpaid', count: kpis.unpaidCount, dotClass: 'bg-outline' },
    { key: 'partial', label: 'Partial', count: kpis.partialCount, dotClass: 'bg-warning' },
    { key: 'paid', label: 'Paid', count: kpis.paidCount, dotClass: 'bg-success' },
    { key: 'overdue', label: 'Overdue', count: kpis.overdueCount, dotClass: 'bg-error' },
    { key: 'waived', label: 'Waived', count: kpis.waivedCount, dotClass: 'bg-tertiary' },
  ];

  return (
    <div className="flex-1 min-w-0 flex flex-col lg:h-full lg:overflow-hidden bg-background">
      <PageHeader
        title="Invoices & Payments"
        badge={<NumericBadge count={pagination.totalItems} />}
        subtitle={
          <span className="tabular-nums">
            {kpis.totalCount} total{loadingList ? ' · Updating...' : ''}
          </span>
        }
        actions={
          <>
            {isAdmin && (
              <Button
                variant="secondary"
                size="md"
                loading={exporting}
                onClick={handleExportCsv}
              >
                <Download className="w-4 h-4" />
                <span>Export CSV</span>
              </Button>
            )}
            <Button size="md" onClick={() => setCreateOpen(true)}>
              <Plus className="w-4 h-4" />
              <span>Record Charge / Payment</span>
            </Button>
          </>
        }
      />

      <div className="p-gutter-lg sm:p-gutter-xl max-w-page mx-auto w-full flex-1 min-h-0 flex flex-col gap-gutter-lg lg:overflow-hidden">

      {/* Admin Agency Revenue KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-md shrink-0">
        <div className="p-gutter-md rounded-md border border-outline-variant bg-surface space-y-1">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="font-label text-label-sm uppercase">Total Billed</span>
            <Wallet className="w-4 h-4 text-primary" />
          </div>
          <p className="font-headline text-headline-md text-on-surface tabular-nums">
            {formatInr(kpis.totalBilled)}
          </p>
        </div>

        <div className="p-gutter-md rounded-md border border-outline-variant bg-surface space-y-1">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="font-label text-label-sm uppercase">Collected</span>
            <CheckCircle2 className="w-4 h-4 text-success" />
          </div>
          <p className="font-headline text-headline-md text-success tabular-nums">
            {formatInr(kpis.totalCollected)}
          </p>
        </div>

        <div className="p-gutter-md rounded-md border border-outline-variant bg-surface space-y-1">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="font-label text-label-sm uppercase">Pending Balance</span>
            <IndianRupee className="w-4 h-4 text-warning" />
          </div>
          <p className="font-headline text-headline-md text-warning tabular-nums">
            {formatInr(kpis.totalPending)}
          </p>
        </div>

        <div className="p-gutter-md rounded-md border border-outline-variant bg-surface space-y-1">
          <div className="flex items-center justify-between text-on-surface-variant">
            <span className="font-label text-label-sm uppercase">Overdue Dues</span>
            <AlertCircle className="w-4 h-4 text-error" />
          </div>
          <div className="flex items-baseline justify-between gap-gutter-sm">
            <p className="font-headline text-headline-md text-error tabular-nums">
              {formatInr(kpis.overdueAmount)}
            </p>
            <span className="font-label text-label-sm text-on-surface-variant">
              {kpis.overdueCount} due
            </span>
          </div>
        </div>
      </div>

      {/* Main Card: Scope Tabs + Filter Bar + Table */}
      <div className="border border-outline-variant rounded-md bg-surface flex flex-col flex-1 min-h-0 overflow-hidden">
        {/* Scope Tabs */}
        <div className="px-gutter-lg py-gutter-sm border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center gap-gutter-xs shrink-0">
          {scopeTabs.map((tab) => {
            const active = scope === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => {
                  setScope(tab.key);
                  setPage(1);
                }}
                className={cn(
                  'inline-flex items-center gap-gutter-xs px-gutter-md py-1.5 rounded-full font-label text-label-md whitespace-nowrap transition-colors',
                  active
                    ? 'bg-primary text-on-primary'
                    : 'bg-surface border border-outline-variant text-on-surface-variant hover:text-on-surface'
                )}
              >
                {tab.dotClass && (
                  <span
                    className={cn('w-1.5 h-1.5 rounded-full', active ? 'bg-on-primary' : tab.dotClass)}
                  />
                )}
                <span>{tab.label}</span>
                <span className="tabular-nums opacity-80">({tab.count})</span>
              </button>
            );
          })}
        </div>

        {/* Filters */}
        <div className="px-gutter-lg py-gutter-sm border-b border-outline-variant flex flex-wrap items-center gap-gutter-sm shrink-0">
          <div className="relative flex-1 min-w-[220px]">
            <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search INV-ID, RCP-ID, client, service, task, or UTR..."
              className="w-full pl-9 pr-3 py-1.5 rounded border border-outline-variant bg-surface text-body-md text-on-surface placeholder:text-outline focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>

          <select
            value={clientFilter}
            onChange={(e) => {
              setClientFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by client"
            className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="all">All Clients</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>

          <select
            value={linkedFilter}
            onChange={(e) => {
              setLinkedFilter(e.target.value);
              setPage(1);
            }}
            aria-label="Filter by charge origin"
            className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="all">All Charge Types</option>
            <option value="task">Task-Linked Fees</option>
            <option value="general">General Retainers</option>
          </select>

          <select
            value={sortBy}
            onChange={(e) => {
              setSortBy(e.target.value as PaymentSortOption);
              setPage(1);
            }}
            aria-label="Sort payments"
            className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-body-sm text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
          >
            <option value="created_desc">Sort: Newest First</option>
            <option value="due_asc">Sort: Due Date (Earliest)</option>
            <option value="balance_desc">Sort: Highest Balance Due</option>
            <option value="billed_desc">Sort: Highest Billed Fee</option>
          </select>
        </div>

        {/* Table */}
        <div className="flex-1 overflow-auto">
          {payments.length === 0 ? (
            <div className="p-section text-center space-y-gutter-md max-w-md mx-auto">
              <div className="w-10 h-10 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto">
                <IndianRupee className="w-5 h-5" />
              </div>
              <div className="space-y-gutter-xs">
                <p className="font-headline text-headline-sm text-on-surface">
                  No payment records match your filters
                </p>
                <p className="font-body text-body-md text-on-surface-variant">
                  Create a charge record or clear filters to see agency payment ledger entries.
                </p>
              </div>
              {kpis.totalCount === 0 && (
                <div className="pt-gutter-xs">
                  <Button size="sm" onClick={() => setCreateOpen(true)}>
                    <Plus className="w-4 h-4" />
                    <span>Record First Charge</span>
                  </Button>
                </div>
              )}
            </div>
          ) : (
            <table className="w-full text-left border-collapse min-w-[920px]">
              <thead className="sticky top-0 z-10 bg-surface-container-low border-b border-outline-variant">
                <tr className="font-label text-label-sm text-outline uppercase">
                  <SortableTableHeader
                    label="Invoice & Charge"
                    sortKey="code"
                    activeSortKey={colSort?.key ?? null}
                    sortDir={colSort?.dir ?? 'asc'}
                    onSort={handleColSort}
                    className="py-2.5 px-gutter-md"
                  />
                  <SortableTableHeader
                    label="Client"
                    sortKey="client"
                    activeSortKey={colSort?.key ?? null}
                    sortDir={colSort?.dir ?? 'asc'}
                    onSort={handleColSort}
                    className="py-2.5 px-gutter-md"
                  />
                  <SortableTableHeader
                    label="Linked Task"
                    sortKey="task"
                    activeSortKey={colSort?.key ?? null}
                    sortDir={colSort?.dir ?? 'asc'}
                    onSort={handleColSort}
                    className="py-2.5 px-gutter-md"
                  />
                  <SortableTableHeader
                    label="Billed"
                    sortKey="billed"
                    activeSortKey={colSort?.key ?? null}
                    sortDir={colSort?.dir ?? 'desc'}
                    onSort={handleColSort}
                    align="right"
                    className="py-2.5 px-gutter-md"
                  />
                  <SortableTableHeader
                    label="Paid"
                    sortKey="paid"
                    activeSortKey={colSort?.key ?? null}
                    sortDir={colSort?.dir ?? 'desc'}
                    onSort={handleColSort}
                    align="right"
                    className="py-2.5 px-gutter-md"
                  />
                  <SortableTableHeader
                    label="Balance"
                    sortKey="balance"
                    activeSortKey={colSort?.key ?? null}
                    sortDir={colSort?.dir ?? 'desc'}
                    onSort={handleColSort}
                    align="right"
                    className="py-2.5 px-gutter-md"
                  />
                  <SortableTableHeader
                    label="Status"
                    sortKey="status"
                    activeSortKey={colSort?.key ?? null}
                    sortDir={colSort?.dir ?? 'asc'}
                    onSort={handleColSort}
                    className="py-2.5 px-gutter-md"
                  />
                  <SortableTableHeader
                    label="Due Date"
                    sortKey="dueDate"
                    activeSortKey={colSort?.key ?? null}
                    sortDir={colSort?.dir ?? 'asc'}
                    onSort={handleColSort}
                    className="py-2.5 px-gutter-md"
                  />
                  <th className="py-2.5 px-gutter-md text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {displayedPayments.map((p) => (
                  <tr
                    key={p.id}
                    tabIndex={0}
                    onClick={() => setDrawerPaymentId(p.id)}
                    onKeyDown={(e) => handleRowKeyDown(e, () => setDrawerPaymentId(p.id))}
                    className="hover:bg-surface-container-low/60 cursor-pointer transition-colors"
                  >
                    <td className="py-3 px-gutter-md">
                      <div className="flex items-center gap-gutter-xs">
                        <span className="font-mono text-mono-sm text-outline">{p.code}</span>
                        <span className="font-label text-label-lg text-on-surface truncate max-w-[240px]">
                          {p.title}
                        </span>
                      </div>
                      {p.installments.length > 0 && (
                        <span className="block font-body text-body-sm text-on-surface-variant">
                          {p.installments.length} installment{p.installments.length === 1 ? '' : 's'} · Last{' '}
                          {formatDate(p.lastPaidAt)}
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-gutter-md">
                      <Link
                        href={`${isAdmin ? '/admin/clients' : '/workspace/clients'}/${p.clientId}`}
                        onClick={(e) => e.stopPropagation()}
                        className="font-label text-label-md text-primary hover:underline"
                      >
                        {p.clientName}
                      </Link>
                    </td>
                    <td className="py-3 px-gutter-md">
                      {p.taskId && p.taskCode ? (
                        <Link
                          href={`/tasks/${p.taskId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-mono text-mono-sm text-primary hover:underline"
                        >
                          {p.taskCode}
                        </Link>
                      ) : (
                        <span className="font-body text-body-sm text-on-surface-variant">
                          General
                        </span>
                      )}
                    </td>
                    <td className="py-3 px-gutter-md text-right font-label text-label-lg text-on-surface tabular-nums">
                      {formatInr(p.billedAmount)}
                    </td>
                    <td className="py-3 px-gutter-md text-right font-label text-label-lg text-success tabular-nums">
                      {formatInr(p.paidAmount)}
                    </td>
                    <td
                      className={cn(
                        'py-3 px-gutter-md text-right font-label text-label-lg tabular-nums',
                        p.balanceAmount > 0 ? 'text-warning' : 'text-on-surface-variant'
                      )}
                    >
                      {formatInr(p.balanceAmount)}
                    </td>
                    <td className="py-3 px-gutter-md">
                      <PaymentStatusBadge status={p.status} isOverdue={p.isOverdue} />
                    </td>
                    <td
                      className={cn(
                        'py-3 px-gutter-md font-body text-body-sm tabular-nums',
                        p.isOverdue ? 'text-error font-medium' : 'text-on-surface-variant'
                      )}
                    >
                      {formatDate(p.dueDate)}
                    </td>
                    <td
                      className="py-3 px-gutter-md text-right"
                      onClick={(e) => e.stopPropagation()}
                    >
                      <div className="inline-flex items-center gap-gutter-xs">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            downloadInvoicePdf(p, billingProfile);
                          }}
                          title={`Download Invoice PDF ${p.code}`}
                          aria-label={`Download Invoice PDF ${p.code}`}
                          className="p-1.5 rounded border border-outline-variant bg-surface text-on-surface-variant hover:text-primary hover:border-primary/40"
                        >
                          <FileDown className="w-4 h-4" />
                        </button>
                        {p.status !== 'WAIVED' && p.status !== 'PAID' && p.balanceAmount > 0 && (
                          <Button
                            size="sm"
                            variant="secondary"
                            onClick={() => setInstallmentTarget(p)}
                          >
                            + Pay
                          </Button>
                        )}
                        {p.balanceAmount > 0 && p.status !== 'WAIVED' && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openWhatsAppReminder(p, openWhatsAppWithPicker, billingProfile);
                            }}
                            title="Send Payment Reminder on WhatsApp"
                            aria-label="Send Payment Reminder on WhatsApp"
                            className="p-1.5 rounded border border-[#25D366]/40 bg-surface text-[#16A34A] dark:text-[#25D366] hover:bg-[#25D366]/10"
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        <PaginationControls
          pagination={pagination}
          loading={loadingList}
          itemLabel="invoices"
          onPageChange={setPage}
        />
      </div>
      </div>

      {/* Modals & Drawer */}
      <CreatePaymentModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={upsertPayment}
        clients={clients}
        tasks={tasks}
      />

      <AddInstallmentModal
        payment={installmentTarget}
        open={Boolean(installmentTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setInstallmentTarget(null);
        }}
        onUpdated={upsertPayment}
      />

      <EditPaymentModal
        payment={editTarget}
        open={Boolean(editTarget)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setEditTarget(null);
        }}
        onUpdated={upsertPayment}
        isAdmin={isAdmin}
      />

      <PaymentDetailDrawer
        payment={drawerPayment}
        open={Boolean(drawerPayment)}
        onOpenChange={(isOpen) => {
          if (!isOpen) setDrawerPaymentId(null);
        }}
        isAdmin={isAdmin}
        billingProfile={billingProfile}
        onAddInstallment={(p) => setInstallmentTarget(p)}
        onEdit={(p) => setEditTarget(p)}
        onUpdated={upsertPayment}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
