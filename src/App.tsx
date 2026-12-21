import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Session } from '@supabase/supabase-js';
import { AlertCircle, X } from 'lucide-react';
import { AdminLogin } from './components/AdminLogin';
import { CustomerDirectory } from './components/CustomerDirectory';
import { Header } from './components/Header';
import { MaterialCatalog } from './components/MaterialCatalog';
import {
  createBlankFormState,
  createDefaultLaborRow,
  createEmptyCategoryGroup,
  QuotationBuilder,
  QuotationFormState,
} from './components/QuotationBuilder';
import {
  AssignCustomerTarget,
  QuotationHistory,
} from './components/QuotationHistory';
import { ProjectCalendar } from './components/ProjectCalendar';
import { DEFAULT_COMPANY_PROFILE } from './data/defaults';
import { supabase } from './lib/supabase';
import {
  clearAccountLocalCaches,
  createMaterial,
  deleteCalendarEntry,
  deleteMaterial,
  deleteQuotation,
  fetchAllAppData,
  getPinnedMaterialsStorageKey,
  saveCompanySettings,
  updateCustomerPin,
  updateMaterial,
  updateQuotationCustomerAssignment,
  updateQuotationStatus,
  upsertCalendarEntry,
  upsertCustomer,
  upsertQuotation,
} from './services/supabaseStore';
import {
  AppView,
  CalendarEntry,
  CompanyProfile,
  CustomerProfile,
  MaterialItem,
  Quotation,
  QuotationStatus,
} from './types/quotation';
import {
  calculateGroupedQuoteTotals,
  createUid,
  generateNextQuoteNumber,
  getQuotationGroups,
  getTodayIsoDate,
} from './utils/format';
import {
  downloadQuotationImage,
  downloadQuotationPdf,
} from './utils/pdfExport';

function getReadableError(err: unknown, fallback: string): string {
  if (err && typeof err === 'object' && 'message' in err) {
    const msg = String((err as { message?: unknown }).message || '').trim();
    if (msg) return msg;
  }
  return fallback;
}

function readStoredPinnedIds(userId: string | null): string[] {
  if (typeof window === 'undefined' || !userId) return [];
  try {
    const raw = window.localStorage.getItem(getPinnedMaterialsStorageKey(userId));
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed)
      ? parsed.filter((id): id is string => typeof id === 'string')
      : [];
  } catch {
    return [];
  }
}

export default function App() {
  const [session, setSession] = useState<Session | null>(null);
  const [isCheckingAuth, setIsCheckingAuth] = useState<boolean>(Boolean(supabase));
  const [isLoadingData, setIsLoadingData] = useState<boolean>(false);
  const [dbError, setDbError] = useState<string>('');

  const [companyProfile, setCompanyProfile] = useState<CompanyProfile>(
    DEFAULT_COMPANY_PROFILE
  );
  const [activeView, setActiveView] = useState<AppView>('builder');

  const [catalog, setCatalog] = useState<MaterialItem[]>([]);
  const [customers, setCustomers] = useState<CustomerProfile[]>([]);
  const [quotations, setQuotations] = useState<Quotation[]>([]);
  const [calendarEntries, setCalendarEntries] = useState<CalendarEntry[]>([]);
  const [pinnedMaterialIds, setPinnedMaterialIds] = useState<string[]>([]);

  const [formState, setFormState] = useState<QuotationFormState>(() =>
    createBlankFormState(generateNextQuoteNumber([]))
  );

  const currentUserId = session?.user?.id ?? null;
  const activeUserIdRef = useRef<string | null>(null);

  const resetWorkspaceState = useCallback((nextUserId: string | null) => {
    setCompanyProfile({ ...DEFAULT_COMPANY_PROFILE, logoUrl: '' });
    setCatalog([]);
    setCustomers([]);
    setQuotations([]);
    setCalendarEntries([]);
    setPinnedMaterialIds(readStoredPinnedIds(nextUserId));
    setFormState(createBlankFormState(generateNextQuoteNumber([])));
    setActiveView('builder');
    setDbError('');
  }, []);

  const loadWorkspaceData = useCallback(async (expectedUserId: string) => {
    if (!supabase || !expectedUserId) return;
    setIsLoadingData(true);
    setDbError('');
    try {
      const data = await fetchAllAppData(expectedUserId);
      if (activeUserIdRef.current !== expectedUserId) return;
      setCompanyProfile(data.companyProfile);
      setCustomers(data.customers);
      setCatalog(data.materials);
      setQuotations(data.quotations);
      setCalendarEntries(data.calendarEntries);
      setPinnedMaterialIds(readStoredPinnedIds(expectedUserId));
      setFormState((prev) =>
        prev.id
          ? prev
          : {
              ...prev,
              quoteNumber: generateNextQuoteNumber(data.quotations),
            }
      );
    } catch (err) {
      if (activeUserIdRef.current !== expectedUserId) return;
      setDbError(
        getReadableError(
          err,
          'Unable to load data from Supabase. Verify that supabase/schema.sql has been executed.'
        )
      );
    } finally {
      if (activeUserIdRef.current === expectedUserId) {
        setIsLoadingData(false);
      }
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setIsCheckingAuth(false);
      return;
    }

    let isMounted = true;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (!isMounted) return;
        const nextSession = data.session ?? null;
        const nextUserId = nextSession?.user?.id ?? null;
        activeUserIdRef.current = nextUserId;
        setSession(nextSession);
        if (nextUserId) {
          setPinnedMaterialIds(readStoredPinnedIds(nextUserId));
        } else {
          clearAccountLocalCaches();
          resetWorkspaceState(null);
        }
        setIsCheckingAuth(false);
      })
      .catch(() => {
        if (!isMounted) return;
        activeUserIdRef.current = null;
        setSession(null);
        clearAccountLocalCaches();
        resetWorkspaceState(null);
        setIsCheckingAuth(false);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!isMounted) return;
      const previousUserId = activeUserIdRef.current;
      const nextUserId = nextSession?.user?.id ?? null;

      if (previousUserId !== nextUserId) {
        if (previousUserId) {
          clearAccountLocalCaches(previousUserId);
        } else if (!nextUserId) {
          clearAccountLocalCaches();
        }
        activeUserIdRef.current = nextUserId;
        resetWorkspaceState(nextUserId);
      }

      setSession(nextSession);
    });

    return () => {
      isMounted = false;
      subscription.unsubscribe();
    };
  }, [resetWorkspaceState]);

  useEffect(() => {
    if (currentUserId) {
      void loadWorkspaceData(currentUserId);
    }
  }, [currentUserId, loadWorkspaceData]);

  const customerQuoteCounts = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const quote of quotations) {
      if (quote.customerId) {
        counts[quote.customerId] = (counts[quote.customerId] || 0) + 1;
      }
    }
    return counts;
  }, [quotations]);

  const unassignedQuotations = useMemo(
    () => quotations.filter((quote) => !quote.customerId),
    [quotations]
  );

  const handleSignOut = async () => {
    if (!supabase) return;
    const outgoingUserId = activeUserIdRef.current;
    activeUserIdRef.current = null;
    clearAccountLocalCaches(outgoingUserId ?? undefined);
    resetWorkspaceState(null);
    await supabase.auth.signOut();
  };

  const handleUpdateCompanyProfile = async (nextProfile: CompanyProfile) => {
    const previous = companyProfile;
    setCompanyProfile(nextProfile);
    setDbError('');
    try {
      const saved = await saveCompanySettings(nextProfile);
      setCompanyProfile(saved);
    } catch (err) {
      setCompanyProfile(previous);
      setDbError(getReadableError(err, 'Failed to save company settings.'));
    }
  };

  const resolveCustomerForQuote = async (
    quote: Quotation,
    now: string
  ): Promise<CustomerProfile> => {
    const trimmedName = quote.customerName.trim();
    const trimmedEmail = quote.customerEmail.trim().toLowerCase();
    const trimmedCompany = quote.customerCompany.trim().toLowerCase();

    const existing =
      (quote.customerId && customers.find((c) => c.id === quote.customerId)) ||
      customers.find((c) => {
        if (
          trimmedEmail &&
          c.email &&
          c.email.trim().toLowerCase() === trimmedEmail
        ) {
          return true;
        }
        return (
          Boolean(trimmedName || trimmedCompany) &&
          c.name.trim().toLowerCase() === trimmedName.toLowerCase() &&
          c.company.trim().toLowerCase() === trimmedCompany
        );
      });

    const customerPayload: CustomerProfile = existing
      ? {
          ...existing,
          name: trimmedName,
          email: quote.customerEmail.trim(),
          phone: quote.customerPhone.trim(),
          company: quote.customerCompany.trim(),
          deliveryAddress: quote.deliveryAddress.trim(),
          isPinned: Boolean(existing.isPinned),
          pinnedAt: existing.pinnedAt ?? null,
          updatedAt: now,
        }
      : {
          id: createUid('cust'),
          name: trimmedName,
          email: quote.customerEmail.trim(),
          phone: quote.customerPhone.trim(),
          company: quote.customerCompany.trim(),
          deliveryAddress: quote.deliveryAddress.trim(),
          isPinned: false,
          pinnedAt: null,
          createdAt: now,
          updatedAt: now,
        };

    const savedCustomer = await upsertCustomer(customerPayload);
    setCustomers((prev) => {
      const exists = prev.some((c) => c.id === savedCustomer.id);
      if (exists) {
        return prev.map((c) => (c.id === savedCustomer.id ? savedCustomer : c));
      }
      return [savedCustomer, ...prev];
    });
    return savedCustomer;
  };

  const handleSaveQuotation = async (
    quote: Quotation,
    exportFormat: 'none' | 'pdf' | 'image',
    assignToCustomer: boolean
  ): Promise<boolean> => {
    setDbError('');
    try {
      const now = new Date().toISOString();
      const assignedCustomer =
        assignToCustomer || Boolean(quote.customerId)
          ? await resolveCustomerForQuote(quote, now)
          : null;

      const existingNames = new Map<string, MaterialItem>();
      for (const mat of catalog) {
        existingNames.set(mat.name.trim().toLowerCase(), mat);
      }

      const newlyCreatedMaterials: MaterialItem[] = [];
      const normalizedGroups = [];

      for (const group of quote.groups) {
        const nextItems = [];
        for (const item of group.items) {
          const key = item.name.trim().toLowerCase();
          if (item.saveToCatalog && key) {
            const existing = existingNames.get(key);
            if (existing) {
              nextItems.push({
                ...item,
                catalogId: existing.id,
                saveToCatalog: false,
              });
              continue;
            }
            const rawPrice = item.unitPrice ?? item.amount ?? 0;
            const newMaterial = await createMaterial({
              id: createUid('mat'),
              name: item.name.trim(),
              specs: item.specs.trim(),
              unit: item.unit.trim() || 'pcs',
              unitPrice: Number.isFinite(rawPrice) ? Math.max(0, rawPrice) : 0,
              updatedAt: now,
            });
            newlyCreatedMaterials.push(newMaterial);
            existingNames.set(key, newMaterial);
            nextItems.push({
              ...item,
              catalogId: newMaterial.id,
              saveToCatalog: false,
            });
          } else {
            nextItems.push(item);
          }
        }
        normalizedGroups.push({
          ...group,
          items: nextItems,
        });
      }

      if (newlyCreatedMaterials.length > 0) {
        setCatalog((prev) => {
          const createdIds = new Set(newlyCreatedMaterials.map((m) => m.id));
          return [
            ...newlyCreatedMaterials,
            ...prev.filter((m) => !createdIds.has(m.id)),
          ];
        });
      }

      const finalQuotePayload: Quotation = {
        ...quote,
        customerId: assignedCustomer ? assignedCustomer.id : undefined,
        groups: normalizedGroups,
        items: normalizedGroups.flatMap((g) => g.items),
      };

      const savedQuote = await upsertQuotation(finalQuotePayload);

      setQuotations((prev) => {
        const exists = prev.some((q) => q.id === savedQuote.id);
        if (exists) {
          return prev.map((q) => (q.id === savedQuote.id ? savedQuote : q));
        }
        return [savedQuote, ...prev];
      });

      const savedAutoTotals = calculateGroupedQuoteTotals(
        savedQuote.groups,
        savedQuote.labor,
        savedQuote.deliveryFee,
        savedQuote.discount,
        savedQuote.taxRate
      );
      const savedHasSubtotalOverride =
        Math.abs(savedQuote.subtotal - savedAutoTotals.subtotal) > 0.009;

      setFormState({
        id: savedQuote.id,
        quoteNumber: savedQuote.quoteNumber,
        documentTitle: savedQuote.documentTitle,
        issueDate: savedQuote.issueDate,
        customerId: savedQuote.customerId,
        assignToCustomer: Boolean(savedQuote.customerId),
        customerName: savedQuote.customerName,
        customerEmail: savedQuote.customerEmail,
        customerPhone: savedQuote.customerPhone,
        customerCompany: savedQuote.customerCompany,
        deliveryAddress: savedQuote.deliveryAddress,
        groups: savedQuote.groups.map((g) => ({
          ...g,
          items: g.items.map((i) => ({ ...i })),
        })),
        labor: savedQuote.labor
          ? { ...savedQuote.labor }
          : createDefaultLaborRow(),
        subtotalOverride: savedHasSubtotalOverride ? savedQuote.subtotal : null,
        deliveryFee: savedQuote.deliveryFee,
        discount: savedQuote.discount,
        taxRate: savedQuote.taxRate,
        notes: savedQuote.notes,
        status: savedQuote.status,
        projectStartDate: savedQuote.projectStartDate ?? null,
        projectStatus: savedQuote.projectStatus ?? 'in_progress',
        completedAt: savedQuote.completedAt ?? null,
        createdAt: savedQuote.createdAt,
      });

      if (exportFormat === 'pdf') {
        downloadQuotationPdf(savedQuote, companyProfile);
      } else if (exportFormat === 'image') {
        await downloadQuotationImage(savedQuote, companyProfile);
      }

      return true;
    } catch (err) {
      setDbError(getReadableError(err, 'Failed to save quotation to Supabase.'));
      return false;
    }
  };

  const handleAssignQuotationToCustomer = async (
    quote: Quotation,
    target: AssignCustomerTarget
  ): Promise<boolean> => {
    setDbError('');
    try {
      const now = new Date().toISOString();
      let targetCustomerId = target.existingCustomerId;

      if (!targetCustomerId && target.newCustomer) {
        const savedCustomer = await upsertCustomer({
          id: createUid('cust'),
          name: target.newCustomer.name.trim(),
          email: target.newCustomer.email.trim(),
          phone: target.newCustomer.phone.trim(),
          company: target.newCustomer.company.trim(),
          deliveryAddress: target.newCustomer.deliveryAddress.trim(),
          isPinned: false,
          pinnedAt: null,
          createdAt: now,
          updatedAt: now,
        });
        targetCustomerId = savedCustomer.id;
        setCustomers((prev) => [savedCustomer, ...prev]);
      }

      if (!targetCustomerId) return false;

      await updateQuotationCustomerAssignment(quote.id, targetCustomerId, now);

      setQuotations((prev) =>
        prev.map((q) =>
          q.id === quote.id
            ? { ...q, customerId: targetCustomerId, updatedAt: now }
            : q
        )
      );

      if (formState.id === quote.id) {
        setFormState((prev) => ({
          ...prev,
          customerId: targetCustomerId,
          assignToCustomer: true,
        }));
      }

      return true;
    } catch (err) {
      setDbError(
        getReadableError(err, 'Failed to assign quotation to customer.')
      );
      return false;
    }
  };

  const handleUnassignQuotationFromCustomer = async (quote: Quotation) => {
    const now = new Date().toISOString();
    const previousQuotations = quotations;
    const previousCustomerId = quote.customerId;

    setQuotations((prev) =>
      prev.map((q) =>
        q.id === quote.id
          ? { ...q, customerId: undefined, updatedAt: now }
          : q
      )
    );
    if (formState.id === quote.id) {
      setFormState((prev) => ({
        ...prev,
        customerId: undefined,
        assignToCustomer: false,
      }));
    }

    setDbError('');
    try {
      await updateQuotationCustomerAssignment(quote.id, null, now);
    } catch (err) {
      setQuotations(previousQuotations);
      if (formState.id === quote.id) {
        setFormState((prev) => ({
          ...prev,
          customerId: previousCustomerId,
          assignToCustomer: Boolean(previousCustomerId),
        }));
      }
      setDbError(
        getReadableError(err, 'Failed to unassign quotation from customer.')
      );
    }
  };

  const handleResetForm = () => {
    setFormState(createBlankFormState(generateNextQuoteNumber(quotations)));
  };

  const handleOpenQuotation = (quote: Quotation) => {
    const groups = getQuotationGroups(quote);
    const autoTotals = calculateGroupedQuoteTotals(
      groups,
      quote.labor,
      quote.deliveryFee,
      quote.discount,
      quote.taxRate
    );
    const hasSubtotalOverride =
      Math.abs(quote.subtotal - autoTotals.subtotal) > 0.009;
    setFormState({
      id: quote.id,
      quoteNumber: quote.quoteNumber,
      documentTitle: quote.documentTitle || '',
      issueDate: quote.issueDate,
      customerId: quote.customerId,
      assignToCustomer: Boolean(quote.customerId),
      customerName: quote.customerName,
      customerEmail: quote.customerEmail,
      customerPhone: quote.customerPhone,
      customerCompany: quote.customerCompany,
      deliveryAddress: quote.deliveryAddress,
      groups:
        groups.length > 0
          ? groups.map((g) => ({
              ...g,
              items: g.items.map((i) => ({
                ...i,
                unitPrice: i.unitPrice && i.unitPrice > 0 ? i.unitPrice : null,
                amount: i.amount && i.amount > 0 ? i.amount : null,
              })),
            }))
          : [createEmptyCategoryGroup()],
      labor: quote.labor
        ? {
            ...quote.labor,
            unitPrice:
              quote.labor.unitPrice && quote.labor.unitPrice > 0
                ? quote.labor.unitPrice
                : null,
            amount:
              quote.labor.amount && quote.labor.amount > 0
                ? quote.labor.amount
                : null,
          }
        : createDefaultLaborRow(),
      subtotalOverride: hasSubtotalOverride ? quote.subtotal : null,
      deliveryFee: quote.deliveryFee,
      discount: quote.discount,
      taxRate: quote.taxRate,
      notes: quote.notes || '',
      status: quote.status,
      projectStartDate: quote.projectStartDate ?? null,
      projectStatus: quote.projectStatus ?? 'in_progress',
      completedAt: quote.completedAt ?? null,
      createdAt: quote.createdAt,
    });
    setActiveView('builder');
  };

  const handleNewQuoteForCustomer = (customer: CustomerProfile) => {
    const blank = createBlankFormState(generateNextQuoteNumber(quotations));
    setFormState({
      ...blank,
      customerId: customer.id,
      assignToCustomer: true,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      customerCompany: customer.company,
      deliveryAddress: customer.deliveryAddress,
    });
    setActiveView('builder');
  };

  const handleDuplicateQuotation = (quote: Quotation) => {
    const today = getTodayIsoDate();
    const groups = getQuotationGroups(quote);
    const autoTotals = calculateGroupedQuoteTotals(
      groups,
      quote.labor,
      quote.deliveryFee,
      quote.discount,
      quote.taxRate
    );
    const hasSubtotalOverride =
      Math.abs(quote.subtotal - autoTotals.subtotal) > 0.009;
    setFormState({
      quoteNumber: generateNextQuoteNumber(quotations),
      documentTitle: quote.documentTitle || '',
      issueDate: today,
      customerId: quote.customerId,
      assignToCustomer: Boolean(quote.customerId),
      customerName: quote.customerName,
      customerEmail: quote.customerEmail,
      customerPhone: quote.customerPhone,
      customerCompany: quote.customerCompany,
      deliveryAddress: quote.deliveryAddress,
      groups:
        groups.length > 0
          ? groups.map((g) => ({
              id: createUid('grp'),
              categoryName: g.categoryName,
              items: g.items.map((item) => ({
                ...item,
                id: createUid('line'),
                unitPrice:
                  item.unitPrice && item.unitPrice > 0 ? item.unitPrice : null,
                amount: item.amount && item.amount > 0 ? item.amount : null,
                saveToCatalog: false,
              })),
            }))
          : [createEmptyCategoryGroup()],
      labor: quote.labor
        ? {
            ...quote.labor,
            unitPrice:
              quote.labor.unitPrice && quote.labor.unitPrice > 0
                ? quote.labor.unitPrice
                : null,
            amount:
              quote.labor.amount && quote.labor.amount > 0
                ? quote.labor.amount
                : null,
          }
        : createDefaultLaborRow(),
      subtotalOverride: hasSubtotalOverride ? quote.subtotal : null,
      deliveryFee: quote.deliveryFee,
      discount: quote.discount,
      taxRate: quote.taxRate,
      notes: quote.notes || '',
      status: 'Draft',
    });
    setActiveView('builder');
  };

  const handleUpdateQuotationStatus = async (
    quoteId: string,
    status: QuotationStatus
  ) => {
    const now = new Date().toISOString();
    const previousQuotations = quotations;
    const previousStatus = formState.status;

    setQuotations((prev) =>
      prev.map((q) => (q.id === quoteId ? { ...q, status, updatedAt: now } : q))
    );
    if (formState.id === quoteId) {
      setFormState((prev) => ({ ...prev, status }));
    }

    setDbError('');
    try {
      await updateQuotationStatus(quoteId, status, now);
    } catch (err) {
      setQuotations(previousQuotations);
      if (formState.id === quoteId) {
        setFormState((prev) => ({ ...prev, status: previousStatus }));
      }
      setDbError(getReadableError(err, 'Failed to update quotation status.'));
    }
  };

  const handleSaveCalendarEntry = async (entry: CalendarEntry) => {
    const previousEntries = calendarEntries;
    setCalendarEntries((prev) => {
      const exists = prev.some((e) => e.id === entry.id);
      if (exists) {
        return prev.map((e) => (e.id === entry.id ? entry : e));
      }
      return [...prev, entry];
    });
    setDbError('');
    try {
      const saved = await upsertCalendarEntry(entry);
      setCalendarEntries((prev) =>
        prev.some((e) => e.id === saved.id)
          ? prev.map((e) => (e.id === saved.id ? saved : e))
          : [...prev, saved]
      );
    } catch (err) {
      setCalendarEntries(previousEntries);
      setDbError(getReadableError(err, 'Failed to save calendar entry.'));
      throw err;
    }
  };

  const handleDeleteCalendarEntry = async (entryId: string) => {
    const previousEntries = calendarEntries;
    setCalendarEntries((prev) => prev.filter((e) => e.id !== entryId));
    setDbError('');
    try {
      await deleteCalendarEntry(entryId);
    } catch (err) {
      setCalendarEntries(previousEntries);
      setDbError(getReadableError(err, 'Failed to delete calendar entry.'));
      throw err;
    }
  };

  const handleDeleteQuotation = async (quoteId: string) => {
    const previousQuotations = quotations;
    setQuotations((prev) => prev.filter((q) => q.id !== quoteId));
    if (formState.id === quoteId) {
      setFormState((prev) => ({
        ...prev,
        id: undefined,
        createdAt: undefined,
      }));
    }

    setDbError('');
    try {
      await deleteQuotation(quoteId);
    } catch (err) {
      setQuotations(previousQuotations);
      setDbError(getReadableError(err, 'Failed to delete quotation.'));
    }
  };

  const handleAddMaterial = async (item: MaterialItem) => {
    setDbError('');
    try {
      const saved = await createMaterial(item);
      setCatalog((prev) => [saved, ...prev.filter((m) => m.id !== saved.id)]);
    } catch (err) {
      setDbError(getReadableError(err, 'Failed to add material to catalog.'));
    }
  };

  const handleUpdateMaterial = async (updated: MaterialItem) => {
    const previousCatalog = catalog;
    setCatalog((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
    setDbError('');
    try {
      const saved = await updateMaterial(updated);
      setCatalog((prev) =>
        prev.map((item) => (item.id === saved.id ? saved : item))
      );
    } catch (err) {
      setCatalog(previousCatalog);
      setDbError(getReadableError(err, 'Failed to update material.'));
    }
  };

  const handleDeleteMaterial = async (id: string) => {
    const previousCatalog = catalog;
    setCatalog((prev) => prev.filter((item) => item.id !== id));
    setPinnedMaterialIds((prev) => {
      if (!prev.includes(id)) return prev;
      const next = prev.filter((pid) => pid !== id);
      if (currentUserId) {
        try {
          window.localStorage.setItem(
            getPinnedMaterialsStorageKey(currentUserId),
            JSON.stringify(next)
          );
        } catch {
          // ignore storage failure
        }
      }
      return next;
    });
    setDbError('');
    try {
      await deleteMaterial(id);
    } catch (err) {
      setCatalog(previousCatalog);
      setDbError(getReadableError(err, 'Failed to delete material.'));
    }
  };

  const handleTogglePinMaterial = (materialId: string) => {
    setPinnedMaterialIds((prev) => {
      const next = prev.includes(materialId)
        ? prev.filter((id) => id !== materialId)
        : [materialId, ...prev];
      if (currentUserId) {
        try {
          window.localStorage.setItem(
            getPinnedMaterialsStorageKey(currentUserId),
            JSON.stringify(next)
          );
        } catch {
          // ignore storage failure
        }
      }
      return next;
    });
  };

  const handleTogglePinCustomer = async (customer: CustomerProfile) => {
    const nextPinned = !Boolean(customer.isPinned);
    const nextPinnedAt = nextPinned ? new Date().toISOString() : null;
    const previousCustomers = customers;

    setCustomers((prev) =>
      prev.map((c) =>
        c.id === customer.id
          ? { ...c, isPinned: nextPinned, pinnedAt: nextPinnedAt }
          : c
      )
    );
    setDbError('');

    try {
      const saved = await updateCustomerPin(
        customer.id,
        nextPinned,
        nextPinnedAt
      );
      setCustomers((prev) =>
        prev.map((c) => (c.id === saved.id ? saved : c))
      );
    } catch (err) {
      setCustomers(previousCustomers);
      setDbError(
        getReadableError(err, 'Failed to update customer pin status.')
      );
    }
  };

  if (isCheckingAuth) {
    return (
      <div className="min-h-screen bg-[#F8FAFC] flex items-center justify-center p-6">
        <div className="text-sm text-slate-500">Checking session...</div>
      </div>
    );
  }

  if (!session || !currentUserId) {
    return <AdminLogin />;
  }

  return (
    <div key={currentUserId} className="min-h-screen bg-white text-[#0F172A] flex flex-col">
      <Header
        companyProfile={companyProfile}
        onUpdateCompanyProfile={(profile) => void handleUpdateCompanyProfile(profile)}
        activeView={activeView}
        onSelectView={setActiveView}
        onSignOut={() => void handleSignOut()}
      />

      <main className="flex-1 w-full max-w-[1440px] mx-auto px-4 sm:px-6 py-8">
        {dbError && (
          <div
            role="alert"
            className="mb-6 bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-md flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{dbError}</span>
            </div>
            <button
              type="button"
              onClick={() => setDbError('')}
              aria-label="Dismiss database error"
              className="text-red-500 hover:text-red-700 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        )}

        {isLoadingData ? (
          <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg py-16 px-6 text-center text-sm text-slate-500">
            Loading workspace data...
          </div>
        ) : (
          <>
            {activeView === 'builder' && (
              <QuotationBuilder
                companyProfile={companyProfile}
                catalog={catalog}
                pinnedMaterialIds={pinnedMaterialIds}
                onTogglePinMaterial={handleTogglePinMaterial}
                customers={customers}
                customerQuoteCounts={customerQuoteCounts}
                formState={formState}
                isEditing={Boolean(formState.id)}
                onChangeForm={setFormState}
                onSaveQuotation={handleSaveQuotation}
                onResetForm={handleResetForm}
              />
            )}

            {activeView === 'history' && (
              <QuotationHistory
                quotations={unassignedQuotations}
                customers={customers}
                onOpenQuotation={handleOpenQuotation}
                onDuplicateQuotation={handleDuplicateQuotation}
                onDownloadPdf={(quote) =>
                  downloadQuotationPdf(quote, companyProfile)
                }
                onDownloadImage={(quote) =>
                  downloadQuotationImage(quote, companyProfile)
                }
                onUpdateStatus={(id, status) =>
                  void handleUpdateQuotationStatus(id, status)
                }
                onAssignToCustomer={handleAssignQuotationToCustomer}
                onDeleteQuotation={(id) => void handleDeleteQuotation(id)}
                onCreateNew={() => {
                  handleResetForm();
                  setActiveView('builder');
                }}
              />
            )}

            {activeView === 'customers' && (
              <CustomerDirectory
                customers={customers}
                quotations={quotations}
                onOpenQuotation={handleOpenQuotation}
                onDuplicateQuotation={handleDuplicateQuotation}
                onDownloadPdf={(quote) =>
                  downloadQuotationPdf(quote, companyProfile)
                }
                onDownloadImage={(quote) =>
                  downloadQuotationImage(quote, companyProfile)
                }
                onNewQuoteForCustomer={handleNewQuoteForCustomer}
                onUnassignFromCustomer={(quote) =>
                  void handleUnassignQuotationFromCustomer(quote)
                }
                onTogglePinCustomer={(customer) =>
                  void handleTogglePinCustomer(customer)
                }
              />
            )}

            {activeView === 'catalog' && (
              <MaterialCatalog
                materials={catalog}
                pinnedMaterialIds={pinnedMaterialIds}
                onTogglePinMaterial={handleTogglePinMaterial}
                onAddMaterial={(item) => void handleAddMaterial(item)}
                onUpdateMaterial={(item) => void handleUpdateMaterial(item)}
                onDeleteMaterial={(id) => void handleDeleteMaterial(id)}
              />
            )}

            {activeView === 'calendar' && (
              <ProjectCalendar
                entries={calendarEntries}
                quotations={quotations}
                onOpenQuotation={handleOpenQuotation}
                onSaveEntry={handleSaveCalendarEntry}
                onDeleteEntry={handleDeleteCalendarEntry}
              />
            )}
          </>
        )}
      </main>
    </div>
  );
}
