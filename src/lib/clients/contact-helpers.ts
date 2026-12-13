export interface ContactPhoneItem {
  number: string;
  isCall: boolean;
  isWhatsApp: boolean;
}

export interface ClientContactPerson {
  name: string;
  role: string;
  phones: ContactPhoneItem[];
}

export interface ClientContactsSource {
  name?: string | null;
  contactPerson?: string | null;
  phone?: string | null;
  contacts?: Array<{
    name?: string | null;
    role?: string | null;
    phones?: Array<{
      number?: string | null;
      isCall?: boolean;
      isWhatsApp?: boolean;
    }> | null;
  }> | null;
}

export interface WhatsAppRecipientOption {
  key: string;
  name: string;
  role: string;
  rawPhone: string;
  normalizedWaPhone: string;
}

export function normalizeSingleWhatsAppNumber(raw?: string | null): string | null {
  if (!raw) return null;
  const digits = raw.replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`;
  if (digits.length >= 10) return digits;
  return null;
}

export function splitPhoneEntries(raw?: string | null): string[] {
  if (!raw) return [];
  return raw
    .split(/[,;/\n]+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

/**
 * Normalizes a phone number into its canonical 10-digit mobile key (when >= 10 digits)
 * so formats like "+91 98260-12345", "09826012345", and "9826012345" match identically.
 */
export function normalizePhoneKey10(raw?: string | null): string {
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  if (digits.length >= 10) {
    return digits.slice(-10);
  }
  return '';
}

export function sanitizeClientContacts(
  contacts: Array<{
    name?: string | null;
    role?: string | null;
    phones?: Array<{
      number?: string | null;
      isCall?: boolean;
      isWhatsApp?: boolean;
    }> | null;
  }> = []
): ClientContactPerson[] {
  const result: ClientContactPerson[] = [];
  for (const person of contacts) {
    const name = (person.name || '').trim();
    const role = (person.role || '').trim();
    const rawPhones = Array.isArray(person.phones) ? person.phones : [];
    const phones: ContactPhoneItem[] = [];
    for (const p of rawPhones) {
      const trimmedNum = (p.number || '').trim();
      if (!trimmedNum) continue;
      phones.push({
        number: trimmedNum,
        isCall: p.isCall !== false,
        isWhatsApp: p.isWhatsApp !== false,
      });
    }
    if (name || role || phones.length > 0) {
      result.push({ name, role, phones });
    }
  }
  return result;
}

/**
 * Returns structured contacts from `source.contacts`, gracefully synthesizing
 * contact rows from legacy comma-separated `contactPerson` and `phone` strings.
 */
export function extractClientContacts(source: ClientContactsSource): ClientContactPerson[] {
  const sanitized = sanitizeClientContacts(source.contacts || []);
  if (sanitized.length > 0) return sanitized;

  const legacyNames = (source.contactPerson || '')
    .split(/[,;\n]+/)
    .map((s) => s.trim())
    .filter(Boolean);
  const legacyPhones = splitPhoneEntries(source.phone);

  if (legacyNames.length === 0 && legacyPhones.length === 0) return [];

  if (legacyNames.length <= 1) {
    return [
      {
        name: legacyNames[0] || '',
        role: '',
        phones: legacyPhones.map((number) => ({
          number,
          isCall: true,
          isWhatsApp: true,
        })),
      },
    ];
  }

  return legacyNames.map((personName, idx) => ({
    name: personName,
    role: '',
    phones:
      idx === 0 && legacyPhones.length > legacyNames.length
        ? legacyPhones.slice(0, legacyPhones.length - (legacyNames.length - 1)).map((number) => ({
            number,
            isCall: true,
            isWhatsApp: true,
          }))
        : legacyPhones[idx]
          ? [{ number: legacyPhones[idx], isCall: true, isWhatsApp: true }]
          : [],
  }));
}

/**
 * Syncs structured multi-contacts back into legacy `contactPerson` and `phone` strings
 * so existing tables, search queries, PDFs, and CSV exports continue working seamlessly.
 */
export function syncLegacyContactFields(
  contacts: ClientContactPerson[],
  fallback?: { contactPerson?: string; phone?: string }
): { contactPerson: string; phone: string } {
  const clean = sanitizeClientContacts(contacts);
  if (clean.length === 0) {
    return {
      contactPerson: (fallback?.contactPerson || '').trim(),
      phone: (fallback?.phone || '').trim(),
    };
  }
  const names = clean.map((c) => c.name).filter(Boolean);
  const phones = clean.flatMap((c) => c.phones.map((p) => p.number)).filter(Boolean);
  return {
    contactPerson:
      names.length > 0 ? names.join(', ') : (fallback?.contactPerson || '').trim(),
    phone: phones.length > 0 ? phones.join(', ') : (fallback?.phone || '').trim(),
  };
}

export function getAllNormalizedClientPhones(source: ClientContactsSource): string[] {
  const seen = new Set<string>();
  const addRaw = (raw?: string | null) => {
    for (const part of splitPhoneEntries(raw)) {
      const key = normalizePhoneKey10(part);
      if (key) seen.add(key);
    }
  };
  if (Array.isArray(source.contacts)) {
    for (const c of source.contacts) {
      for (const p of c.phones || []) {
        addRaw(p.number);
      }
    }
  }
  addRaw(source.phone);
  return Array.from(seen);
}

/**
 * Collects unique WhatsApp-enabled recipient numbers for a Client / Lead across all contacts.
 * Respects per-number `isWhatsApp` flags on structured contacts.
 */
export function getWhatsAppRecipients(source: ClientContactsSource): WhatsAppRecipientOption[] {
  const structured = sanitizeClientContacts(source.contacts || []);
  const options: WhatsAppRecipientOption[] = [];
  const seenWaPhones = new Set<string>();

  if (structured.length > 0) {
    structured.forEach((person, pIdx) => {
      person.phones.forEach((p, nIdx) => {
        if (!p.isWhatsApp) return;
        const normalized = normalizeSingleWhatsAppNumber(p.number);
        if (!normalized || seenWaPhones.has(normalized)) return;
        seenWaPhones.add(normalized);
        options.push({
          key: `${pIdx}-${nIdx}-${normalized}`,
          name: person.name || source.name || 'Primary Contact',
          role: person.role || '',
          rawPhone: p.number,
          normalizedWaPhone: normalized,
        });
      });
    });
    return options;
  }

  const fallbackName =
    (source.contactPerson || '').trim() || (source.name || '').trim() || 'Primary Contact';
  splitPhoneEntries(source.phone).forEach((rawPhone, idx) => {
    const normalized = normalizeSingleWhatsAppNumber(rawPhone);
    if (!normalized || seenWaPhones.has(normalized)) return;
    seenWaPhones.add(normalized);
    options.push({
      key: `legacy-${idx}-${normalized}`,
      name: fallbackName,
      role: '',
      rawPhone,
      normalizedWaPhone: normalized,
    });
  });

  return options;
}

export function getCallNumbers(source: ClientContactsSource): Array<{
  key: string;
  name: string;
  role: string;
  number: string;
}> {
  const structured = sanitizeClientContacts(source.contacts || []);
  const out: Array<{ key: string; name: string; role: string; number: string }> = [];
  const seen = new Set<string>();

  if (structured.length > 0) {
    structured.forEach((person, pIdx) => {
      person.phones.forEach((p, nIdx) => {
        if (!p.isCall) return;
        const k = normalizePhoneKey10(p.number) || p.number;
        if (seen.has(k)) return;
        seen.add(k);
        out.push({
          key: `${pIdx}-${nIdx}-${k}`,
          name: person.name || source.name || 'Primary Contact',
          role: person.role || '',
          number: p.number,
        });
      });
    });
    return out;
  }

  const fallbackName =
    (source.contactPerson || '').trim() || (source.name || '').trim() || 'Primary Contact';
  splitPhoneEntries(source.phone).forEach((number, idx) => {
    const k = normalizePhoneKey10(number) || number;
    if (seen.has(k)) return;
    seen.add(k);
    out.push({ key: `legacy-call-${idx}-${k}`, name: fallbackName, role: '', number });
  });
  return out;
}

export function formatContactsCsvSummary(source: ClientContactsSource): string {
  const contacts = extractClientContacts(source);
  return contacts
    .map((c) => {
      const head = [c.name || 'Contact', c.role ? `(${c.role})` : ''].filter(Boolean).join(' ');
      const nums = c.phones
        .map((p) => {
          const tags = [p.isCall ? 'Call' : '', p.isWhatsApp ? 'WA' : '']
            .filter(Boolean)
            .join('/');
          return tags ? `${p.number} [${tags}]` : p.number;
        })
        .join(', ');
      return nums ? `${head}: ${nums}` : head;
    })
    .filter(Boolean)
    .join(' | ');
}
