export interface BillingProfileDTO {
  consultancyName: string;
  contactEmail: string;
  phone: string;
  address: string;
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
  consultancyName: 'NGO Workspace Advisory',
  contactEmail: 'operations@ngoworkspace.org',
  phone: '+91 22 4890 1200',
  address: '402 Civic Chambers, Nariman Point, Mumbai 400021',
  bankName: '',
  accountName: '',
  accountNumber: '',
  ifscCode: '',
  upiId: '',
  defaultQuoteNotes:
    'Thank you for considering our consultancy for your NGO compliance and registration needs.',
  defaultQuoteTerms:
    'The nature of services, deliverables, and timelines are specified in this proposal. Statutory / Government fees and challans are payable on an actual basis.',
  defaultInvoiceTerms:
    'Please settle balance fees on or before the due date via UPI or Bank Transfer. Mention the Invoice number in payment remarks.',
};
