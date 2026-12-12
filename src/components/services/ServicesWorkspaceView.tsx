'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { AppLink as Link } from '@/components/ui/AppLink';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Clock,
  Copy,
  Edit,
  FileText,
  GripVertical,
  MoreHorizontal,
  Plus,
  Search,
  Tag,
  Trash2,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { DraftBanner } from '@/components/ui/DraftBanner';
import { Input } from '@/components/ui/FormControls';
import { NumericBadge } from '@/components/ui/Badge';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { useAutoSaveDraft } from '@/lib/use-auto-save-draft';
import { computeServiceFeeTotals, ServiceFeeItemDTO } from '@/lib/services/service-fees';
import { cn, formatInr, formatRequiredDocsMessage, handleRowKeyDown } from '@/lib/utils';
import { fetchJson } from '@/lib/fetch-json';
import {
  QUOTATION_FEE_TYPE_LABELS,
  QuotationFeeType,
} from '@/models/constants';

export interface ServiceItemDTO {
  id: string;
  name: string;
  price: number | null;
  feeStructure?: ServiceFeeItemDTO[];
  durationDays: number | null;
  requiredDocuments: string[];
  defaultChecklistSteps: string[];
  sortOrder: number;
  isActive: boolean;
  activeTasks: number;
  totalTasks: number;
}

interface ServiceFeeDraftItem {
  label: string;
  feeType: QuotationFeeType;
  amount: string;
}

interface ServiceDraft {
  name: string;
  feeItems: ServiceFeeDraftItem[];
  durationDays: string;
  requiredDocuments: string[];
  defaultChecklistSteps: string[];
}

function emptyDraft(): ServiceDraft {
  return {
    name: '',
    feeItems: [{ label: 'Consultancy Fee', feeType: 'PROFESSIONAL', amount: '' }],
    durationDays: '',
    requiredDocuments: [''],
    defaultChecklistSteps: [''],
  };
}

function draftFromService(svc: ServiceItemDTO, nameOverride?: string): ServiceDraft {
  const effectiveFees = computeServiceFeeTotals(svc).items;
  return {
    name: nameOverride ?? svc.name,
    feeItems:
      effectiveFees.length > 0
        ? effectiveFees.map((f) => ({
            label: f.label,
            feeType: f.feeType,
            amount: String(f.amount),
          }))
        : [{ label: 'Consultancy Fee', feeType: 'PROFESSIONAL', amount: '' }],
    durationDays:
      svc.durationDays !== null && svc.durationDays !== undefined ? String(svc.durationDays) : '',
    requiredDocuments: svc.requiredDocuments.length > 0 ? [...svc.requiredDocuments] : [''],
    defaultChecklistSteps:
      svc.defaultChecklistSteps.length > 0 ? [...svc.defaultChecklistSteps] : [''],
  };
}

function ServiceStringListField({
  label,
  helperText,
  items,
  placeholderPrefix,
  addLabel,
  onChange,
}: {
  label: string;
  helperText: string;
  items: string[];
  placeholderPrefix: string;
  addLabel: string;
  onChange: (next: string[]) => void;
}) {
  function moveItem(idx: number, delta: -1 | 1) {
    const nextIdx = idx + delta;
    if (nextIdx < 0 || nextIdx >= items.length) return;
    const copy = [...items];
    const tmp = copy[idx];
    copy[idx] = copy[nextIdx];
    copy[nextIdx] = tmp;
    onChange(copy);
  }

  function handlePaste(idx: number, e: React.ClipboardEvent<HTMLInputElement>) {
    const text = e.clipboardData.getData('text');
    if (!text.includes('\n')) return;
    const lines = text
      .split(/\r?\n/)
      .map((line) => line.replace(/^\s*(?:\d+[.)]\s*|[-*•]\s*)/, '').trim())
      .filter(Boolean);
    if (lines.length <= 1) return;
    e.preventDefault();
    const before = items.slice(0, idx);
    const after = items.slice(idx + 1);
    onChange([...before, ...lines, ...after]);
  }

  return (
    <div className="space-y-gutter-xs">
      <div className="flex items-center justify-between gap-gutter-sm">
        <div>
          <label className="block font-label text-label-md text-on-surface">{label}</label>
          <p className="font-body text-body-sm text-on-surface-variant">{helperText}</p>
        </div>
        <button
          type="button"
          onClick={() => onChange([...items, ''])}
          className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{addLabel}</span>
        </button>
      </div>
      <div className="space-y-gutter-xs">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-1">
            <span className="w-5 text-right font-mono text-mono-sm text-outline shrink-0">
              {idx + 1}.
            </span>
            <Input
              type="text"
              value={item}
              onPaste={(e) => handlePaste(idx, e)}
              onChange={(e) =>
                onChange(items.map((v, i) => (i === idx ? e.target.value : v)))
              }
              placeholder={`${placeholderPrefix} ${idx + 1} (paste multi-line list supported)`}
            />
            <button
              type="button"
              disabled={idx === 0}
              onClick={() => moveItem(idx, -1)}
              aria-label={`Move ${label} item ${idx + 1} up`}
              className="p-1 rounded text-outline hover:text-on-surface disabled:opacity-30"
            >
              <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              disabled={idx === items.length - 1}
              onClick={() => moveItem(idx, 1)}
              aria-label={`Move ${label} item ${idx + 1} down`}
              className="p-1 rounded text-outline hover:text-on-surface disabled:opacity-30"
            >
              <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => {
                if (items.length <= 1) {
                  onChange(['']);
                } else {
                  onChange(items.filter((_, i) => i !== idx));
                }
              }}
              aria-label={`Remove ${label} item ${idx + 1}`}
              className="p-1 rounded text-outline hover:text-error hover:bg-error-container/30"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ServicesWorkspaceView({
  initialServices,
  isAdmin = true,
}: {
  initialServices: ServiceItemDTO[];
  isAdmin?: boolean;
}) {
  const { showToast } = useToast();

  const [services, setServices] = useState<ServiceItemDTO[]>(initialServices);
  useEffect(() => {
    setServices(initialServices);
  }, [initialServices]);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');
  const [sortBy, setSortBy] = useState<'order' | 'name' | 'price' | 'duration' | 'tasks'>('order');

  const [selectedId, setSelectedId] = useState<string | null>(initialServices[0]?.id || null);
  const [mobileInspectorOpen, setMobileInspectorOpen] = useState(false);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItemDTO | null>(null);
  const [draft, setDraft] = useState<ServiceDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<ServiceItemDTO | null>(null);
  const [draggedId, setDraggedId] = useState<string | null>(null);
  const [dragOverId, setDragOverId] = useState<string | null>(null);

  const serviceDraftKey = editingService
    ? `ngo_draft:service:edit:${editingService.id}`
    : 'ngo_draft:service:create';

  const {
    restoredFromDraft: svcDraftRestored,
    draftSavedAt: svcDraftSavedAt,
    discardDraft: discardSvcDraft,
    clearSavedDraft: clearSvcDraft,
  } = useAutoSaveDraft({
    enabled: drawerOpen,
    draftKey: serviceDraftKey,
    value: draft,
    hasUnsavedInput: (val) =>
      editingService !== null ||
      val.name.trim() !== '' ||
      val.feeItems.some((f) => f.amount.trim() !== '') ||
      val.durationDays.trim() !== '' ||
      val.requiredDocuments.some((d) => d.trim() !== '') ||
      val.defaultChecklistSteps.some((s) => s.trim() !== ''),
    onRestore: (saved) => setDraft(saved),
  });

  const canDragReorder =
    isAdmin && sortBy === 'order' && statusFilter === 'all' && search.trim() === '' && !saving;

  const summary = useMemo(() => {
    const total = services.length;
    const active = services.filter((s) => s.isActive).length;
    const inactive = total - active;
    const activeTasks = services.reduce((acc, s) => acc + s.activeTasks, 0);
    return { total, active, inactive, activeTasks };
  }, [services]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = services.filter((s) => {
      if (statusFilter === 'active' && !s.isActive) return false;
      if (statusFilter === 'inactive' && s.isActive) return false;
      if (q) {
        const hay = [s.name, ...s.requiredDocuments, ...s.defaultChecklistSteps]
          .join(' ')
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'name') {
      return [...list].sort((a, b) => a.name.localeCompare(b.name));
    }
    if (sortBy === 'price') {
      return [...list].sort((a, b) => (b.price ?? -1) - (a.price ?? -1) || a.name.localeCompare(b.name));
    }
    if (sortBy === 'duration') {
      return [...list].sort(
        (a, b) =>
          (a.durationDays ?? Number.MAX_SAFE_INTEGER) -
            (b.durationDays ?? Number.MAX_SAFE_INTEGER) || a.name.localeCompare(b.name)
      );
    }
    if (sortBy === 'tasks') {
      return [...list].sort((a, b) => b.activeTasks - a.activeTasks || a.name.localeCompare(b.name));
    }
    return [...list].sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }, [services, search, statusFilter, sortBy]);

  const selectedService = useMemo(
    () =>
      services.find((s) => s.id === selectedId) ||
      filtered[0] ||
      null,
    [services, selectedId, filtered]
  );

  function openCreateDrawer() {
    setEditingService(null);
    setDraft(emptyDraft());
    setDrawerOpen(true);
  }

  function openDuplicateDrawer(svc: ServiceItemDTO) {
    setEditingService(null);
    setDraft(draftFromService(svc, `${svc.name} (Copy)`));
    setDrawerOpen(true);
  }

  function openEditDrawer(svc: ServiceItemDTO) {
    setEditingService(svc);
    setDraft(draftFromService(svc));
    setDrawerOpen(true);
  }

  async function copyRequiredDocs(svc: ServiceItemDTO) {
    if (svc.requiredDocuments.length === 0) {
      showToast(`No required documents listed for "${svc.name}".`, 'info');
      return;
    }
    try {
      await navigator.clipboard.writeText(
        formatRequiredDocsMessage(svc.name, svc.requiredDocuments)
      );
      showToast(`Copied ${svc.requiredDocuments.length} required document(s) for ${svc.name}.`);
    } catch {
      showToast('Unable to copy required documents.', 'error');
    }
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = draft.name.trim();
    if (trimmedName.length < 2) {
      showToast('Service name must be at least 2 characters.', 'error');
      return;
    }

    const parsedFeeItems: ServiceFeeItemDTO[] = [];
    for (const row of draft.feeItems) {
      const hasAmount = row.amount.trim() !== '';
      const hasCustomLabel = row.label.trim() !== '' && row.label.trim() !== 'Consultancy Fee';
      if (!hasAmount && !hasCustomLabel) continue;
      if (!row.label.trim()) {
        showToast('Each fee row must have a fee name.', 'error');
        return;
      }
      const amt = hasAmount ? Number(row.amount) : NaN;
      if (!hasAmount || Number.isNaN(amt) || amt < 0) {
        showToast(`Enter a valid INR amount for "${row.label.trim()}".`, 'error');
        return;
      }
      parsedFeeItems.push({
        label: row.label.trim(),
        feeType: row.feeType,
        amount: Math.round(amt * 100) / 100,
      });
    }

    const parsedDuration =
      draft.durationDays.trim() === '' ? null : Number(draft.durationDays);
    if (
      parsedDuration !== null &&
      (!Number.isInteger(parsedDuration) || parsedDuration < 1)
    ) {
      showToast('Duration must be a whole number of days (1 or more).', 'error');
      return;
    }

    const requiredDocuments = draft.requiredDocuments.map((d) => d.trim()).filter(Boolean);
    const defaultChecklistSteps = draft.defaultChecklistSteps
      .map((s) => s.trim())
      .filter(Boolean);

    const computedTotal =
      parsedFeeItems.length > 0
        ? Math.round(parsedFeeItems.reduce((sum, f) => sum + f.amount, 0) * 100) / 100
        : null;

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        price: computedTotal,
        feeStructure: parsedFeeItems,
        durationDays: parsedDuration,
        requiredDocuments,
        defaultChecklistSteps,
      };

      if (editingService) {
        const data = await fetchJson<{ service: ServiceItemDTO }>(
          `/api/services/${editingService.id}`,
          {
            method: 'PATCH',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
          'Unable to update service.'
        );
        setServices((prev) =>
          prev.map((s) =>
            s.id === editingService.id ? { ...s, ...data.service } : s
          )
        );
        setSelectedId(editingService.id);
        setDrawerOpen(false);
        showToast(`Updated "${data.service.name}".`);
      } else {
        const data = await fetchJson<{ service: ServiceItemDTO }>(
          '/api/services',
          {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload),
          },
          'Unable to add service.'
        );
        setServices((prev) => [...prev, data.service]);
        setSelectedId(data.service.id);
        setDrawerOpen(false);
        showToast(`Added service "${data.service.name}".`);
      }
      clearSvcDraft();
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to save service.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function toggleServiceActive(svc: ServiceItemDTO) {
    if (saving) return;
    const next = !svc.isActive;
    setSaving(true);
    try {
      await fetchJson(
        `/api/services/${svc.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ isActive: next }),
        },
        'Failed to update service status.'
      );
      setServices((prev) => prev.map((s) => (s.id === svc.id ? { ...s, isActive: next } : s)));
      showToast(next ? `${svc.name} reactivated.` : `${svc.name} deactivated.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update service status.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function moveService(svc: ServiceItemDTO, direction: 'UP' | 'DOWN') {
    if (saving) return;
    setSaving(true);
    try {
      await fetchJson(
        `/api/services/${svc.id}`,
        {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ direction }),
        },
        'Failed to reorder service.'
      );
      const sorted = [...services].sort(
        (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
      );
      const idx = sorted.findIndex((s) => s.id === svc.id);
      const swapIdx = direction === 'UP' ? idx - 1 : idx + 1;
      if (idx !== -1 && swapIdx >= 0 && swapIdx < sorted.length) {
        const reordered = [...sorted];
        const [moved] = reordered.splice(idx, 1);
        reordered.splice(swapIdx, 0, moved);
        setServices(reordered.map((item, position) => ({ ...item, sortOrder: position + 1 })));
      }
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to reorder service.', 'error');
    } finally {
      setSaving(false);
    }
  }

  async function handleDropReorder(targetId: string) {
    const sourceId = draggedId;
    setDraggedId(null);
    setDragOverId(null);

    if (!sourceId || sourceId === targetId || !canDragReorder) return;

    const sorted = [...services].sort(
      (a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name)
    );
    const fromIdx = sorted.findIndex((s) => s.id === sourceId);
    const toIdx = sorted.findIndex((s) => s.id === targetId);
    if (fromIdx === -1 || toIdx === -1) return;

    const previousServices = services;
    const reordered = [...sorted];
    const [moved] = reordered.splice(fromIdx, 1);
    reordered.splice(toIdx, 0, moved);
    const optimistic = reordered.map((item, position) => ({
      ...item,
      sortOrder: position + 1,
    }));

    setServices(optimistic);
    setSaving(true);
    try {
      await fetchJson(
        '/api/services/reorder',
        {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ orderedIds: optimistic.map((s) => s.id) }),
        },
        'Failed to save service order.'
      );
      showToast('Service order updated.');
    } catch (err) {
      setServices(previousServices);
      showToast(err instanceof Error ? err.message : 'Failed to save service order.', 'error');
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <div className="flex flex-col lg:shrink-0 lg:h-screen lg:max-h-screen lg:overflow-hidden">
        <PageHeader
        title="Services"
        badge={<NumericBadge count={filtered.length} />}
        subtitle={
          <span className="tabular-nums">
            {summary.active} active · {summary.inactive} inactive · {summary.activeTasks} active tasks
          </span>
        }
        actions={
          isAdmin ? (
            <Button onClick={openCreateDrawer}>
              <Plus className="w-4 h-4" aria-hidden="true" />
              <span>Add Service</span>
            </Button>
          ) : undefined
        }
      />

      {/* Toolbar */}
      <div className="px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm shrink-0">
        <div className="relative w-full sm:w-80">
          <Search
            className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            controlSize="sm"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search service, required doc, or checklist..."
            aria-label="Search services"
            className="pl-8 pr-gutter-sm text-body-md"
          />
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm">
          <select
            aria-label="Filter by status"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
            className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="all">All Status ({summary.total})</option>
            <option value="active">Active ({summary.active})</option>
            <option value="inactive">Inactive ({summary.inactive})</option>
          </select>

          <select
            aria-label="Sort services"
            value={sortBy}
            onChange={(e) =>
              setSortBy(e.target.value as 'order' | 'name' | 'price' | 'duration' | 'tasks')
            }
            className="pl-gutter-sm pr-7 py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
          >
            <option value="order">Sort: Custom Order</option>
            <option value="name">Sort: Name (A–Z)</option>
            <option value="price">Sort: Fee (High–Low)</option>
            <option value="duration">Sort: Duration (Shortest)</option>
            <option value="tasks">Sort: Active Tasks</option>
          </select>
          {isAdmin && (
            <span className="font-body text-body-sm text-outline hidden md:inline">
              {canDragReorder
                ? 'Drag rows to reorder'
                : 'Clear filters & use Custom Order to drag'}
            </span>
          )}
        </div>
      </div>

      {/* Split View: Directory Table + Right Inspection Panel */}
      <main className="flex-1 min-h-0 min-w-0 flex lg:overflow-hidden relative">
        <div className="flex-1 min-w-0 min-h-0 lg:h-full overflow-auto bg-surface">
          {filtered.length === 0 ? (
            <div className="p-section text-center space-y-gutter-md max-w-md mx-auto">
              <div className="w-10 h-10 rounded-full bg-surface-container text-on-surface-variant flex items-center justify-center mx-auto">
                <Tag className="w-5 h-5" />
              </div>
              <div className="space-y-gutter-xs">
                <p className="font-headline text-headline-sm text-on-surface">
                  {services.length === 0 ? 'No services configured yet' : 'No matching services'}
                </p>
                <p className="font-body text-body-md text-on-surface-variant">
                  {services.length === 0
                    ? 'Add your first NGO service template with pricing, duration, required documents, and checklist steps.'
                    : 'Try clearing your search or status filter.'}
                </p>
              </div>
              {services.length === 0 ? (
                <Button onClick={openCreateDrawer}>
                  <Plus className="w-4 h-4" />
                  <span>Add Service</span>
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  onClick={() => {
                    setSearch('');
                    setStatusFilter('all');
                  }}
                >
                  Clear filters
                </Button>
              )}
            </div>
          ) : (
            <table className="w-full border-collapse text-left">
              <thead className="bg-surface-container-low border-b border-outline-variant sticky top-0 z-10">
                <tr>
                  <th className="min-w-[150px] px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                    Service Name
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                    Price (INR)
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden xl:table-cell">
                    Duration
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden 2xl:table-cell text-right">
                    Req. Docs
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden 2xl:table-cell text-right">
                    Checklist
                  </th>
                  <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                    Status
                  </th>
                  <th className="px-gutter-sm py-gutter-sm text-right w-10">
                    <span className="sr-only">Actions</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-outline-variant">
                {filtered.map((svc) => {
                  const isSelected = selectedService?.id === svc.id;
                  const isDragging = draggedId === svc.id;
                  const isDragTarget = dragOverId === svc.id && draggedId !== svc.id;
                  return (
                    <tr
                      key={svc.id}
                      tabIndex={0}
                      draggable={canDragReorder}
                      onDragStart={(e) => {
                        if (!canDragReorder) return;
                        setDraggedId(svc.id);
                        e.dataTransfer.effectAllowed = 'move';
                        e.dataTransfer.setData('text/plain', svc.id);
                      }}
                      onDragOver={(e) => {
                        if (!canDragReorder || !draggedId || draggedId === svc.id) return;
                        e.preventDefault();
                        e.dataTransfer.dropEffect = 'move';
                        if (dragOverId !== svc.id) {
                          setDragOverId(svc.id);
                        }
                      }}
                      onDragLeave={() => {
                        if (dragOverId === svc.id) {
                          setDragOverId(null);
                        }
                      }}
                      onDrop={(e) => {
                        if (!canDragReorder) return;
                        e.preventDefault();
                        handleDropReorder(svc.id);
                      }}
                      onDragEnd={() => {
                        setDraggedId(null);
                        setDragOverId(null);
                      }}
                      onClick={() => {
                        setSelectedId(svc.id);
                        setMobileInspectorOpen(true);
                      }}
                      onKeyDown={(e) =>
                        handleRowKeyDown(e, () => {
                          setSelectedId(svc.id);
                          setMobileInspectorOpen(true);
                        })
                      }
                      className={cn(
                        'cursor-pointer transition-colors duration-state-change focus-visible:outline-none focus-visible:bg-surface-container-low',
                        isSelected ? 'bg-primary-container/35' : 'hover:bg-surface-container-low',
                        isDragging && 'opacity-50 bg-surface-container',
                        isDragTarget && 'border-t-2 border-t-primary bg-primary-container/15'
                      )}
                    >
                      <td className="px-gutter-md py-2.5 max-w-[260px]">
                        <div className="flex items-center gap-gutter-sm min-w-0">
                          {isAdmin && (
                            <span
                              title={
                                canDragReorder
                                  ? 'Drag to reorder'
                                  : 'Switch to Custom Order and clear filters to drag'
                              }
                              className={cn(
                                'shrink-0 inline-flex items-center',
                                canDragReorder
                                  ? 'cursor-grab active:cursor-grabbing text-on-surface-variant'
                                  : 'text-outline/50'
                              )}
                            >
                              <GripVertical className="w-4 h-4" aria-hidden="true" />
                            </span>
                          )}
                          <div className="min-w-0">
                            <span className="font-label text-label-lg text-on-surface block truncate">
                              {svc.name}
                            </span>
                            <span className="font-body text-body-sm text-outline block truncate">
                              {svc.activeTasks} active task{svc.activeTasks === 1 ? '' : 's'}
                              {svc.durationDays ? ` · ${svc.durationDays}d` : ''}
                              {svc.requiredDocuments.length > 0 &&
                                ` · ${svc.requiredDocuments.length} doc${svc.requiredDocuments.length === 1 ? '' : 's'}`}
                              {svc.defaultChecklistSteps.length > 0 &&
                                ` · ${svc.defaultChecklistSteps.length} step${svc.defaultChecklistSteps.length === 1 ? '' : 's'}`}
                            </span>
                          </div>
                        </div>
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap font-label text-label-md text-on-surface tabular-nums">
                        {(() => {
                          const feeTotals = computeServiceFeeTotals(svc);
                          return (
                            <div>
                              <span>{formatInr(feeTotals.total)}</span>
                              {feeTotals.items.length > 1 && (
                                <span className="block font-body text-body-sm text-outline">
                                  {feeTotals.items.length} fee components
                                </span>
                              )}
                            </div>
                          );
                        })()}
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap hidden xl:table-cell font-body text-body-md text-on-surface-variant tabular-nums">
                        {svc.durationDays
                          ? `${svc.durationDays} day${svc.durationDays === 1 ? '' : 's'}`
                          : '—'}
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap hidden 2xl:table-cell text-right tabular-nums font-body text-body-md text-on-surface-variant">
                        {svc.requiredDocuments.length}
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap hidden 2xl:table-cell text-right tabular-nums font-body text-body-md text-on-surface-variant">
                        {svc.defaultChecklistSteps.length}
                      </td>
                      <td className="px-gutter-md py-2.5 whitespace-nowrap">
                        <span
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full font-label text-label-sm',
                            svc.isActive
                              ? 'bg-success-container text-on-success-container'
                              : 'bg-surface-container text-on-surface-variant'
                          )}
                        >
                          <span
                            className={cn(
                              'w-1.5 h-1.5 rounded-full',
                              svc.isActive ? 'bg-success' : 'bg-outline'
                            )}
                          />
                          {svc.isActive ? 'Active' : 'Inactive'}
                        </span>
                      </td>
                      <td
                        className="px-gutter-sm py-gutter-sm text-right"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <DropdownMenu.Root>
                          <DropdownMenu.Trigger asChild>
                            <button
                              type="button"
                              aria-label={`Actions for ${svc.name}`}
                              className="inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
                            >
                              <MoreHorizontal className="w-4 h-4" />
                            </button>
                          </DropdownMenu.Trigger>
                          <DropdownMenu.Portal>
                            <DropdownMenu.Content
                              align="end"
                              className="z-50 w-52 rounded-md bg-surface border border-outline-variant shadow-overlay py-1"
                            >
                              {svc.isActive && (
                                <DropdownMenu.Item asChild>
                                  <Link
                                    href={`/tasks/new?serviceId=${svc.id}`}
                                    className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-primary hover:bg-surface-container-low outline-none"
                                  >
                                    <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Create Task</span>
                                  </Link>
                                </DropdownMenu.Item>
                              )}
                              <DropdownMenu.Item
                                onSelect={() => copyRequiredDocs(svc)}
                                className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                              >
                                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                                <span>Copy Required Docs</span>
                              </DropdownMenu.Item>
                              {isAdmin && (
                                <>
                                  <DropdownMenu.Item
                                    onSelect={() => openEditDrawer(svc)}
                                    className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                  >
                                    <Edit className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Edit Service</span>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Item
                                    onSelect={() => openDuplicateDrawer(svc)}
                                    className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                  >
                                    Duplicate Service
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Separator className="my-1 border-t border-outline-variant" />
                                  <DropdownMenu.Item
                                    onSelect={() => moveService(svc, 'UP')}
                                    className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Move Up</span>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Item
                                    onSelect={() => moveService(svc, 'DOWN')}
                                    className="flex items-center gap-1.5 px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" aria-hidden="true" />
                                    <span>Move Down</span>
                                  </DropdownMenu.Item>
                                  <DropdownMenu.Separator className="my-1 border-t border-outline-variant" />
                                  <DropdownMenu.Item
                                    onSelect={() => {
                                      if (svc.isActive) {
                                        setDeactivateTarget(svc);
                                      } else {
                                        toggleServiceActive(svc);
                                      }
                                    }}
                                    className={cn(
                                      'px-gutter-md py-1.5 font-body text-body-md cursor-pointer outline-none',
                                      svc.isActive
                                        ? 'text-error hover:bg-error-container/40'
                                        : 'text-success hover:bg-success-container/40'
                                    )}
                                  >
                                    {svc.isActive ? 'Deactivate Service' : 'Activate Service'}
                                  </DropdownMenu.Item>
                                </>
                              )}
                            </DropdownMenu.Content>
                          </DropdownMenu.Portal>
                        </DropdownMenu.Root>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Right Inspection Panel */}
        {selectedService && (
          <>
            {mobileInspectorOpen && (
              <div
                className="fixed inset-0 z-30 bg-black/40 lg:hidden"
                onClick={() => setMobileInspectorOpen(false)}
                aria-hidden="true"
              />
            )}

            <aside
              aria-label="Service details preview"
              className={cn(
                'w-full max-w-[440px] lg:w-[360px] xl:w-[410px] 2xl:w-[440px] shrink-0 border-l border-outline-variant bg-surface overflow-y-auto flex-col',
                mobileInspectorOpen
                  ? 'fixed inset-y-0 right-0 z-40 flex shadow-overlay lg:static lg:z-auto lg:h-full lg:shadow-none'
                  : 'hidden lg:flex lg:h-full'
              )}
            >
              <div className="px-gutter-lg py-gutter-md border-b border-outline-variant flex items-center justify-between gap-gutter-sm">
                <div className="flex items-center gap-gutter-sm min-w-0">
                  <span
                    className={cn(
                      'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-sm',
                      selectedService.isActive
                        ? 'bg-success-container text-on-success-container'
                        : 'bg-surface-container text-on-surface-variant'
                    )}
                  >
                    {selectedService.isActive ? 'Active' : 'Inactive'}
                  </span>
                  <span className="font-body text-body-sm text-outline tabular-nums">
                    {selectedService.activeTasks} active / {selectedService.totalTasks} total tasks
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileInspectorOpen(false)}
                  aria-label="Close service preview"
                  className="lg:hidden inline-flex items-center justify-center w-7 h-7 rounded text-on-surface-variant hover:bg-surface-container"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="p-gutter-lg space-y-gutter-lg flex-1">
                <div>
                  <h2 className="font-headline text-headline-md text-on-surface">
                    {selectedService.name}
                  </h2>
                </div>

                {/* Quick Metrics */}
                {(() => {
                  const feeTotals = computeServiceFeeTotals(selectedService);
                  return (
                    <div className="space-y-gutter-sm">
                      <dl className="grid grid-cols-2 gap-gutter-md p-gutter-md rounded border border-outline-variant bg-surface-container-low">
                        <div>
                          <dt className="font-label text-label-md text-on-surface-variant">
                            Total Fee (INR)
                          </dt>
                          <dd className="font-headline text-headline-md text-on-surface mt-0.5 tabular-nums">
                            {formatInr(feeTotals.total)}
                          </dd>
                        </div>
                        <div>
                          <dt className="font-label text-label-md text-on-surface-variant">
                            Turnaround Duration
                          </dt>
                          <dd className="font-headline text-headline-md text-on-surface mt-0.5 tabular-nums flex items-center gap-1.5">
                            <Clock className="w-4 h-4 text-on-surface-variant" aria-hidden="true" />
                            <span>
                              {selectedService.durationDays
                                ? `${selectedService.durationDays} day${selectedService.durationDays === 1 ? '' : 's'}`
                                : '—'}
                            </span>
                          </dd>
                        </div>
                      </dl>

                      {feeTotals.items.length > 0 && (
                        <div className="rounded border border-outline-variant bg-surface divide-y divide-outline-variant">
                          {feeTotals.items.map((fee, idx) => (
                            <div
                              key={idx}
                              className="px-gutter-md py-1.5 flex items-center justify-between gap-2 text-body-sm"
                            >
                              <div className="flex items-center gap-1.5 min-w-0">
                                <span className="font-body text-on-surface truncate">
                                  {fee.label}
                                </span>
                                <span
                                  className={cn(
                                    'px-1.5 py-0.5 rounded font-label text-[11px] shrink-0',
                                    fee.feeType === 'STATUTORY'
                                      ? 'bg-warning-container text-on-warning-container'
                                      : 'bg-primary-container text-on-primary-container'
                                  )}
                                >
                                  {QUOTATION_FEE_TYPE_LABELS[fee.feeType]}
                                </span>
                              </div>
                              <span className="font-label text-on-surface tabular-nums shrink-0">
                                {formatInr(fee.amount)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })()}

                {/* Primary Workflow Actions */}
                <div className="flex flex-wrap items-center gap-gutter-sm">
                  {selectedService.isActive && (
                    <Link
                      href={`/tasks/new?serviceId=${selectedService.id}`}
                      className="inline-flex items-center gap-1.5 px-gutter-md py-1.5 rounded bg-primary text-on-primary font-label text-label-md hover:opacity-90"
                    >
                      <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Create Task</span>
                    </Link>
                  )}
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => copyRequiredDocs(selectedService)}
                  >
                    <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Copy Req. Docs</span>
                  </Button>
                  {isAdmin && (
                    <>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        onClick={() => openEditDrawer(selectedService)}
                      >
                        <Edit className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit</span>
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => openDuplicateDrawer(selectedService)}
                      >
                        <span>Duplicate</span>
                      </Button>
                    </>
                  )}
                </div>

                {/* Required Documents Full List */}
                <div className="space-y-gutter-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 font-label text-label-md text-on-surface">
                      <FileText className="w-4 h-4 text-primary" aria-hidden="true" />
                      <span>Required Documents ({selectedService.requiredDocuments.length})</span>
                    </div>
                  </div>
                  {selectedService.requiredDocuments.length === 0 ? (
                    <p className="font-body text-body-sm text-outline rounded border border-dashed border-outline-variant p-gutter-md">
                      No required documents configured yet. Click Edit to add documents.
                    </p>
                  ) : (
                    <ol className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface">
                      {selectedService.requiredDocuments.map((doc, idx) => (
                        <li
                          key={idx}
                          className="px-gutter-md py-2 flex items-start gap-2 font-body text-body-md text-on-surface"
                        >
                          <span className="font-mono text-mono-sm text-outline mt-0.5">
                            {idx + 1}.
                          </span>
                          <span>{doc}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>

                {/* Checklist Steps Full List */}
                <div className="space-y-gutter-xs">
                  <div className="flex items-center gap-1.5 font-label text-label-md text-on-surface">
                    <CheckSquare className="w-4 h-4 text-success" aria-hidden="true" />
                    <span>Checklist Steps ({selectedService.defaultChecklistSteps.length})</span>
                  </div>
                  {selectedService.defaultChecklistSteps.length === 0 ? (
                    <p className="font-body text-body-sm text-outline rounded border border-dashed border-outline-variant p-gutter-md">
                      No checklist steps configured yet. Click Edit to add template steps.
                    </p>
                  ) : (
                    <ol className="divide-y divide-outline-variant rounded border border-outline-variant bg-surface">
                      {selectedService.defaultChecklistSteps.map((step, idx) => (
                        <li
                          key={idx}
                          className="px-gutter-md py-2 flex items-start gap-2 font-body text-body-md text-on-surface"
                        >
                          <span className="font-mono text-mono-sm text-outline mt-0.5">
                            {idx + 1}.
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              </div>
            </aside>
          </>
        )}
      </main>
      </div>

      {/* Add / Edit / Duplicate Service Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editingService ? `Edit Service · ${editingService.name}` : 'Add Service'}
        subtitle="Define pricing (INR), duration, required NGO documents, and default checklist steps."
      >
        <form onSubmit={handleSaveService} className="space-y-gutter-md">
          <DraftBanner
            restoredFromDraft={svcDraftRestored}
            savedAt={svcDraftSavedAt}
            onDiscard={() =>
              discardSvcDraft(() =>
                setDraft(editingService ? draftFromService(editingService) : emptyDraft())
              )
            }
          />
          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Service Name <span className="text-error">*</span>
            </label>
            <Input
              type="text"
              required
              autoFocus
              value={draft.name}
              onChange={(e) => setDraft({ ...draft, name: e.target.value })}
              placeholder="e.g. 12A Permanent Registration"
            />
          </div>

          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="block font-label text-label-md text-on-surface">
                  Fee Breakdown &amp; Total (₹ INR)
                </span>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Add consultancy, govt/statutory, stamp duty, or misc fee items.
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      feeItems: [
                        ...prev.feeItems,
                        { label: 'Consultancy Fee', feeType: 'PROFESSIONAL', amount: '' },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant bg-surface hover:border-primary font-label text-label-sm text-on-surface transition-colors"
                >
                  <Plus className="w-3 h-3 text-primary" />
                  <span>Professional</span>
                </button>
                <button
                  type="button"
                  onClick={() =>
                    setDraft((prev) => ({
                      ...prev,
                      feeItems: [
                        ...prev.feeItems,
                        { label: 'Govt. / Statutory Fee', feeType: 'STATUTORY', amount: '' },
                      ],
                    }))
                  }
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-outline-variant bg-surface hover:border-warning font-label text-label-sm text-on-surface transition-colors"
                >
                  <Plus className="w-3 h-3 text-warning" />
                  <span>Statutory / Govt</span>
                </button>
              </div>
            </div>

            <div className="rounded-md border border-outline-variant bg-surface overflow-hidden">
              {draft.feeItems.length === 0 ? (
                <div className="px-3 py-3 text-center font-body text-body-sm text-on-surface-variant">
                  No fee items yet. Use <span className="font-medium text-on-surface">+ Professional</span> or{' '}
                  <span className="font-medium text-on-surface">+ Statutory / Govt</span> above.
                </div>
              ) : (
                <>
                  <div className="bg-surface-container-low/70 border-b border-outline-variant px-2.5 py-1.5 flex items-center gap-2 font-label text-[11px] uppercase tracking-wider text-on-surface-variant">
                    <span className="flex-1 min-w-0">Fee Item</span>
                    <span className="w-[98px] shrink-0 text-center">Category</span>
                    <span className="w-[100px] shrink-0 text-right">Amount</span>
                    <span className="w-6 shrink-0" />
                  </div>
                  <div className="divide-y divide-outline-variant/60">
                    {draft.feeItems.map((fee, idx) => (
                      <div
                        key={idx}
                        className="px-2.5 py-2 flex items-center gap-2 hover:bg-surface-container-low/30 transition-colors"
                      >
                        <div className="flex-1 min-w-0">
                          <input
                            type="text"
                            aria-label={`Fee name for row ${idx + 1}`}
                            value={fee.label}
                            onChange={(e) => {
                              const next = [...draft.feeItems];
                              next[idx] = { ...fee, label: e.target.value };
                              setDraft({ ...draft, feeItems: next });
                            }}
                            placeholder="e.g. Stamp Duty"
                            className="w-full px-2 py-1 rounded border border-outline-variant/70 bg-surface font-body text-body-sm text-on-surface placeholder:text-outline focus:border-primary focus:outline-none"
                          />
                        </div>

                        <div
                          role="group"
                          aria-label={`Fee category for row ${idx + 1}`}
                          className="w-[98px] shrink-0 inline-flex rounded border border-outline-variant bg-surface-container-low p-0.5"
                        >
                          {(
                            [
                              { value: 'PROFESSIONAL', shortLabel: 'Prof', title: 'Professional Fee' },
                              { value: 'STATUTORY', shortLabel: 'Govt', title: 'Statutory / Govt Fee' },
                            ] as const
                          ).map((opt) => {
                            const active = fee.feeType === opt.value;
                            return (
                              <button
                                key={opt.value}
                                type="button"
                                title={opt.title}
                                aria-pressed={active}
                                onClick={() => {
                                  const next = [...draft.feeItems];
                                  const trimmed = fee.label.trim();
                                  const shouldSwapDefault =
                                    trimmed === '' ||
                                    trimmed === 'Consultancy Fee' ||
                                    trimmed === 'Govt. / Statutory Fee';
                                  const nextLabel = shouldSwapDefault
                                    ? opt.value === 'STATUTORY'
                                      ? 'Govt. / Statutory Fee'
                                      : 'Consultancy Fee'
                                    : fee.label;
                                  next[idx] = {
                                    ...fee,
                                    feeType: opt.value,
                                    label: nextLabel,
                                  };
                                  setDraft({ ...draft, feeItems: next });
                                }}
                                className={cn(
                                  'flex-1 py-1 rounded-[3px] font-label text-[11px] leading-none transition-colors',
                                  active
                                    ? opt.value === 'STATUTORY'
                                      ? 'bg-warning-container text-on-warning-container font-medium shadow-2xs'
                                      : 'bg-primary-container text-on-primary-container font-medium shadow-2xs'
                                    : 'text-on-surface-variant hover:text-on-surface'
                                )}
                              >
                                {opt.shortLabel}
                              </button>
                            );
                          })}
                        </div>

                        <div className="w-[100px] shrink-0 relative">
                          <span className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 font-body text-body-sm text-on-surface-variant">
                            ₹
                          </span>
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Amount for row ${idx + 1}`}
                            value={fee.amount}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/[^0-9]/g, '');
                              const next = [...draft.feeItems];
                              next[idx] = { ...fee, amount: cleaned };
                              setDraft({ ...draft, feeItems: next });
                            }}
                            placeholder="0"
                            className="w-full pl-5 pr-2 py-1 rounded border border-outline-variant/70 bg-surface text-right font-body text-body-sm text-on-surface tabular-nums placeholder:text-outline focus:border-primary focus:outline-none"
                          />
                        </div>

                        <button
                          type="button"
                          aria-label={`Remove fee row ${idx + 1}`}
                          onClick={() =>
                            setDraft((prev) => ({
                              ...prev,
                              feeItems: prev.feeItems.filter((_, i) => i !== idx),
                            }))
                          }
                          className="w-6 h-7 shrink-0 inline-flex items-center justify-center rounded text-outline hover:text-error hover:bg-error-container/30 transition-colors"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {(() => {
                const liveTotals = draft.feeItems.reduce(
                  (acc, f) => {
                    const amt = f.amount.trim() === '' ? 0 : Math.max(0, Number(f.amount) || 0);
                    if (f.feeType === 'STATUTORY') acc.statutory += amt;
                    else acc.professional += amt;
                    return acc;
                  },
                  { professional: 0, statutory: 0 }
                );
                const total = liveTotals.professional + liveTotals.statutory;
                return (
                  <div className="bg-surface-container-low/80 border-t border-outline-variant px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-body-sm">
                    <div className="flex flex-wrap items-center gap-3 text-on-surface-variant tabular-nums">
                      <span>Prof: {formatInr(liveTotals.professional)}</span>
                      <span className="text-outline-variant">·</span>
                      <span>Statutory / Govt: {formatInr(liveTotals.statutory)}</span>
                    </div>
                    <div className="font-label text-label-lg text-on-surface tabular-nums">
                      Total: {total > 0 ? formatInr(total) : '—'}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>

          <div className="space-y-1">
            <label className="block font-label text-label-md text-on-surface">
              Duration (Days)
            </label>
            <Input
              type="number"
              min={1}
              step="1"
              value={draft.durationDays}
              onChange={(e) => setDraft({ ...draft, durationDays: e.target.value })}
              placeholder="e.g. 15"
            />
            <p className="font-body text-body-sm text-on-surface-variant">
              Used to suggest task due dates automatically.
            </p>
          </div>

          <ServiceStringListField
            label="Required Documents List"
            helperText="Documents needed from the NGO client (supports pasting multiple lines)."
            items={draft.requiredDocuments}
            placeholderPrefix="Required document"
            addLabel="Add Document"
            onChange={(requiredDocuments) => setDraft({ ...draft, requiredDocuments })}
          />

          <ServiceStringListField
            label="Checklist Steps"
            helperText="Auto-loaded into tasks created under this service."
            items={draft.defaultChecklistSteps}
            placeholderPrefix="Checklist step"
            addLabel="Add Step"
            onChange={(defaultChecklistSteps) => setDraft({ ...draft, defaultChecklistSteps })}
          />

          <div className="pt-gutter-md border-t border-outline-variant flex justify-end gap-gutter-sm">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDrawerOpen(false)}
              disabled={saving}
            >
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {editingService ? 'Save Changes' : 'Save Service'}
            </Button>
          </div>
        </form>
      </SlideOverDrawer>

      {/* Deactivate Confirmation Modal */}
      <Modal
        open={Boolean(deactivateTarget)}
        onOpenChange={(o) => !o && setDeactivateTarget(null)}
        title="Deactivate Service"
        description={
          deactivateTarget
            ? `Are you sure you want to deactivate "${deactivateTarget.name}"? Existing tasks keep their history, and the service will be hidden from new task creation.`
            : ''
        }
      >
        <div className="flex justify-end gap-gutter-sm pt-gutter-sm">
          <Button type="button" variant="secondary" onClick={() => setDeactivateTarget(null)}>
            Cancel
          </Button>
          <Button
            variant="destructive"
            onClick={async () => {
              const target = deactivateTarget;
              setDeactivateTarget(null);
              if (target) await toggleServiceActive(target);
            }}
          >
            Deactivate Service
          </Button>
        </div>
      </Modal>
    </>
  );
}
