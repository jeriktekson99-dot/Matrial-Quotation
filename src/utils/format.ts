import {
  Quotation,
  QuotationCategoryGroup,
  QuotationLaborRow,
  QuotationLineItem,
} from '../types/quotation';

export function formatCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `₱${safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatNumber(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPdfCurrency(value: number): string {
  const safe = Number.isFinite(value) ? value : 0;
  return `PHP ${safe.toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

export function getTodayIsoDate(): string {
  const now = new Date();
  const year = now.getFullYear();
  const month = String(now.getMonth() + 1).padStart(2, '0');
  const day = String(now.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function formatDisplayDate(isoDate: string): string {
  if (!isoDate) return '—';
  const parsed = new Date(`${isoDate}T00:00:00`);
  if (Number.isNaN(parsed.getTime())) return isoDate;
  return parsed.toLocaleDateString('en-US', {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
  });
}

export function generateNextQuoteNumber(quotations: Quotation[]): string {
  const year = new Date().getFullYear();
  const prefix = `QT-${year}-`;
  let maxNum = 0;

  for (const quote of quotations) {
    if (quote.quoteNumber.startsWith(prefix)) {
      const suffix = quote.quoteNumber.slice(prefix.length);
      const parsed = parseInt(suffix, 10);
      if (!Number.isNaN(parsed) && parsed > maxNum) {
        maxNum = parsed;
      }
    }
  }

  return `${prefix}${String(maxNum + 1).padStart(3, '0')}`;
}

export function getEffectiveLineAmount(item: {
  quantity: number | null;
  unitPrice: number | null;
  amount?: number | null;
  lineTotal?: number;
}): number | null {
  if (
    item.unitPrice !== null &&
    item.unitPrice !== undefined &&
    Number.isFinite(item.unitPrice) &&
    item.unitPrice > 0
  ) {
    const qty =
      item.quantity !== null &&
      item.quantity !== undefined &&
      Number.isFinite(item.quantity)
        ? Math.max(0, item.quantity)
        : 0;
    const computed = roundTwo(qty * item.unitPrice);
    return computed > 0 ? computed : null;
  }
  if (
    item.amount !== null &&
    item.amount !== undefined &&
    Number.isFinite(item.amount) &&
    item.amount > 0
  ) {
    return roundTwo(item.amount);
  }
  if (
    typeof item.lineTotal === 'number' &&
    Number.isFinite(item.lineTotal) &&
    item.lineTotal > 0
  ) {
    return roundTwo(item.lineTotal);
  }
  return null;
}

export function getQuotationGroups(quote: Quotation): QuotationCategoryGroup[] {
  if (Array.isArray(quote.groups) && quote.groups.length > 0) {
    return quote.groups;
  }
  if (Array.isArray(quote.items) && quote.items.length > 0) {
    return [
      {
        id: 'legacy-group-1',
        categoryName: 'Materials',
        items: quote.items.map((item) => {
          const validUnitPrice =
            item.unitPrice !== null &&
            item.unitPrice !== undefined &&
            Number.isFinite(item.unitPrice) &&
            item.unitPrice > 0
              ? item.unitPrice
              : null;
          const validAmount =
            item.amount !== null &&
            item.amount !== undefined &&
            Number.isFinite(item.amount) &&
            item.amount > 0
              ? item.amount
              : typeof item.lineTotal === 'number' &&
                  Number.isFinite(item.lineTotal) &&
                  item.lineTotal > 0
                ? item.lineTotal
                : null;
          return {
            ...item,
            quantity: item.quantity ?? 1,
            unitPrice: validUnitPrice,
            amount: validAmount,
          };
        }),
      },
    ];
  }
  return [];
}

export function countQuotationItems(quote: Quotation): number {
  const groups = getQuotationGroups(quote);
  const groupItemCount = groups.reduce((acc, g) => acc + g.items.length, 0);
  return groupItemCount + (quote.labor?.enabled ? 1 : 0);
}

export function calculateGroupedQuoteTotals(
  groups: QuotationCategoryGroup[],
  labor: QuotationLaborRow | undefined,
  deliveryFee: number,
  discount: number,
  taxRate: number,
  subtotalOverride?: number | null
): { subtotal: number; taxAmount: number; grandTotal: number } {
  let computedSubtotal = 0;

  for (const group of groups) {
    for (const item of group.items) {
      const effective = getEffectiveLineAmount(item);
      if (effective !== null) {
        computedSubtotal += effective;
      }
    }
  }

  if (labor?.enabled) {
    const laborEffective = getEffectiveLineAmount(labor);
    if (laborEffective !== null) {
      computedSubtotal += laborEffective;
    }
  }

  const hasOverride =
    subtotalOverride !== null &&
    subtotalOverride !== undefined &&
    Number.isFinite(subtotalOverride);
  const subtotal = hasOverride
    ? roundTwo(Math.max(0, subtotalOverride))
    : roundTwo(computedSubtotal);

  const safeDelivery = Number.isFinite(deliveryFee) ? Math.max(0, deliveryFee) : 0;
  const safeDiscount = Number.isFinite(discount) ? Math.max(0, discount) : 0;
  const safeTaxRate = Number.isFinite(taxRate) ? Math.max(0, taxRate) : 0;

  const discountedSubtotal = Math.max(0, subtotal - safeDiscount);
  const taxAmount = discountedSubtotal * (safeTaxRate / 100);
  const grandTotal = discountedSubtotal + safeDelivery + taxAmount;

  return {
    subtotal: roundTwo(subtotal),
    taxAmount: roundTwo(taxAmount),
    grandTotal: roundTwo(grandTotal),
  };
}

export function calculateQuoteTotals(
  items: QuotationLineItem[],
  deliveryFee: number,
  discount: number,
  taxRate: number
): { subtotal: number; taxAmount: number; grandTotal: number } {
  return calculateGroupedQuoteTotals(
    [{ id: 'temp', categoryName: '', items }],
    undefined,
    deliveryFee,
    discount,
    taxRate
  );
}

export function roundTwo(num: number): number {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

let uidCounter = 0;

export function createUid(prefix = 'id'): string {
  uidCounter = (uidCounter + 1) % 1_000_000;
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}-${hex}`;
  }
  return `${prefix}-${Date.now().toString(36)}-${uidCounter.toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}
