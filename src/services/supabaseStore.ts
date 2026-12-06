import { DEFAULT_COMPANY_PROFILE } from '../data/defaults';
import { supabase } from '../lib/supabase';
import {
  CompanyProfile,
  CustomerProfile,
  MaterialItem,
  Quotation,
  QuotationCategoryGroup,
  QuotationLaborRow,
  QuotationLineItem,
  QuotationStatus,
} from '../types/quotation';

const LOGO_CACHE_KEY = 'quotation_portal_company_logo_v1';

function loadCachedLogo(): string {
  try {
    return localStorage.getItem(LOGO_CACHE_KEY) || '';
  } catch {
    return '';
  }
}

function saveCachedLogo(logoUrl: string): void {
  try {
    if (logoUrl) {
      localStorage.setItem(LOGO_CACHE_KEY, logoUrl);
    } else {
      localStorage.removeItem(LOGO_CACHE_KEY);
    }
  } catch {
    // Ignore storage quota errors
  }
}

interface CompanySettingsRow {
  id: number;
  name: string;
  logo_url?: string | null;
  address: string;
  phone: string;
  email: string;
  website: string;
  tax_id: string;
  prepared_by_name: string;
  prepared_by_title: string;
  updated_at: string;
}

interface CustomerRow {
  id: string;
  name: string;
  email: string;
  phone: string;
  company: string;
  delivery_address: string;
  created_at: string;
  updated_at: string;
}

interface MaterialRow {
  id: string;
  name: string;
  specs: string;
  unit: string;
  unit_price: number | string;
  updated_at: string;
}

interface QuotationRow {
  id: string;
  quote_number: string;
  document_title: string;
  issue_date: string;
  customer_id: string | null;
  customer_name: string;
  customer_email: string;
  customer_phone: string;
  customer_company: string;
  delivery_address: string;
  groups: QuotationCategoryGroup[] | null;
  items: QuotationLineItem[] | null;
  labor: QuotationLaborRow | null;
  delivery_fee: number | string;
  discount: number | string;
  tax_rate: number | string;
  notes: string;
  status: QuotationStatus;
  subtotal: number | string;
  tax_amount: number | string;
  grand_total: number | string;
  created_at: string;
  updated_at: string;
}

function requireClient() {
  if (!supabase) {
    throw new Error('Supabase client is not configured.');
  }
  return supabase;
}

function toNumeric(value: number | string | null | undefined): number {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : 0;
  }
  if (typeof value === 'string') {
    const parsed = parseFloat(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }
  return 0;
}

function mapCompanyRow(row: CompanySettingsRow): CompanyProfile {
  const hasColumn = typeof row.logo_url === 'string';
  const resolvedLogo = hasColumn ? row.logo_url || '' : loadCachedLogo();
  if (hasColumn && row.logo_url) {
    saveCachedLogo(row.logo_url);
  }
  return {
    name: row.name || DEFAULT_COMPANY_PROFILE.name,
    logoUrl: resolvedLogo,
    address: row.address ?? '',
    phone: row.phone ?? '',
    email: row.email ?? '',
    website: row.website ?? '',
    taxId: row.tax_id ?? '',
    preparedByName: row.prepared_by_name || DEFAULT_COMPANY_PROFILE.preparedByName,
    preparedByTitle: row.prepared_by_title ?? '',
  };
}

function mapCustomerRow(row: CustomerRow): CustomerProfile {
  return {
    id: row.id,
    name: row.name,
    email: row.email ?? '',
    phone: row.phone ?? '',
    company: row.company ?? '',
    deliveryAddress: row.delivery_address ?? '',
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function mapMaterialRow(row: MaterialRow): MaterialItem {
  return {
    id: row.id,
    name: row.name,
    specs: row.specs ?? '',
    unit: row.unit || 'pcs',
    unitPrice: toNumeric(row.unit_price),
    updatedAt: row.updated_at,
  };
}

function mapQuotationRow(row: QuotationRow): Quotation {
  const groups = Array.isArray(row.groups) ? row.groups : [];
  const items = Array.isArray(row.items)
    ? row.items
    : groups.flatMap((g) => g.items || []);

  return {
    id: row.id,
    quoteNumber: row.quote_number,
    documentTitle: row.document_title ?? '',
    issueDate: row.issue_date,
    customerId: row.customer_id ?? undefined,
    customerName: row.customer_name,
    customerEmail: row.customer_email ?? '',
    customerPhone: row.customer_phone ?? '',
    customerCompany: row.customer_company ?? '',
    deliveryAddress: row.delivery_address ?? '',
    groups,
    items,
    labor: row.labor ?? undefined,
    deliveryFee: toNumeric(row.delivery_fee),
    discount: toNumeric(row.discount),
    taxRate: toNumeric(row.tax_rate),
    notes: row.notes ?? '',
    status: row.status,
    subtotal: toNumeric(row.subtotal),
    taxAmount: toNumeric(row.tax_amount),
    grandTotal: toNumeric(row.grand_total),
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

export async function fetchAllAppData(): Promise<{
  companyProfile: CompanyProfile;
  customers: CustomerProfile[];
  materials: MaterialItem[];
  quotations: Quotation[];
}> {
  const client = requireClient();

  const [settingsRes, customersRes, materialsRes, quotationsRes] = await Promise.all([
    client
      .from('company_settings')
      .select('*')
      .eq('id', 1)
      .maybeSingle<CompanySettingsRow>(),
    client
      .from('customers')
      .select('*')
      .order('updated_at', { ascending: false })
      .returns<CustomerRow[]>(),
    client
      .from('materials')
      .select('*')
      .order('updated_at', { ascending: false })
      .returns<MaterialRow[]>(),
    client
      .from('quotations')
      .select('*')
      .order('updated_at', { ascending: false })
      .returns<QuotationRow[]>(),
  ]);

  if (settingsRes.error) throw settingsRes.error;
  if (customersRes.error) throw customersRes.error;
  if (materialsRes.error) throw materialsRes.error;
  if (quotationsRes.error) throw quotationsRes.error;

  const companyProfile = settingsRes.data
    ? mapCompanyRow(settingsRes.data)
    : { ...DEFAULT_COMPANY_PROFILE, logoUrl: loadCachedLogo() };

  return {
    companyProfile,
    customers: (customersRes.data || []).map(mapCustomerRow),
    materials: (materialsRes.data || []).map(mapMaterialRow),
    quotations: (quotationsRes.data || []).map(mapQuotationRow),
  };
}

export async function saveCompanySettings(
  profile: CompanyProfile
): Promise<CompanyProfile> {
  const client = requireClient();
  const normalizedLogo = profile.logoUrl?.trim() || '';
  saveCachedLogo(normalizedLogo);

  const basePayload = {
    id: 1,
    name: profile.name,
    address: profile.address,
    phone: profile.phone,
    email: profile.email,
    website: profile.website,
    tax_id: profile.taxId,
    prepared_by_name: profile.preparedByName,
    prepared_by_title: profile.preparedByTitle,
    updated_at: new Date().toISOString(),
  };

  const { data, error } = await client
    .from('company_settings')
    .upsert(
      {
        ...basePayload,
        logo_url: normalizedLogo,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single<CompanySettingsRow>();

  if (error) {
    const msg = String(error.message || '').toLowerCase();
    if (msg.includes('logo_url')) {
      const fallback = await client
        .from('company_settings')
        .upsert(basePayload, { onConflict: 'id' })
        .select('*')
        .single<CompanySettingsRow>();
      if (fallback.error) throw fallback.error;
      return {
        ...mapCompanyRow(fallback.data),
        logoUrl: normalizedLogo,
      };
    }
    throw error;
  }

  return mapCompanyRow(data);
}

export async function upsertCustomer(
  customer: CustomerProfile
): Promise<CustomerProfile> {
  const client = requireClient();
  const { data, error } = await client
    .from('customers')
    .upsert(
      {
        id: customer.id,
        name: customer.name,
        email: customer.email,
        phone: customer.phone,
        company: customer.company,
        delivery_address: customer.deliveryAddress,
        created_at: customer.createdAt,
        updated_at: customer.updatedAt,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single<CustomerRow>();

  if (error) throw error;
  return mapCustomerRow(data);
}

export async function createMaterial(item: MaterialItem): Promise<MaterialItem> {
  const client = requireClient();
  const { data, error } = await client
    .from('materials')
    .upsert(
      {
        id: item.id,
        name: item.name,
        specs: item.specs,
        unit: item.unit,
        unit_price: item.unitPrice,
        updated_at: item.updatedAt,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single<MaterialRow>();

  if (error) throw error;
  return mapMaterialRow(data);
}

export async function updateMaterial(item: MaterialItem): Promise<MaterialItem> {
  const client = requireClient();
  const { data, error } = await client
    .from('materials')
    .update({
      name: item.name,
      specs: item.specs,
      unit: item.unit,
      unit_price: item.unitPrice,
      updated_at: item.updatedAt,
    })
    .eq('id', item.id)
    .select('*')
    .single<MaterialRow>();

  if (error) throw error;
  return mapMaterialRow(data);
}

export async function deleteMaterial(id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('materials').delete().eq('id', id);
  if (error) throw error;
}

export async function upsertQuotation(quote: Quotation): Promise<Quotation> {
  const client = requireClient();
  const { data, error } = await client
    .from('quotations')
    .upsert(
      {
        id: quote.id,
        quote_number: quote.quoteNumber,
        document_title: quote.documentTitle,
        issue_date: quote.issueDate,
        customer_id: quote.customerId || null,
        customer_name: quote.customerName,
        customer_email: quote.customerEmail,
        customer_phone: quote.customerPhone,
        customer_company: quote.customerCompany,
        delivery_address: quote.deliveryAddress,
        groups: quote.groups,
        items: quote.items,
        labor: quote.labor ?? null,
        delivery_fee: quote.deliveryFee,
        discount: quote.discount,
        tax_rate: quote.taxRate,
        notes: quote.notes,
        status: quote.status,
        subtotal: quote.subtotal,
        tax_amount: quote.taxAmount,
        grand_total: quote.grandTotal,
        created_at: quote.createdAt,
        updated_at: quote.updatedAt,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single<QuotationRow>();

  if (error) throw error;
  return mapQuotationRow(data);
}

export async function updateQuotationStatus(
  id: string,
  status: QuotationStatus,
  updatedAt: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('quotations')
    .update({ status, updated_at: updatedAt })
    .eq('id', id);

  if (error) throw error;
}

export async function updateQuotationCustomerAssignment(
  id: string,
  customerId: string | null,
  updatedAt: string
): Promise<void> {
  const client = requireClient();
  const { error } = await client
    .from('quotations')
    .update({ customer_id: customerId, updated_at: updatedAt })
    .eq('id', id);

  if (error) throw error;
}

export async function deleteQuotation(id: string): Promise<void> {
  const client = requireClient();
  const { error } = await client.from('quotations').delete().eq('id', id);
  if (error) throw error;
}
