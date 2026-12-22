import { DEFAULT_COMPANY_PROFILE } from '../data/defaults';
import { supabase } from '../lib/supabase';
import {
  CalendarEntry,
  CalendarEntryStatus,
  CompanyProfile,
  CustomerProfile,
  MaterialItem,
  ProjectStatus,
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
const PINNED_CUSTOMERS_PREFIX = 'mqg_pinned_customers_v1:';
const PROJECT_TRACKING_PREFIX = 'mqg_project_tracking_v1:';
const CALENDAR_ENTRIES_PREFIX = 'mqg_calendar_entries_v1:';

export function getPinnedMaterialsStorageKey(userId: string): string {
  return `${PINNED_MATERIALS_PREFIX}${userId}`;
}

function getLogoStorageKey(userId: string): string {
  return `${LOGO_CACHE_PREFIX}${userId}`;
}

function getPinnedCustomersStorageKey(userId: string): string {
  return `${PINNED_CUSTOMERS_PREFIX}${userId}`;
}

type CustomerPinRecord = Record<string, string | null>;

function loadCachedCustomerPins(userId: string): CustomerPinRecord {
  try {
    const raw = localStorage.getItem(getPinnedCustomersStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as CustomerPinRecord) : {};
  } catch {
    return {};
  }
}

function saveCachedCustomerPin(
  userId: string,
  customerId: string,
  isPinned: boolean,
  pinnedAt: string | null
): void {
  try {
    const current = loadCachedCustomerPins(userId);
    if (isPinned) {
      current[customerId] = pinnedAt;
    } else {
      delete current[customerId];
    }
    localStorage.setItem(
      getPinnedCustomersStorageKey(userId),
      JSON.stringify(current)
    );
  } catch {
    // Ignore storage quota errors
  }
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

function getProjectTrackingStorageKey(userId: string): string {
  return `${PROJECT_TRACKING_PREFIX}${userId}`;
}

interface CachedProjectTracking {
  projectStartDate: string | null;
  projectStatus: ProjectStatus;
  completedAt: string | null;
}

type ProjectTrackingCache = Record<string, CachedProjectTracking>;

function loadCachedProjectTracking(userId: string): ProjectTrackingCache {
  try {
    const raw = localStorage.getItem(getProjectTrackingStorageKey(userId));
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' ? (parsed as ProjectTrackingCache) : {};
  } catch {
    return {};
  }
}

function saveCachedProjectTracking(
  userId: string,
  quotationId: string,
  tracking: CachedProjectTracking
): void {
  try {
    const current = loadCachedProjectTracking(userId);
    current[quotationId] = tracking;
    localStorage.setItem(
      getProjectTrackingStorageKey(userId),
      JSON.stringify(current)
    );
  } catch {
    // Ignore storage quota errors
  }
}

function getCalendarEntriesStorageKey(userId: string): string {
  return `${CALENDAR_ENTRIES_PREFIX}${userId}`;
}

function loadCachedCalendarEntries(userId: string): CalendarEntry[] {
  try {
    const raw = localStorage.getItem(getCalendarEntriesStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as CalendarEntry[]) : [];
  } catch {
    return [];
  }
}

function saveCachedCalendarEntries(
  userId: string,
  entries: CalendarEntry[]
): void {
  try {
    localStorage.setItem(
      getCalendarEntriesStorageKey(userId),
      JSON.stringify(entries)
    );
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
      localStorage.removeItem(getPinnedCustomersStorageKey(userId));
      localStorage.removeItem(getProjectTrackingStorageKey(userId));
      localStorage.removeItem(getCalendarEntriesStorageKey(userId));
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
  is_pinned?: boolean | null;
  pinned_at?: string | null;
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
  project_start_date?: string | null;
  project_status?: ProjectStatus | null;
  completed_at?: string | null;
  created_at: string;
  updated_at: string;
}

interface CalendarEntryRow {
  id: string;
  user_id: string;
  title: string;
  entry_date: string;
  quotation_id: string | null;
  status: CalendarEntryStatus;
  notes: string;
  completed_at: string | null;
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

function mapCustomerRow(
  row: CustomerRow,
  cachedPins?: CustomerPinRecord
): CustomerProfile {
  const hasPinColumns = typeof row.is_pinned === 'boolean';
  const isPinned = hasPinColumns
    ? Boolean(row.is_pinned)
    : Boolean(cachedPins && row.id in cachedPins);
  const pinnedAt = hasPinColumns
    ? row.pinned_at ?? null
    : cachedPins && row.id in cachedPins
      ? cachedPins[row.id] ?? null
      : null;

  return {
    id: row.id,
    name: row.name ?? '',
    email: row.email ?? '',
    phone: row.phone ?? '',
    company: row.company ?? '',
    deliveryAddress: row.delivery_address ?? '',
    isPinned,
    pinnedAt,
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

function normalizeProjectStatus(value: unknown): ProjectStatus {
  if (value === 'completed' || value === 'pending' || value === 'in_progress') {
    return value;
  }
  return 'in_progress';
}

function mapQuotationRow(
  row: QuotationRow,
  cachedTrackingMap?: ProjectTrackingCache
): Quotation {
  const groups = Array.isArray(row.groups) ? row.groups : [];
  const items = Array.isArray(row.items)
    ? row.items
    : groups.flatMap((g) => g.items || []);
  const hasProjectColumns =
    'project_status' in row || 'project_start_date' in row || 'completed_at' in row;
  const cached = cachedTrackingMap?.[row.id];

  const projectStartDate = hasProjectColumns
    ? row.project_start_date ?? null
    : cached?.projectStartDate ?? null;
  const projectStatus = hasProjectColumns
    ? normalizeProjectStatus(row.project_status)
    : cached?.projectStatus ?? 'in_progress';
  const completedAt = hasProjectColumns
    ? row.completed_at ?? null
    : cached?.completedAt ?? null;

  return {
    id: row.id,
    quoteNumber: row.quote_number,
    documentTitle: row.document_title ?? '',
    issueDate: row.issue_date,
    customerId: row.customer_id ?? undefined,
    customerName: row.customer_name ?? '',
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
    projectStartDate,
    projectStatus,
    completedAt,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function normalizeCalendarStatus(value: unknown): CalendarEntryStatus {
  return value === 'completed' ? 'completed' : 'in_progress';
}

function mapCalendarEntryRow(row: CalendarEntryRow): CalendarEntry {
  return {
    id: row.id,
    title: row.title ?? '',
    entryDate: row.entry_date,
    quotationId: row.quotation_id ?? null,
    status: normalizeCalendarStatus(row.status),
    notes: row.notes ?? '',
    completedAt: row.completed_at ?? null,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function isMissingCalendarTableError(err: unknown): boolean {
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '').toLowerCase()
      : '';
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  return (
    code === '42P01' ||
    code === 'PGRST205' ||
    (msg.includes('calendar_entries') &&
      (msg.includes('does not exist') ||
        msg.includes('schema cache') ||
        msg.includes('not found')))
  );
}

function isMissingPinColumnError(err: unknown): boolean {
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '').toLowerCase()
      : '';
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  return (
    (code === 'PGRST204' || code === '42703' || msg.includes('schema cache')) &&
    (msg.includes('is_pinned') || msg.includes('pinned_at'))
  );
}

function isMissingProjectColumnError(err: unknown): boolean {
  const msg =
    err && typeof err === 'object' && 'message' in err
      ? String((err as { message?: unknown }).message || '').toLowerCase()
      : '';
  const code =
    err && typeof err === 'object' && 'code' in err
      ? String((err as { code?: unknown }).code || '')
      : '';
  return (
    (code === 'PGRST204' || code === '42703' || msg.includes('schema cache')) &&
    (msg.includes('project_start_date') ||
      msg.includes('project_status') ||
      msg.includes('completed_at'))
  );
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
    code === 'PGRST204' ||
    /column\s+[\w.]*(user_id|is_pinned|pinned_at|project_start_date|project_status|completed_at)\s+does\s+not\s+exist/i.test(msg) ||
    /could\s+not\s+find\s+the\s+['"]?(user_id|is_pinned|pinned_at|project_start_date|project_status|completed_at)['"]?\s+column/i.test(msg) ||
    /relation\s+["']?public\.quotation_items["']?\s+does\s+not\s+exist/i.test(msg)
  ) {
    return new Error(
      'Database update required: run the non-destructive supabase/schema.sql script in your Supabase SQL Editor to add the latest columns and refresh the schema cache.'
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
  calendarEntries: CalendarEntry[];
}> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();

  if (expectedUserId && expectedUserId !== userId) {
    throw new Error('Active account changed before data fetch completed.');
  }

  const [settingsRes, customersRes, materialsRes, quotationsRes, calendarRes] =
    await Promise.all([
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
      client
        .from('calendar_entries')
        .select('*')
        .eq('user_id', userId)
        .order('entry_date', { ascending: true })
        .returns<CalendarEntryRow[]>(),
    ]);

  if (settingsRes.error) throw formatSupabaseError(settingsRes.error);
  if (customersRes.error) throw formatSupabaseError(customersRes.error);
  if (materialsRes.error) throw formatSupabaseError(materialsRes.error);
  if (quotationsRes.error) throw formatSupabaseError(quotationsRes.error);

  let calendarEntries: CalendarEntry[];
  if (calendarRes.error) {
    if (isMissingCalendarTableError(calendarRes.error)) {
      calendarEntries = loadCachedCalendarEntries(userId);
    } else {
      throw formatSupabaseError(calendarRes.error);
    }
  } else {
    calendarEntries = (calendarRes.data || []).map(mapCalendarEntryRow);
    saveCachedCalendarEntries(userId, calendarEntries);
  }

  const companyProfile = settingsRes.data
    ? mapCompanyRow(settingsRes.data, userId)
    : { ...DEFAULT_COMPANY_PROFILE, logoUrl: '' };
  const cachedPins = loadCachedCustomerPins(userId);
  const cachedProjectTracking = loadCachedProjectTracking(userId);

  return {
    userId,
    companyProfile,
    customers: (customersRes.data || []).map((row) =>
      mapCustomerRow(row, cachedPins)
    ),
    materials: (materialsRes.data || []).map(mapMaterialRow),
    quotations: (quotationsRes.data || []).map((row) =>
      mapQuotationRow(row, cachedProjectTracking)
    ),
    calendarEntries,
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
  const basePayload = {
    id: customer.id,
    user_id: userId,
    name: customer.name ?? '',
    email: customer.email ?? '',
    phone: customer.phone ?? '',
    company: customer.company ?? '',
    delivery_address: customer.deliveryAddress ?? '',
    created_at: customer.createdAt,
    updated_at: customer.updatedAt,
  };

  const { data, error } = await client
    .from('customers')
    .upsert(
      {
        ...basePayload,
        is_pinned: Boolean(customer.isPinned),
        pinned_at: customer.isPinned ? customer.pinnedAt ?? null : null,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single<CustomerRow>();

  if (error) {
    if (isMissingPinColumnError(error)) {
      saveCachedCustomerPin(
        userId,
        customer.id,
        Boolean(customer.isPinned),
        customer.isPinned ? customer.pinnedAt ?? null : null
      );
      const fallback = await client
        .from('customers')
        .upsert(basePayload, { onConflict: 'id' })
        .select('*')
        .single<CustomerRow>();
      if (fallback.error) throw formatSupabaseError(fallback.error);
      return {
        ...mapCustomerRow(fallback.data),
        isPinned: Boolean(customer.isPinned),
        pinnedAt: customer.isPinned ? customer.pinnedAt ?? null : null,
      };
    }
    throw formatSupabaseError(error);
  }
  return mapCustomerRow(data);
}

export async function updateCustomerPin(
  customerId: string,
  isPinned: boolean,
  pinnedAt: string | null
): Promise<CustomerProfile> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const nextPinnedAt = isPinned ? pinnedAt : null;

  const { data, error } = await client
    .from('customers')
    .update({
      is_pinned: isPinned,
      pinned_at: nextPinnedAt,
    })
    .eq('id', customerId)
    .eq('user_id', userId)
    .select('*')
    .single<CustomerRow>();

  if (error) {
    if (isMissingPinColumnError(error)) {
      saveCachedCustomerPin(userId, customerId, isPinned, nextPinnedAt);
      const existing = await client
        .from('customers')
        .select('*')
        .eq('id', customerId)
        .eq('user_id', userId)
        .single<CustomerRow>();
      if (existing.error) throw formatSupabaseError(existing.error);
      return {
        ...mapCustomerRow(existing.data),
        isPinned,
        pinnedAt: nextPinnedAt,
      };
    }
    throw formatSupabaseError(error);
  }
  saveCachedCustomerPin(userId, customerId, Boolean(data.is_pinned), data.pinned_at ?? null);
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
  const basePayload = {
    id: quote.id,
    user_id: userId,
    quote_number: quote.quoteNumber,
    document_title: quote.documentTitle,
    issue_date: quote.issueDate,
    customer_id: quote.customerId || null,
    customer_name: quote.customerName ?? '',
    customer_email: quote.customerEmail ?? '',
    customer_phone: quote.customerPhone ?? '',
    customer_company: quote.customerCompany ?? '',
    delivery_address: quote.deliveryAddress ?? '',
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
  };

  const tracking: CachedProjectTracking = {
    projectStartDate: quote.projectStartDate ?? null,
    projectStatus: normalizeProjectStatus(quote.projectStatus),
    completedAt:
      quote.projectStatus === 'completed' ? quote.completedAt ?? null : null,
  };

  let data: QuotationRow;
  const { data: savedRow, error } = await client
    .from('quotations')
    .upsert(
      {
        ...basePayload,
        project_start_date: tracking.projectStartDate,
        project_status: tracking.projectStatus,
        completed_at: tracking.completedAt,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single<QuotationRow>();

  if (error) {
    if (isMissingProjectColumnError(error)) {
      saveCachedProjectTracking(userId, quote.id, tracking);
      const fallback = await client
        .from('quotations')
        .upsert(basePayload, { onConflict: 'id' })
        .select('*')
        .single<QuotationRow>();
      if (fallback.error) throw formatSupabaseError(fallback.error);
      data = fallback.data;
    } else {
      throw formatSupabaseError(error);
    }
  } else {
    data = savedRow;
  }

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

  return mapQuotationRow(data, { [quote.id]: tracking });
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

  if (error) {
    const code = String((error as { code?: unknown }).code || '');
    const msg = String(error.message || '').toLowerCase();
    if (code === '23514' && msg.includes('status')) {
      throw new Error(
        'Database update required: run the non-destructive supabase/schema.sql script in your Supabase SQL Editor to allow the "Ongoing" quotation status.'
      );
    }
    throw error;
  }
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

export async function updateQuotationProjectTracking(
  id: string,
  tracking: {
    projectStartDate: string | null;
    projectStatus: ProjectStatus;
    completedAt: string | null;
  },
  updatedAt: string
): Promise<Quotation> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const normalized: CachedProjectTracking = {
    projectStartDate: tracking.projectStartDate ?? null,
    projectStatus: normalizeProjectStatus(tracking.projectStatus),
    completedAt:
      tracking.projectStatus === 'completed' ? tracking.completedAt ?? null : null,
  };

  const { data, error } = await client
    .from('quotations')
    .update({
      project_start_date: normalized.projectStartDate,
      project_status: normalized.projectStatus,
      completed_at: normalized.completedAt,
      updated_at: updatedAt,
    })
    .eq('id', id)
    .eq('user_id', userId)
    .select('*')
    .single<QuotationRow>();

  if (error) {
    if (isMissingProjectColumnError(error)) {
      saveCachedProjectTracking(userId, id, normalized);
      const existing = await client
        .from('quotations')
        .select('*')
        .eq('id', id)
        .eq('user_id', userId)
        .single<QuotationRow>();
      if (existing.error) throw formatSupabaseError(existing.error);
      return {
        ...mapQuotationRow(existing.data),
        projectStartDate: normalized.projectStartDate,
        projectStatus: normalized.projectStatus,
        completedAt: normalized.completedAt,
      };
    }
    throw formatSupabaseError(error);
  }

  saveCachedProjectTracking(userId, id, {
    projectStartDate: data.project_start_date ?? null,
    projectStatus: normalizeProjectStatus(data.project_status),
    completedAt: data.completed_at ?? null,
  });
  return mapQuotationRow(data);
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

export async function upsertCalendarEntry(
  entry: CalendarEntry
): Promise<CalendarEntry> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const normalized: CalendarEntry = {
    id: entry.id,
    title: entry.title.trim(),
    entryDate: entry.entryDate,
    quotationId: entry.quotationId || null,
    status: normalizeCalendarStatus(entry.status),
    notes: entry.notes ?? '',
    completedAt: entry.status === 'completed' ? entry.completedAt ?? null : null,
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };

  const { data, error } = await client
    .from('calendar_entries')
    .upsert(
      {
        id: normalized.id,
        user_id: userId,
        title: normalized.title,
        entry_date: normalized.entryDate,
        quotation_id: normalized.quotationId,
        status: normalized.status,
        notes: normalized.notes,
        completed_at: normalized.completedAt,
        created_at: normalized.createdAt,
        updated_at: normalized.updatedAt,
      },
      { onConflict: 'id' }
    )
    .select('*')
    .single<CalendarEntryRow>();

  if (error) {
    if (isMissingCalendarTableError(error)) {
      const current = loadCachedCalendarEntries(userId);
      const next = current.some((e) => e.id === normalized.id)
        ? current.map((e) => (e.id === normalized.id ? normalized : e))
        : [...current, normalized];
      saveCachedCalendarEntries(userId, next);
      return normalized;
    }
    throw formatSupabaseError(error);
  }

  const saved = mapCalendarEntryRow(data);
  const current = loadCachedCalendarEntries(userId);
  const next = current.some((e) => e.id === saved.id)
    ? current.map((e) => (e.id === saved.id ? saved : e))
    : [...current, saved];
  saveCachedCalendarEntries(userId, next);
  return saved;
}

export async function deleteCalendarEntry(id: string): Promise<void> {
  const client = requireClient();
  const userId = await requireAuthenticatedUserId();
  const { error } = await client
    .from('calendar_entries')
    .delete()
    .eq('id', id)
    .eq('user_id', userId);

  if (error) {
    if (isMissingCalendarTableError(error)) {
      const current = loadCachedCalendarEntries(userId);
      saveCachedCalendarEntries(
        userId,
        current.filter((e) => e.id !== id)
      );
      return;
    }
    throw formatSupabaseError(error);
  }

  const current = loadCachedCalendarEntries(userId);
  saveCachedCalendarEntries(
    userId,
    current.filter((e) => e.id !== id)
  );
}
