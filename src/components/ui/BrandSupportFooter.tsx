import React from 'react';
import { Globe, Mail, Phone } from 'lucide-react';
import { DEFAULT_BILLING_PROFILE, toSafeExternalUrl } from '@/lib/billing/billing-types';

export function BrandSupportFooter() {
  const safeWebsite = toSafeExternalUrl(DEFAULT_BILLING_PROFILE.website);
  const websiteLabel = DEFAULT_BILLING_PROFILE.website
    .replace(/^https?:\/\//i, '')
    .replace(/\/+$/, '');

  return (
    <footer className="text-center space-y-1.5">
      <p className="font-body text-body-sm text-outline">
        © {new Date().getFullYear()} {DEFAULT_BILLING_PROFILE.consultancyName} ·{' '}
        {DEFAULT_BILLING_PROFILE.tagline}
      </p>
      <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 font-body text-body-sm text-on-surface-variant">
        {safeWebsite && (
          <a
            href={safeWebsite}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 hover:text-primary hover:underline"
          >
            <Globe className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            <span>{websiteLabel}</span>
          </a>
        )}
        {DEFAULT_BILLING_PROFILE.phone && (
          <a
            href={`tel:${DEFAULT_BILLING_PROFILE.phone.replace(/\s+/g, '')}`}
            className="inline-flex items-center gap-1 hover:text-primary hover:underline tabular-nums"
          >
            <Phone className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            <span>{DEFAULT_BILLING_PROFILE.phone}</span>
          </a>
        )}
        {DEFAULT_BILLING_PROFILE.contactEmail && (
          <a
            href={`mailto:${DEFAULT_BILLING_PROFILE.contactEmail}`}
            className="inline-flex items-center gap-1 hover:text-primary hover:underline"
          >
            <Mail className="w-3.5 h-3.5 text-outline" aria-hidden="true" />
            <span>{DEFAULT_BILLING_PROFILE.contactEmail}</span>
          </a>
        )}
      </div>
    </footer>
  );
}
