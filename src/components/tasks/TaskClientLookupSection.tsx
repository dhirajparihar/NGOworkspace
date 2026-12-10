'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Building2,
  CalendarDays,
  Check,
  Mail,
  MapPin,
  Phone,
  Search,
  UserPlus,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import { cn, formatDate } from '@/lib/utils';
import { ClientType, MP_CITIES, ORG_TYPE_LABELS, OrgType } from '@/models/constants';

export interface SelectOptionDTO {
  id: string;
  label: string;
  clientType?: ClientType;
  orgType?: OrgType;
  registrationNumber?: string;
  organizationRegDate?: string | null;
  contactPerson?: string;
  phone?: string;
  email?: string;
  city?: string;
  notes?: string;
}

export function TaskClientLookupSection({
  clientOptions,
  selectedClientId,
  onSelectClient,
  onClientAdded,
  onOpenFullClientModal,
  readOnly = false,
}: {
  clientOptions: SelectOptionDTO[];
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  onClientAdded: (created: SelectOptionDTO) => void;
  onOpenFullClientModal: () => void;
  readOnly?: boolean;
}) {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [changingSelection, setChangingSelection] = useState(false);

  const [leadFormOpen, setLeadFormOpen] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [leadForm, setLeadForm] = useState({
    contactPerson: '',
    phone: '',
    city: '',
    name: '',
    orgType: '' as '' | OrgType,
    registrationNumber: '',
    organizationRegDate: '',
  });

  const searchContainerRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    function handleOutsideClick(e: MouseEvent) {
      if (
        searchContainerRef.current &&
        !searchContainerRef.current.contains(e.target as Node)
      ) {
        setDropdownOpen(false);
      }
    }
    function handleKeyDown(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        setDropdownOpen(false);
        setChangingSelection(false);
      }
    }
    document.addEventListener('mousedown', handleOutsideClick);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const selectedClient = useMemo(
    () => clientOptions.find((c) => c.id === selectedClientId) || null,
    [clientOptions, selectedClientId]
  );

  const filteredClients = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return clientOptions.slice(0, 12);
    return clientOptions
      .filter((c) => {
        const hay = [
          c.label,
          c.contactPerson || '',
          c.phone || '',
          c.registrationNumber || '',
          c.city || '',
          c.email || '',
        ]
          .join(' ')
          .toLowerCase();
        return hay.includes(q);
      })
      .slice(0, 20);
  }, [clientOptions, searchQuery]);

  async function handleSaveLead(e: React.FormEvent) {
    e.preventDefault();
    if (leadForm.contactPerson.trim().length < 2) {
      showToast('Please enter the contact person name (min 2 characters).', 'error');
      return;
    }
    if (!leadForm.phone.trim()) {
      showToast('Please enter the mobile number.', 'error');
      return;
    }
    if (!leadForm.city.trim()) {
      showToast('Please enter the city.', 'error');
      return;
    }

    setSavingLead(true);
    try {
      const res = await fetch('/api/clients', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          clientType: 'LEAD',
          contactPerson: leadForm.contactPerson.trim(),
          phone: leadForm.phone.trim(),
          city: leadForm.city.trim(),
          name: leadForm.name.trim(),
          orgType: leadForm.orgType || 'TRUST',
          registrationNumber: leadForm.registrationNumber.trim(),
          organizationRegDate: leadForm.organizationRegDate || null,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        showToast(data.error?.message || 'Unable to save lead.', 'error');
        return;
      }

      const c = data.client;
      const createdDto: SelectOptionDTO = {
        id: c.id,
        label: c.name,
        clientType: c.clientType || 'LEAD',
        orgType: c.orgType,
        registrationNumber: c.registrationNumber || '',
        organizationRegDate: c.organizationRegDate || null,
        contactPerson: c.contactPerson || '',
        phone: c.phone || '',
        email: c.email || '',
        city: c.city || '',
        notes: c.notes || '',
      };

      onClientAdded(createdDto);
      onSelectClient(createdDto.id);
      setLeadFormOpen(false);
      setChangingSelection(false);
      setDropdownOpen(false);
      setSearchQuery('');
      setLeadForm({
        contactPerson: '',
        phone: '',
        city: '',
        name: '',
        orgType: '',
        registrationNumber: '',
        organizationRegDate: '',
      });
      showToast(`Lead "${createdDto.label}" saved.`);
    } catch {
      showToast('Network error while saving lead.', 'error');
    } finally {
      setSavingLead(false);
    }
  }

  const showSearchBox = !readOnly && (!selectedClient || changingSelection) && !leadFormOpen;

  return (
    <div className="space-y-gutter-sm">
      <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
        <label className="block font-label text-label-lg text-on-surface">
          Client / Lead <span className="text-error">*</span>
        </label>
        {!readOnly && (
          <button
            type="button"
            onClick={() => {
              setLeadFormOpen((v) => !v);
              setDropdownOpen(false);
              setChangingSelection(false);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-primary/30 bg-primary-container/25 font-label text-label-sm text-primary hover:bg-primary-container/45 transition-colors"
          >
            {leadFormOpen ? (
              <>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Cancel New Lead</span>
              </>
            ) : (
              <>
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Lead</span>
              </>
            )}
          </button>
        )}
      </div>

      {/* Inline New Lead Form */}
      {leadFormOpen && !readOnly && (
        <div className="rounded-lg border border-primary/35 bg-surface-container-low/70 p-gutter-md space-y-gutter-md">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="font-headline text-headline-sm text-on-surface">New Lead Details</h3>
              <p className="font-body text-body-sm text-on-surface-variant">
                Fill person name, mobile, and city. NGO details below are optional.
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenFullClientModal}
              className="inline-flex items-center gap-1 font-label text-label-sm text-on-surface-variant hover:text-primary hover:underline shrink-0"
            >
              <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Full Client Form</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Person Name <span className="text-error">*</span>
              </label>
              <input
                type="text"
                value={leadForm.contactPerson}
                onChange={(e) => setLeadForm({ ...leadForm, contactPerson: e.target.value })}
                placeholder="e.g. Rajesh Verma"
                className="w-full px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                Mobile No. <span className="text-error">*</span>
              </label>
              <input
                type="tel"
                value={leadForm.phone}
                onChange={(e) => setLeadForm({ ...leadForm, phone: e.target.value })}
                placeholder="e.g. 9826012345"
                className="w-full px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="block font-label text-label-md text-on-surface">
                City <span className="text-error">*</span>
              </label>
              <input
                type="text"
                list="lead-mp-cities"
                value={leadForm.city}
                onChange={(e) => setLeadForm({ ...leadForm, city: e.target.value })}
                placeholder="e.g. Indore"
                className="w-full px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
              />
              <datalist id="lead-mp-cities">
                {MP_CITIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
          </div>

          <div className="pt-2 border-t border-outline-variant/70 space-y-2">
            <span className="block font-label text-label-sm text-outline">
              Optional NGO Information
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-sm">
              <input
                type="text"
                aria-label="NGO Name (Optional)"
                value={leadForm.name}
                onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                placeholder="NGO Name"
                className="w-full px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
              />

              <select
                aria-label="NGO Type (Optional)"
                value={leadForm.orgType}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, orgType: e.target.value as '' | OrgType })
                }
                className="w-full px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
              >
                <option value="">NGO Type (Optional)</option>
                <option value="TRUST">Trust</option>
                <option value="SOCIETY">Society</option>
                <option value="SECTION_8">Section 8 Company</option>
              </select>

              <input
                type="text"
                aria-label="Registration Number (Optional)"
                value={leadForm.registrationNumber}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, registrationNumber: e.target.value })
                }
                placeholder="Registration No."
                className="w-full px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
              />

              <input
                type="date"
                aria-label="Registration Date (Optional)"
                title="Registration Date (Optional)"
                value={leadForm.organizationRegDate}
                onChange={(e) =>
                  setLeadForm({ ...leadForm, organizationRegDate: e.target.value })
                }
                className="w-full px-gutter-sm py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
              />
            </div>
          </div>

          <div className="flex items-center justify-end gap-gutter-sm">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setLeadFormOpen(false)}
            >
              Cancel
            </Button>
            <Button type="button" size="sm" loading={savingLead} onClick={handleSaveLead}>
              Save Lead
            </Button>
          </div>
        </div>
      )}

      {/* Search Bar with Floating Results */}
      {showSearchBox && (
        <div ref={searchContainerRef} className="relative">
          <Search
            className="w-4 h-4 text-outline absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            ref={searchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => setDropdownOpen(true)}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setDropdownOpen(true);
            }}
            placeholder="Search by NGO name, person name, mobile no., reg. no., or city..."
            className="w-full pl-9 pr-9 py-2 rounded-md border border-outline-variant bg-surface text-on-surface font-body text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
          />
          {(searchQuery || changingSelection) && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setDropdownOpen(false);
                if (selectedClient) setChangingSelection(false);
              }}
              aria-label="Close client search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded text-outline hover:text-on-surface"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          {dropdownOpen && (
            <div className="absolute left-0 right-0 top-full mt-1.5 rounded-lg border border-outline-variant bg-surface shadow-overlay max-h-[260px] overflow-y-auto divide-y divide-outline-variant z-30">
              {filteredClients.length === 0 ? (
                <div className="p-gutter-md text-center space-y-2">
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No client or lead matches &ldquo;{searchQuery}&rdquo;.
                  </p>
                  <button
                    type="button"
                    onClick={() => {
                      setDropdownOpen(false);
                      setChangingSelection(false);
                      setLeadFormOpen(true);
                    }}
                    className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add as New Lead</span>
                  </button>
                </div>
              ) : (
                filteredClients.map((c) => {
                  const isSelected = c.id === selectedClientId;
                  const isLead = c.clientType === 'LEAD';
                  return (
                    <button
                      key={c.id}
                      type="button"
                      onClick={() => {
                        onSelectClient(c.id);
                        setDropdownOpen(false);
                        setChangingSelection(false);
                        setSearchQuery('');
                      }}
                      className={cn(
                        'w-full text-left px-gutter-md py-2 flex items-start justify-between gap-gutter-sm hover:bg-surface-container-low transition-colors',
                        isSelected && 'bg-primary-container/15'
                      )}
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-label text-label-lg text-on-surface truncate">
                            {c.label}
                          </span>
                          <span
                            className={cn(
                              'px-1.5 py-0.5 rounded font-label text-[10px] border',
                              isLead
                                ? 'bg-warning-container text-on-warning-container border-warning/30'
                                : 'bg-primary-container text-on-primary-container border-primary/20'
                            )}
                          >
                            {isLead ? 'Lead' : 'Client'}
                          </span>
                          {c.orgType && (
                            <span className="font-body text-body-sm text-outline">
                              · {ORG_TYPE_LABELS[c.orgType]}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 font-body text-body-sm text-on-surface-variant">
                          {c.contactPerson && <span>{c.contactPerson}</span>}
                          {c.phone && <span className="tabular-nums">{c.phone}</span>}
                          {c.registrationNumber && (
                            <span className="font-mono text-mono-sm">
                              Reg: {c.registrationNumber}
                            </span>
                          )}
                          {c.city && <span>{c.city}</span>}
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-primary shrink-0 mt-1" />}
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>
      )}

      {/* Selected Client Full Details Card */}
      {selectedClient && !leadFormOpen && (
        <div className="rounded-lg border border-outline-variant bg-surface-container-low/50 p-gutter-md space-y-2.5">
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-headline text-headline-sm text-on-surface truncate">
                {selectedClient.label}
              </span>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full font-label text-label-sm border',
                  selectedClient.clientType === 'LEAD'
                    ? 'bg-warning-container text-on-warning-container border-warning/30'
                    : 'bg-primary-container text-on-primary-container border-primary/20'
                )}
              >
                {selectedClient.clientType === 'LEAD' ? 'Lead' : 'Client'}
              </span>
              {selectedClient.orgType && (
                <span className="px-2 py-0.5 rounded bg-surface border border-outline-variant font-label text-label-sm text-on-surface-variant">
                  {ORG_TYPE_LABELS[selectedClient.orgType]}
                </span>
              )}
            </div>
            {!readOnly && !changingSelection && (
              <button
                type="button"
                onClick={() => {
                  setChangingSelection(true);
                  setDropdownOpen(true);
                  setTimeout(() => searchInputRef.current?.focus(), 0);
                }}
                className="font-label text-label-sm text-primary hover:underline shrink-0"
              >
                Switch Client
              </button>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-gutter-md gap-y-1.5 font-body text-body-sm text-on-surface-variant">
            {selectedClient.contactPerson && (
              <div>
                <span className="text-outline">Contact: </span>
                <span className="text-on-surface font-medium">{selectedClient.contactPerson}</span>
              </div>
            )}
            {selectedClient.phone && (
              <div className="inline-flex items-center gap-1 tabular-nums">
                <Phone className="w-3.5 h-3.5 text-outline shrink-0" />
                <span className="text-on-surface">{selectedClient.phone}</span>
              </div>
            )}
            {selectedClient.city && (
              <div className="inline-flex items-center gap-1">
                <MapPin className="w-3.5 h-3.5 text-outline shrink-0" />
                <span className="text-on-surface">{selectedClient.city}</span>
              </div>
            )}
            {selectedClient.registrationNumber && (
              <div>
                <span className="text-outline">Reg No.: </span>
                <span className="font-mono text-on-surface">
                  {selectedClient.registrationNumber}
                </span>
              </div>
            )}
            {selectedClient.organizationRegDate && (
              <div className="inline-flex items-center gap-1 tabular-nums">
                <CalendarDays className="w-3.5 h-3.5 text-outline shrink-0" />
                <span>Reg Date: {formatDate(selectedClient.organizationRegDate)}</span>
              </div>
            )}
            {selectedClient.email && (
              <div className="inline-flex items-center gap-1 truncate">
                <Mail className="w-3.5 h-3.5 text-outline shrink-0" />
                <span className="truncate">{selectedClient.email}</span>
              </div>
            )}
          </div>

          {selectedClient.notes && (
            <p className="font-body text-body-sm text-on-surface-variant border-t border-outline-variant/60 pt-1.5">
              <span className="text-outline">Notes: </span>
              {selectedClient.notes}
            </p>
          )}
        </div>
      )}
    </div>
  );
}
