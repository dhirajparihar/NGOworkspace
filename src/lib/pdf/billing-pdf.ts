'use client';

import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { amountToIndianWords } from '@/lib/billing/amount-in-words';
import { NGO_LOGO_DATA_URI, NGO_LOGO_HEIGHT, NGO_LOGO_WIDTH } from './logo-data';
import { BillingProfileDTO } from '@/lib/billing/billing-types';
import { QuotationDTO } from '@/lib/billing/quotation-helpers';
import { PaymentInstallmentDTO, PaymentRecordDTO } from '@/lib/payments/payment-helpers';
import { formatDate } from '@/lib/utils';
import {
  ORG_TYPE_LABELS,
  PAYMENT_MODE_LABELS,
  PAYMENT_STATUS_LABELS,
  QUOTATION_FEE_TYPE_LABELS,
  QUOTATION_STATUS_LABELS,
} from '@/models/constants';

type PdfWithAutoTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

const PAGE_W = 210;
const PAGE_H = 297;
const MARGIN_X = 14;
const CONTENT_W = PAGE_W - MARGIN_X * 2;
const FOOTER_SAFE_Y = PAGE_H - 18;

const COLOR_DARK: [number, number, number] = [15, 23, 42]; // #0F172A
const COLOR_HEAD_BG: [number, number, number] = [30, 41, 59]; // #1E293B
const COLOR_MUTED: [number, number, number] = [71, 85, 105]; // #475569
const COLOR_LIGHT_BG: [number, number, number] = [241, 245, 249]; // #F1F5F9
const COLOR_BORDER: [number, number, number] = [203, 213, 225]; // #CBD5E1
const COLOR_ACCENT: [number, number, number] = [22, 101, 52]; // #166534

export function sanitizePdfText(value: string | null | undefined): string {
  if (!value) return '';
  return value
    .normalize('NFKD')
    .replace(/[\u2018\u2019\u201A\u201B]/g, "'")
    .replace(/[\u201C\u201D\u201E\u201F]/g, '"')
    .replace(/[\u2013\u2014\u2015\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u00A0/g, ' ')
    .replace(/\u20B9/g, 'Rs.')
    .replace(/[*_`~]+/g, '')
    .replace(/[^\x20-\x7E\n\r\t]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

function formatRs(amount: number): string {
  const safe = Number.isFinite(amount) ? amount : 0;
  return `Rs. ${new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(safe)}`;
}

function safeFilePart(val: string): string {
  return val.replace(/[^a-zA-Z0-9_-]/g, '-');
}

function ensureSpace(doc: jsPDF, currentY: number, neededHeight: number): number {
  if (currentY + neededHeight > FOOTER_SAFE_Y) {
    doc.addPage();
    return 18;
  }
  return currentY;
}

function addPageFooters(doc: jsPDF, label: string) {
  const totalPages = doc.getNumberOfPages();
  for (let i = 1; i <= totalPages; i++) {
    doc.setPage(i);
    doc.setDrawColor(...COLOR_BORDER);
    doc.setLineWidth(0.3);
    doc.line(MARGIN_X, PAGE_H - 13, PAGE_W - MARGIN_X, PAGE_H - 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...COLOR_MUTED);
    doc.text(sanitizePdfText(label), MARGIN_X, PAGE_H - 8);
    doc.text(`Page ${i} of ${totalPages}`, PAGE_W - MARGIN_X, PAGE_H - 8, { align: 'right' });
  }
}

function cleanWebsiteDisplay(url?: string | null): string {
  if (!url) return '';
  return sanitizePdfText(url).replace(/^https?:\/\//i, '').replace(/\/+$/, '');
}

function buildPdfFooterLabel(profile: BillingProfileDTO, docLabel: string): string {
  return [
    profile.consultancyName,
    cleanWebsiteDisplay(profile.website),
    profile.phone,
    docLabel,
  ]
    .map((part) => sanitizePdfText(part))
    .filter(Boolean)
    .join('  |  ');
}

function drawDocumentHeader(
  doc: jsPDF,
  profile: BillingProfileDTO,
  opts: {
    docHeading: string;
    code: string;
    metaLines: Array<{ label: string; value: string }>;
  }
): number {
  const logoH = 14;
  const logoW = logoH * (NGO_LOGO_WIDTH / NGO_LOGO_HEIGHT);
  let hasLogo = false;
  try {
    doc.addImage(NGO_LOGO_DATA_URI, 'PNG', MARGIN_X, 13, logoW, logoH);
    hasLogo = true;
  } catch {
    hasLogo = false;
  }

  const textX = hasLogo ? MARGIN_X + logoW + 4 : MARGIN_X;
  const maxTextW = hasLogo ? 82 : 112;
  let leftY = 18;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13);
  doc.setTextColor(...COLOR_DARK);
  const nameLines = doc.splitTextToSize(
    sanitizePdfText(profile.consultancyName).toUpperCase(),
    maxTextW
  ) as string[];
  doc.text(nameLines, textX, leftY);
  leftY += nameLines.length * 5.0 + 0.6;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...COLOR_MUTED);
  if (profile.tagline?.trim()) {
    const tagLines = doc.splitTextToSize(sanitizePdfText(profile.tagline), maxTextW) as string[];
    doc.text(tagLines, textX, leftY);
    leftY += tagLines.length * 3.9 + 0.5;
  }
  if (profile.address) {
    const addrLines = doc.splitTextToSize(sanitizePdfText(profile.address), maxTextW) as string[];
    doc.text(addrLines, textX, leftY);
    leftY += addrLines.length * 4.0;
  }
  const phones = [profile.phone, profile.secondaryPhone]
    .map((p) => sanitizePdfText(p))
    .filter(Boolean);
  if (phones.length > 0) {
    doc.text(`Phone: ${phones.join(' / ')}`, textX, leftY);
    leftY += 4.0;
  }
  if (profile.contactEmail) {
    doc.text(`Email: ${sanitizePdfText(profile.contactEmail)}`, textX, leftY);
    leftY += 4.0;
  }
  const siteDisplay = cleanWebsiteDisplay(profile.website);
  if (siteDisplay) {
    doc.text(`Website: ${siteDisplay}`, textX, leftY);
    leftY += 4.0;
  }

  // Right heading
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...COLOR_DARK);
  doc.text(sanitizePdfText(opts.docHeading), PAGE_W - MARGIN_X, 20, { align: 'right' });

  doc.setFontSize(10.5);
  doc.setTextColor(...COLOR_HEAD_BG);
  doc.text(`# ${sanitizePdfText(opts.code)}`, PAGE_W - MARGIN_X, 26.5, { align: 'right' });

  let rightY = 33;
  doc.setFontSize(8.8);
  for (const row of opts.metaLines) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLOR_MUTED);
    doc.text(`${sanitizePdfText(row.label)}:`, PAGE_W - MARGIN_X - 36, rightY, { align: 'right' });
    doc.setFont('helvetica', 'bold');
    doc.setTextColor(...COLOR_DARK);
    doc.text(sanitizePdfText(row.value), PAGE_W - MARGIN_X, rightY, { align: 'right' });
    rightY += 4.5;
  }

  const logoBottomY = hasLogo ? 13 + logoH + 2 : 0;
  const bottomY = Math.max(leftY, rightY, logoBottomY) + 4;
  doc.setDrawColor(...COLOR_BORDER);
  doc.setLineWidth(0.4);
  doc.line(MARGIN_X, bottomY, PAGE_W - MARGIN_X, bottomY);
  return bottomY + 7;
}

function drawClientBlock(
  doc: jsPDF,
  startY: number,
  heading: string,
  client: {
    name: string;
    orgTypeLabel?: string;
    regNo?: string;
    contactPerson?: string;
    city?: string;
    phone?: string;
    email?: string;
  },
  rightSide?: { label: string; value: string }
): number {
  let y = startY;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLOR_MUTED);
  doc.text(heading.toUpperCase(), MARGIN_X, y);

  if (rightSide) {
    doc.text(rightSide.label.toUpperCase(), PAGE_W - MARGIN_X, y, { align: 'right' });
  }
  y += 5;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(...COLOR_DARK);
  const clientNameLines = doc.splitTextToSize(
    sanitizePdfText(client.name) || 'NGO Client',
    rightSide ? 102 : CONTENT_W
  ) as string[];
  doc.text(clientNameLines, MARGIN_X, y);

  let rightValueLines: string[] = [];
  if (rightSide) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    rightValueLines = doc.splitTextToSize(sanitizePdfText(rightSide.value), 72) as string[];
    doc.text(rightValueLines, PAGE_W - MARGIN_X, y, { align: 'right' });
  }
  y += Math.max(clientNameLines.length, rightValueLines.length, 1) * 4.8;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.8);
  doc.setTextColor(...COLOR_MUTED);

  const details: string[] = [];
  if (client.orgTypeLabel || client.regNo) {
    const regPart = client.regNo ? `Reg. No: ${sanitizePdfText(client.regNo)}` : '';
    const typePart = client.orgTypeLabel ? sanitizePdfText(client.orgTypeLabel) : '';
    details.push([typePart, regPart].filter(Boolean).join('  |  '));
  }
  if (client.contactPerson) {
    details.push(`Attn: ${sanitizePdfText(client.contactPerson)}`);
  }
  const contactLine = [client.city, client.phone, client.email]
    .map((v) => sanitizePdfText(v))
    .filter(Boolean)
    .join('  |  ');
  if (contactLine) {
    details.push(contactLine);
  }

  for (const line of details) {
    const wrapped = doc.splitTextToSize(line, CONTENT_W) as string[];
    doc.text(wrapped, MARGIN_X, y);
    y += wrapped.length * 4.2;
  }

  return y + 5;
}

function drawBankAndTerms(
  doc: jsPDF,
  startY: number,
  profile: BillingProfileDTO,
  opts: {
    notes?: string;
    terms?: string;
    requiredDocs?: string[];
  }
): number {
  let y = startY;

  if (opts.requiredDocs && opts.requiredDocs.length > 0) {
    const cleanDocs = opts.requiredDocs
      .map((docName) => sanitizePdfText(docName))
      .filter(Boolean);
    if (cleanDocs.length > 0) {
      y = ensureSpace(doc, y, 16);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...COLOR_DARK);
      doc.text('Required Documents Checklist (Upon Approval)', MARGIN_X, y);
      y += 5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(...COLOR_MUTED);
      cleanDocs.forEach((docName, idx) => {
        const prefix = `${idx + 1}. `;
        const wrapped = doc.splitTextToSize(`${prefix}${docName}`, CONTENT_W - 4) as string[];
        y = ensureSpace(doc, y, wrapped.length * 4.3 + 2);
        wrapped.forEach((line, lineIdx) => {
          doc.text(line, lineIdx === 0 ? MARGIN_X + 2 : MARGIN_X + 6, y);
          y += 4.3;
        });
      });
      y += 4;
    }
  }

  if (opts.notes?.trim()) {
    const cleanNotes = sanitizePdfText(opts.notes);
    if (cleanNotes) {
      const noteLines = doc.splitTextToSize(cleanNotes, CONTENT_W) as string[];
      y = ensureSpace(doc, y, 10 + noteLines.length * 4.2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...COLOR_DARK);
      doc.text('Notes', MARGIN_X, y);
      y += 4.8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.6);
      doc.setTextColor(...COLOR_MUTED);
      doc.text(noteLines, MARGIN_X, y);
      y += noteLines.length * 4.2 + 5;
    }
  }

  const hasBank = Boolean(
    profile.bankName || profile.accountNumber || profile.ifscCode || profile.upiId
  );
  if (hasBank) {
    y = ensureSpace(doc, y, 24);
    doc.setFillColor(...COLOR_LIGHT_BG);
    doc.setDrawColor(...COLOR_BORDER);
    doc.roundedRect(MARGIN_X, y - 2, CONTENT_W, 20, 1.5, 1.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.8);
    doc.setTextColor(...COLOR_DARK);
    doc.text('Bank & UPI Payment Details', MARGIN_X + 3, y + 3);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(...COLOR_MUTED);
    const line1 = [
      profile.accountName ? `Account Name: ${sanitizePdfText(profile.accountName)}` : '',
      profile.bankName ? `Bank: ${sanitizePdfText(profile.bankName)}` : '',
    ]
      .filter(Boolean)
      .join('   |   ');
    const line2 = [
      profile.accountNumber ? `A/c No: ${sanitizePdfText(profile.accountNumber)}` : '',
      profile.ifscCode ? `IFSC: ${sanitizePdfText(profile.ifscCode)}` : '',
      profile.upiId ? `UPI ID: ${sanitizePdfText(profile.upiId)}` : '',
    ]
      .filter(Boolean)
      .join('   |   ');

    if (line1) doc.text(line1, MARGIN_X + 3, y + 8.5);
    if (line2) doc.text(line2, MARGIN_X + 3, y + 13.5);
    y += 24;
  }

  if (opts.terms?.trim()) {
    const cleanTerms = sanitizePdfText(opts.terms);
    if (cleanTerms) {
      const termLines = doc.splitTextToSize(cleanTerms, CONTENT_W) as string[];
      y = ensureSpace(doc, y, 10 + termLines.length * 4.2);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(...COLOR_DARK);
      doc.text('Terms & Conditions', MARGIN_X, y);
      y += 4.8;
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.4);
      doc.setTextColor(...COLOR_MUTED);
      doc.text(termLines, MARGIN_X, y);
      y += termLines.length * 4.2 + 8;
    }
  }

  y = ensureSpace(doc, y, 18);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...COLOR_DARK);
  doc.text('Authorized Signature', MARGIN_X, y);
  doc.setDrawColor(...COLOR_DARK);
  doc.setLineWidth(0.35);
  doc.line(MARGIN_X + 36, y, MARGIN_X + 90, y);

  return y;
}

export function buildQuotationPdf(quotation: QuotationDTO, profile: BillingProfileDTO): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as PdfWithAutoTable;

  const metaLines: Array<{ label: string; value: string }> = [
    { label: 'Quote Date', value: formatDate(quotation.issueDate) },
  ];
  if (quotation.validUntil) {
    metaLines.push({ label: 'Valid Until', value: formatDate(quotation.validUntil) });
  }
  metaLines.push({
    label: 'Status',
    value: quotation.isExpired && quotation.status !== 'CONVERTED'
      ? 'Expired'
      : QUOTATION_STATUS_LABELS[quotation.status],
  });

  let y = drawDocumentHeader(doc, profile, {
    docHeading: 'QUOTATION',
    code: quotation.code,
    metaLines,
  });

  y = drawClientBlock(
    doc,
    y,
    'Prepared For',
    {
      name: quotation.clientName,
      orgTypeLabel: ORG_TYPE_LABELS[quotation.clientOrgType],
      regNo: quotation.clientRegistrationNumber,
      contactPerson: quotation.clientContactPerson,
      city: quotation.clientCity,
      phone: quotation.clientPhone,
      email: quotation.clientEmail,
    },
    { label: 'Proposal Subject', value: quotation.title }
  );

  const hasChecklistSection = quotation.includedRequiredDocs.length > 0;
  const tableBody = quotation.lineItems.map((li, idx) => {
    const cleanTitle = sanitizePdfText(li.title);
    let cleanDescription = sanitizePdfText(li.description);
    if (hasChecklistSection && /^required docs:/i.test(cleanDescription)) {
      cleanDescription = '';
    }
    const desc = cleanDescription ? `${cleanTitle}\n${cleanDescription}` : cleanTitle;
    return [
      String(idx + 1),
      desc,
      QUOTATION_FEE_TYPE_LABELS[li.feeType] || 'Professional Fee',
      `${li.qty}`,
      formatRs(li.rate),
      formatRs(li.amount),
    ];
  });

  autoTable(doc, {
    startY: y,
    head: [['#', 'Item & Description', 'Fee Category', 'Qty', 'Rate', 'Amount']],
    body: tableBody,
    theme: 'grid',
    margin: { left: MARGIN_X, right: MARGIN_X },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: COLOR_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: COLOR_HEAD_BG,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.6,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 79 },
      2: { cellWidth: 32 },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 24, halign: 'right' },
      5: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 20) + 6;
  y = ensureSpace(doc, y, 36);

  const summaryXLabel = PAGE_W - MARGIN_X - 58;
  const summaryXValue = PAGE_W - MARGIN_X;

  doc.setFontSize(9);
  if (quotation.professionalTotal > 0 && quotation.statutoryTotal > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLOR_MUTED);
    doc.text('Professional Fees', summaryXLabel, y);
    doc.text(formatRs(quotation.professionalTotal), summaryXValue, y, { align: 'right' });
    y += 4.8;

    doc.text('Statutory / Govt Fees', summaryXLabel, y);
    doc.text(formatRs(quotation.statutoryTotal), summaryXValue, y, { align: 'right' });
    y += 4.8;
  }

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLOR_DARK);
  doc.text('Sub Total', summaryXLabel, y);
  doc.text(formatRs(quotation.subtotal), summaryXValue, y, { align: 'right' });
  y += 5;

  if (quotation.discount > 0) {
    doc.setTextColor(...COLOR_ACCENT);
    doc.text('Discount', summaryXLabel, y);
    doc.text(`- ${formatRs(quotation.discount)}`, summaryXValue, y, { align: 'right' });
    y += 5;
  }

  doc.setFillColor(...COLOR_LIGHT_BG);
  doc.rect(summaryXLabel - 4, y - 4, 62, 8.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLOR_DARK);
  doc.text('Total Payable', summaryXLabel, y + 1.5);
  doc.text(formatRs(quotation.totalAmount), summaryXValue, y + 1.5, { align: 'right' });
  y += 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...COLOR_MUTED);
  const wordsText = `Total In Words: ${amountToIndianWords(quotation.totalAmount)}`;
  const wordLines = doc.splitTextToSize(wordsText, CONTENT_W) as string[];
  doc.text(wordLines, MARGIN_X, y);
  y += wordLines.length * 4.2 + 5;

  drawBankAndTerms(doc, y, profile, {
    requiredDocs: quotation.includedRequiredDocs,
    notes: quotation.notes || profile.defaultQuoteNotes,
    terms: quotation.termsAndConditions || profile.defaultQuoteTerms,
  });

  addPageFooters(doc, buildPdfFooterLabel(profile, `Quotation ${quotation.code}`));
  return doc;
}

export function downloadQuotationPdf(quotation: QuotationDTO, profile: BillingProfileDTO): void {
  const doc = buildQuotationPdf(quotation, profile);
  doc.save(`${quotation.code}-${safeFilePart(quotation.clientName)}.pdf`);
}

export function previewQuotationPdf(quotation: QuotationDTO, profile: BillingProfileDTO): void {
  const doc = buildQuotationPdf(quotation, profile);
  const blobUrl = doc.output('bloburl');
  window.open(blobUrl, '_blank', 'noopener,noreferrer');
}

export function buildInvoicePdf(payment: PaymentRecordDTO, profile: BillingProfileDTO): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as PdfWithAutoTable;

  const metaLines: Array<{ label: string; value: string }> = [
    { label: 'Invoice Date', value: formatDate(payment.createdAt) },
  ];
  if (payment.dueDate) {
    metaLines.push({ label: 'Due Date', value: formatDate(payment.dueDate) });
  }
  metaLines.push({
    label: 'Status',
    value: payment.isOverdue ? 'Overdue' : PAYMENT_STATUS_LABELS[payment.status],
  });
  if (payment.taskCode) {
    metaLines.push({ label: 'Ref Task', value: payment.taskCode });
  }

  let y = drawDocumentHeader(doc, profile, {
    docHeading: 'INVOICE',
    code: payment.code,
    metaLines,
  });

  y = drawClientBlock(doc, y, 'Bill To', {
    name: payment.clientName,
    orgTypeLabel: payment.clientOrgType ? ORG_TYPE_LABELS[payment.clientOrgType] : undefined,
    regNo: payment.clientRegistrationNumber || undefined,
    contactPerson: payment.clientContactPerson || undefined,
    city: payment.clientCity || undefined,
    phone: payment.clientPhone,
    email: payment.clientEmail || undefined,
  });

  const rows =
    payment.lineItems && payment.lineItems.length > 0
      ? payment.lineItems.map((li, idx) => {
          const cleanTitle = sanitizePdfText(li.title);
          const cleanDesc = sanitizePdfText(li.description);
          return [
            String(idx + 1),
            cleanDesc ? `${cleanTitle}\n${cleanDesc}` : cleanTitle,
            QUOTATION_FEE_TYPE_LABELS[li.feeType] || 'Professional Fee',
            String(li.qty),
            formatRs(li.rate),
            formatRs(li.amount),
          ];
        })
      : [
          [
            '1',
            sanitizePdfText(
              payment.taskCode ? `${payment.title} (${payment.taskCode})` : payment.title
            ),
            'Consultancy Fee',
            '1',
            formatRs(payment.billedAmount + (payment.discount || 0)),
            formatRs(payment.billedAmount + (payment.discount || 0)),
          ],
        ];

  autoTable(doc, {
    startY: y,
    head: [['#', 'Service / Particular', 'Fee Category', 'Qty', 'Rate', 'Amount']],
    body: rows,
    theme: 'grid',
    margin: { left: MARGIN_X, right: MARGIN_X },
    styles: {
      font: 'helvetica',
      fontSize: 8.5,
      cellPadding: 2.8,
      textColor: COLOR_DARK,
      lineColor: COLOR_BORDER,
      lineWidth: 0.2,
      valign: 'top',
    },
    headStyles: {
      fillColor: COLOR_HEAD_BG,
      textColor: [255, 255, 255],
      fontStyle: 'bold',
      fontSize: 8.6,
    },
    columnStyles: {
      0: { cellWidth: 9, halign: 'center' },
      1: { cellWidth: 79 },
      2: { cellWidth: 32 },
      3: { cellWidth: 12, halign: 'center' },
      4: { cellWidth: 24, halign: 'right' },
      5: { cellWidth: 26, halign: 'right', fontStyle: 'bold' },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 20) + 6;
  y = ensureSpace(doc, y, 42);

  const summaryXLabel = PAGE_W - MARGIN_X - 58;
  const summaryXValue = PAGE_W - MARGIN_X;
  const subtotal = payment.billedAmount + (payment.discount || 0);

  doc.setFontSize(9);
  if (payment.discount && payment.discount > 0) {
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(...COLOR_DARK);
    doc.text('Sub Total', summaryXLabel, y);
    doc.text(formatRs(subtotal), summaryXValue, y, { align: 'right' });
    y += 4.8;

    doc.setTextColor(...COLOR_ACCENT);
    doc.text('Discount', summaryXLabel, y);
    doc.text(`- ${formatRs(payment.discount)}`, summaryXValue, y, { align: 'right' });
    y += 4.8;
  }

  doc.setFont('helvetica', 'bold');
  doc.setTextColor(...COLOR_DARK);
  doc.text('Total Billed', summaryXLabel, y);
  doc.text(formatRs(payment.billedAmount), summaryXValue, y, { align: 'right' });
  y += 5;

  doc.setFont('helvetica', 'normal');
  doc.setTextColor(...COLOR_ACCENT);
  doc.text('Less: Amount Paid', summaryXLabel, y);
  doc.text(`- ${formatRs(payment.paidAmount)}`, summaryXValue, y, { align: 'right' });
  y += 5.5;

  doc.setFillColor(...COLOR_LIGHT_BG);
  doc.rect(summaryXLabel - 4, y - 4, 62, 8.5, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10.5);
  doc.setTextColor(...COLOR_DARK);
  doc.text('Balance Due', summaryXLabel, y + 1.5);
  doc.text(formatRs(payment.balanceAmount), summaryXValue, y + 1.5, { align: 'right' });
  y += 10;

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.4);
  doc.setTextColor(...COLOR_MUTED);
  const words = `Billed Amount In Words: ${amountToIndianWords(payment.billedAmount)}`;
  const wordLines = doc.splitTextToSize(words, CONTENT_W) as string[];
  doc.text(wordLines, MARGIN_X, y);
  y += wordLines.length * 4.2 + 5;

  if (payment.installments.length > 0) {
    y = ensureSpace(doc, y, 28);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(...COLOR_DARK);
    doc.text('Payments Received History', MARGIN_X, y);
    y += 3;

    autoTable(doc, {
      startY: y,
      head: [['Receipt No.', 'Date', 'Mode', 'UTR / Reference', 'Amount']],
      body: payment.installments.map((inst, i) => [
        sanitizePdfText(inst.receiptNo || `RCP-${payment.code}-${i + 1}`),
        formatDate(inst.paidAt),
        PAYMENT_MODE_LABELS[inst.mode] || inst.mode,
        sanitizePdfText(inst.reference) || '-',
        formatRs(inst.amount),
      ]),
      theme: 'striped',
      margin: { left: MARGIN_X, right: MARGIN_X },
      styles: { font: 'helvetica', fontSize: 8.2, cellPadding: 2.2, textColor: COLOR_DARK },
      headStyles: { fillColor: [71, 85, 105], textColor: [255, 255, 255], fontStyle: 'bold' },
      columnStyles: {
        4: { halign: 'right', fontStyle: 'bold' },
      },
    });
    y = (doc.lastAutoTable?.finalY ?? y + 16) + 6;
  }

  drawBankAndTerms(doc, y, profile, {
    notes: payment.notes,
    terms: profile.defaultInvoiceTerms,
  });

  addPageFooters(doc, buildPdfFooterLabel(profile, `Invoice ${payment.code}`));
  return doc;
}

export function downloadInvoicePdf(payment: PaymentRecordDTO, profile: BillingProfileDTO): void {
  const doc = buildInvoicePdf(payment, profile);
  doc.save(`${payment.code}-${safeFilePart(payment.clientName)}.pdf`);
}

export function previewInvoicePdf(payment: PaymentRecordDTO, profile: BillingProfileDTO): void {
  const doc = buildInvoicePdf(payment, profile);
  window.open(doc.output('bloburl'), '_blank', 'noopener,noreferrer');
}

export function buildReceiptPdf(
  payment: PaymentRecordDTO,
  installment: PaymentInstallmentDTO,
  profile: BillingProfileDTO
): jsPDF {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' }) as PdfWithAutoTable;
  const receiptCode = installment.receiptNo || `RCP-${payment.code}`;

  let y = drawDocumentHeader(doc, profile, {
    docHeading: 'RECEIPT',
    code: receiptCode,
    metaLines: [
      { label: 'Receipt Date', value: formatDate(installment.paidAt) },
      { label: 'Invoice Ref', value: payment.code },
      { label: 'Mode', value: PAYMENT_MODE_LABELS[installment.mode] || installment.mode },
    ],
  });

  y = drawClientBlock(doc, y, 'Received With Thanks From', {
    name: payment.clientName,
    orgTypeLabel: payment.clientOrgType ? ORG_TYPE_LABELS[payment.clientOrgType] : undefined,
    regNo: payment.clientRegistrationNumber || undefined,
    contactPerson: payment.clientContactPerson || undefined,
    city: payment.clientCity || undefined,
    phone: payment.clientPhone,
    email: payment.clientEmail || undefined,
  });

  // Highlight amount card
  doc.setFillColor(...COLOR_LIGHT_BG);
  doc.setDrawColor(...COLOR_BORDER);
  doc.roundedRect(MARGIN_X, y, CONTENT_W, 24, 2, 2, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...COLOR_MUTED);
  doc.text('AMOUNT RECEIVED', MARGIN_X + 5, y + 7);

  doc.setFontSize(18);
  doc.setTextColor(...COLOR_ACCENT);
  doc.text(formatRs(installment.amount), MARGIN_X + 5, y + 16);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.6);
  doc.setTextColor(...COLOR_DARK);
  const words = amountToIndianWords(installment.amount);
  const wordLines = doc.splitTextToSize(words, 95) as string[];
  doc.text(wordLines, PAGE_W - MARGIN_X - 5, y + 10, { align: 'right' });

  y += 32;

  autoTable(doc, {
    startY: y,
    head: [['Particulars', 'Details']],
    body: [
      ['Against Invoice', sanitizePdfText(`${payment.code} - ${payment.title}`)],
      ...(payment.taskCode ? [['Linked Task', sanitizePdfText(payment.taskCode)]] : []),
      ['Payment Date', formatDate(installment.paidAt)],
      ['Payment Mode', PAYMENT_MODE_LABELS[installment.mode] || installment.mode],
      ['UTR / Reference No.', sanitizePdfText(installment.reference) || 'N/A'],
      ...(installment.note ? [['Receipt Note', sanitizePdfText(installment.note)]] : []),
      ['Total Invoice Billed', formatRs(payment.billedAmount)],
      ['Total Paid To Date', formatRs(payment.paidAmount)],
      [
        'Remaining Balance',
        payment.balanceAmount > 0 ? formatRs(payment.balanceAmount) : 'Rs. 0.00 (Settled in Full)',
      ],
      ['Recorded By', sanitizePdfText(installment.recordedByName)],
    ],
    theme: 'grid',
    margin: { left: MARGIN_X, right: MARGIN_X },
    styles: { font: 'helvetica', fontSize: 9, cellPadding: 3, textColor: COLOR_DARK },
    headStyles: { fillColor: COLOR_HEAD_BG, textColor: [255, 255, 255], fontStyle: 'bold' },
    columnStyles: {
      0: { cellWidth: 55, fontStyle: 'bold', fillColor: [248, 250, 252] },
      1: { cellWidth: CONTENT_W - 55 },
    },
  });

  y = (doc.lastAutoTable?.finalY ?? y + 60) + 14;
  drawBankAndTerms(doc, y, profile, {
    notes: 'This is a system-generated payment receipt acknowledging funds received.',
  });

  addPageFooters(doc, buildPdfFooterLabel(profile, `Payment Receipt ${receiptCode}`));
  return doc;
}

export function downloadReceiptPdf(
  payment: PaymentRecordDTO,
  installment: PaymentInstallmentDTO,
  profile: BillingProfileDTO
): void {
  const doc = buildReceiptPdf(payment, installment, profile);
  const receiptCode = installment.receiptNo || `RCP-${payment.code}`;
  doc.save(`${receiptCode}-${safeFilePart(payment.clientName)}.pdf`);
}

export function previewReceiptPdf(
  payment: PaymentRecordDTO,
  installment: PaymentInstallmentDTO,
  profile: BillingProfileDTO
): void {
  const doc = buildReceiptPdf(payment, installment, profile);
  window.open(doc.output('bloburl'), '_blank', 'noopener,noreferrer');
}
