export type AppView = 'builder' | 'history' | 'customers' | 'catalog';

export type QuotationStatus = 'Draft' | 'Sent' | 'Approved';

export interface CustomerProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  deliveryAddress: string;
  isPinned?: boolean;
  pinnedAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface MaterialItem {
  id: string;
  name: string;
  specs: string;
  unit: string;
  unitPrice: number;
  updatedAt: string;
}

export interface QuotationLineItem {
  id: string;
  catalogId?: string;
  name: string;
  specs: string;
  unit: string;
  quantity: number | null;
  unitPrice: number | null;
  amount: number | null;
  lineTotal?: number;
  saveToCatalog: boolean;
}

export interface QuotationCategoryGroup {
  id: string;
  categoryName: string;
  items: QuotationLineItem[];
}

export interface QuotationLaborRow {
  enabled: boolean;
  detail: string;
  quantity: number | null;
  unit: string;
  unitPrice: number | null;
  amount: number | null;
}

export interface Quotation {
  id: string;
  quoteNumber: string;
  documentTitle: string;
  issueDate: string;
  customerId?: string;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerCompany: string;
  deliveryAddress: string;
  groups: QuotationCategoryGroup[];
  items: QuotationLineItem[];
  labor?: QuotationLaborRow;
  deliveryFee: number;
  discount: number;
  taxRate: number;
  notes: string;
  status: QuotationStatus;
  subtotal: number;
  taxAmount: number;
  grandTotal: number;
  createdAt: string;
  updatedAt: string;
}

export interface CompanyProfile {
  name: string;
  logoUrl?: string;
  address: string;
  phone: string;
  email: string;
  website: string;
  taxId: string;
  preparedByName: string;
  preparedByTitle: string;
}
