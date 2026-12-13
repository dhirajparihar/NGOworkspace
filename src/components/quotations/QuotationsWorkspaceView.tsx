'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import {
  ArrowRightLeft,
  CheckCircle2,
  Download,
  FileText,
  IndianRupee,
  Plus,
  Search,
} from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { PaginationControls, PaginationMeta } from '@/components/ui/PaginationControls';
import {
  QuotationDTO,
  QuotationScopeFilter,
  QuotationSortOption,
  QuotationSummaryKPI,
} from '@/lib/billing/quotation-helpers';
import { BillingProfileDTO } from '@/lib/billing/billing-types';
import { downloadQuotationPdf } from '@/lib/pdf/billing-pdf-client';
import { cn, formatDate, formatInr, handleRowKeyDown } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { NumericBadge } from '@/components/ui/Badge';
import { PageHeader } from '@/components/ui/PageHeader';
import { SortableTableHeader, TableSortDirection } from '@/components/ui/SortableTableHeader';
import { useToast } from '@/components/ui/Toast';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import { QuotationStatusBadge } from './QuotationStatusBadge';
import {
  ConvertQuotationModal,
  openQuotationWhatsApp,
  QuotationBuilderModal,
  QuotationClientOption,
  QuotationDetailDrawer,
  QuotationEmployeeOption,
  QuotationServiceOption,
} from './QuotationModals';

export function QuotationsWorkspaceView({
  initialQuotations,
  initialKpis,
  initialPagination,
  initialOpenId = null,
  clients,
  services,
  employees,
  billingProfile,
  isAdmin = true,
}: {
  initialQuotations: QuotationDTO[];
  initialKpis: QuotationSummaryKPI;
  initialPagination?: PaginationMeta;
  initialOpenId?: string | null;
  clients: QuotationClientOption[];
  services: QuotationServiceOption[];
  employees: QuotationEmployeeOption[];
  billingProfile: BillingProfileDTO;
  isAdmin?: boolean;
}) {
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const [quotations, setQuotations] = useState<QuotationDTO[]>(initialQuotations);
  const [kpis, setKpis] = useState<QuotationSummaryKPI>(initialKpis);
  const [pagination, setPagination] = useState<PaginationMeta>(
    initialPagination ?? {
      page: 1,
      limit: 25,
      totalItems: initialKpis.totalCount,
      totalPages: Math.max(1, Math.ceil(initialKpis.totalCount / 25)),
    }
  );
  useEffect(() => {
    setQuotations(initialQuotations);
  }, [initialQuotations]);
  useEffect(() => {
    setKpis(initialKpis);
  }, [initialKpis]);
  useEffect(() => {
    if (initialPagination) setPagination(initialPagination);
  }, [initialPagination]);

  const [scope, setScope] = useState<QuotationScopeFilter>('all');
  const [clientFilter, setClientFilter] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [sortBy, setSortBy] = useState<QuotationSortOption>('created_desc');
  const [colSort, setColSort] = useState<{
    key: 'code' | 'client' | 'items' | 'total' | 'status' | 'validUntil';
    dir: TableSortDirection;
  } | null>(null);
  const [page, setPage] = useState(1);
  const [loadingList, setLoadingList] = useState(false);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<QuotationDTO | null>(null);
  const [convertTarget, setConvertTarget] = useState<QuotationDTO | null>(null);
  const [drawerQuotationId, setDrawerQuotationId] = useState<string | null>(initialOpenId);
  useEffect(() => {
    if (initialOpenId) setDrawerQuotationId(initialOpenId);
  }, [initialOpenId]);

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

  const fetchQuotationsPage = useCallback(
    async (signal?: AbortSignal) => {
      setLoadingList(true);
      try {
        const sp = new URLSearchParams({
          scope,
          client: clientFilter,
          q: debouncedQuery,
          sort: sortBy,
          page: String(page),
          limit: '25',
        });
        const res = await fetch(`/api/quotations?${sp.toString()}`, { signal });
        if (!res.ok) throw new Error('Failed to load quotations.');
        const data = await res.json();
        setQuotations(data.quotations || []);
        if (data.kpis) setKpis(data.kpis);
        if (data.pagination) setPagination(data.pagination);
      } catch (err) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        showToast(err instanceof Error ? err.message : 'Unable to refresh quotations.', 'error');
      } finally {
        setLoadingList(false);
      }
    },
    [scope, clientFilter, debouncedQuery, sortBy, page, showToast]
  );

  useEffect(() => {
    if (!didMountRef.current) {
      didMountRef.current = true;
      return;
    }
    const controller = new AbortController();
    fetchQuotationsPage(controller.signal);
    return () => controller.abort();
  }, [fetchQuotationsPage]);

  const displayedQuotations = useMemo(() => {
    if (!colSort) return quotations;
    const sign = colSort.dir === 'asc' ? 1 : -1;
    return [...quotations].sort((a, b) => {
      switch (colSort.key) {
        case 'code':
          return `${a.code} ${a.title}`.localeCompare(`${b.code} ${b.title}`) * sign;
        case 'client':
          return a.clientName.localeCompare(b.clientName) * sign;
        case 'items':
          return (a.lineItems.length - b.lineItems.length) * sign;
        case 'total':
          return (a.totalAmount - b.totalAmount) * sign;
        case 'status':
          return a.status.localeCompare(b.status) * sign;
        case 'validUntil': {
          const ta = a.validUntil ? new Date(a.validUntil).getTime() : Number.MAX_SAFE_INTEGER;
          const tb = b.validUntil ? new Date(b.validUntil).getTime() : Number.MAX_SAFE_INTEGER;
          return (ta - tb) * sign;
        }
      }
    });
  }, [quotations, colSort]);

  function handleColSort(
    key: 'code' | 'client' | 'items' | 'total' | 'status' | 'validUntil'
  ) {
    setColSort((prev) => {
      if (prev?.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const defaultDir: TableSortDirection = key === 'total' || key === 'items' ? 'desc' : 'asc';
      return { key, dir: defaultDir };
    });
  }

  const drawerQuotation = useMemo(
    () => quotations.find((q) => q.id === drawerQuotationId) || null,
    [quotations, drawerQuotationId]
  );

  const upsertQuotation = (updated: QuotationDTO) => {
    setQuotations((prev) => {
      const exists = prev.some((q) => q.id === updated.id);
      if (exists) {
        return prev.map((q) => (q.id === updated.id ? updated : q));
      }
      return [updated, ...prev];
    });
    fetchQuotationsPage();
  };

  const handleDeleted = (quotationId: string) => {
    setQuotations((prev) => prev.filter((q) => q.id !== quotationId));
    if (drawerQuotationId === quotationId) {
      setDrawerQuotationId(null);
    }
    fetchQuotationsPage();
  };

  const scopeTabs: { key: QuotationScopeFilter; label: string; count: number }[] = [
    { key: 'all', label: 'All', count: kpis.totalCount },
    { key: 'draft', label: 'Draft', count: kpis.draftCount },
    { key: 'sent', label: 'Sent', count: kpis.sentCount },
    { key: 'accepted', label: 'Accepted', count: kpis.acceptedCount },
    { key: 'converted', label: 'Converted', count: kpis.convertedCount },
  ];

  return (
    <div className="flex-1 min-w-0 flex flex-col bg-background">
      <PageHeader
        title="Quotations"
        badge={<NumericBadge count={pagination.totalItems} />}
        subtitle="NGO proposals, A4 PDFs, and 1-click conversion into Tasks & Invoices."
        actions={
          <Button
            onClick={() => {
              setEditingTarget(null);
              setBuilderOpen(true);
            }}
          >
            <Plus className="w-4 h-4" />
            <span>New Quotation</span>
          </Button>
        }
      />

      <div className="flex-1 min-w-0 p-gutter-lg lg:p-gutter-xl space-y-gutter-lg overflow-y-auto">
        {/* 4 Summary KPI Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
          <button
            type="button"
            onClick={() => {
              setScope('sent');
              setPage(1);
            }}
            className="text-left p-gutter-md rounded-lg border border-outline-variant bg-surface hover:border-primary/40 transition-colors"
          >
            <div className="flex items-center justify-between text-on-surface-variant mb-1">
              <span className="font-label text-label-md">Open Pipeline (Draft / Sent)</span>
              <FileText className="w-4 h-4 text-primary" />
            </div>
            <p className="font-headline text-headline-md text-on-surface tabular-nums">
              {formatInr(kpis.pipelineValue)}
            </p>
            <p className="font-body text-body-sm text-outline mt-0.5">
              {kpis.draftCount} draft · {kpis.sentCount} sent
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setScope('accepted');
              setPage(1);
            }}
            className="text-left p-gutter-md rounded-lg border border-outline-variant bg-surface hover:border-success/40 transition-colors"
          >
            <div className="flex items-center justify-between text-on-surface-variant mb-1">
              <span className="font-label text-label-md">Accepted (Ready to Convert)</span>
              <CheckCircle2 className="w-4 h-4 text-success" />
            </div>
            <p className="font-headline text-headline-md text-success tabular-nums">
              {formatInr(kpis.acceptedValue)}
            </p>
            <p className="font-body text-body-sm text-outline mt-0.5">
              {kpis.acceptedCount} awaiting conversion
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setScope('converted');
              setPage(1);
            }}
            className="text-left p-gutter-md rounded-lg border border-outline-variant bg-surface hover:border-primary/40 transition-colors"
          >
            <div className="flex items-center justify-between text-on-surface-variant mb-1">
              <span className="font-label text-label-md">Converted Value</span>
              <IndianRupee className="w-4 h-4 text-primary" />
            </div>
            <p className="font-headline text-headline-md text-primary tabular-nums">
              {formatInr(kpis.convertedValue)}
            </p>
            <p className="font-body text-body-sm text-outline mt-0.5">
              {kpis.convertedCount} converted to invoices
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              setScope('all');
              setPage(1);
            }}
            className="text-left p-gutter-md rounded-lg border border-outline-variant bg-surface hover:border-primary/40 transition-colors"
          >
            <div className="flex items-center justify-between text-on-surface-variant mb-1">
              <span className="font-label text-label-md">Total Quotes</span>
              <FileText className="w-4 h-4 text-on-surface-variant" />
            </div>
            <p className="font-headline text-headline-md text-on-surface tabular-nums">
              {kpis.totalCount}
            </p>
            <p className="font-body text-body-sm text-outline mt-0.5">
              {kpis.declinedOrExpiredCount} declined / expired
            </p>
          </button>
        </section>

        {/* Filter Bar */}
        <section className="space-y-gutter-sm">
          <div className="flex flex-wrap items-center gap-gutter-xs border-b border-outline-variant pb-gutter-sm">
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
                    'inline-flex items-center gap-1.5 px-gutter-sm py-1.5 rounded font-label text-label-md transition-colors',
                    active
                      ? 'bg-primary text-on-primary'
                      : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface'
                  )}
                >
                  <span>{tab.label}</span>
                  <span
                    className={cn(
                      'px-1.5 py-0.5 rounded text-label-sm tabular-nums',
                      active
                        ? 'bg-white/20 text-on-primary'
                        : 'bg-surface-container text-on-surface-variant'
                    )}
                  >
                    {tab.count}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
            <div className="relative lg:col-span-2">
              <Search className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search QT-ID, client, lead, service..."
                className="w-full pl-9 pr-3 py-1.5 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              />
            </div>

            <select
              value={clientFilter}
              onChange={(e) => {
                setClientFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by client"
              className="px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-md text-on-surface"
            >
              <option value="all">All Clients &amp; Leads</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>

            <select
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as QuotationSortOption);
                setPage(1);
              }}
              aria-label="Sort quotations"
              className="px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-md text-on-surface"
            >
              <option value="created_desc">Newest First</option>
              <option value="valid_asc">Expiring Soonest</option>
              <option value="total_desc">Highest Amount</option>
            </select>
          </div>
        </section>

        {/* Quotations Table */}
        <section className="border border-outline-variant rounded-lg overflow-hidden bg-surface">
          {quotations.length === 0 ? (
            <div className="p-section text-center space-y-gutter-md max-w-md mx-auto">
              <div className="w-10 h-10 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto">
                <FileText className="w-5 h-5" />
              </div>
              <div className="space-y-gutter-xs">
                <p className="font-headline text-headline-sm text-on-surface">
                  {kpis.totalCount === 0
                    ? 'No NGO quotations yet'
                    : 'No quotations match current filters'}
                </p>
                <p className="font-body text-body-md text-on-surface-variant">
                  {kpis.totalCount === 0
                    ? 'Create a fee proposal for an NGO Lead or Client and download as standard A4 PDF.'
                    : 'Try clearing the search box or switching status filter.'}
                </p>
              </div>
              {kpis.totalCount === 0 && (
                <Button
                  size="sm"
                  onClick={() => {
                    setEditingTarget(null);
                    setBuilderOpen(true);
                  }}
                >
                  <Plus className="w-4 h-4" />
                  <span>New Quotation</span>
                </Button>
              )}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface-variant">
                    <SortableTableHeader
                      label="Quote & Proposal"
                      sortKey="code"
                      activeSortKey={colSort?.key ?? null}
                      sortDir={colSort?.dir ?? 'asc'}
                      onSort={handleColSort}
                      className="px-gutter-md py-gutter-sm"
                    />
                    <SortableTableHeader
                      label="Client / Lead"
                      sortKey="client"
                      activeSortKey={colSort?.key ?? null}
                      sortDir={colSort?.dir ?? 'asc'}
                      onSort={handleColSort}
                      className="px-gutter-md py-gutter-sm"
                    />
                    <SortableTableHeader
                      label="Items"
                      sortKey="items"
                      activeSortKey={colSort?.key ?? null}
                      sortDir={colSort?.dir ?? 'desc'}
                      onSort={handleColSort}
                      align="center"
                      className="px-gutter-md py-gutter-sm"
                    />
                    <SortableTableHeader
                      label="Total"
                      sortKey="total"
                      activeSortKey={colSort?.key ?? null}
                      sortDir={colSort?.dir ?? 'desc'}
                      onSort={handleColSort}
                      align="right"
                      className="px-gutter-md py-gutter-sm"
                    />
                    <SortableTableHeader
                      label="Status"
                      sortKey="status"
                      activeSortKey={colSort?.key ?? null}
                      sortDir={colSort?.dir ?? 'asc'}
                      onSort={handleColSort}
                      className="px-gutter-md py-gutter-sm"
                    />
                    <SortableTableHeader
                      label="Valid Until"
                      sortKey="validUntil"
                      activeSortKey={colSort?.key ?? null}
                      sortDir={colSort?.dir ?? 'asc'}
                      onSort={handleColSort}
                      className="px-gutter-md py-gutter-sm"
                    />
                    <th className="px-gutter-md py-gutter-sm text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {displayedQuotations.map((q) => (
                    <tr
                      key={q.id}
                      tabIndex={0}
                      onClick={() => setDrawerQuotationId(q.id)}
                      onKeyDown={(e) => handleRowKeyDown(e, () => setDrawerQuotationId(q.id))}
                      className="hover:bg-surface-container/60 cursor-pointer transition-colors"
                    >
                      <td className="px-gutter-md py-gutter-sm align-top">
                        <div className="font-mono text-mono-sm text-primary font-semibold">
                          {q.code}
                        </div>
                        <div className="font-body text-body-md text-on-surface font-medium">
                          {q.title}
                        </div>
                      </td>
                      <td className="px-gutter-md py-gutter-sm align-top">
                        <Link
                          href={`${isAdmin ? '/admin/clients' : '/workspace/clients'}/${q.clientId}`}
                          onClick={(e) => e.stopPropagation()}
                          className="font-body text-body-md text-on-surface hover:text-primary hover:underline"
                        >
                          {q.clientName}
                        </Link>
                        {q.clientType === 'LEAD' && (
                          <span className="ml-1.5 px-1.5 py-0.5 rounded bg-warning-container text-on-warning-container font-label text-label-sm">
                            Lead
                          </span>
                        )}
                      </td>
                      <td className="px-gutter-md py-gutter-sm align-top text-center font-body text-body-sm text-on-surface-variant tabular-nums">
                        {q.lineItems.length}
                      </td>
                      <td className="px-gutter-md py-gutter-sm align-top text-right font-label text-label-lg text-on-surface tabular-nums whitespace-nowrap">
                        {formatInr(q.totalAmount)}
                      </td>
                      <td className="px-gutter-md py-gutter-sm align-top whitespace-nowrap">
                        <QuotationStatusBadge status={q.status} isExpired={q.isExpired} />
                      </td>
                      <td className="px-gutter-md py-gutter-sm align-top font-body text-body-sm text-on-surface-variant whitespace-nowrap">
                        {q.validUntil ? formatDate(q.validUntil) : '—'}
                      </td>
                      <td
                        className="px-gutter-md py-gutter-sm align-top text-right whitespace-nowrap"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <div className="inline-flex items-center gap-1">
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Download PDF"
                            aria-label={`Download PDF ${q.code}`}
                            onClick={() => downloadQuotationPdf(q, billingProfile)}
                          >
                            <Download className="w-4 h-4" />
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            title="Send summary on WhatsApp"
                            aria-label={`Send ${q.code} on WhatsApp`}
                            className="text-[#16A34A] dark:text-[#25D366] hover:bg-[#25D366]/10"
                            onClick={() => openQuotationWhatsApp(q, billingProfile, openWhatsAppWithPicker)}
                          >
                            <WhatsAppIcon className="w-4 h-4" />
                          </Button>
                          {q.status !== 'CONVERTED' && q.status !== 'DECLINED' && (
                            <Button
                              size="sm"
                              variant="secondary"
                              onClick={() => setConvertTarget(q)}
                            >
                              <ArrowRightLeft className="w-3.5 h-3.5" />
                              <span>Convert</span>
                            </Button>
                          )}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
          <PaginationControls
            pagination={pagination}
            loading={loadingList}
            itemLabel="quotations"
            onPageChange={setPage}
          />
        </section>
      </div>

      <QuotationBuilderModal
        open={builderOpen}
        onOpenChange={(open) => {
          setBuilderOpen(open);
          if (!open) setEditingTarget(null);
        }}
        onSaved={upsertQuotation}
        clients={clients}
        services={services}
        billingProfile={billingProfile}
        editingQuotation={editingTarget}
      />

      <ConvertQuotationModal
        quotation={convertTarget}
        open={Boolean(convertTarget)}
        onOpenChange={(open) => {
          if (!open) setConvertTarget(null);
        }}
        employees={employees}
        onConverted={upsertQuotation}
      />

      <QuotationDetailDrawer
        quotation={drawerQuotation}
        open={Boolean(drawerQuotation)}
        onOpenChange={(open) => {
          if (!open) setDrawerQuotationId(null);
        }}
        billingProfile={billingProfile}
        isAdmin={isAdmin}
        onEdit={(q) => {
          setEditingTarget(q);
          setBuilderOpen(true);
        }}
        onConvert={(q) => setConvertTarget(q)}
        onUpdated={upsertQuotation}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
