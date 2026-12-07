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

const LEGACY_LOGO_CACHE_KEY = 'quotation_portal_company_logo_v1';
const LOGO_CACHE_PREFIX = 'quotation_portal_company_logo_v2:';
const LEGACY_PINNED_MATERIALS_KEY = 'mqg_pinned_materials_v1';
const PINNED_MATERIALS_PREFIX = 'mqg_pinned_materials_v2:';

export function getPinnedMaterialsStorageKey(userId: string): string {
  return `${PINNED_MATERIALS_PREFIX}${userId}`;
}

function getLogoStorageKey(userId: string): string {
  return `${LOGO_CACHE_PREFIX}${userId}`;
}

function loadCachedLogo(userId: string): string {
  try {
    return localStorage.getItem(getLogoStorageKey(userId)) || '';
  } catch {
    return '';
  }
}

function saveCachedLogo(userId: string, logoUrl: string): void {
  try {
    const key = getLogoStorageKey(userId);
    if (logoUrl) {
      localStorage.setItem(key, logoUrl);
    } else {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore storage quota errors
  }
}

export function clearAccountLocalCaches(userId?: string): void {
  try {
    localStorage.removeItem(LEGACY_LOGO_CACHE_KEY);
    localStorage.removeItem(LEGACY_PINNED_MATERIALS_KEY);
    if (userId) {
      localStorage.removeItem(getLogoStorageKey(userId));
      localStorage.removeItem(getPinnedMaterialsStorageKey(userId));
    }
  } catch {
    // Ignore storage access errors
  }
}

interface CompanySettingsRow {
  user_id: string;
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
  user_id: string;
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
  user_id: string;
  name: string;
  specs: string;
  unit: string;
  unit_price: number | string;
  updated_at: string;
}

interface QuotationRow {
  id: string;
  user_id: string;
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

async function requireAuthenticatedUserId(): Promise<string> {
  const client = requireClient();
  const {
    data: { session },
    error,
  } = await client.auth.getSession();

  if (error || !session?.user?.id) {
    throw new Error('Your session has expired. Please sign in again.');
  }
  return session.user.id;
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

function mapCompanyRow(row: CompanySettingsRow, userId: string): CompanyProfile {
  const hasColumn = typeof row.logo_url === 'string';
  const resolvedLogo = hasColumn ? row.logo_url || '' : loadCachedLogo(userId);
  if (hasColumn) {
    saveCachedLogo(userId, row.logo_url || '');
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

function formatSupabaseError(err: unknown): Error {
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '')
      : '';
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  if (
    code === '42703' ||
    /column\s+[\w.]*user_id\s+does\s+not\s+exist/i.test(msg) ||
    /relation\s+["']?public\.quotation_items["']?\s+does\s+not\s+exist/i.test(msg)
  ) {
    return new Error(
      'Database update required: run the non-destructive supabase/schema.sql script in your Supabase SQL Editor to add user_id columns and RLS policies without erasing existing data.'
    );
  }
  return err instanceof Error ? err : new Error(msg || 'Database request failed.');
}

export async function fetchAllAppData(expectedUserId?: string): Promise<{
  userId: string;
  companyProfile: CompanyProfile;
  customers: CustomerProfile[];
  materials: MaterialItem[];
  quotations: Quotation[];
}> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();

  if (expectedUserId && expectedUserId !== userId) {
    throw new Error('Active account changed before data fetch completed.');
  }

  const [settingsRes, customersRes, materialsRes, quotationsRes] = await Promise.all([
    client
      .from('company_settings')
      .select('*')
      .eq('user_id', userId)
      .maybeSingle<CompanySettingsRow>(),
    client
      .from('customers')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .returns<CustomerRow[]>(),
    client
      .from('materials')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .returns<MaterialRow[]>(),
    client
      .from('quotations')
      .select('*')
      .eq('user_id', userId)
      .order('updated_at', { ascending: false })
      .returns<QuotationRow[]>(),
  ]);

  if (settingsRes.error) throw formatSupabaseError(settingsRes.error);
  if (customersRes.error) throw formatSupabaseError(customersRes.error);
  if (materialsRes.error) throw formatSupabaseError(materialsRes.error);
  if (quotationsRes.error) throw formatSupabaseError(quotationsRes.error);

  const companyProfile = settingsRes.data
    ? mapCompanyRow(settingsRes.data, userId)
    : { ...DEFAULT_COMPANY_PROFILE, logoUrl: '' };

  return {
    userId,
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
  const userId = await requireAuthenticatedUserId();
  const normalizedLogo = profile.logoUrl?.trim() || '';
  saveCachedLogo(userId, normalizedLogo);

  const basePayload = {
    user_id: userId,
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
      { onConflict: 'user_id' }
    )
    .select('*')
    .single<CompanySettingsRow>();

  if (error) {
    const msg = String(error.message || '').toLowerCase();
    if (msg.includes('logo_url')) {
      const fallback = await client
        .from('company_settings')
        .upsert(basePayload, { onConflict: 'user_id' })
        .select('*')
        .single<CompanySettingsRow>();
      if (fallback.error) throw fallback.error;
      return {
        ...mapCompanyRow(fallback.data, userId),
        logoUrl: normalizedLogo,
      };
    }
    throw error;
  }

  return mapCompanyRow(data, userId);
}

export async function upsertCustomer(
  customer: CustomerProfile
): Promise<CustomerProfile> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const { data, error } = await client
    .from('customers')
    .upsert(
      {
        id: customer.id,
        user_id: userId,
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
  const userId = await requireAuthenticatedUserId();
  const { data, error } = await client
    .from('materials')
    .upsert(
      {
        id: item.id,
        user_id: userId,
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
  const userId = await requireAuthenticatedUserId();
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
    .eq('user_id', userId)
    .select('*')
    .single<MaterialRow>();

  if (error) throw error;
  return mapMaterialRow(data);
}

export async function deleteMaterial(id: string): Promise<void> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const { error } = await client
    .from('materials')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}

export async function upsertQuotation(quote: Quotation): Promise<Quotation> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const { data, error } = await client
    .from('quotations')
    .upsert(
      {
        id: quote.id,
        user_id: userId,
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
        created_by: userId,
        created_at: quote.createdAt,
        updated_at: quote.updatedAt,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single<QuotationRow>();

  if (error) throw error;

  // Sync normalized child rows under quotation_items (RLS enforced by user_id and parent quotation_id)
  const { error: clearItemsError } = await client
    .from('quotation_items')
    .delete()
    .eq('quotation_id', quote.id)
    .eq('user_id', userId);
  if (clearItemsError) throw clearItemsError;

  const itemRows = quote.groups.flatMap((group, groupIndex) =>
    group.items.map((item, itemIndex) => ({
      id: `${quote.id}:${item.id || `${groupIndex}-${itemIndex}`}`,
      user_id: userId,
      quotation_id: quote.id,
      group_id: group.id,
      category_name: group.categoryName || 'General',
      catalog_id: item.catalogId || null,
      name: item.name,
      specs: item.specs || '',
      unit: item.unit || 'pcs',
      quantity: item.quantity ?? null,
      unit_price: item.unitPrice ?? null,
      amount: item.amount ?? null,
      sort_order: groupIndex * 1000 + itemIndex,
    }))
  );

  if (itemRows.length > 0) {
    const { error: insertItemsError } = await client
      .from('quotation_items')
      .insert(itemRows);
    if (insertItemsError) throw insertItemsError;
  }

  return mapQuotationRow(data);
}

export async function updateQuotationStatus(
  id: string,
  status: QuotationStatus,
  updatedAt: string
): Promise<void> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const { error } = await client
    .from('quotations')
    .update({ status, updated_at: updatedAt })
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function updateQuotationCustomerAssignment(
  id: string,
  customerId: string | null,
  updatedAt: string
): Promise<void> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const { error } = await client
    .from('quotations')
    .update({ customer_id: customerId, updated_at: updatedAt })
    .eq('id', id)
    .eq('user_id', userId);

  if (error) throw error;
}

export async function deleteQuotation(id: string): Promise<void> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const { error } = await client
    .from('quotations')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);
  if (error) throw error;
}
