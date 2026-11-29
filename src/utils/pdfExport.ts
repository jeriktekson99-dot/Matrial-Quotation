import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { DEFAULT_COMPANY_PROFILE } from '../data/defaults';
import { CompanyProfile, Quotation } from '../types/quotation';
import {
  formatDisplayDate,
  formatNumber,
  getEffectiveLineAmount,
  getQuotationGroups,
} from './format';

interface JsPdfWithAutoTable extends jsPDF {
  lastAutoTable?: {
    finalY: number;
  };
}

interface LayoutPreset {
  margin: number;
  headerTitleSize: number;
  headerMetaSize: number;
  infoFontSize: number;
  infoPadY: number;
  bannerFontSize: number;
  bannerPadY: number;
  tableFontSize: number;
  cellPadY: number;
  cellPadX: number;
  notesFontSize: number;
  sigGap: number;
  inlineSpecs: boolean;
}

const LAYOUT_PRESETS: LayoutPreset[] = [
  {
    margin: 12,
    headerTitleSize: 13,
    headerMetaSize: 8.2,
    infoFontSize: 8.2,
    infoPadY: 2.4,
    bannerFontSize: 10.5,
    bannerPadY: 2.6,
    tableFontSize: 8.2,
    cellPadY: 2.2,
    cellPadX: 2.4,
    notesFontSize: 8.0,
    sigGap: 11,
    inlineSpecs: false,
  },
  {
    margin: 10,
    headerTitleSize: 12,
    headerMetaSize: 7.8,
    infoFontSize: 7.6,
    infoPadY: 1.8,
    bannerFontSize: 9.8,
    bannerPadY: 2.0,
    tableFontSize: 7.4,
    cellPadY: 1.5,
    cellPadX: 2.0,
    notesFontSize: 7.4,
    sigGap: 9,
    inlineSpecs: false,
  },
  {
    margin: 8.5,
    headerTitleSize: 11,
    headerMetaSize: 7.4,
    infoFontSize: 7.1,
    infoPadY: 1.4,
    bannerFontSize: 9.0,
    bannerPadY: 1.6,
    tableFontSize: 6.7,
    cellPadY: 1.1,
    cellPadX: 1.8,
    notesFontSize: 6.8,
    sigGap: 7.5,
    inlineSpecs: true,
  },
  {
    margin: 7,
    headerTitleSize: 10.5,
    headerMetaSize: 7.0,
    infoFontSize: 6.6,
    infoPadY: 1.1,
    bannerFontSize: 8.4,
    bannerPadY: 1.2,
    tableFontSize: 6.0,
    cellPadY: 0.8,
    cellPadX: 1.5,
    notesFontSize: 6.3,
    sigGap: 6.5,
    inlineSpecs: true,
  },
  {
    margin: 6,
    headerTitleSize: 9.5,
    headerMetaSize: 6.5,
    infoFontSize: 6.0,
    infoPadY: 0.9,
    bannerFontSize: 7.8,
    bannerPadY: 1.0,
    tableFontSize: 5.2,
    cellPadY: 0.55,
    cellPadX: 1.2,
    notesFontSize: 5.8,
    sigGap: 5.5,
    inlineSpecs: true,
  },
  {
    margin: 5,
    headerTitleSize: 9.0,
    headerMetaSize: 6.0,
    infoFontSize: 5.5,
    infoPadY: 0.7,
    bannerFontSize: 7.2,
    bannerPadY: 0.8,
    tableFontSize: 4.4,
    cellPadY: 0.35,
    cellPadX: 1.0,
    notesFontSize: 5.2,
    sigGap: 4.5,
    inlineSpecs: true,
  },
];

function renderDocumentWithPreset(
  quote: Quotation,
  companyProfile: CompanyProfile,
  preset: LayoutPreset,
  allowOverflowClamp = false
): JsPdfWithAutoTable {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
  }) as JsPdfWithAutoTable;

  const pageWidth = doc.internal.pageSize.getWidth();
  const pageHeight = doc.internal.pageSize.getHeight();
  const { margin } = preset;
  const contentWidth = pageWidth - margin * 2;
  const borderColor: [number, number, number] = [15, 23, 42];

  const resolvedCompanyName =
    companyProfile.name?.trim() || DEFAULT_COMPANY_PROFILE.name;

  // --- TOP BRAND + QUOTE METADATA (Quote # & Issue Date) ---
  const topHeaderY = margin + 3;
  doc.setTextColor(15, 23, 42);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(preset.headerTitleSize);
  doc.text(resolvedCompanyName, margin, topHeaderY);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(preset.headerMetaSize);
  doc.setTextColor(71, 85, 105);
  doc.text(
    `Quote #: ${quote.quoteNumber || '—'}`,
    pageWidth - margin,
    topHeaderY - 1.5,
    { align: 'right' }
  );
  doc.text(
    `Issue Date: ${formatDisplayDate(quote.issueDate)}`,
    pageWidth - margin,
    topHeaderY + 2.2,
    { align: 'right' }
  );

  // --- TOP CLIENT & COMPANY INFO BOX ---
  const clientLeftLines: string[] = [
    `Client Name: ${quote.customerName || '—'}${
      quote.customerCompany ? ` (${quote.customerCompany})` : ''
    }`,
  ];
  const contactParts: string[] = [];
  if (quote.customerPhone) contactParts.push(`Tel: ${quote.customerPhone}`);
  if (quote.customerEmail) contactParts.push(`Email: ${quote.customerEmail}`);
  if (contactParts.length > 0) {
    clientLeftLines.push(contactParts.join('  |  '));
  }

  const companyLeftLines: string[] = [];
  if (companyProfile.address?.trim()) {
    companyLeftLines.push(companyProfile.address.trim());
  }
  if (companyProfile.phone?.trim()) {
    companyLeftLines.push(`Direct Inquiry: ${companyProfile.phone.trim()}`);
  }

  autoTable(doc, {
    startY: topHeaderY + 4.5,
    margin: { left: margin, right: margin, bottom: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: preset.infoFontSize,
      textColor: [15, 23, 42],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: {
        top: preset.infoPadY,
        right: preset.cellPadX + 0.4,
        bottom: preset.infoPadY,
        left: preset.cellPadX + 0.4,
      },
      valign: 'middle',
    },
    columnStyles: {
      0: { cellWidth: contentWidth * 0.58 },
      1: { cellWidth: contentWidth * 0.42 },
    },
    body: [
      [
        {
          content: clientLeftLines.join('\n'),
          styles: {
            fillColor: [219, 234, 254],
            fontStyle: 'bold',
          },
        },
        {
          content: `Address: ${quote.deliveryAddress || '—'}`,
          styles: {
            fillColor: [219, 234, 254],
            fontStyle: 'bold',
          },
        },
      ],
      [
        {
          content: companyLeftLines.join('\n') || '—',
          styles: {
            fillColor: [255, 255, 255],
            fontStyle: 'normal',
          },
        },
        {
          content: companyProfile.website?.trim()
            ? `Website: ${companyProfile.website.trim()}`
            : 'Website: —',
          styles: {
            fillColor: [255, 255, 255],
            fontStyle: 'normal',
          },
        },
      ],
    ],
  });

  const infoBoxBottomY = doc.lastAutoTable?.finalY ?? topHeaderY + 20;

  // --- DOCUMENT TITLE BANNER ---
  const bannerTitle = quote.documentTitle?.trim() || 'MATERIAL QUOTATION';

  autoTable(doc, {
    startY: infoBoxBottomY + 1.5,
    margin: { left: margin, right: margin, bottom: margin },
    theme: 'grid',
    styles: {
      font: 'helvetica',
      fontSize: preset.bannerFontSize,
      textColor: [15, 23, 42],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: {
        top: preset.bannerPadY,
        right: 3,
        bottom: preset.bannerPadY,
        left: 3,
      },
      halign: 'center',
      valign: 'middle',
    },
    body: [
      [
        {
          content: bannerTitle,
          styles: {
            fillColor: [217, 217, 217],
            fontStyle: 'bold',
          },
        },
      ],
    ],
  });

  const bannerBottomY = doc.lastAutoTable?.finalY ?? infoBoxBottomY + 10;

  // --- MEASURE FOOTER HEIGHT SO TABLE RESERVES SPACE ON PAGE 1 ---
  const notesText = quote.notes?.trim() || '';
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(preset.notesFontSize);
  const wrappedNotes = notesText ? doc.splitTextToSize(notesText, contentWidth) : [];
  const notesLineHeight = preset.notesFontSize * 0.42;
  const notesBlockHeight =
    wrappedNotes.length > 0
      ? 4.2 + wrappedNotes.length * notesLineHeight + 3
      : 2;
  const sigBlockHeight = preset.sigGap + 10;
  const reservedFooterHeight = notesBlockHeight + sigBlockHeight;

  // --- MAIN ITEMIZED GRID TABLE ---
  const groups = getQuotationGroups(quote);
  const bodyRows: Array<Array<string | Record<string, unknown>>> = [];

  groups.forEach((group, groupIndex) => {
    const items = group.items.length > 0 ? group.items : [];
    const spanCount = Math.max(1, items.length);

    if (items.length === 0) {
      bodyRows.push([
        {
          content: String(groupIndex + 1),
          styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' },
        },
        {
          content: group.categoryName || 'Category',
          styles: {
            halign: 'center',
            valign: 'middle',
            fillColor: [180, 198, 231],
            fontStyle: 'bold',
          },
        },
        { content: '—', styles: { fontStyle: 'bold' } },
        '',
        '',
        '',
        '',
      ]);
      return;
    }

    items.forEach((item, itemIdx) => {
      const specsTrimmed = item.specs?.trim();
      const detailText = specsTrimmed
        ? preset.inlineSpecs
          ? `${item.name} — ${specsTrimmed}`
          : `${item.name}\n${specsTrimmed}`
        : item.name || 'Unnamed Item';

      const qtyText =
        item.quantity !== null &&
        item.quantity !== undefined &&
        Number.isFinite(item.quantity)
          ? String(item.quantity)
          : '';

      const unitPriceText =
        item.unitPrice !== null &&
        item.unitPrice !== undefined &&
        Number.isFinite(item.unitPrice)
          ? formatNumber(item.unitPrice)
          : '';

      const effectiveAmt = getEffectiveLineAmount(item);
      const amountText = effectiveAmt !== null ? formatNumber(effectiveAmt) : '';

      const subItemCells = [
        {
          content: detailText,
          styles: { fontStyle: 'bold' },
        },
        {
          content: qtyText,
          styles: { halign: 'center' },
        },
        {
          content: item.unit || '',
          styles: { halign: 'center' },
        },
        {
          content: unitPriceText,
          styles: { halign: 'right' },
        },
        {
          content: amountText,
          styles: { halign: 'right' },
        },
      ];

      if (itemIdx === 0) {
        bodyRows.push([
          {
            content: String(groupIndex + 1),
            rowSpan: spanCount,
            styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' },
          },
          {
            content: group.categoryName || 'Category',
            rowSpan: spanCount,
            styles: {
              halign: 'center',
              valign: 'middle',
              fillColor: [180, 198, 231],
              fontStyle: 'bold',
            },
          },
          ...subItemCells,
        ]);
      } else {
        bodyRows.push(subItemCells);
      }
    });
  });

  // Optional Labor Row
  if (quote.labor?.enabled) {
    const labor = quote.labor;
    const laborQty =
      labor.quantity !== null &&
      labor.quantity !== undefined &&
      Number.isFinite(labor.quantity)
        ? String(labor.quantity)
        : '';
    const laborUnitPrice =
      labor.unitPrice !== null &&
      labor.unitPrice !== undefined &&
      Number.isFinite(labor.unitPrice)
        ? formatNumber(labor.unitPrice)
        : '';
    const laborEffective = getEffectiveLineAmount(labor);
    const laborAmtText =
      laborEffective !== null ? formatNumber(laborEffective) : '';

    bodyRows.push([
      {
        content: String(groups.length + 1),
        styles: { halign: 'center', valign: 'middle', fontStyle: 'bold' },
      },
      {
        content: 'Labor',
        styles: {
          halign: 'center',
          valign: 'middle',
          fillColor: [180, 198, 231],
          fontStyle: 'bold',
        },
      },
      {
        content: labor.detail || 'Installation & Labor',
        styles: { fontStyle: 'bold' },
      },
      { content: laborQty, styles: { halign: 'center' } },
      { content: labor.unit || 'lot', styles: { halign: 'center' } },
      { content: laborUnitPrice, styles: { halign: 'right' } },
      { content: laborAmtText, styles: { halign: 'right' } },
    ]);
  }

  // Optional Delivery / Discount / VAT rows if non-zero
  const hasAdjustments =
    quote.deliveryFee > 0 || quote.discount > 0 || quote.taxRate > 0;
  if (hasAdjustments) {
    bodyRows.push([
      { content: '', colSpan: 4 },
      { content: 'Subtotal:', styles: { halign: 'right', fontStyle: 'bold' } },
      { content: '' },
      { content: formatNumber(quote.subtotal), styles: { halign: 'right' } },
    ]);
    if (quote.deliveryFee > 0) {
      bodyRows.push([
        { content: '', colSpan: 4 },
        { content: 'Delivery:', styles: { halign: 'right' } },
        { content: '' },
        { content: formatNumber(quote.deliveryFee), styles: { halign: 'right' } },
      ]);
    }
    if (quote.discount > 0) {
      bodyRows.push([
        { content: '', colSpan: 4 },
        { content: 'Discount:', styles: { halign: 'right' } },
        { content: '' },
        {
          content: `-${formatNumber(quote.discount)}`,
          styles: { halign: 'right' },
        },
      ]);
    }
    if (quote.taxRate > 0) {
      bodyRows.push([
        { content: '', colSpan: 4 },
        {
          content: `VAT (${quote.taxRate}%):`,
          styles: { halign: 'right' },
        },
        { content: '' },
        { content: formatNumber(quote.taxAmount), styles: { halign: 'right' } },
      ]);
    }
  }

  // Final Total Row: Total: right-aligned under Unit, Grand Total right-aligned under AMOUNT
  bodyRows.push([
    { content: '', colSpan: 4 },
    {
      content: 'Total:',
      styles: { halign: 'right', fontStyle: 'bold', fillColor: [248, 250, 252] },
    },
    {
      content: '',
      styles: { fillColor: [248, 250, 252] },
    },
    {
      content: formatNumber(quote.grandTotal),
      styles: { halign: 'right', fontStyle: 'bold', fillColor: [248, 250, 252] },
    },
  ]);

  autoTable(doc, {
    startY: bannerBottomY,
    margin: {
      left: margin,
      right: margin,
      bottom: allowOverflowClamp ? margin : margin + reservedFooterHeight,
    },
    theme: 'grid',
    head: [
      [
        {
          content: 'NO.',
          rowSpan: 2,
          styles: { valign: 'middle', halign: 'center' },
        },
        {
          content: 'Product',
          rowSpan: 2,
          styles: { valign: 'middle', halign: 'center' },
        },
        {
          content: 'Product Detail',
          rowSpan: 2,
          styles: { valign: 'middle', halign: 'center' },
        },
        {
          content: 'QTY',
          rowSpan: 2,
          styles: { valign: 'middle', halign: 'center' },
        },
        {
          content: 'Unit',
          rowSpan: 2,
          styles: { valign: 'middle', halign: 'center' },
        },
        { content: 'Unit Price', styles: { halign: 'center' } },
        { content: 'AMOUNT', styles: { halign: 'center' } },
      ],
      [
        { content: 'PHP', styles: { halign: 'center' } },
        { content: 'PHP', styles: { halign: 'center' } },
      ],
    ],
    body: bodyRows as never,
    styles: {
      font: 'helvetica',
      fontSize: preset.tableFontSize,
      textColor: [15, 23, 42],
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: {
        top: preset.cellPadY,
        right: preset.cellPadX,
        bottom: preset.cellPadY,
        left: preset.cellPadX,
      },
      valign: 'middle',
    },
    headStyles: {
      fillColor: [255, 255, 255],
      textColor: [15, 23, 42],
      fontStyle: 'bold',
      fontSize: preset.tableFontSize,
      lineColor: borderColor,
      lineWidth: 0.25,
      cellPadding: {
        top: preset.cellPadY,
        right: preset.cellPadX,
        bottom: preset.cellPadY,
        left: preset.cellPadX,
      },
    },
    columnStyles: {
      0: { cellWidth: 9 },
      1: { cellWidth: 32 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 12 },
      4: { cellWidth: 15 },
      5: { cellWidth: 25 },
      6: { cellWidth: 27 },
    },
  });

  // Enforce strict single-page rendering when fallback clamp is used
  while (doc.getNumberOfPages() > 1) {
    doc.deletePage(doc.getNumberOfPages());
  }
  doc.setPage(1);

  const tableBottomY = Math.min(
    doc.lastAutoTable?.finalY ?? bannerBottomY + 30,
    pageHeight - margin - sigBlockHeight - 2
  );

  // --- NOTES / WARRANTY REMARKS & SIGNATORY FOOTER (ALWAYS ON PAGE 1) ---
  let cursorY = tableBottomY + 3.5;

  if (wrappedNotes.length > 0) {
    const maxNotesBottom = pageHeight - margin - sigBlockHeight - 2;
    if (cursorY + 4 < maxNotesBottom) {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(preset.notesFontSize + 0.3);
      doc.setTextColor(15, 23, 42);
      doc.text('Notes / Warranty Remarks:', margin, cursorY);
      cursorY += 3.5;

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(preset.notesFontSize);
      doc.setTextColor(51, 65, 85);
      const maxNoteLines = Math.max(
        1,
        Math.floor((maxNotesBottom - cursorY) / notesLineHeight)
      );
      const notesToPrint = wrappedNotes.slice(0, maxNoteLines);
      doc.text(notesToPrint, margin, cursorY);
      cursorY += notesToPrint.length * notesLineHeight + 2;
    }
  }

  // Signatory block pinned cleanly within Page 1
  const sigBlockTopY = Math.min(
    Math.max(cursorY + 1, pageHeight - margin - sigBlockHeight),
    pageHeight - margin - sigBlockHeight
  );
  const sigLineY = sigBlockTopY + preset.sigGap;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(Math.max(6.8, preset.notesFontSize));
  doc.setTextColor(71, 85, 105);
  doc.text('Prepared By:', margin, sigBlockTopY);
  doc.text('Conforme:', pageWidth - margin - 60, sigBlockTopY);

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.28);
  doc.line(margin, sigLineY, margin + 60, sigLineY);
  doc.line(pageWidth - margin - 60, sigLineY, pageWidth - margin, sigLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(Math.max(7.0, preset.notesFontSize + 0.3));
  doc.setTextColor(15, 23, 42);
  doc.text(
    companyProfile.preparedByName?.trim() || 'Admin Staff',
    margin,
    sigLineY + 3.8
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(Math.max(6.4, preset.notesFontSize - 0.3));
  doc.setTextColor(71, 85, 105);
  if (companyProfile.preparedByTitle?.trim()) {
    doc.text(companyProfile.preparedByTitle.trim(), margin, sigLineY + 7.2);
  }
  doc.text(
    'Customer Signature Over Printed Name',
    pageWidth - margin - 60,
    sigLineY + 3.8
  );

  return doc;
}

export function downloadQuotationPdf(
  quote: Quotation,
  companyProfile: CompanyProfile = DEFAULT_COMPANY_PROFILE
): void {
  let finalDoc: JsPdfWithAutoTable | null = null;

  for (let i = 0; i < LAYOUT_PRESETS.length; i++) {
    const candidate = renderDocumentWithPreset(
      quote,
      companyProfile,
      LAYOUT_PRESETS[i],
      false
    );
    if (candidate.getNumberOfPages() === 1) {
      finalDoc = candidate;
      break;
    }
  }

  if (!finalDoc) {
    finalDoc = renderDocumentWithPreset(
      quote,
      companyProfile,
      LAYOUT_PRESETS[LAYOUT_PRESETS.length - 1],
      true
    );
  }

  const safeFilename = (
    quote.quoteNumber ||
    quote.documentTitle ||
    'quotation'
  ).replace(/[^a-zA-Z0-9-_]/g, '_');
  finalDoc.save(`${safeFilename}.pdf`);
}
