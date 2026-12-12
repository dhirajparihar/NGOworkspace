export interface ConsultancyPublicInfo {
  consultancyName: string;
  tagline: string;
  website: string;
  contactEmail: string;
  phone: string;
  secondaryPhone: string;
  address: string;
  workingHours: string;
  mapUrl: string;
}

export function toSafeExternalUrl(raw?: string | null): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : trimmed.includes('://')
      ? trimmed
      : `https://${trimmed}`;
  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export interface BillingProfileDTO {
  consultancyName: string;
  tagline: string;
  website: string;
  contactEmail: string;
  phone: string;
  secondaryPhone: string;
  address: string;
  workingHours: string;
  mapUrl: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  ifscCode: string;
  upiId: string;
  defaultQuoteNotes: string;
  defaultQuoteTerms: string;
  defaultInvoiceTerms: string;
}

export const DEFAULT_BILLING_PROFILE: BillingProfileDTO = {
  consultancyName: 'NGOJankari',
  tagline: 'NGO Registration & Compliance Consultancy',
  website: 'https://ngojankari.in',
  contactEmail: 'sangeeta@ngojankari.in',
  phone: '+91 9826863307',
  secondaryPhone: '',
  address: 'Indore, Madhya Pradesh, India',
  workingHours: 'Mon–Sat, 10:00 AM – 6:30 PM IST',
  mapUrl: '',
  bankName: '',
  accountName: '',
  accountNumber: '',
  ifscCode: '',
  upiId: '',
  defaultQuoteNotes:
    'Thank you for choosing NGOJankari (ngojankari.in) for your NGO registration and compliance needs.',
  defaultQuoteTerms:
    'The nature of services, deliverables, and timelines are specified in this proposal. Statutory / Government fees and challans are payable on an actual basis.',
  defaultInvoiceTerms:
    'Please settle balance fees on or before the due date via UPI or Bank Transfer. Mention the Invoice number in payment remarks.',
};
