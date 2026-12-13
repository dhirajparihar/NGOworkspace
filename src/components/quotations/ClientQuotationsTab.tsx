'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRightLeft, Download, Plus } from 'lucide-react';
import { WhatsAppIcon } from '@/components/ui/WhatsAppIcon';
import { QuotationDTO } from '@/lib/billing/quotation-helpers';
import { BillingProfileDTO } from '@/lib/billing/billing-types';
import { downloadQuotationPdf } from '@/lib/pdf/billing-pdf-client';
import { formatDate, formatInr, handleRowKeyDown } from '@/lib/utils';
import { Button } from '@/components/ui/Button';
import { useWhatsAppSender } from '@/components/ui/WhatsAppPicker';
import { QuotationStatusBadge } from './QuotationStatusBadge';
import {
  ConvertQuotationModal,
  openQuotationWhatsApp,
  QuotationBuilderModal,
  QuotationClientOption,
  QuotationDetailDrawer,
  QuotationEmployeeOption,
  QuotationServiceOption,
} from './QuotationModals';

export function ClientQuotationsTab({
  client,
  initialQuotations,
  services,
  employees,
  billingProfile,
  isAdmin = true,
  createTrigger = 0,
}: {
  client: QuotationClientOption;
  initialQuotations: QuotationDTO[];
  services: QuotationServiceOption[];
  employees: QuotationEmployeeOption[];
  billingProfile: BillingProfileDTO;
  isAdmin?: boolean;
  createTrigger?: number;
}) {
  const router = useRouter();
  const { openWhatsAppWithPicker } = useWhatsAppSender();
  const [quotations, setQuotations] = useState<QuotationDTO[]>(initialQuotations);
  useEffect(() => {
    setQuotations(initialQuotations);
  }, [initialQuotations]);

  const [builderOpen, setBuilderOpen] = useState(false);
  const [editingTarget, setEditingTarget] = useState<QuotationDTO | null>(null);
  const [convertTarget, setConvertTarget] = useState<QuotationDTO | null>(null);
  const [drawerQuotationId, setDrawerQuotationId] = useState<string | null>(null);

  useEffect(() => {
    if (createTrigger > 0) {
      setEditingTarget(null);
      setBuilderOpen(true);
    }
  }, [createTrigger]);

  const drawerQuotation = useMemo(
    () => quotations.find((q) => q.id === drawerQuotationId) || null,
    [quotations, drawerQuotationId]
  );

  const upsertQuotation = (updated: QuotationDTO) => {
    setQuotations((prev) => {
      const exists = prev.some((q) => q.id === updated.id);
      if (exists) {
        return prev.map((q) => (q.id === updated.id ? updated : q));
      }
      return [updated, ...prev];
    });
  };

  const handleDeleted = (id: string) => {
    setQuotations((prev) => prev.filter((q) => q.id !== id));
    if (drawerQuotationId === id) setDrawerQuotationId(null);
  };

  return (
    <div className="space-y-gutter-md">
      <div className="flex items-center justify-between gap-gutter-md">
        <div>
          <h3 className="font-headline text-headline-sm text-on-surface">
            Proposals &amp; Quotations ({quotations.length})
          </h3>
          <p className="font-body text-body-sm text-on-surface-variant">
            Share standard A4 NGO proposals and convert accepted quotes into active tasks &amp; invoices.
          </p>
        </div>
        <Button
          size="sm"
          onClick={() => {
            setEditingTarget(null);
            setBuilderOpen(true);
          }}
        >
          <Plus className="w-4 h-4" />
          <span>Create Quote</span>
        </Button>
      </div>

      {quotations.length === 0 ? (
        <div className="p-gutter-xl border border-dashed border-outline-variant rounded-md text-center space-y-gutter-xs">
          <p className="font-headline text-headline-sm text-on-surface">
            No quotations created for {client.name}
          </p>
          <p className="font-body text-body-md text-on-surface-variant">
            Build an NGO service proposal with required document checklist and download PDF or send on WhatsApp.
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto border border-outline-variant rounded-md">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-outline-variant bg-surface-container-low font-label text-label-md text-on-surface-variant">
                <th className="px-gutter-md py-gutter-sm">Quote</th>
                <th className="px-gutter-md py-gutter-sm text-center">Items</th>
                <th className="px-gutter-md py-gutter-sm text-right">Total</th>
                <th className="px-gutter-md py-gutter-sm">Status</th>
                <th className="px-gutter-md py-gutter-sm">Valid Until</th>
                <th className="px-gutter-md py-gutter-sm text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-outline-variant">
              {quotations.map((q) => (
                <tr
                  key={q.id}
                  tabIndex={0}
                  onClick={() => setDrawerQuotationId(q.id)}
                  onKeyDown={(e) => handleRowKeyDown(e, () => setDrawerQuotationId(q.id))}
                  className="hover:bg-surface-container/60 cursor-pointer"
                >
                  <td className="px-gutter-md py-gutter-sm">
                    <span className="font-mono text-mono-sm text-primary font-semibold block">
                      {q.code}
                    </span>
                    <span className="font-body text-body-md text-on-surface">{q.title}</span>
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-center tabular-nums font-body text-body-sm">
                    {q.lineItems.length}
                  </td>
                  <td className="px-gutter-md py-gutter-sm text-right font-label text-label-lg tabular-nums">
                    {formatInr(q.totalAmount)}
                  </td>
                  <td className="px-gutter-md py-gutter-sm whitespace-nowrap">
                    <QuotationStatusBadge status={q.status} isExpired={q.isExpired} />
                  </td>
                  <td className="px-gutter-md py-gutter-sm font-body text-body-sm text-on-surface-variant">
                    {q.validUntil ? formatDate(q.validUntil) : '—'}
                  </td>
                  <td
                    className="px-gutter-md py-gutter-sm text-right whitespace-nowrap"
                    onClick={(e) => e.stopPropagation()}
                  >
                    <div className="inline-flex items-center gap-1">
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Download PDF"
                        onClick={() => downloadQuotationPdf(q, billingProfile)}
                      >
                        <Download className="w-4 h-4" />
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        title="Send on WhatsApp"
                        className="text-[#16A34A] dark:text-[#25D366] hover:bg-[#25D366]/10"
                        onClick={() => openQuotationWhatsApp(q, billingProfile, openWhatsAppWithPicker)}
                      >
                        <WhatsAppIcon className="w-4 h-4" />
                      </Button>
                      {q.status !== 'CONVERTED' && q.status !== 'DECLINED' && (
                        <Button
                          size="sm"
                          variant="secondary"
                          onClick={() => setConvertTarget(q)}
                        >
                          <ArrowRightLeft className="w-3.5 h-3.5" />
                          <span>Convert</span>
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <QuotationBuilderModal
        open={builderOpen}
        onOpenChange={(open) => {
          setBuilderOpen(open);
          if (!open) setEditingTarget(null);
        }}
        onSaved={upsertQuotation}
        clients={[client]}
        services={services}
        billingProfile={billingProfile}
        editingQuotation={editingTarget}
        lockedClientId={client.id}
        lockedClientName={client.name}
      />

      <ConvertQuotationModal
        quotation={convertTarget}
        open={Boolean(convertTarget)}
        onOpenChange={(open) => {
          if (!open) setConvertTarget(null);
        }}
        employees={employees}
        onConverted={(q) => {
          upsertQuotation(q);
          router.refresh();
        }}
      />

      <QuotationDetailDrawer
        quotation={drawerQuotation}
        open={Boolean(drawerQuotation)}
        onOpenChange={(open) => {
          if (!open) setDrawerQuotationId(null);
        }}
        billingProfile={billingProfile}
        isAdmin={isAdmin}
        onEdit={(q) => {
          setEditingTarget(q);
          setBuilderOpen(true);
        }}
        onConvert={(q) => setConvertTarget(q)}
        onUpdated={upsertQuotation}
        onDeleted={handleDeleted}
      />
    </div>
  );
}
