import { getCachedWorkspaceSettings } from '@/lib/settings-cache';
import { BillingProfileDTO, DEFAULT_BILLING_PROFILE } from './billing-types';

export type { BillingProfileDTO };

export async function getBillingProfile(): Promise<BillingProfileDTO> {
  const doc = await getCachedWorkspaceSettings();
  if (!doc) return { ...DEFAULT_BILLING_PROFILE };

  return {
    consultancyName: doc.consultancyName || DEFAULT_BILLING_PROFILE.consultancyName,
    contactEmail: doc.contactEmail || DEFAULT_BILLING_PROFILE.contactEmail,
    phone: doc.phone ?? DEFAULT_BILLING_PROFILE.phone,
    address: doc.address ?? DEFAULT_BILLING_PROFILE.address,
    bankName: doc.bankName || '',
    accountName: doc.accountName || '',
    accountNumber: doc.accountNumber || '',
    ifscCode: doc.ifscCode || '',
    upiId: doc.upiId || '',
    defaultQuoteNotes: doc.defaultQuoteNotes || DEFAULT_BILLING_PROFILE.defaultQuoteNotes,
    defaultQuoteTerms: doc.defaultQuoteTerms || DEFAULT_BILLING_PROFILE.defaultQuoteTerms,
    defaultInvoiceTerms: doc.defaultInvoiceTerms || DEFAULT_BILLING_PROFILE.defaultInvoiceTerms,
  };
}
