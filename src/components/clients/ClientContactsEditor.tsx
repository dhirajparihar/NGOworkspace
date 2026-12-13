'use client';

import React, { useId } from 'react';
import { Phone, Plus, Trash2, UserPlus, Users } from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import {
  ClientContactPerson,
  ContactPhoneItem,
} from '@/lib/clients/contact-helpers';
import { CONTACT_ROLE_PRESETS } from '@/models/constants';
import { cn } from '@/lib/utils';

export function buildEmptyPhoneItem(): ContactPhoneItem {
  return { number: '', isCall: true, isWhatsApp: true };
}

export function buildEmptyContactPerson(): ClientContactPerson {
  return {
    name: '',
    role: '',
    phones: [buildEmptyPhoneItem()],
  };
}

export function ClientContactsEditor({
  contacts,
  onChange,
  compact = false,
  requiredPrimary = false,
}: {
  contacts: ClientContactPerson[];
  onChange: (next: ClientContactPerson[]) => void;
  compact?: boolean;
  requiredPrimary?: boolean;
}) {
  const roleDatalistId = useId();
  const safeContacts = contacts.length > 0 ? contacts : [buildEmptyContactPerson()];

  function updatePerson(idx: number, patch: Partial<ClientContactPerson>) {
    onChange(safeContacts.map((c, i) => (i === idx ? { ...c, ...patch } : c)));
  }

  function addPerson() {
    onChange([...safeContacts, buildEmptyContactPerson()]);
  }

  function removePerson(idx: number) {
    if (safeContacts.length <= 1) {
      onChange([buildEmptyContactPerson()]);
      return;
    }
    onChange(safeContacts.filter((_, i) => i !== idx));
  }

  function updatePhone(personIdx: number, phoneIdx: number, patch: Partial<ContactPhoneItem>) {
    const person = safeContacts[personIdx];
    const currentPhones = person.phones.length > 0 ? person.phones : [buildEmptyPhoneItem()];
    const nextPhones = currentPhones.map((p, i) => (i === phoneIdx ? { ...p, ...patch } : p));
    updatePerson(personIdx, { phones: nextPhones });
  }

  function addPhone(personIdx: number) {
    const person = safeContacts[personIdx];
    const currentPhones = person.phones.length > 0 ? person.phones : [buildEmptyPhoneItem()];
    updatePerson(personIdx, { phones: [...currentPhones, buildEmptyPhoneItem()] });
  }

  function removePhone(personIdx: number, phoneIdx: number) {
    const person = safeContacts[personIdx];
    if (person.phones.length <= 1) {
      updatePerson(personIdx, { phones: [buildEmptyPhoneItem()] });
      return;
    }
    updatePerson(personIdx, {
      phones: person.phones.filter((_, i) => i !== phoneIdx),
    });
  }

  return (
    <div
      className={cn(
        'rounded-md border border-outline-variant bg-surface-container-low space-y-2.5',
        compact ? 'p-2.5' : 'p-gutter-md'
      )}
    >
      <div className="flex items-center justify-between gap-gutter-sm">
        <div className="flex items-center gap-1.5 font-label text-label-md text-on-surface">
          <Users className="w-3.5 h-3.5 text-on-surface-variant" aria-hidden="true" />
          <span>Contact Persons &amp; Numbers</span>
        </div>
        <button
          type="button"
          onClick={addPerson}
          className="inline-flex items-center gap-1 font-label text-label-md text-primary hover:underline"
        >
          <UserPlus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Add Contact Person</span>
        </button>
      </div>

      <datalist id={roleDatalistId}>
        {CONTACT_ROLE_PRESETS.map((preset) => (
          <option key={preset} value={preset} />
        ))}
      </datalist>

      <div className="space-y-2.5">
        {safeContacts.map((person, pIdx) => {
          const phones = person.phones.length > 0 ? person.phones : [buildEmptyPhoneItem()];
          return (
            <div
              key={pIdx}
              className="rounded border border-outline-variant bg-surface p-2.5 space-y-2"
            >
              <div className="flex flex-wrap sm:flex-nowrap items-end gap-2">
                <div className="flex-1 min-w-[160px] space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Contact Person {safeContacts.length > 1 ? `#${pIdx + 1}` : ''}{' '}
                    {requiredPrimary && pIdx === 0 && <span className="text-error">*</span>}
                  </label>
                  <input
                    type="text"
                    value={person.name}
                    onChange={(e) => updatePerson(pIdx, { name: e.target.value })}
                    placeholder="e.g. Ramesh Sharma"
                    className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <div className="w-full sm:w-48 space-y-1">
                  <label className="block font-label text-label-sm text-on-surface-variant">
                    Role / Designation
                  </label>
                  <input
                    type="text"
                    list={roleDatalistId}
                    value={person.role}
                    onChange={(e) => updatePerson(pIdx, { role: e.target.value })}
                    placeholder="e.g. President, Secretary"
                    className="w-full px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface focus:border-primary focus:outline-none"
                  />
                </div>

                <button
                  type="button"
                  onClick={() => removePerson(pIdx)}
                  aria-label={`Remove contact person ${pIdx + 1}`}
                  title={safeContacts.length > 1 ? 'Remove contact person' : 'Clear contact person'}
                  className="p-1.5 rounded text-on-surface-variant hover:text-error hover:bg-error-container/30 shrink-0"
                >
                  <Trash2 className="w-4 h-4" aria-hidden="true" />
                </button>
              </div>

              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-label text-label-sm text-on-surface-variant">
                    Mobile Numbers {requiredPrimary && pIdx === 0 && <span className="text-error">*</span>}
                  </span>
                  <button
                    type="button"
                    onClick={() => addPhone(pIdx)}
                    className="inline-flex items-center gap-1 font-label text-label-sm text-primary hover:underline"
                  >
                    <Plus className="w-3 h-3" aria-hidden="true" />
                    <span>Add Number</span>
                  </button>
                </div>

                <div className="space-y-1.5">
                  {phones.map((phoneItem, nIdx) => (
                    <div
                      key={nIdx}
                      className="flex flex-wrap sm:flex-nowrap items-center gap-2"
                    >
                      <input
                        type="tel"
                        value={phoneItem.number}
                        onChange={(e) => updatePhone(pIdx, nIdx, { number: e.target.value })}
                        placeholder="9826012345"
                        className="flex-1 min-w-[145px] px-2.5 py-1.5 rounded border border-outline-variant bg-surface font-body text-body-md text-on-surface tabular-nums focus:border-primary focus:outline-none"
                      />

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        <label
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border font-label text-label-sm cursor-pointer select-none transition-colors',
                            phoneItem.isCall
                              ? 'border-primary bg-primary-container text-on-primary-container font-semibold'
                              : 'border-outline-variant bg-surface text-outline hover:bg-surface-container-low hover:text-on-surface-variant'
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={phoneItem.isCall}
                            onChange={(e) =>
                              updatePhone(pIdx, nIdx, { isCall: e.target.checked })
                            }
                            className="w-3.5 h-3.5 rounded border-outline accent-primary cursor-pointer shrink-0"
                          />
                          <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                          <span>Call</span>
                        </label>

                        <label
                          className={cn(
                            'inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded border font-label text-label-sm cursor-pointer select-none transition-colors',
                            phoneItem.isWhatsApp
                              ? 'border-[#16A34A] bg-[#16A34A]/15 text-[#15803D] dark:border-[#25D366]/70 dark:bg-[#25D366]/15 dark:text-[#4ADE80] font-semibold'
                              : 'border-outline-variant bg-surface text-outline hover:bg-surface-container-low hover:text-on-surface-variant'
                          )}
                        >
                          <input
                            type="checkbox"
                            checked={phoneItem.isWhatsApp}
                            onChange={(e) =>
                              updatePhone(pIdx, nIdx, { isWhatsApp: e.target.checked })
                            }
                            className="w-3.5 h-3.5 rounded border-outline accent-[#16A34A] cursor-pointer shrink-0"
                          />
                          <WhatsAppIcon className="w-3.5 h-3.5 shrink-0" />
                          <span>WhatsApp</span>
                        </label>

                        {phones.length > 1 && (
                          <button
                            type="button"
                            onClick={() => removePhone(pIdx, nIdx)}
                            aria-label={`Remove number ${nIdx + 1}`}
                            title="Remove number"
                            className="p-1 rounded text-on-surface-variant hover:text-error hover:bg-error-container/30"
                          >
                            <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
