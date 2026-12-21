import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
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
  sectionGap: number;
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

const PT_TO_MM = 0.352778;

const LAYOUT_PRESETS: LayoutPreset[] = [
  {
    margin: 12,
    sectionGap: 3.5,
    headerTitleSize: 13,
    headerMetaSize: 8.4,
    infoFontSize: 8.2,
    infoPadY: 2.5,
    bannerFontSize: 10.5,
    bannerPadY: 2.8,
    tableFontSize: 8.2,
    cellPadY: 2.3,
    cellPadX: 2.4,
    notesFontSize: 8.0,
    sigGap: 11,
    inlineSpecs: false,
  },
  {
    margin: 10,
    sectionGap: 3.0,
    headerTitleSize: 12,
    headerMetaSize: 8.0,
    infoFontSize: 7.8,
    infoPadY: 2.0,
    bannerFontSize: 9.8,
    bannerPadY: 2.2,
    tableFontSize: 7.6,
    cellPadY: 1.7,
    cellPadX: 2.1,
    notesFontSize: 7.5,
    sigGap: 9.5,
    inlineSpecs: false,
  },
  {
    margin: 9,
    sectionGap: 2.5,
    headerTitleSize: 11.5,
    headerMetaSize: 7.5,
    infoFontSize: 7.3,
    infoPadY: 1.6,
    bannerFontSize: 9.2,
    bannerPadY: 1.8,
    tableFontSize: 7.0,
    cellPadY: 1.3,
    cellPadX: 1.8,
    notesFontSize: 7.0,
    sigGap: 8.5,
    inlineSpecs: true,
  },
  {
    margin: 8,
    sectionGap: 2.0,
    headerTitleSize: 10.5,
    headerMetaSize: 7.0,
    infoFontSize: 6.8,
    infoPadY: 1.3,
    bannerFontSize: 8.5,
    bannerPadY: 1.4,
    tableFontSize: 6.4,
    cellPadY: 1.0,
    cellPadX: 1.6,
    notesFontSize: 6.6,
    sigGap: 7.5,
    inlineSpecs: true,
  },
  {
    margin: 7,
    sectionGap: 1.8,
    headerTitleSize: 10.0,
    headerMetaSize: 6.6,
    infoFontSize: 6.4,
    infoPadY: 1.0,
    bannerFontSize: 8.0,
    bannerPadY: 1.1,
    tableFontSize: 5.8,
    cellPadY: 0.75,
    cellPadX: 1.4,
    notesFontSize: 6.2,
    sigGap: 6.5,
    inlineSpecs: true,
  },
  {
    margin: 6,
    sectionGap: 1.5,
    headerTitleSize: 9.5,
    headerMetaSize: 6.2,
    infoFontSize: 6.0,
    infoPadY: 0.85,
    bannerFontSize: 7.6,
    bannerPadY: 0.9,
    tableFontSize: 5.3,
    cellPadY: 0.55,
    cellPadX: 1.2,
    notesFontSize: 5.8,
    sigGap: 5.5,
    inlineSpecs: true,
  },
];

function formatPositiveNumberOrBlank(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) {
    return '';
  }
  return formatNumber(value);
}

function renderDocumentWithPreset(
  quote: Quotation,
  companyProfile: CompanyProfile,
  preset: LayoutPreset,
  allowMultiPage: boolean
): JsPdfWithAutoTable | null {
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

  // --- TOP BRAND (OPTIONAL LOGO + COMPANY NAME) + QUOTE METADATA ---
  const logoDataUrl = companyProfile.logoUrl?.trim() || '';
  const leftBlockMaxWidth = contentWidth * 0.62;
  let renderedLogoWidth = 0;
  let renderedLogoHeight = 0;
  let logoFormat: 'PNG' | 'JPEG' = 'PNG';
  let hasValidLogo = false;

  if (logoDataUrl) {
    try {
      const props = doc.getImageProperties(logoDataUrl);
      const natW = props.width > 0 ? props.width : 1;
      const natH = props.height > 0 ? props.height : 1;
      const aspect = natW / natH;
      const maxLogoHeight = Math.max(8.5, preset.headerTitleSize * 0.98);
      const maxLogoWidth = Math.min(34, contentWidth * 0.22);

      renderedLogoHeight = maxLogoHeight;
      renderedLogoWidth = renderedLogoHeight * aspect;
      if (renderedLogoWidth > maxLogoWidth) {
        renderedLogoWidth = maxLogoWidth;
        renderedLogoHeight = renderedLogoWidth / aspect;
      }

      const lower = logoDataUrl.toLowerCase();
      logoFormat =
        lower.startsWith('data:image/jpeg') || lower.startsWith('data:image/jpg')
          ? 'JPEG'
          : 'PNG';
      hasValidLogo = true;
    } catch {
      hasValidLogo = false;
      renderedLogoWidth = 0;
      renderedLogoHeight = 0;
    }
  }

  const logoGap = hasValidLogo ? 3.2 : 0;
  const textX = margin + renderedLogoWidth + logoGap;
  const textMaxWidth = Math.max(30, leftBlockMaxWidth - renderedLogoWidth - logoGap);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(preset.headerTitleSize);
  doc.setTextColor(15, 23, 42);
  const titleLines = doc.splitTextToSize(
    resolvedCompanyName,
    textMaxWidth
  ) as string[];
  const titleLineHeight = preset.headerTitleSize * PT_TO_MM * 1.22;
  const titleBlockHeight = titleLines.length * titleLineHeight;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(preset.headerMetaSize);
  const metaLineHeight = preset.headerMetaSize * PT_TO_MM * 1.35;
  const metaBlockHeight = metaLineHeight * 2;

  const leftBlockHeight = Math.max(renderedLogoHeight, titleBlockHeight);
  const topBlockHeight = Math.max(leftBlockHeight, metaBlockHeight);

  if (hasValidLogo) {
    const logoY = margin + (topBlockHeight - renderedLogoHeight) / 2;
    try {
      doc.addImage(
        logoDataUrl,
        logoFormat,
        margin,
        logoY,
        renderedLogoWidth,
        renderedLogoHeight
      );
    } catch {
      // Fallback safely to text-only header if jsPDF rejects image payload
    }
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(preset.headerTitleSize);
  doc.setTextColor(15, 23, 42);
  const titleTopOffset = (topBlockHeight - titleBlockHeight) / 2;
  const titleStartY =
    margin + titleTopOffset + preset.headerTitleSize * PT_TO_MM * 0.85;
  titleLines.forEach((line, idx) => {
    doc.text(line, textX, titleStartY + idx * titleLineHeight);
  });

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(preset.headerMetaSize);
  doc.setTextColor(71, 85, 105);
  const metaTopOffset = (topBlockHeight - metaBlockHeight) / 2;
  const metaStartY =
    margin + metaTopOffset + preset.headerMetaSize * PT_TO_MM * 0.85;
  doc.text(
    `Quote #: ${quote.quoteNumber || '—'}`,
    pageWidth - margin,
    metaStartY,
    { align: 'right' }
  );
  doc.text(
    `Issue Date: ${formatDisplayDate(quote.issueDate)}`,
    pageWidth - margin,
    metaStartY + metaLineHeight,
    { align: 'right' }
  );

  const headerBottomY = margin + topBlockHeight + preset.sectionGap;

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
    startY: headerBottomY,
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
        right: preset.cellPadX + 0.5,
        bottom: preset.infoPadY,
        left: preset.cellPadX + 0.5,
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

  const infoBoxBottomY = doc.lastAutoTable?.finalY ?? headerBottomY + 20;

  // --- DOCUMENT TITLE BANNER ---
  const bannerTitle = quote.documentTitle?.trim() || 'MATERIAL QUOTATION';

  autoTable(doc, {
    startY: infoBoxBottomY + preset.sectionGap * 0.55,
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

  // --- MEASURE NOTES & SIGNATURE BLOCK HEIGHTS ---
  const notesText = quote.notes?.trim() || '';
  const notesLineHeightFactor = 1.25;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(preset.notesFontSize);
  const wrappedNotes = notesText
    ? (doc.splitTextToSize(notesText, contentWidth) as string[])
    : [];
  const notesHeadingSize = preset.notesFontSize + 0.4;
  const notesHeadingHeight = notesHeadingSize * PT_TO_MM * 1.3;
  const notesLineHeight = preset.notesFontSize * PT_TO_MM * notesLineHeightFactor;
  const notesBlockHeight =
    wrappedNotes.length > 0
      ? preset.sectionGap +
        notesHeadingHeight +
        1.5 +
        wrappedNotes.length * notesLineHeight +
        preset.sectionGap
      : 0;

  const sigLabelSize = Math.max(6.8, preset.notesFontSize);
  const sigNameSize = Math.max(7.0, preset.notesFontSize + 0.3);
  const sigTitleSize = Math.max(6.4, preset.notesFontSize - 0.3);
  const sigLabelHeight = sigLabelSize * PT_TO_MM * 1.25;
  const sigNameHeight = sigNameSize * PT_TO_MM * 1.3;
  const sigTitleHeight = companyProfile.preparedByTitle?.trim()
    ? sigTitleSize * PT_TO_MM * 1.3
    : 0;
  const sigBlockHeight =
    preset.sectionGap +
    sigLabelHeight +
    preset.sigGap +
    3.8 +
    sigNameHeight +
    sigTitleHeight +
    1;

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

      const unitPriceText = formatPositiveNumberOrBlank(item.unitPrice);
      const effectiveAmt = getEffectiveLineAmount(item);
      const amountText = formatPositiveNumberOrBlank(effectiveAmt);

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
    const laborUnitPrice = formatPositiveNumberOrBlank(labor.unitPrice);
    const laborEffective = getEffectiveLineAmount(labor);
    const laborAmtText = formatPositiveNumberOrBlank(laborEffective);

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
      { content: '', colSpan: 3 },
      {
        content: 'Subtotal:',
        colSpan: 2,
        styles: { halign: 'right', fontStyle: 'bold' },
      },
      { content: '' },
      { content: formatNumber(quote.subtotal), styles: { halign: 'right' } },
    ]);
    if (quote.deliveryFee > 0) {
      bodyRows.push([
        { content: '', colSpan: 3 },
        { content: 'Delivery:', colSpan: 2, styles: { halign: 'right' } },
        { content: '' },
        { content: formatNumber(quote.deliveryFee), styles: { halign: 'right' } },
      ]);
    }
    if (quote.discount > 0) {
      bodyRows.push([
        { content: '', colSpan: 3 },
        { content: 'Discount:', colSpan: 2, styles: { halign: 'right' } },
        { content: '' },
        {
          content: `-${formatNumber(quote.discount)}`,
          styles: { halign: 'right' },
        },
      ]);
    }
    if (quote.taxRate > 0) {
      bodyRows.push([
        { content: '', colSpan: 3 },
        {
          content: `VAT (${quote.taxRate}%):`,
          colSpan: 2,
          styles: { halign: 'right' },
        },
        { content: '' },
        { content: formatNumber(quote.taxAmount), styles: { halign: 'right' } },
      ]);
    }
  }

  // Final Total Row: Total: right-aligned cleanly across QTY+Unit, Grand Total under AMOUNT
  bodyRows.push([
    { content: '', colSpan: 3 },
    {
      content: 'Total:',
      colSpan: 2,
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

  // Ensure NO. column is wide enough so "NO." never wraps onto two lines
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(preset.tableFontSize);
  const noColWidth = Math.max(
    12.5,
    Math.ceil(doc.getTextWidth('NO.') + preset.cellPadX * 2 + 2.5)
  );

  autoTable(doc, {
    startY: bannerBottomY,
    margin: {
      left: margin,
      right: margin,
      bottom: allowMultiPage ? margin : margin + reservedFooterHeight,
    },
    theme: 'grid',
    showHead: 'everyPage',
    rowPageBreak: 'avoid',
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
      0: { cellWidth: noColWidth },
      1: { cellWidth: 32 },
      2: { cellWidth: 'auto' },
      3: { cellWidth: 12 },
      4: { cellWidth: 15 },
      5: { cellWidth: 25 },
      6: { cellWidth: 27 },
    },
  });

  const tableBottomY = doc.lastAutoTable?.finalY ?? bannerBottomY + 30;

  if (!allowMultiPage) {
    if (
      doc.getNumberOfPages() > 1 ||
      tableBottomY + reservedFooterHeight > pageHeight - margin + 0.5
    ) {
      return null;
    }
  }

  // Position Notes & Signatory Footer dynamically after tableBottomY on the final page
  const lastPage = doc.getNumberOfPages();
  doc.setPage(lastPage);

  let cursorY = tableBottomY + preset.sectionGap;

  // --- NOTES / WARRANTY REMARKS (strictly below table & Total row) ---
  if (wrappedNotes.length > 0) {
    const neededNotesHeight =
      notesHeadingHeight + 1.5 + wrappedNotes.length * notesLineHeight + preset.sectionGap;
    if (allowMultiPage && cursorY + neededNotesHeight > pageHeight - margin) {
      doc.addPage();
      cursorY = margin;
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(notesHeadingSize);
    doc.setTextColor(15, 23, 42);
    doc.text('Notes / Warranty Remarks:', margin, cursorY + notesHeadingHeight * 0.72);
    cursorY += notesHeadingHeight + 1.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(preset.notesFontSize);
    doc.setTextColor(51, 65, 85);
    wrappedNotes.forEach((line, idx) => {
      doc.text(line, margin, cursorY + idx * notesLineHeight + preset.notesFontSize * PT_TO_MM * 0.75);
    });
    cursorY += wrappedNotes.length * notesLineHeight + preset.sectionGap;
  }

  // --- SIGNATORY BLOCK (never overlaps Notes or Table) ---
  if (allowMultiPage && cursorY + sigBlockHeight > pageHeight - margin) {
    doc.addPage();
    cursorY = margin;
  }

  const idealBottomSigY = pageHeight - margin - sigBlockHeight;
  const sigBlockTopY = Math.max(cursorY + 1.5, idealBottomSigY);
  const sigLabelY = sigBlockTopY + sigLabelHeight * 0.8;
  const sigLineY = sigLabelY + preset.sigGap;

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(sigLabelSize);
  doc.setTextColor(71, 85, 105);
  doc.text('Prepared By:', margin, sigLabelY);
  doc.text('Conforme:', pageWidth - margin - 60, sigLabelY);

  doc.setDrawColor(15, 23, 42);
  doc.setLineWidth(0.28);
  doc.line(margin, sigLineY, margin + 60, sigLineY);
  doc.line(pageWidth - margin - 60, sigLineY, pageWidth - margin, sigLineY);

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(sigNameSize);
  doc.setTextColor(15, 23, 42);
  doc.text(
    companyProfile.preparedByName?.trim() || 'Admin Staff',
    margin,
    sigLineY + 3.8
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(sigTitleSize);
  doc.setTextColor(71, 85, 105);
  if (companyProfile.preparedByTitle?.trim()) {
    doc.text(companyProfile.preparedByTitle.trim(), margin, sigLineY + 3.8 + sigNameHeight);
  }
  doc.text(
    'Customer Signature Over Printed Name',
    pageWidth - margin - 60,
    sigLineY + 3.8
  );

  return doc;
}

function sanitizeFilenameSegment(value: string): string {
  return value
    .replace(/[\\/:*?"<>|\r\n\t]+/g, '_')
    .replace(/[\s_]+/g, '_')
    .replace(/^\.+|\.+$/g, '')
    .replace(/^_+|_+$/g, '');
}

function extractPackageKw(quote: Quotation): string {
  const kwPattern = /(\d+(?:\.\d+)?)\s*k\s*w\b/i;
  const candidates: string[] = [quote.documentTitle || ''];

  const groups = getQuotationGroups(quote);
  for (const group of groups) {
    candidates.push(group.categoryName || '');
    for (const item of group.items) {
      candidates.push(item.name || '');
      candidates.push(item.specs || '');
    }
  }
  candidates.push(quote.notes || '');

  for (const text of candidates) {
    const match = text.match(kwPattern);
    if (match && match[1]) {
      return `${match[1]}kw`.toLowerCase();
    }
  }
  return '';
}

export function buildExportBaseFilename(quote: Quotation): string {
  const extractedKw = extractPackageKw(quote);
  const kwPart = sanitizeFilenameSegment(
    extractedKw || quote.quoteNumber || 'Quotation'
  );
  const locationPart = sanitizeFilenameSegment(quote.deliveryAddress || '');
  const namePart = sanitizeFilenameSegment(quote.customerName || '');

  const joined = [kwPart, locationPart, namePart]
    .filter(Boolean)
    .join('_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 180)
    .replace(/^_+|_+$/g, '');

  return joined || 'Quotation';
}

export function buildPdfFilename(quote: Quotation): string {
  return `${buildExportBaseFilename(quote)}.pdf`;
}

export function buildImageFilename(quote: Quotation): string {
  return `${buildExportBaseFilename(quote)}.png`;
}

function buildQuotationPdfDocument(
  quote: Quotation,
  companyProfile: CompanyProfile = DEFAULT_COMPANY_PROFILE
): JsPdfWithAutoTable | null {
  let finalDoc: JsPdfWithAutoTable | null = null;

  for (let i = 0; i < LAYOUT_PRESETS.length; i++) {
    const candidate = renderDocumentWithPreset(
      quote,
      companyProfile,
      LAYOUT_PRESETS[i],
      false
    );
    if (candidate) {
      finalDoc = candidate;
      break;
    }
  }

  // Only allow clean multi-page flow if even the tightest single-page preset overflows
  if (!finalDoc) {
    finalDoc = renderDocumentWithPreset(
      quote,
      companyProfile,
      LAYOUT_PRESETS[LAYOUT_PRESETS.length - 1],
      true
    );
  }

  return finalDoc;
}

export function downloadQuotationPdf(
  quote: Quotation,
  companyProfile: CompanyProfile = DEFAULT_COMPANY_PROFILE
): void {
  const finalDoc = buildQuotationPdfDocument(quote, companyProfile);
  if (!finalDoc) return;

  finalDoc.save(buildPdfFilename(quote));
}

function triggerCanvasPngDownload(canvas: HTMLCanvasElement, filename: string): Promise<void> {
  return new Promise((resolve) => {
    const triggerFromUrl = (url: string, revoke: boolean) => {
      const link = document.createElement('a');
      link.href = url;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      if (revoke) {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
      resolve();
    };

    if (typeof canvas.toBlob === 'function') {
      canvas.toBlob(
        (blob) => {
          if (blob) {
            triggerFromUrl(URL.createObjectURL(blob), true);
          } else {
            triggerFromUrl(canvas.toDataURL('image/png'), false);
          }
        },
        'image/png'
      );
    } else {
      triggerFromUrl(canvas.toDataURL('image/png'), false);
    }
  });
}

export async function downloadQuotationImage(
  quote: Quotation,
  companyProfile: CompanyProfile = DEFAULT_COMPANY_PROFILE
): Promise<void> {
  const finalDoc = buildQuotationPdfDocument(quote, companyProfile);
  if (!finalDoc) return;

  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;

  const pdfBytes = new Uint8Array(finalDoc.output('arraybuffer'));
  const loadingTask = pdfjsLib.getDocument({ data: pdfBytes });
  const pdfDoc = await loadingTask.promise;

  try {
    const renderScale = 2.5;
    const pageCanvases: HTMLCanvasElement[] = [];

    for (let pageNumber = 1; pageNumber <= pdfDoc.numPages; pageNumber++) {
      const page = await pdfDoc.getPage(pageNumber);
      const viewport = page.getViewport({ scale: renderScale });
      const pageCanvas = document.createElement('canvas');
      pageCanvas.width = Math.ceil(viewport.width);
      pageCanvas.height = Math.ceil(viewport.height);

      const ctx = pageCanvas.getContext('2d');
      if (!ctx) {
        throw new Error('Unable to initialize canvas context for image export.');
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, pageCanvas.width, pageCanvas.height);

      await page.render({
        canvas: pageCanvas,
        canvasContext: ctx,
        viewport,
      }).promise;

      pageCanvases.push(pageCanvas);
    }

    if (pageCanvases.length === 0) return;

    let outputCanvas: HTMLCanvasElement;
    if (pageCanvases.length === 1) {
      outputCanvas = pageCanvases[0];
    } else {
      const pageGap = 24;
      const totalWidth = Math.max(...pageCanvases.map((c) => c.width));
      const totalHeight =
        pageCanvases.reduce((sum, c) => sum + c.height, 0) +
        pageGap * (pageCanvases.length - 1);

      outputCanvas = document.createElement('canvas');
      outputCanvas.width = totalWidth;
      outputCanvas.height = totalHeight;
      const combinedCtx = outputCanvas.getContext('2d');
      if (!combinedCtx) {
        throw new Error('Unable to combine pages for image export.');
      }
      combinedCtx.fillStyle = '#FFFFFF';
      combinedCtx.fillRect(0, 0, totalWidth, totalHeight);

      let offsetY = 0;
      for (const pageCanvas of pageCanvases) {
        combinedCtx.drawImage(pageCanvas, 0, offsetY);
        offsetY += pageCanvas.height + pageGap;
      }
    }

    await triggerCanvasPngDownload(outputCanvas, buildImageFilename(quote));
  } finally {
    await loadingTask.destroy();
  }
}

export interface OpenPdfResult {
  opened: boolean;
  filename: string;
  fallbackUrl?: string;
}

export function openQuotationPdfInNewTab(
  quote: Quotation,
  companyProfile: CompanyProfile = DEFAULT_COMPANY_PROFILE
): OpenPdfResult | null {
  const finalDoc = buildQuotationPdfDocument(quote, companyProfile);
  if (!finalDoc) return null;

  const filename = buildPdfFilename(quote);
  if (typeof finalDoc.setProperties === 'function') {
    finalDoc.setProperties({ title: filename });
  }

  const pdfBlob = new Blob([finalDoc.output('arraybuffer')], {
    type: 'application/pdf',
  });
  const blobUrl = URL.createObjectURL(pdfBlob);
  const newWindow = window.open(blobUrl, '_blank', 'noopener,noreferrer');

  if (newWindow) {
    // Keep the object URL alive long enough for the native PDF viewer to finish loading
    window.setTimeout(() => URL.revokeObjectURL(blobUrl), 60_000);
    return { opened: true, filename };
  }

  return { opened: false, filename, fallbackUrl: blobUrl };
}
