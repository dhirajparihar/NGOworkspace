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
import { DraftBanner } from '@/components/ui/DraftBanner';
import { SlideOverDrawer } from '@/components/ui/Drawer';
import { useToast } from '@/components/ui/Toast';
import { ClientCreateForm, CreatedClientDTO } from '@/components/clients/ClientCreateForm';
import { MpCityCombobox } from '@/components/clients/MpCityCombobox';
import {
  buildEmptyContactPerson,
  ClientContactsEditor,
} from '@/components/clients/ClientContactsEditor';
import {
  ClientContactPerson,
  extractClientContacts,
  normalizeSingleWhatsAppNumber,
  sanitizeClientContacts,
  syncLegacyContactFields,
} from '@/lib/clients/contact-helpers';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { useAutoSaveDraft } from '@/lib/use-auto-save-draft';
import { cn, formatDate } from '@/lib/utils';
import { ClientType, ORG_TYPE_LABELS, OrgType } from '@/models/constants';

export interface SelectOptionDTO {
  id: string;
  label: string;
  clientType?: ClientType;
  orgType?: OrgType | null;
  registrationNumber?: string;
  organizationRegDate?: string | null;
  contactPerson?: string;
  phone?: string;
  contacts?: ClientContactPerson[];
  email?: string;
  city?: string;
  notes?: string;
}

export function TaskClientLookupSection({
  clientOptions,
  selectedClientId,
  onSelectClient,
  onClientAdded,
}: {
  clientOptions: SelectOptionDTO[];
  selectedClientId: string;
  onSelectClient: (clientId: string) => void;
  onClientAdded: (created: SelectOptionDTO) => void;
}) {
  const { showToast } = useToast();
  const [searchQuery, setSearchQuery] = useState('');
  const [dropdownOpen, setDropdownOpen] = useState(false);
  const [changingSelection, setChangingSelection] = useState(false);

  const [clientDrawerOpen, setClientDrawerOpen] = useState(false);
  const [leadFormOpen, setLeadFormOpen] = useState(false);
  const [savingLead, setSavingLead] = useState(false);
  const [leadForm, setLeadForm] = useState({
    contacts: [buildEmptyContactPerson()] as ClientContactPerson[],
    city: '',
    name: '',
    orgType: '' as '' | OrgType,
    registrationNumber: '',
    organizationRegDate: '',
  });

  const {
    restoredFromDraft: leadDraftRestored,
    draftSavedAt: leadDraftSavedAt,
    discardDraft: discardLeadDraft,
    clearSavedDraft: clearLeadDraft,
  } = useAutoSaveDraft({
    enabled: leadFormOpen,
    draftKey: 'ngo_draft:task:inline-lead',
    value: leadForm,
    hasUnsavedInput: (val) =>
      val.contacts.some(
        (c) =>
          c.name.trim() !== '' ||
          c.role.trim() !== '' ||
          c.phones.some((p) => p.number.trim() !== '')
      ) ||
      val.city.trim() !== '' ||
      val.name.trim() !== '' ||
      val.orgType !== '' ||
      val.registrationNumber.trim() !== '' ||
      val.organizationRegDate !== '',
    onRestore: (saved) => setLeadForm(saved),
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
        const contactHay = Array.isArray(c.contacts)
          ? c.contacts
              .map(
                (person) =>
                  `${person.name} ${person.role} ${(person.phones || [])
                    .map((p) => p.number)
                    .join(' ')}`
              )
              .join(' ')
          : '';
        const hay = [
          c.label,
          c.contactPerson || '',
          c.phone || '',
          contactHay,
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
    const cleanedContacts = sanitizeClientContacts(leadForm.contacts);
    const synced = syncLegacyContactFields(cleanedContacts);

    if (synced.contactPerson.length < 2 && leadForm.name.trim().length < 2) {
      showToast('Please enter the person name (min 2 characters).', 'error');
      return;
    }
    if (!synced.phone) {
      showToast('Please enter at least one mobile number.', 'error');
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
          contactPerson: synced.contactPerson,
          phone: synced.phone,
          contacts: cleanedContacts,
          city: leadForm.city.trim(),
          name: leadForm.name.trim(),
          orgType: leadForm.orgType || null,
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
        contacts: c.contacts || cleanedContacts,
        email: c.email || '',
        city: c.city || '',
        notes: c.notes || '',
      };

      onClientAdded(createdDto);
      onSelectClient(createdDto.id);
      clearLeadDraft();
      setLeadFormOpen(false);
      setChangingSelection(false);
      setDropdownOpen(false);
      setSearchQuery('');
      setLeadForm({
        contacts: [buildEmptyContactPerson()],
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

  function handleClientCreated(c: CreatedClientDTO) {
    const createdDto: SelectOptionDTO = {
      id: c.id,
      label: c.name,
      clientType: c.clientType || 'CLIENT',
      orgType: c.orgType ?? null,
      registrationNumber: c.registrationNumber || '',
      organizationRegDate: c.organizationRegDate || null,
      contactPerson: c.contactPerson || '',
      phone: c.phone || '',
      contacts: extractClientContacts(c),
      email: c.email || '',
      city: c.city || '',
      notes: c.notes || '',
    };
    onClientAdded(createdDto);
    onSelectClient(createdDto.id);
    setClientDrawerOpen(false);
    setLeadFormOpen(false);
    setChangingSelection(false);
    setDropdownOpen(false);
    setSearchQuery('');
  }

  const showSearchBox = (!selectedClient || changingSelection) && !leadFormOpen;

  return (
    <div className="space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-label text-label-md text-on-surface uppercase tracking-wider">
          1. Client / Lead <span className="text-error">*</span>
        </span>
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setLeadFormOpen(false);
              setDropdownOpen(false);
              setChangingSelection(false);
              setClientDrawerOpen(true);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-primary/30 bg-primary-container/25 font-label text-label-sm text-primary hover:bg-primary-container/45 transition-colors"
          >
            <Building2 className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Client</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setClientDrawerOpen(false);
              setLeadFormOpen((v) => !v);
              setDropdownOpen(false);
              setChangingSelection(false);
            }}
            className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-primary/30 bg-primary-container/25 font-label text-label-sm text-primary hover:bg-primary-container/45 transition-colors"
          >
            {leadFormOpen ? (
              <>
                <X className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Close</span>
              </>
            ) : (
              <>
                <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New Lead</span>
              </>
            )}
          </button>
        </div>
      </div>

      {/* Inline New Lead Bar */}
      {leadFormOpen && (
        <div className="rounded-md border border-primary/35 bg-surface-container-low/70 p-3 space-y-2.5">
          <DraftBanner
            restoredFromDraft={leadDraftRestored}
            savedAt={leadDraftSavedAt}
            onDiscard={() =>
              discardLeadDraft(() =>
                setLeadForm({
                  contacts: [buildEmptyContactPerson()],
                  city: '',
                  name: '',
                  orgType: '',
                  registrationNumber: '',
                  organizationRegDate: '',
                })
              )
            }
          />
          <ClientContactsEditor
            compact
            requiredPrimary
            contacts={leadForm.contacts}
            onChange={(contacts) => setLeadForm((prev) => ({ ...prev, contacts }))}
          />
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
            <div className="sm:col-span-9 space-y-1">
              <label className="block font-label text-label-sm text-on-surface">
                City <span className="text-error">*</span>
              </label>
              <MpCityCombobox
                size="sm"
                value={leadForm.city}
                onChange={(city) => setLeadForm({ ...leadForm, city })}
                placeholder="Search & select city..."
              />
            </div>

            <div className="sm:col-span-3">
              <Button
                type="button"
                size="sm"
                loading={savingLead}
                onClick={handleSaveLead}
                className="w-full py-1.5"
              >
                Save Lead
              </Button>
            </div>
          </div>

          <div className="pt-2 border-t border-outline-variant/60 space-y-2">
            <span className="block font-label text-[11px] text-outline uppercase tracking-wide">
              Optional NGO Details
            </span>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
              <div className="space-y-1">
                <label className="block font-label text-label-sm text-on-surface-variant">
                  NGO Name
                </label>
                <input
                  type="text"
                  value={leadForm.name}
                  onChange={(e) => setLeadForm({ ...leadForm, name: e.target.value })}
                  placeholder="Defaults to person name"
                  className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-label text-label-sm text-on-surface-variant">
                  NGO Type
                </label>
                <select
                  value={leadForm.orgType}
                  onChange={(e) =>
                    setLeadForm({ ...leadForm, orgType: e.target.value as '' | OrgType })
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                >
                  <option value="">Not specified</option>
                  <option value="TRUST">Trust</option>
                  <option value="SOCIETY">Society</option>
                  <option value="SECTION_8">Section 8 Company</option>
                </select>
              </div>

              <div className="space-y-1">
                <label className="block font-label text-label-sm text-on-surface-variant">
                  Registration No.
                </label>
                <input
                  type="text"
                  value={leadForm.registrationNumber}
                  onChange={(e) =>
                    setLeadForm({ ...leadForm, registrationNumber: e.target.value })
                  }
                  placeholder="Optional"
                  className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface focus:border-primary focus:outline-none"
                />
              </div>

              <div className="space-y-1">
                <label className="block font-label text-label-sm text-on-surface-variant">
                  Registration Date
                </label>
                <input
                  type="date"
                  value={leadForm.organizationRegDate}
                  onChange={(e) =>
                    setLeadForm({ ...leadForm, organizationRegDate: e.target.value })
                  }
                  className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-sm text-on-surface tabular-nums focus:border-primary focus:outline-none"
                />
              </div>
            </div>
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
            placeholder="Search client or lead by name, mobile no., reg. no., or city..."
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
            <div className="absolute left-0 right-0 top-full mt-1 rounded-lg border border-outline-variant bg-surface shadow-overlay max-h-[240px] overflow-y-auto divide-y divide-outline-variant z-30">
              {filteredClients.length === 0 ? (
                <div className="p-3 text-center space-y-1.5">
                  <p className="font-body text-body-sm text-on-surface-variant">
                    No match for &ldquo;{searchQuery}&rdquo;.
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-3">
                    <button
                      type="button"
                      onClick={() => {
                        setDropdownOpen(false);
                        setChangingSelection(false);
                        setLeadFormOpen(false);
                        setClientDrawerOpen(true);
                      }}
                      className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
                    >
                      <Building2 className="w-3.5 h-3.5" />
                      <span>Add as New Client</span>
                    </button>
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
                        'w-full text-left px-3 py-2 flex items-center justify-between gap-2 hover:bg-surface-container-low transition-colors',
                        isSelected && 'bg-primary-container/15'
                      )}
                    >
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-label text-label-md text-on-surface truncate">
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
                        </div>
                        <div className="flex flex-wrap items-center gap-x-3 font-body text-body-sm text-on-surface-variant">
                          {c.contactPerson && <span>{c.contactPerson}</span>}
                          {c.phone && <span className="tabular-nums">{c.phone}</span>}
                          {c.registrationNumber && (
                            <span className="font-mono text-mono-sm">Reg: {c.registrationNumber}</span>
                          )}
                          {c.city && <span>{c.city}</span>}
                        </div>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-primary shrink-0" />}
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
        <div className="rounded-md border border-outline-variant bg-surface-container-low/50 px-3 py-2.5 space-y-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <span className="font-label text-label-lg text-on-surface truncate">
                {selectedClient.label}
              </span>
              <span
                className={cn(
                  'px-2 py-0.5 rounded-full font-label text-[11px] border',
                  selectedClient.clientType === 'LEAD'
                    ? 'bg-warning-container text-on-warning-container border-warning/30'
                    : 'bg-primary-container text-on-primary-container border-primary/20'
                )}
              >
                {selectedClient.clientType === 'LEAD' ? 'Lead' : 'Client'}
              </span>
              {selectedClient.orgType && (
                <span className="px-2 py-0.5 rounded bg-surface border border-outline-variant font-label text-[11px] text-on-surface-variant">
                  {ORG_TYPE_LABELS[selectedClient.orgType]}
                </span>
              )}
            </div>
            {!changingSelection && (
              <button
                type="button"
                onClick={() => {
                  setChangingSelection(true);
                  setDropdownOpen(true);
                  setTimeout(() => searchInputRef.current?.focus(), 0);
                }}
                className="font-label text-label-sm text-primary hover:underline shrink-0"
              >
                Change
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-body text-body-sm text-on-surface-variant">
            {selectedClient.city && (
              <span className="inline-flex items-center gap-1">
                <MapPin className="w-3 h-3 text-outline" />
                {selectedClient.city}
              </span>
            )}
            {selectedClient.registrationNumber && (
              <span className="font-mono text-mono-sm">
                Reg: {selectedClient.registrationNumber}
              </span>
            )}
            {selectedClient.organizationRegDate && (
              <span className="inline-flex items-center gap-1 tabular-nums">
                <CalendarDays className="w-3 h-3 text-outline" />
                {formatDate(selectedClient.organizationRegDate)}
              </span>
            )}
            {selectedClient.email && (
              <span className="inline-flex items-center gap-1">
                <Mail className="w-3 h-3 text-outline" />
                {selectedClient.email}
              </span>
            )}
          </div>

          {(() => {
            const list = extractClientContacts({
              contactPerson: selectedClient.contactPerson,
              phone: selectedClient.phone,
              contacts: selectedClient.contacts,
            });
            if (list.length === 0) return null;
            return (
              <div className="flex flex-wrap gap-1.5 pt-0.5">
                {list.map((person, idx) => (
                  <div
                    key={idx}
                    className="inline-flex flex-wrap items-center gap-1.5 px-2 py-1 rounded border border-outline-variant bg-surface text-body-sm"
                  >
                    <span className="font-medium text-on-surface">
                      {person.name || 'Contact'}
                    </span>
                    {person.role && (
                      <span className="px-1 py-0.2 rounded bg-surface-container text-on-surface-variant font-label text-[10px]">
                        {person.role}
                      </span>
                    )}
                    {person.phones.map((ph, nIdx) => {
                      const waNum = ph.isWhatsApp
                        ? normalizeSingleWhatsAppNumber(ph.number)
                        : null;
                      return (
                        <span
                          key={nIdx}
                          className="inline-flex items-center gap-1 font-mono text-mono-sm text-on-surface-variant tabular-nums"
                        >
                          {ph.isCall ? (
                            <a
                              href={`tel:${ph.number.replace(/\s+/g, '')}`}
                              className="inline-flex items-center gap-0.5 hover:text-primary"
                              title={`Call ${ph.number}`}
                            >
                              <Phone className="w-2.5 h-2.5 text-primary" />
                              {ph.number}
                            </a>
                          ) : (
                            <span>{ph.number}</span>
                          )}
                          {waNum && (
                            <a
                              href={`https://wa.me/${waNum}`}
                              target="_blank"
                              rel="noopener noreferrer"
                              title={`WhatsApp ${ph.number}`}
                              className="text-success hover:opacity-80"
                            >
                              <WhatsAppIcon className="w-3 h-3" />
                            </a>
                          )}
                        </span>
                      );
                    })}
                  </div>
                ))}
              </div>
            );
          })()}

          {selectedClient.notes && (
            <p className="font-body text-body-sm text-outline truncate">{selectedClient.notes}</p>
          )}
        </div>
      )}

      <SlideOverDrawer
        open={clientDrawerOpen}
        onOpenChange={setClientDrawerOpen}
        title="Add New Client"
        subtitle="Register a complete NGO client profile and auto-select it for this task."
      >
        <ClientCreateForm
          defaultClientType="CLIENT"
          hideRecordTypeToggle
          showCreateTaskShortcut={false}
          submitLabel="Save Client"
          onCreated={handleClientCreated}
          onCancel={() => setClientDrawerOpen(false)}
        />
      </SlideOverDrawer>
    </div>
  );
}
