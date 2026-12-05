'use client';

import React, { useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import * as DropdownMenu from '@radix-ui/react-dropdown-menu';
import {
  ArrowDown,
  ArrowUp,
  CheckSquare,
  Clock,
  FileText,
  GripVertical,
  MoreHorizontal,
  Plus,
  Search,
  Tag,
  Trash2,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { Input } from '@/components/ui/FormControls';
import { NumericBadge } from '@/components/ui/Badge';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { Modal } from '@/components/ui/Modal';
import { PageHeader } from '@/components/ui/PageHeader';
import { useToast } from '@/components/ui/Toast';
import { cn, formatInr } from '@/lib/utils';

export interface ServiceItemDTO {
  id: string;
  name: string;
  price: number | null;
  durationDays: number | null;
  requiredDocuments: string[];
  defaultChecklistSteps: string[];
  sortOrder: number;
  isActive: boolean;
  activeTasks: number;
  totalTasks: number;
}

interface ServiceDraft {
  name: string;
  price: string;
  durationDays: string;
  requiredDocuments: string[];
  defaultChecklistSteps: string[];
}

function emptyDraft(): ServiceDraft {
  return {
    name: '',
    price: '',
    durationDays: '',
    requiredDocuments: [''],
    defaultChecklistSteps: [''],
  };
}

function draftFromService(svc: ServiceItemDTO): ServiceDraft {
  return {
    name: svc.name,
    price: svc.price !== null && svc.price !== undefined ? String(svc.price) : '',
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
          className="inline-flex items-center gap-1 font-label text-label-sm text-primary hover:underline shrink-0"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{addLabel}</span>
        </button>
      </div>
      <div className="space-y-gutter-xs">
        {items.map((item, idx) => (
          <div key={idx} className="flex items-center gap-gutter-xs">
            <span className="w-5 text-right font-mono text-mono-sm text-outline shrink-0">
              {idx + 1}.
            </span>
            <Input
              type="text"
              value={item}
              onChange={(e) =>
                onChange(items.map((v, i) => (i === idx ? e.target.value : v)))
              }
              placeholder={`${placeholderPrefix} ${idx + 1}`}
            />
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
              className="p-1.5 rounded text-outline hover:text-error hover:bg-error-container/30"
            >
              <Trash2 className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}

export function ServicesWorkspaceView({
  initialServices,
}: {
  initialServices: ServiceItemDTO[];
}) {
  const router = useRouter();
  const { showToast } = useToast();

  const [services, setServices] = useState<ServiceItemDTO[]>(initialServices);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [editingService, setEditingService] = useState<ServiceItemDTO | null>(null);
  const [draft, setDraft] = useState<ServiceDraft>(emptyDraft);
  const [saving, setSaving] = useState(false);
  const [deactivateTarget, setDeactivateTarget] = useState<ServiceItemDTO | null>(null);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return services
      .filter((s) => {
        if (statusFilter === 'active' && !s.isActive) return false;
        if (statusFilter === 'inactive' && s.isActive) return false;
        if (q) {
          const hay = [s.name, ...s.requiredDocuments, ...s.defaultChecklistSteps]
            .join(' ')
            .toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => a.sortOrder - b.sortOrder || a.name.localeCompare(b.name));
  }, [services, search, statusFilter]);

  function openCreateDrawer() {
    setEditingService(null);
    setDraft(emptyDraft());
    setDrawerOpen(true);
  }

  function openEditDrawer(svc: ServiceItemDTO) {
    setEditingService(svc);
    setDraft(draftFromService(svc));
    setDrawerOpen(true);
  }

  async function handleSaveService(e: React.FormEvent) {
    e.preventDefault();
    const trimmedName = draft.name.trim();
    if (trimmedName.length < 2) {
      showToast('Service name must be at least 2 characters.', 'error');
      return;
    }

    const parsedPrice = draft.price.trim() === '' ? null : Number(draft.price);
    if (parsedPrice !== null && (Number.isNaN(parsedPrice) || parsedPrice < 0)) {
      showToast('Please enter a valid price in INR (0 or higher).', 'error');
      return;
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

    setSaving(true);
    try {
      const payload = {
        name: trimmedName,
        price: parsedPrice,
        durationDays: parsedDuration,
        requiredDocuments,
        defaultChecklistSteps,
      };

      if (editingService) {
        const res = await fetch(`/api/services/${editingService.id}`, {
          method: 'PATCH',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error?.message || 'Unable to update service.', 'error');
          return;
        }
        setServices((prev) =>
          prev.map((s) =>
            s.id === editingService.id ? { ...s, ...data.service } : s
          )
        );
        setDrawerOpen(false);
        showToast(`Updated "${data.service.name}".`);
      } else {
        const res = await fetch('/api/services', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });
        const data = await res.json();
        if (!res.ok) {
          showToast(data.error?.message || 'Unable to add service.', 'error');
          return;
        }
        setServices((prev) => [...prev, data.service]);
        setDrawerOpen(false);
        showToast(`Added service "${data.service.name}".`);
      }
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  async function toggleServiceActive(svc: ServiceItemDTO) {
    const next = !svc.isActive;
    const res = await fetch(`/api/services/${svc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ isActive: next }),
    });
    if (!res.ok) {
      showToast('Failed to update service status.', 'error');
      return;
    }
    setServices((prev) => prev.map((s) => (s.id === svc.id ? { ...s, isActive: next } : s)));
    showToast(next ? `${svc.name} reactivated.` : `${svc.name} deactivated.`);
    router.refresh();
  }

  async function moveService(svc: ServiceItemDTO, direction: 'UP' | 'DOWN') {
    const res = await fetch(`/api/services/${svc.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ direction }),
    });
    if (!res.ok) {
      showToast('Failed to reorder service.', 'error');
      return;
    }
    const sorted = [...services].sort((a, b) => a.sortOrder - b.sortOrder);
    const idx = sorted.findIndex((s) => s.id === svc.id);
    const swapIdx = direction === 'UP' ? idx - 1 : idx + 1;
    if (swapIdx >= 0 && swapIdx < sorted.length) {
      const tmp = sorted[idx].sortOrder;
      sorted[idx] = { ...sorted[idx], sortOrder: sorted[swapIdx].sortOrder };
      sorted[swapIdx] = { ...sorted[swapIdx], sortOrder: tmp };
      setServices(sorted);
    }
    router.refresh();
  }

  return (
    <>
      <PageHeader
        title="Services"
        badge={<NumericBadge count={filtered.length} />}
        subtitle="Manage NGO service offerings, pricing (INR), turnaround duration, required documents, and task checklists."
        actions={
          <Button onClick={openCreateDrawer}>
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Add Service</span>
          </Button>
        }
      />

      {/* Toolbar */}
      <div className="px-gutter-lg lg:px-gutter-xl py-gutter-sm border-b border-outline-variant bg-surface-container-low flex flex-wrap items-center justify-between gap-gutter-sm">
        <div className="relative w-full sm:w-80">
          <Search
            className="w-4 h-4 text-outline absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search service, required doc, or checklist..."
            aria-label="Search services"
            className="pl-8 pr-gutter-sm"
          />
        </div>

        <select
          aria-label="Filter by status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'inactive')}
          className="px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface text-on-surface font-label text-label-md focus:border-primary focus:ring-1 focus:ring-primary"
        >
          <option value="all">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      {/* Services Directory */}
      <main className="flex-1 bg-surface overflow-x-auto">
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
                <th className="min-w-[230px] px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant">
                  Service Name
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap">
                  Price (INR)
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden sm:table-cell">
                  Duration
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden md:table-cell">
                  Required Documents
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant whitespace-nowrap hidden lg:table-cell">
                  Checklist
                </th>
                <th className="px-gutter-md py-2.5 font-label text-label-md text-on-surface-variant text-right whitespace-nowrap hidden xl:table-cell">
                  Active Tasks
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
              {filtered.map((svc) => (
                <tr
                  key={svc.id}
                  onClick={() => openEditDrawer(svc)}
                  className="hover:bg-surface-container-low cursor-pointer transition-colors duration-state-change"
                >
                  <td className="px-gutter-md py-2.5">
                    <div className="flex items-center gap-gutter-sm">
                      <GripVertical className="w-4 h-4 text-outline shrink-0" aria-hidden="true" />
                      <div className="min-w-0">
                        <span className="font-label text-label-lg text-on-surface block truncate">
                          {svc.name}
                        </span>
                        <span className="font-body text-body-sm text-outline sm:hidden">
                          {svc.durationDays ? `${svc.durationDays}d` : 'No duration'} ·{' '}
                          {svc.requiredDocuments.length} doc(s) ·{' '}
                          {svc.defaultChecklistSteps.length} step(s)
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="px-gutter-md py-2.5 whitespace-nowrap font-label text-label-md text-on-surface tabular-nums">
                    {formatInr(svc.price)}
                  </td>
                  <td className="px-gutter-md py-2.5 whitespace-nowrap hidden sm:table-cell font-body text-body-md text-on-surface-variant tabular-nums">
                    {svc.durationDays ? (
                      <span className="inline-flex items-center gap-1">
                        <Clock className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
                        <span>
                          {svc.durationDays} day{svc.durationDays === 1 ? '' : 's'}
                        </span>
                      </span>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-gutter-md py-2.5 hidden md:table-cell">
                    {svc.requiredDocuments.length === 0 ? (
                      <span className="font-body text-body-sm text-outline">—</span>
                    ) : (
                      <div className="flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant max-w-xs">
                        <FileText className="w-3.5 h-3.5 text-primary shrink-0" aria-hidden="true" />
                        <span className="truncate">
                          {svc.requiredDocuments.length} doc
                          {svc.requiredDocuments.length === 1 ? '' : 's'} ·{' '}
                          {svc.requiredDocuments.slice(0, 2).join(', ')}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="px-gutter-md py-2.5 hidden lg:table-cell">
                    {svc.defaultChecklistSteps.length === 0 ? (
                      <span className="font-body text-body-sm text-outline">—</span>
                    ) : (
                      <div className="flex items-center gap-1.5 font-body text-body-sm text-on-surface-variant">
                        <CheckSquare className="w-3.5 h-3.5 text-success shrink-0" aria-hidden="true" />
                        <span>
                          {svc.defaultChecklistSteps.length} step
                          {svc.defaultChecklistSteps.length === 1 ? '' : 's'}
                        </span>
                      </div>
                    )}
                  </td>
                  <td className="px-gutter-md py-2.5 text-right tabular-nums hidden xl:table-cell font-label text-label-md text-info">
                    {svc.activeTasks}
                  </td>
                  <td className="px-gutter-md py-2.5 whitespace-nowrap">
                    <span
                      className={cn(
                        'inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-full font-label text-label-md',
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
                          className="z-50 w-48 rounded-md bg-surface border border-outline-variant shadow-overlay py-1"
                        >
                          <DropdownMenu.Item
                            onSelect={() => openEditDrawer(svc)}
                            className="px-gutter-md py-1.5 font-body text-body-md text-on-surface hover:bg-surface-container-low cursor-pointer outline-none"
                          >
                            Edit Service
                          </DropdownMenu.Item>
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
                        </DropdownMenu.Content>
                      </DropdownMenu.Portal>
                    </DropdownMenu.Root>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </main>

      {/* Add / Edit Service Slide-Over Drawer */}
      <SlideOverDrawer
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        title={editingService ? `Edit Service · ${editingService.name}` : 'Add Service'}
        subtitle="Define pricing (INR), duration, required NGO documents, and default checklist steps."
      >
        <form onSubmit={handleSaveService} className="space-y-gutter-md">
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

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-md">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Price (₹ INR)
              </label>
              <Input
                type="number"
                min={0}
                step="1"
                value={draft.price}
                onChange={(e) => setDraft({ ...draft, price: e.target.value })}
                placeholder="e.g. 5000"
              />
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
          </div>

          <ServiceStringListField
            label="Required Documents List"
            helperText="Documents needed from the NGO client before/during filing."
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
              {editingService ? 'Save Changes' : 'Add Service'}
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
