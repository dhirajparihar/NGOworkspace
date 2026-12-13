'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import * as Dialog from '@radix-ui/react-dialog';
import {
  ArrowRightLeft,
  CheckCircle2,
  Download,
  Edit3,
  Plus,
  Printer,
  Trash2,
  X,
} from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { OpenWhatsAppPickerParams, useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import {
  ClientType,
  ORG_TYPE_LABELS,
  OrgType,
  PAYMENT_MODE_LABELS,
  PAYMENT_MODES,
  PaymentMode,
  QUOTATION_FEE_TYPE_LABELS,
  QUOTATION_FEE_TYPES,
  QuotationFeeType,
  QuotationStatus,
} from '@/models/constants';
import {
  computeQuotationTotals,
  QuotationDTO,
} from '@/lib/billing/quotation-helpers';
import { BillingProfileDTO } from '@/lib/billing/billing-types';
import { amountToIndianWords } from '@/lib/billing/amount-in-words';
import { buildWhatsAppQuotationUrl } from '@/lib/billing/whatsapp-messages';
import { expandServiceToLineItems, ServiceFeeItemDTO } from '@/lib/services/service-fees';
import { downloadQuotationPdf, previewQuotationPdf } from '@/lib/pdf/billing-pdf-client';
import { formatDate, formatInr } from '@/lib/utils';
import { Modal } from '@/components/ui/Modal';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { useToast } from '@/components/ui/Toast';
import { clearDraft, readDraft, writeDraft } from '@/lib/draft-storage';
import { QuotationStatusBadge } from './QuotationStatusBadge';

export interface QuotationClientOption {
  id: string;
  name: string;
  clientType: ClientType;
  orgType: OrgType;
  registrationNumber: string;
  contactPerson: string;
  phone: string;
  email: string;
  city: string;
}

export interface QuotationServiceOption {
  id: string;
  name: string;
  price: number | null;
  feeStructure?: ServiceFeeItemDTO[];
  durationDays: number | null;
  requiredDocuments: string[];
}

export interface QuotationEmployeeOption {
  id: string;
  name: string;
}

interface LineItemDraft {
  key: string;
  serviceCategoryId: string | null;
  title: string;
  description: string;
  feeType: QuotationFeeType;
  qty: number;
  rate: number;
}

function getTodayIstInput(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function getFutureIstInput(days: number): string {
  const target = new Date(Date.now() + days * 86_400_000);
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(target);
}

function toIstDateInput(iso: string | null | undefined): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Kolkata',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(d);
}

async function readApiResponse(res: Response, fallbackMessage: string) {
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && typeof window !== 'undefined') {
    const next = encodeURIComponent(window.location.pathname + window.location.search);
    setTimeout(() => window.location.assign(`/login?next=${next}`), 900);
    throw new Error(data?.error?.message || 'Session expired. Please sign in again.');
  }
  if (!res.ok) {
    throw new Error(data?.error?.message || fallbackMessage);
  }
  return data;
}

export function openQuotationWhatsApp(
  quotation: QuotationDTO,
  profile: BillingProfileDTO,
  openWhatsAppWithPicker: (params: OpenWhatsAppPickerParams) => void
): void {
  const { message } = buildWhatsAppQuotationUrl({
    phone: quotation.clientPhone,
    clientName: quotation.clientName,
    code: quotation.code,
    title: quotation.title,
    lineItems: quotation.lineItems,
    subtotal: quotation.subtotal,
    discount: quotation.discount,
    totalAmount: quotation.totalAmount,
    validUntil: quotation.validUntil,
    includedRequiredDocs: quotation.includedRequiredDocs,
    consultancyName: profile.consultancyName,
    website: profile.website,
    contactPhone: profile.phone,
  });
  openWhatsAppWithPicker({
    clientName: quotation.clientName,
    contacts: {
      name: quotation.clientName,
      contactPerson: quotation.clientContactPerson,
      phone: quotation.clientPhone,
      contacts: quotation.clientContacts,
    },
    message,
    title: `Send Quotation ${quotation.code} on WhatsApp`,
  });
}

interface QuotationDraftPayload {
  clientId: string;
  title: string;
  status: 'DRAFT' | 'SENT' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
  issueDate: string;
  validUntil: string;
  lineItems: LineItemDraft[];
  discount: string;
  requiredDocs: string[];
  notes: string;
  termsAndConditions: string;
}

export function QuotationBuilderModal({
  open,
  onOpenChange,
  onSaved,
  clients,
  services,
  billingProfile,
  editingQuotation = null,
  lockedClientId,
  lockedClientName,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSaved: (quotation: QuotationDTO) => void;
  clients: QuotationClientOption[];
  services: QuotationServiceOption[];
  billingProfile: BillingProfileDTO;
  editingQuotation?: QuotationDTO | null;
  lockedClientId?: string;
  lockedClientName?: string;
}) {
  const { showToast } = useToast();

  const [clientId, setClientId] = useState(lockedClientId || '');
  const [title, setTitle] = useState('');
  const [status, setStatus] = useState<'DRAFT' | 'SENT' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED'>(
    'DRAFT'
  );
  const [issueDate, setIssueDate] = useState(getTodayIstInput);
  const [validUntil, setValidUntil] = useState(() => getFutureIstInput(15));
  const [lineItems, setLineItems] = useState<LineItemDraft[]>([]);
  const [discount, setDiscount] = useState('0');
  const [requiredDocs, setRequiredDocs] = useState<string[]>([]);
  const [newDocInput, setNewDocInput] = useState('');
  const [notes, setNotes] = useState('');
  const [termsAndConditions, setTermsAndConditions] = useState('');
  const [selectedServiceToAdd, setSelectedServiceToAdd] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const draftKey = `ngo_draft:quotation:create:${lockedClientId || 'global'}`;
  const draftReadyRef = useRef(false);
  const [restoredFromDraft, setRestoredFromDraft] = useState(false);
  const [draftSavedAt, setDraftSavedAt] = useState<number | null>(null);

  const resetToEmptyDefaults = useCallback(() => {
    setClientId(lockedClientId || clients[0]?.id || '');
    setTitle('');
    setStatus('DRAFT');
    setIssueDate(getTodayIstInput());
    setValidUntil(getFutureIstInput(15));
    setLineItems([
      {
        key: `row-${Date.now()}`,
        serviceCategoryId: null,
        title: '',
        description: '',
        feeType: 'PROFESSIONAL',
        qty: 1,
        rate: 0,
      },
    ]);
    setDiscount('0');
    setRequiredDocs([]);
    setNotes(billingProfile.defaultQuoteNotes || '');
    setTermsAndConditions(billingProfile.defaultQuoteTerms || '');
  }, [lockedClientId, clients, billingProfile]);

  useEffect(() => {
    if (!open) {
      draftReadyRef.current = false;
      return;
    }
    if (editingQuotation) {
      draftReadyRef.current = false;
      setRestoredFromDraft(false);
      setDraftSavedAt(null);
      setClientId(editingQuotation.clientId);
      setTitle(editingQuotation.title);
      setStatus(
        editingQuotation.status === 'CONVERTED' ? 'ACCEPTED' : editingQuotation.status
      );
      setIssueDate(toIstDateInput(editingQuotation.issueDate) || getTodayIstInput());
      setValidUntil(toIstDateInput(editingQuotation.validUntil));
      setLineItems(
        editingQuotation.lineItems.map((li, idx) => ({
          key: `${li.id || idx}-${Date.now()}`,
          serviceCategoryId: li.serviceCategoryId,
          title: li.title,
          description: li.description,
          feeType: li.feeType,
          qty: li.qty,
          rate: li.rate,
        }))
      );
      setDiscount(String(editingQuotation.discount ?? 0));
      setRequiredDocs(editingQuotation.includedRequiredDocs || []);
      setNotes(editingQuotation.notes || '');
      setTermsAndConditions(editingQuotation.termsAndConditions || '');
    } else {
      const saved = readDraft<QuotationDraftPayload>(draftKey);
      if (saved) {
        setClientId(lockedClientId || saved.data.clientId || clients[0]?.id || '');
        setTitle(saved.data.title || '');
        setStatus(saved.data.status || 'DRAFT');
        setIssueDate(saved.data.issueDate || getTodayIstInput());
        setValidUntil(saved.data.validUntil ?? getFutureIstInput(15));
        setLineItems(
          Array.isArray(saved.data.lineItems) && saved.data.lineItems.length > 0
            ? saved.data.lineItems
            : [
                {
                  key: `row-${Date.now()}`,
                  serviceCategoryId: null,
                  title: '',
                  description: '',
                  feeType: 'PROFESSIONAL',
                  qty: 1,
                  rate: 0,
                },
              ]
        );
        setDiscount(saved.data.discount ?? '0');
        setRequiredDocs(saved.data.requiredDocs || []);
        setNotes(saved.data.notes ?? (billingProfile.defaultQuoteNotes || ''));
        setTermsAndConditions(
          saved.data.termsAndConditions ?? (billingProfile.defaultQuoteTerms || '')
        );
        setRestoredFromDraft(true);
        setDraftSavedAt(saved.savedAt);
      } else {
        resetToEmptyDefaults();
        setRestoredFromDraft(false);
        setDraftSavedAt(null);
      }
      draftReadyRef.current = true;
    }
    setSelectedServiceToAdd('');
    setNewDocInput('');
  }, [open, editingQuotation, lockedClientId, clients, billingProfile, draftKey, resetToEmptyDefaults]);

  useEffect(() => {
    if (!open || editingQuotation || !draftReadyRef.current) return;
    const hasMeaningfulInput =
      title.trim().length > 0 ||
      lineItems.some((li) => li.title.trim().length > 0 || li.rate > 0 || li.description.trim().length > 0) ||
      requiredDocs.length > 0 ||
      (discount !== '0' && discount !== '');

    if (!hasMeaningfulInput) return;

    const timer = setTimeout(() => {
      const savedAt = writeDraft<QuotationDraftPayload>(draftKey, {
        clientId,
        title,
        status,
        issueDate,
        validUntil,
        lineItems,
        discount,
        requiredDocs,
        notes,
        termsAndConditions,
      });
      if (savedAt) setDraftSavedAt(savedAt);
    }, 350);

    return () => clearTimeout(timer);
  }, [
    open,
    editingQuotation,
    draftKey,
    clientId,
    title,
    status,
    issueDate,
    validUntil,
    lineItems,
    discount,
    requiredDocs,
    notes,
    termsAndConditions,
  ]);

  const parsedDiscount = Math.max(0, Number(discount) || 0);
  const totals = useMemo(
    () => computeQuotationTotals(lineItems, parsedDiscount),
    [lineItems, parsedDiscount]
  );

  const handleAddServiceItem = (svcId: string) => {
    setSelectedServiceToAdd('');
    const svc = services.find((s) => s.id === svcId);
    if (!svc) return;

    const expandedRows = expandServiceToLineItems(svc).map((item, idx) => ({
      key: `svc-${svc.id}-${Date.now()}-${idx}-${Math.random()}`,
      serviceCategoryId: item.serviceCategoryId,
      title: item.title,
      description: '',
      feeType: item.feeType,
      qty: item.qty,
      rate: item.rate,
    }));

    setLineItems((prev) => {
      const cleaned =
        prev.length === 1 && !prev[0].title.trim() && prev[0].rate === 0 ? [] : prev;
      return [...cleaned, ...expandedRows];
    });

    if (!title.trim()) {
      setTitle(`${svc.name} Proposal`);
    }

    if (svc.requiredDocuments.length > 0) {
      setRequiredDocs((prev) => {
        const set = new Set(prev);
        svc.requiredDocuments.forEach((d) => set.add(d));
        return Array.from(set);
      });
    }
  };

  const handleAddBlankRow = (feeType: QuotationFeeType) => {
    setLineItems((prev) => [
      ...prev,
      {
        key: `custom-${Date.now()}-${Math.random()}`,
        serviceCategoryId: null,
        title: feeType === 'STATUTORY' ? 'Statutory / Govt Challan Fee' : '',
        description: '',
        feeType,
        qty: 1,
        rate: 0,
      },
    ]);
  };

  const updateRow = (key: string, patch: Partial<LineItemDraft>) => {
    setLineItems((prev) => prev.map((row) => (row.key === key ? { ...row, ...patch } : row)));
  };

  const removeRow = (key: string) => {
    setLineItems((prev) => (prev.length > 1 ? prev.filter((row) => row.key !== key) : prev));
  };

  const handleAddDoc = () => {
    const trimmed = newDocInput.trim();
    if (!trimmed) return;
    if (!requiredDocs.includes(trimmed)) {
      setRequiredDocs((prev) => [...prev, trimmed]);
    }
    setNewDocInput('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientId) {
      showToast('Please select a Client or Lead.', 'error');
      return;
    }
    const validItems = lineItems.filter((li) => li.title.trim().length >= 2);
    if (validItems.length === 0) {
      showToast('Add at least one valid line item with a title.', 'error');
      return;
    }
    if (parsedDiscount > totals.subtotal) {
      showToast('Discount cannot exceed subtotal.', 'error');
      return;
    }

    setSubmitting(true);
    try {
      const payload = {
        clientId,
        title: title.trim(),
        status,
        issueDate: issueDate || undefined,
        validUntil: validUntil || null,
        lineItems: validItems.map((li) => ({
          serviceCategoryId: li.serviceCategoryId,
          title: li.title.trim(),
          description: li.description.trim(),
          feeType: li.feeType,
          qty: Math.max(1, Number(li.qty) || 1),
          rate: Math.max(0, Number(li.rate) || 0),
        })),
        discount: parsedDiscount,
        includedRequiredDocs: requiredDocs,
        notes: notes.trim(),
        termsAndConditions: termsAndConditions.trim(),
      };

      const url = editingQuotation
        ? `/api/quotations/${editingQuotation.id}`
        : '/api/quotations';
      const method = editingQuotation ? 'PATCH' : 'POST';

      const res = await fetch(url, {
        method,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await readApiResponse(res, 'Failed to save quotation.');
      if (!editingQuotation) {
        clearDraft(draftKey);
      }
      showToast(
        editingQuotation
          ? `Quotation ${data.quotation.code} updated.`
          : `Quotation ${data.quotation.code} created.`
      );
      onSaved(data.quotation);
      onOpenChange(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save quotation.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={editingQuotation ? `Edit ${editingQuotation.code}` : 'New NGO Quotation'}
      description="Create an itemized NGO consultancy & statutory fee proposal without GST."
      maxWidthClass="max-w-4xl max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={handleSubmit} className="space-y-gutter-md">
        {!editingQuotation && (
          <DraftBanner
            restoredFromDraft={restoredFromDraft}
            savedAt={draftSavedAt}
            onDiscard={() => {
              clearDraft(draftKey);
              resetToEmptyDefaults();
              setRestoredFromDraft(false);
              setDraftSavedAt(null);
            }}
          />
        )}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              NGO Client / Lead *
            </label>
            {lockedClientId ? (
              <div className="px-gutter-sm py-2 rounded border border-outline-variant bg-surface-container-low font-body text-body-md text-on-surface">
                {lockedClientName}
              </div>
            ) : (
              <select
                value={clientId}
                onChange={(e) => setClientId(e.target.value)}
                required
                className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
              >
                <option value="">Select client or lead...</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.clientType === 'LEAD' ? 'Lead' : 'Client'}
                    {c.city ? ` · ${c.city}` : ''})
                  </option>
                ))}
              </select>
            )}
          </div>

          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Proposal Title *
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="e.g., Trust Registration + 12A / 80G Package"
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface focus:outline-none focus:ring-2 focus:ring-primary"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Quote Date
            </label>
            <input
              type="date"
              value={issueDate}
              onChange={(e) => setIssueDate(e.target.value)}
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Valid Until
            </label>
            <input
              type="date"
              value={validUntil}
              onChange={(e) => setValidUntil(e.target.value)}
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Status
            </label>
            <select
              value={status}
              onChange={(e) =>
                setStatus(e.target.value as 'DRAFT' | 'SENT' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED')
              }
              className="w-full px-gutter-sm py-2 rounded border border-outline bg-surface text-body-md text-on-surface"
            >
              <option value="DRAFT">Draft</option>
              <option value="SENT">Sent</option>
              <option value="ACCEPTED">Accepted</option>
              <option value="DECLINED">Declined</option>
              <option value="EXPIRED">Expired</option>
            </select>
          </div>
        </div>

        {/* Service Quick Add & Line Items */}
        <div className="border border-outline-variant rounded-md p-gutter-md bg-surface-container-low space-y-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div>
              <h3 className="font-headline text-headline-sm text-on-surface">
                Service &amp; Fee Breakdown
              </h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Add NGO services from catalog (auto-fills rate &amp; documents) or custom statutory fees.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-xs">
              <select
                value={selectedServiceToAdd}
                onChange={(e) => {
                  if (e.target.value) handleAddServiceItem(e.target.value);
                }}
                aria-label="Add NGO service from catalog"
                className="px-gutter-sm py-1.5 rounded border border-outline bg-surface text-label-md text-on-surface"
              >
                <option value="">+ Add Catalog Service...</option>
                {services.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name} {s.price !== null ? `(${formatInr(s.price)})` : ''}
                  </option>
                ))}
              </select>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => handleAddBlankRow('PROFESSIONAL')}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Custom Line</span>
              </Button>
              <Button
                type="button"
                size="sm"
                variant="secondary"
                onClick={() => handleAddBlankRow('STATUTORY')}
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Govt Fee</span>
              </Button>
            </div>
          </div>

          <div className="space-y-gutter-sm">
            {lineItems.map((row, idx) => (
              <div
                key={row.key}
                className="p-gutter-sm rounded border border-outline-variant bg-surface space-y-gutter-xs"
              >
                <div className="grid grid-cols-1 md:grid-cols-12 gap-gutter-xs items-start">
                  <div className="md:col-span-5">
                    <label className="block font-label text-label-sm text-outline mb-0.5">
                      Item #{idx + 1} Title *
                    </label>
                    <input
                      type="text"
                      required
                      value={row.title}
                      onChange={(e) => updateRow(row.key, { title: e.target.value })}
                      placeholder="e.g., Permanent 12A & 80G Registration"
                      className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
                    />
                  </div>
                  <div className="md:col-span-3">
                    <label className="block font-label text-label-sm text-outline mb-0.5">
                      Category
                    </label>
                    <select
                      value={row.feeType}
                      onChange={(e) =>
                        updateRow(row.key, { feeType: e.target.value as QuotationFeeType })
                      }
                      className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
                    >
                      {QUOTATION_FEE_TYPES.map((ft) => (
                        <option key={ft} value={ft}>
                          {QUOTATION_FEE_TYPE_LABELS[ft]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="md:col-span-1">
                    <label className="block font-label text-label-sm text-outline mb-0.5">
                      Qty
                    </label>
                    <input
                      type="number"
                      min="1"
                      step="1"
                      value={row.qty}
                      onChange={(e) =>
                        updateRow(row.key, { qty: Math.max(1, Number(e.target.value) || 1) })
                      }
                      className="w-full px-2 py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface tabular-nums text-center"
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block font-label text-label-sm text-outline mb-0.5">
                      Rate (₹)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={row.rate}
                      onChange={(e) =>
                        updateRow(row.key, { rate: Math.max(0, Number(e.target.value) || 0) })
                      }
                      className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface tabular-nums text-right"
                    />
                  </div>
                  <div className="md:col-span-1 flex items-end justify-end pt-5">
                    <button
                      type="button"
                      onClick={() => removeRow(row.key)}
                      disabled={lineItems.length <= 1}
                      aria-label="Remove line item"
                      className="p-1.5 rounded text-on-surface-variant hover:text-error disabled:opacity-40"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-xs">
                  <textarea
                    rows={2}
                    value={row.description}
                    onChange={(e) => updateRow(row.key, { description: e.target.value })}
                    placeholder="Scope / deliverables note (optional, printed below item title in PDF)..."
                    className="flex-1 px-gutter-sm py-1 rounded border border-outline-variant bg-surface text-body-sm text-on-surface"
                  />
                  <div className="text-right shrink-0 sm:pl-gutter-sm">
                    <span className="font-label text-label-sm text-outline block">Amount</span>
                    <span className="font-headline text-headline-sm text-on-surface tabular-nums">
                      {formatInr(row.qty * row.rate)}
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Discount & Totals Summary */}
          <div className="pt-gutter-sm border-t border-outline-variant grid grid-cols-1 md:grid-cols-2 gap-gutter-md items-center">
            <div className="flex items-center gap-gutter-sm">
              <label className="font-label text-label-md text-on-surface-variant shrink-0">
                NGO Discount (₹):
              </label>
              <input
                type="number"
                min="0"
                step="1"
                value={discount}
                onChange={(e) => setDiscount(e.target.value)}
                className="w-32 px-gutter-sm py-1 rounded border border-outline bg-surface text-body-md text-on-surface tabular-nums"
              />
            </div>
            <div className="text-right space-y-0.5">
              <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                Subtotal: {formatInr(totals.subtotal)}
                {totals.discount > 0 && `  ·  Discount: -${formatInr(totals.discount)}`}
              </p>
              <p className="font-headline text-headline-md text-primary tabular-nums">
                Total Payable: {formatInr(totals.totalAmount)}
              </p>
              <p className="font-body text-body-sm text-outline">
                {amountToIndianWords(totals.totalAmount)}
              </p>
            </div>
          </div>
        </div>

        {/* Required Docs Checklist */}
        <div className="space-y-1.5">
          <label className="block font-label text-label-md text-on-surface-variant">
            Documents Required Checklist ({requiredDocs.length})
          </label>
          {requiredDocs.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {requiredDocs.map((doc) => (
                <span
                  key={doc}
                  className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-surface-container text-body-sm text-on-surface border border-outline-variant"
                >
                  <span>{doc}</span>
                  <button
                    type="button"
                    onClick={() => setRequiredDocs((prev) => prev.filter((d) => d !== doc))}
                    aria-label={`Remove ${doc}`}
                    className="text-outline hover:text-error"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </span>
              ))}
            </div>
          )}
          <div className="flex items-center gap-gutter-xs">
            <input
              type="text"
              value={newDocInput}
              onChange={(e) => setNewDocInput(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  handleAddDoc();
                }
              }}
              placeholder="Add required document (e.g., Signed Trust Deed, Trustee PAN)..."
              className="flex-1 px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
            />
            <Button type="button" size="sm" variant="secondary" onClick={handleAddDoc}>
              Add Doc
            </Button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-sm">
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
            />
          </div>
          <div>
            <label className="block font-label text-label-md text-on-surface-variant mb-1">
              Terms &amp; Conditions
            </label>
            <textarea
              rows={2}
              value={termsAndConditions}
              onChange={(e) => setTermsAndConditions(e.target.value)}
              className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
            />
          </div>
        </div>

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            <span>{editingQuotation ? 'Update Quotation' : 'Save Quotation'}</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function ConvertQuotationModal({
  quotation,
  open,
  onOpenChange,
  employees,
  onConverted,
}: {
  quotation: QuotationDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  employees: QuotationEmployeeOption[];
  onConverted: (quotation: QuotationDTO) => void;
}) {
  const { showToast } = useToast();
  const [createTasks, setCreateTasks] = useState(true);
  const [createInvoice, setCreateInvoice] = useState(true);
  const [convertLeadToClient, setConvertLeadToClient] = useState(true);
  const [taskDueDate, setTaskDueDate] = useState('');
  const [invoiceDueDate, setInvoiceDueDate] = useState(() => getFutureIstInput(7));
  const [initialOwnerId, setInitialOwnerId] = useState('');
  const [recordAdvance, setRecordAdvance] = useState(false);
  const [advAmount, setAdvAmount] = useState('');
  const [advMode, setAdvMode] = useState<PaymentMode>('UPI');
  const [advRef, setAdvRef] = useState('');
  const [advPaidAt, setAdvPaidAt] = useState(getTodayIstInput);
  const [submitting, setSubmitting] = useState(false);

  const serviceItemCount = useMemo(
    () => (quotation ? quotation.lineItems.filter((li) => Boolean(li.serviceCategoryId)).length : 0),
    [quotation]
  );

  useEffect(() => {
    if (!open || !quotation) return;
    setCreateTasks(serviceItemCount > 0);
    setCreateInvoice(true);
    setConvertLeadToClient(quotation.clientType === 'LEAD');
    setTaskDueDate('');
    setInvoiceDueDate(getFutureIstInput(7));
    setInitialOwnerId('');
    setRecordAdvance(false);
    setAdvAmount(String(quotation.totalAmount));
    setAdvMode('UPI');
    setAdvRef('');
    setAdvPaidAt(getTodayIstInput());
  }, [open, quotation, serviceItemCount]);

  if (!quotation) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!createTasks && !createInvoice) {
      showToast('Select Create Tasks and/or Create Invoice.', 'error');
      return;
    }

    let parsedAdvance: number | undefined;
    if (createInvoice && recordAdvance) {
      const n = Number(advAmount);
      if (!Number.isFinite(n) || n <= 0) {
        showToast('Enter an advance payment greater than ₹0, or uncheck advance payment.', 'error');
        return;
      }
      if (n > quotation.totalAmount) {
        showToast('Advance payment cannot exceed quotation total.', 'error');
        return;
      }
      parsedAdvance = n;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`/api/quotations/${quotation.id}/convert`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          createTasks,
          createInvoice,
          convertLeadToClient,
          taskDueDate: taskDueDate || null,
          invoiceDueDate: invoiceDueDate || null,
          initialOwnerId: initialOwnerId || null,
          initialInstallment:
            parsedAdvance !== undefined
              ? {
                  amount: parsedAdvance,
                  mode: advMode,
                  reference: advRef.trim(),
                  paidAt: advPaidAt,
                  note: `Advance on conversion (${quotation.code})`,
                }
              : undefined,
        }),
      });
      const data = await readApiResponse(res, 'Failed to convert quotation.');
      const parts: string[] = [];
      if (data.createdTaskIds?.length) {
        parts.push(`${data.createdTaskIds.length} task(s)`);
      }
      if (data.createdInvoiceCode) {
        parts.push(`Invoice ${data.createdInvoiceCode}`);
      }
      showToast(`Converted ${quotation.code}${parts.length ? ` into ${parts.join(' & ')}` : ''}.`);
      onConverted(data.quotation);
      onOpenChange(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to convert quotation.', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal
      open={open}
      onOpenChange={onOpenChange}
      title={`Convert ${quotation.code}`}
      description={`Approve proposal for ${quotation.clientName} (${formatInr(quotation.totalAmount)}) and launch work + billing.`}
      maxWidthClass="max-w-2xl max-h-[90vh] overflow-y-auto"
    >
      <form onSubmit={handleSubmit} className="space-y-gutter-md">
        {quotation.clientType === 'LEAD' && (
          <label className="flex items-start gap-gutter-sm p-gutter-sm rounded border border-outline-variant bg-surface-container-low cursor-pointer">
            <input
              type="checkbox"
              checked={convertLeadToClient}
              onChange={(e) => setConvertLeadToClient(e.target.checked)}
              className="mt-1 rounded border-outline text-primary"
            />
            <div>
              <span className="block font-label text-label-lg text-on-surface">
                Promote Lead to Active Client
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Required before workflow tasks can be opened for {quotation.clientName}.
              </span>
            </div>
          </label>
        )}

        <div className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low space-y-gutter-sm">
          <label className="flex items-start gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={createTasks}
              disabled={serviceItemCount === 0}
              onChange={(e) => setCreateTasks(e.target.checked)}
              className="mt-1 rounded border-outline text-primary"
            />
            <div>
              <span className="block font-label text-label-lg text-on-surface">
                Create Compliance Task(s) ({serviceItemCount} linked service item
                {serviceItemCount === 1 ? '' : 's'})
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                {serviceItemCount === 0
                  ? 'No catalog services attached to line items (custom items only).'
                  : 'Automatically loads each service checklist into active tasks.'}
              </span>
            </div>
          </label>

          {createTasks && serviceItemCount > 0 && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm pl-6">
              <div>
                <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                  Assign Tasks To
                </label>
                <select
                  value={initialOwnerId}
                  onChange={(e) => setInitialOwnerId(e.target.value)}
                  className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
                >
                  <option value="">Open Pool (Unassigned)</option>
                  {employees.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                  Override Due Date (Optional)
                </label>
                <input
                  type="date"
                  value={taskDueDate}
                  onChange={(e) => setTaskDueDate(e.target.value)}
                  className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
                />
              </div>
            </div>
          )}
        </div>

        <div className="p-gutter-sm rounded border border-outline-variant bg-surface-container-low space-y-gutter-sm">
          <label className="flex items-start gap-gutter-sm cursor-pointer">
            <input
              type="checkbox"
              checked={createInvoice}
              onChange={(e) => setCreateInvoice(e.target.checked)}
              className="mt-1 rounded border-outline text-primary"
            />
            <div>
              <span className="block font-label text-label-lg text-on-surface">
                Create Invoice ({formatInr(quotation.totalAmount)})
              </span>
              <span className="font-body text-body-sm text-on-surface-variant">
                Copies line items and discount into Payments &amp; Invoices ledger.
              </span>
            </div>
          </label>

          {createInvoice && (
            <div className="space-y-gutter-sm pl-6">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                <div>
                  <label className="block font-label text-label-sm text-on-surface-variant mb-1">
                    Invoice Due Date
                  </label>
                  <input
                    type="date"
                    value={invoiceDueDate}
                    onChange={(e) => setInvoiceDueDate(e.target.value)}
                    className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
                  />
                </div>
                <div className="flex items-end pb-1.5">
                  <label className="inline-flex items-center gap-gutter-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={recordAdvance}
                      disabled={quotation.totalAmount <= 0}
                      onChange={(e) => setRecordAdvance(e.target.checked)}
                      className="rounded border-outline text-primary"
                    />
                    <span className="font-label text-label-md text-on-surface">
                      Record advance payment now
                    </span>
                  </label>
                </div>
              </div>

              {recordAdvance && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-xs pt-1">
                  <div>
                    <label className="block font-label text-label-sm text-outline mb-0.5">
                      Amount (₹)
                    </label>
                    <input
                      type="number"
                      min="1"
                      max={quotation.totalAmount}
                      value={advAmount}
                      onChange={(e) => setAdvAmount(e.target.value)}
                      className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block font-label text-label-sm text-outline mb-0.5">
                      Mode
                    </label>
                    <select
                      value={advMode}
                      onChange={(e) => setAdvMode(e.target.value as PaymentMode)}
                      className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
                    >
                      {PAYMENT_MODES.map((m) => (
                        <option key={m} value={m}>
                          {PAYMENT_MODE_LABELS[m]}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block font-label text-label-sm text-outline mb-0.5">
                      UTR / Ref
                    </label>
                    <input
                      type="text"
                      value={advRef}
                      onChange={(e) => setAdvRef(e.target.value)}
                      placeholder="Optional"
                      className="w-full px-gutter-sm py-1.5 rounded border border-outline bg-surface text-body-sm text-on-surface"
                    />
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
            Cancel
          </Button>
          <Button type="submit" loading={submitting}>
            <CheckCircle2 className="w-4 h-4" />
            <span>Confirm &amp; Convert</span>
          </Button>
        </div>
      </form>
    </Modal>
  );
}

export function QuotationDetailDrawer({
  quotation,
  open,
  onOpenChange,
  billingProfile,
  isAdmin,
  onEdit,
  onConvert,
  onUpdated,
  onDeleted,
}: {
  quotation: QuotationDTO | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  billingProfile: BillingProfileDTO;
  isAdmin: boolean;
  onEdit: (q: QuotationDTO) => void;
  onConvert: (q: QuotationDTO) => void;
  onUpdated: (q: QuotationDTO) => void;
  onDeleted: (quotationId: string) => void;
}) {
  const { showToast } = useToast();
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setConfirmDelete(false);
  }, [open, quotation?.id]);

  if (!quotation) return null;

  const isLocked = quotation.status === 'CONVERTED';

  const handleStatusChange = async (nextStatus: QuotationStatus) => {
    if (isLocked || nextStatus === 'CONVERTED') return;
    setBusy(true);
    try {
      const res = await fetch(`/api/quotations/${quotation.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: nextStatus }),
      });
      const data = await readApiResponse(res, 'Failed to update status.');
      onUpdated(data.quotation);
      showToast(`${quotation.code} marked ${nextStatus}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Status update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    setBusy(true);
    try {
      const res = await fetch(`/api/quotations/${quotation.id}`, { method: 'DELETE' });
      await readApiResponse(res, 'Failed to delete quotation.');
      showToast(`Deleted ${quotation.code}.`);
      onDeleted(quotation.id);
      onOpenChange(false);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open={open} onOpenChange={onOpenChange}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-40 bg-black/40" />
        <Dialog.Content className="fixed right-0 top-0 bottom-0 z-50 w-full max-w-2xl bg-surface border-l border-outline-variant shadow-overlay flex flex-col focus:outline-none">
          <div className="p-gutter-lg border-b border-outline-variant flex items-start justify-between gap-gutter-md">
            <div className="space-y-1 min-w-0">
              <div className="flex items-center gap-gutter-sm flex-wrap">
                <span className="font-mono text-mono-sm text-primary font-semibold">
                  {quotation.code}
                </span>
                <QuotationStatusBadge status={quotation.status} isExpired={quotation.isExpired} />
                <span className="px-1.5 py-0.5 rounded bg-surface-container text-label-sm text-on-surface-variant">
                  {ORG_TYPE_LABELS[quotation.clientOrgType]}
                  {quotation.clientType === 'LEAD' ? ' · Lead' : ''}
                </span>
              </div>
              <Dialog.Title className="font-headline text-headline-md text-on-surface truncate">
                {quotation.title}
              </Dialog.Title>
              <Dialog.Description className="font-body text-body-md text-on-surface-variant">
                <Link
                  href={`${isAdmin ? '/admin/clients' : '/workspace/clients'}/${quotation.clientId}`}
                  className="text-primary hover:underline"
                >
                  {quotation.clientName}
                </Link>
                {quotation.clientCity ? ` · ${quotation.clientCity}` : ''}
                {' · '}
                Issued {formatDate(quotation.issueDate)}
                {quotation.validUntil ? ` · Valid till ${formatDate(quotation.validUntil)}` : ''}
              </Dialog.Description>
            </div>
            <Dialog.Close
              aria-label="Close drawer"
              className="inline-flex items-center justify-center w-8 h-8 rounded text-on-surface-variant hover:bg-surface-container shrink-0"
            >
              <X className="w-4 h-4" />
            </Dialog.Close>
          </div>

          <div className="flex-1 overflow-y-auto p-gutter-lg space-y-gutter-lg">
            {/* Primary Action Bar */}
            <div className="flex flex-wrap items-center gap-gutter-sm">
              <Button
                size="sm"
                onClick={() => downloadQuotationPdf(quotation, billingProfile)}
              >
                <Download className="w-3.5 h-3.5" />
                <span>Download PDF</span>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                onClick={() => previewQuotationPdf(quotation, billingProfile)}
              >
                <Printer className="w-3.5 h-3.5" />
                <span>Print / Preview</span>
              </Button>
              <Button
                size="sm"
                variant="secondary"
                className="text-[#16A34A] dark:text-[#25D366] border-[#25D366]/40 hover:bg-[#25D366]/10"
                onClick={() => openQuotationWhatsApp(quotation, billingProfile, openWhatsAppWithPicker)}
              >
                <WhatsAppIcon className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </Button>
              {!isLocked && quotation.status !== 'DECLINED' && (
                <Button size="sm" variant="primary" onClick={() => onConvert(quotation)}>
                  <ArrowRightLeft className="w-3.5 h-3.5" />
                  <span>Convert to Work &amp; Invoice</span>
                </Button>
              )}
              {!isLocked && (
                <Button size="sm" variant="secondary" onClick={() => onEdit(quotation)}>
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </Button>
              )}
            </div>

            {!isLocked && (
              <div className="flex items-center gap-gutter-sm text-body-sm">
                <span className="font-label text-label-md text-on-surface-variant">
                  Quick Status:
                </span>
                <select
                  disabled={busy}
                  value={quotation.status}
                  onChange={(e) => handleStatusChange(e.target.value as QuotationStatus)}
                  className="px-gutter-sm py-1 rounded border border-outline-variant bg-surface font-label text-label-md text-on-surface"
                >
                  <option value="DRAFT">Draft</option>
                  <option value="SENT">Sent</option>
                  <option value="ACCEPTED">Accepted</option>
                  <option value="DECLINED">Declined</option>
                  <option value="EXPIRED">Expired</option>
                </select>
              </div>
            )}

            {isLocked && (
              <div className="p-gutter-md rounded-md bg-primary-container/30 border border-primary/30 space-y-1">
                <p className="font-label text-label-lg text-primary">
                  Converted on {formatDate(quotation.convertedAt)}
                </p>
                <div className="flex flex-wrap items-center gap-gutter-md font-body text-body-sm text-on-surface">
                  {quotation.convertedInvoiceCode && (
                    <Link
                      href={isAdmin ? '/admin/payments' : '/workspace/payments'}
                      className="text-primary font-mono hover:underline"
                    >
                      Invoice: {quotation.convertedInvoiceCode}
                    </Link>
                  )}
                  {quotation.convertedTaskIds.length > 0 && (
                    <span>
                      Tasks spawned: {quotation.convertedTaskIds.length} (see Client Tasks tab)
                    </span>
                  )}
                </div>
              </div>
            )}

            {/* Line Items Table */}
            <div className="border border-outline-variant rounded-md overflow-hidden">
              <table className="w-full text-left border-collapse">
                <thead className="bg-surface-container-low border-b border-outline-variant">
                  <tr className="font-label text-label-sm text-on-surface-variant uppercase">
                    <th className="px-gutter-md py-gutter-sm">Item &amp; Scope</th>
                    <th className="px-gutter-sm py-gutter-sm">Type</th>
                    <th className="px-gutter-sm py-gutter-sm text-center">Qty</th>
                    <th className="px-gutter-sm py-gutter-sm text-right">Rate</th>
                    <th className="px-gutter-md py-gutter-sm text-right">Amount</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-outline-variant">
                  {quotation.lineItems.map((li, i) => (
                    <tr key={li.id || i} className="bg-surface">
                      <td className="px-gutter-md py-gutter-sm align-top">
                        <p className="font-label text-label-lg text-on-surface">{li.title}</p>
                        {li.description && (
                          <p className="font-body text-body-sm text-on-surface-variant whitespace-pre-line mt-0.5">
                            {li.description}
                          </p>
                        )}
                      </td>
                      <td className="px-gutter-sm py-gutter-sm align-top font-body text-body-sm text-on-surface-variant whitespace-nowrap">
                        {li.feeType === 'STATUTORY' ? 'Govt Fee' : 'Professional'}
                      </td>
                      <td className="px-gutter-sm py-gutter-sm align-top text-center tabular-nums font-body text-body-sm">
                        {li.qty}
                      </td>
                      <td className="px-gutter-sm py-gutter-sm align-top text-right tabular-nums font-body text-body-sm">
                        {formatInr(li.rate)}
                      </td>
                      <td className="px-gutter-md py-gutter-sm align-top text-right tabular-nums font-label text-label-lg text-on-surface">
                        {formatInr(li.amount)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div className="p-gutter-md bg-surface-container-low border-t border-outline-variant space-y-1 text-right">
                {quotation.professionalTotal > 0 && quotation.statutoryTotal > 0 && (
                  <p className="font-body text-body-sm text-on-surface-variant tabular-nums">
                    Professional: {formatInr(quotation.professionalTotal)} · Statutory:{' '}
                    {formatInr(quotation.statutoryTotal)}
                  </p>
                )}
                <p className="font-body text-body-md text-on-surface tabular-nums">
                  Subtotal: {formatInr(quotation.subtotal)}
                  {quotation.discount > 0 && ` · Discount: -${formatInr(quotation.discount)}`}
                </p>
                <p className="font-headline text-headline-md text-primary tabular-nums">
                  Total Payable: {formatInr(quotation.totalAmount)}
                </p>
                <p className="font-body text-body-sm text-outline">
                  {amountToIndianWords(quotation.totalAmount)}
                </p>
              </div>
            </div>

            {quotation.includedRequiredDocs.length > 0 && (
              <div className="border border-outline-variant rounded-md p-gutter-md space-y-1.5">
                <h3 className="font-headline text-headline-sm text-on-surface">
                  Required Documents Upon Approval
                </h3>
                <ul className="list-disc pl-5 space-y-0.5 font-body text-body-sm text-on-surface-variant">
                  {quotation.includedRequiredDocs.map((doc) => (
                    <li key={doc}>{doc}</li>
                  ))}
                </ul>
              </div>
            )}

            {(quotation.notes || quotation.termsAndConditions) && (
              <div className="border border-outline-variant rounded-md p-gutter-md space-y-gutter-sm">
                {quotation.notes && (
                  <div>
                    <span className="block font-label text-label-sm text-outline uppercase">
                      Notes
                    </span>
                    <p className="font-body text-body-sm text-on-surface whitespace-pre-line">
                      {quotation.notes}
                    </p>
                  </div>
                )}
                {quotation.termsAndConditions && (
                  <div>
                    <span className="block font-label text-label-sm text-outline uppercase">
                      Terms &amp; Conditions
                    </span>
                    <p className="font-body text-body-sm text-on-surface-variant whitespace-pre-line">
                      {quotation.termsAndConditions}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>

          {isAdmin && !isLocked && (
            <div className="p-gutter-md border-t border-outline-variant bg-surface-container-low flex items-center justify-between gap-gutter-sm">
              {!confirmDelete ? (
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-error hover:bg-error-container/40"
                  onClick={() => setConfirmDelete(true)}
                >
                  <Trash2 className="w-4 h-4" />
                  <span>Delete Quotation</span>
                </Button>
              ) : (
                <div className="flex items-center justify-between w-full gap-gutter-sm">
                  <span className="font-label text-label-md text-error">
                    Permanently delete {quotation.code}?
                  </span>
                  <div className="flex items-center gap-gutter-xs">
                    <Button size="sm" variant="secondary" onClick={() => setConfirmDelete(false)}>
                      Cancel
                    </Button>
                    <Button
                      size="sm"
                      variant="destructive"
                      loading={busy}
                      onClick={handleDelete}
                    >
                      Confirm Delete
                    </Button>
                  </div>
                </div>
              )}
            </div>
          )}
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
