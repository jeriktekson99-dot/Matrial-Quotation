import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Download,
  Eye,
  EyeOff,
  FolderPlus,
  Pin,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import { COMMON_UNITS } from '../data/defaults';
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
import {
  calculateGroupedQuoteTotals,
  createUid,
  formatCurrency,
  getEffectiveLineAmount,
  getTodayIsoDate,
  roundTwo,
} from '../utils/format';
import { A4Preview } from './A4Preview';
import { CustomerCombobox } from './CustomerCombobox';
import { MaterialCombobox } from './MaterialCombobox';

export interface QuotationFormState {
  id?: string;
  quoteNumber: string;
  documentTitle: string;
  issueDate: string;
  customerId?: string;
  assignToCustomer?: boolean;
  customerName: string;
  customerEmail: string;
  customerPhone: string;
  customerCompany: string;
  deliveryAddress: string;
  groups: QuotationCategoryGroup[];
  labor: QuotationLaborRow;
  subtotalOverride?: number | null;
  deliveryFee: number;
  discount: number;
  taxRate: number;
  notes: string;
  status: QuotationStatus;
  createdAt?: string;
}

interface QuotationBuilderProps {
  companyProfile: CompanyProfile;
  catalog: MaterialItem[];
  pinnedMaterialIds: string[];
  onTogglePinMaterial: (id: string) => void;
  customers: CustomerProfile[];
  customerQuoteCounts: Record<string, number>;
  formState: QuotationFormState;
  isEditing: boolean;
  onChangeForm: React.Dispatch<React.SetStateAction<QuotationFormState>>;
  onSaveQuotation: (
    quote: Quotation,
    downloadPdf: boolean,
    assignToCustomer: boolean
  ) => Promise<boolean>;
  onResetForm: () => void;
}

export function createEmptyLineItem(): QuotationLineItem {
  return {
    id: createUid('line'),
    catalogId: undefined,
    name: '',
    specs: '',
    unit: 'pcs',
    quantity: 1,
    unitPrice: null,
    amount: null,
    lineTotal: undefined,
    saveToCatalog: false,
  };
}

export function createEmptyCategoryGroup(categoryName = ''): QuotationCategoryGroup {
  return {
    id: createUid('grp'),
    categoryName,
    items: [createEmptyLineItem()],
  };
}

export function createDefaultLaborRow(): QuotationLaborRow {
  return {
    enabled: false,
    detail: 'Installation & Commissioning Labor',
    quantity: 1,
    unit: 'lot',
    unitPrice: null,
    amount: null,
  };
}

export function createBlankFormState(nextQuoteNumber: string): QuotationFormState {
  const today = getTodayIsoDate();
  return {
    quoteNumber: nextQuoteNumber,
    documentTitle: '',
    issueDate: today,
    customerId: undefined,
    assignToCustomer: false,
    customerName: '',
    customerEmail: '',
    customerPhone: '',
    customerCompany: '',
    deliveryAddress: '',
    groups: [createEmptyCategoryGroup()],
    labor: createDefaultLaborRow(),
    subtotalOverride: null,
    deliveryFee: 0,
    discount: 0,
    taxRate: 0,
    notes: '',
    status: 'Draft',
  };
}

export const QuotationBuilder: React.FC<QuotationBuilderProps> = ({
  companyProfile,
  catalog,
  pinnedMaterialIds,
  onTogglePinMaterial,
  customers,
  customerQuoteCounts,
  formState,
  isEditing,
  onChangeForm,
  onSaveQuotation,
  onResetForm,
}) => {
  const [showPreview, setShowPreview] = useState(false);
  const [validationError, setValidationError] = useState('');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [isEditingSubtotal, setIsEditingSubtotal] = useState(false);
  const [subtotalDraft, setSubtotalDraft] = useState('');
  const [isSummaryPinned, setIsSummaryPinned] = useState(false);
  const [pinnedSectionIds, setPinnedSectionIds] = useState<string[]>([]);
  const sectionRefs = useRef<Record<string, HTMLElement | null>>({});

  const registerSectionRef = (id: string) => (el: HTMLElement | null) => {
    sectionRefs.current[id] = el;
  };

  const toggleSectionPin = (id: string) => {
    setPinnedSectionIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const scrollToSection = (id: string) => {
    const target = sectionRefs.current[id];
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  };

  const totals = useMemo(
    () =>
      calculateGroupedQuoteTotals(
        formState.groups,
        formState.labor,
        formState.deliveryFee,
        formState.discount,
        formState.taxRate,
        formState.subtotalOverride
      ),
    [
      formState.groups,
      formState.labor,
      formState.deliveryFee,
      formState.discount,
      formState.taxRate,
      formState.subtotalOverride,
    ]
  );

  const isSubtotalOverridden =
    formState.subtotalOverride !== null &&
    formState.subtotalOverride !== undefined &&
    Number.isFinite(formState.subtotalOverride);

  const totalLineCount = useMemo(
    () =>
      formState.groups.reduce((sum, g) => sum + g.items.length, 0) +
      (formState.labor.enabled ? 1 : 0),
    [formState.groups, formState.labor.enabled]
  );

  const previewQuotation: Quotation = useMemo(
    () => ({
      id: formState.id || 'preview',
      quoteNumber: formState.quoteNumber,
      documentTitle: formState.documentTitle,
      issueDate: formState.issueDate,
      customerId: formState.customerId,
      customerName: formState.customerName,
      customerEmail: formState.customerEmail,
      customerPhone: formState.customerPhone,
      customerCompany: formState.customerCompany,
      deliveryAddress: formState.deliveryAddress,
      groups: formState.groups,
      items: formState.groups.flatMap((g) => g.items),
      labor: formState.labor,
      deliveryFee: formState.deliveryFee,
      discount: formState.discount,
      taxRate: formState.taxRate,
      notes: formState.notes,
      status: formState.status,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      createdAt: formState.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    }),
    [formState, totals]
  );

  const catalogNameSet = useMemo(() => {
    const map = new Map<string, MaterialItem>();
    for (const item of catalog) {
      map.set(item.name.trim().toLowerCase(), item);
    }
    return map;
  }, [catalog]);

  const updateField = <K extends keyof QuotationFormState>(
    key: K,
    value: QuotationFormState[K]
  ) => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({ ...prev, [key]: value }));
  };

  const handleSelectSavedCustomer = (customer: CustomerProfile) => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({
      ...prev,
      customerId: customer.id,
      assignToCustomer: true,
      customerName: customer.name,
      customerEmail: customer.email,
      customerPhone: customer.phone,
      customerCompany: customer.company,
      deliveryAddress: customer.deliveryAddress,
    }));
  };

  const handleClearCustomerSelection = () => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({
      ...prev,
      customerId: undefined,
      assignToCustomer: false,
      customerName: '',
      customerEmail: '',
      customerPhone: '',
      customerCompany: '',
      deliveryAddress: '',
    }));
  };

  const handleAddCategory = () => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({
      ...prev,
      groups: [...prev.groups, createEmptyCategoryGroup()],
    }));
  };

  const handleRemoveCategory = (groupId: string) => {
    setValidationError('');
    setFeedbackMessage('');
    setPinnedSectionIds((prev) => prev.filter((id) => id !== `cat-${groupId}`));
    onChangeForm((prev) => {
      if (prev.groups.length <= 1) {
        return { ...prev, groups: [createEmptyCategoryGroup()] };
      }
      return {
        ...prev,
        groups: prev.groups.filter((g) => g.id !== groupId),
      };
    });
  };

  const handleUpdateCategoryName = (groupId: string, categoryName: string) => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, categoryName } : g
      ),
    }));
  };

  const handleAddSubItem = (groupId: string) => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId ? { ...g, items: [...g.items, createEmptyLineItem()] } : g
      ),
    }));
  };

  const handleRemoveSubItem = (groupId: string, lineId: string) => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.id !== groupId) return g;
        if (g.items.length <= 1) {
          return { ...g, items: [createEmptyLineItem()] };
        }
        return {
          ...g,
          items: g.items.filter((item) => item.id !== lineId),
        };
      }),
    }));
  };

  const updateSubItem = (
    groupId: string,
    lineId: string,
    updater: (item: QuotationLineItem) => QuotationLineItem
  ) => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.id === groupId
          ? {
              ...g,
              items: g.items.map((item) =>
                item.id === lineId ? updater(item) : item
              ),
            }
          : g
      ),
    }));
  };

  const updateLabor = (
    updater: (prev: QuotationLaborRow) => QuotationLaborRow
  ) => {
    setValidationError('');
    setFeedbackMessage('');
    onChangeForm((prev) => ({
      ...prev,
      labor: updater(prev.labor),
    }));
  };

  const handleSave = async (downloadPdf: boolean) => {
    if (isSaving) return;
    if (!formState.customerName.trim()) {
      setValidationError('Customer Full Name is required before saving.');
      return;
    }

    const cleanedGroups: QuotationCategoryGroup[] = formState.groups
      .map((group) => {
        const validItems = group.items
          .filter((item) => item.name.trim() !== '')
          .map((item) => {
            const qty =
              item.quantity !== null && Number.isFinite(item.quantity)
                ? Math.max(0, item.quantity)
                : null;
            const unitPrice =
              item.unitPrice !== null &&
              Number.isFinite(item.unitPrice) &&
              item.unitPrice > 0
                ? item.unitPrice
                : null;
            const effective = getEffectiveLineAmount({
              quantity: qty,
              unitPrice,
              amount: item.amount,
            });
            const normalizedEffective =
              effective !== null && effective > 0 ? effective : null;
            return {
              ...item,
              name: item.name.trim(),
              specs: item.specs.trim(),
              unit: item.unit.trim() || 'pcs',
              quantity: qty,
              unitPrice,
              amount: normalizedEffective,
              lineTotal: normalizedEffective ?? undefined,
            };
          });
        return {
          ...group,
          categoryName: group.categoryName.trim() || 'General',
          items: validItems,
        };
      })
      .filter((group) => group.items.length > 0);

    if (cleanedGroups.length === 0) {
      setValidationError(
        'Please add at least one product category with a material item.'
      );
      return;
    }

    const now = new Date().toISOString();
    const quoteToSave: Quotation = {
      id: formState.id || createUid('qt'),
      quoteNumber: formState.quoteNumber.trim() || 'QT-DRAFT',
      documentTitle: formState.documentTitle.trim(),
      issueDate: formState.issueDate || getTodayIsoDate(),
      customerId: formState.customerId,
      customerName: formState.customerName.trim(),
      customerEmail: formState.customerEmail.trim(),
      customerPhone: formState.customerPhone.trim(),
      customerCompany: formState.customerCompany.trim(),
      deliveryAddress: formState.deliveryAddress.trim(),
      groups: cleanedGroups,
      items: cleanedGroups.flatMap((g) => g.items),
      labor: (() => {
        const laborUnitPrice =
          formState.labor.unitPrice !== null &&
          Number.isFinite(formState.labor.unitPrice) &&
          formState.labor.unitPrice > 0
            ? formState.labor.unitPrice
            : null;
        const laborEffective = getEffectiveLineAmount({
          ...formState.labor,
          unitPrice: laborUnitPrice,
        });
        return {
          ...formState.labor,
          detail: formState.labor.detail.trim() || 'Installation & Labor',
          unit: formState.labor.unit.trim() || 'lot',
          unitPrice: laborUnitPrice,
          amount:
            laborEffective !== null && laborEffective > 0 ? laborEffective : null,
        };
      })(),
      deliveryFee: Number.isFinite(formState.deliveryFee)
        ? Math.max(0, formState.deliveryFee)
        : 0,
      discount: Number.isFinite(formState.discount)
        ? Math.max(0, formState.discount)
        : 0,
      taxRate: Number.isFinite(formState.taxRate)
        ? Math.max(0, formState.taxRate)
        : 0,
      notes: formState.notes,
      status: formState.status,
      subtotal: totals.subtotal,
      taxAmount: totals.taxAmount,
      grandTotal: totals.grandTotal,
      createdAt: formState.createdAt || now,
      updatedAt: now,
    };

    const shouldAssign = Boolean(formState.customerId || formState.assignToCustomer);
    setIsSaving(true);
    try {
      const saved = await onSaveQuotation(quoteToSave, downloadPdf, shouldAssign);
      if (saved) {
        setValidationError('');
        setFeedbackMessage(
          shouldAssign
            ? downloadPdf
              ? `Quotation ${quoteToSave.quoteNumber} assigned to customer and A4 PDF downloaded.`
              : `Quotation ${quoteToSave.quoteNumber} saved and assigned to Customers tab.`
            : downloadPdf
              ? `Quotation ${quoteToSave.quoteNumber} saved to Quotation History and A4 PDF downloaded.`
              : `Quotation ${quoteToSave.quoteNumber} saved to Quotation History.`
        );
      } else {
        setValidationError('Failed to save quotation to the database.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Sub-Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">
            {isEditing
              ? `Editing Quotation ${formState.quoteNumber}`
              : 'New Material Quotation'}
          </h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Set the document title, customer details, and grouped product categories to save or export an A4 PDF.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isEditing && (
            <button
              type="button"
              onClick={() => {
                setValidationError('');
                setFeedbackMessage('');
                onResetForm();
              }}
              className="h-9 px-3.5 text-xs sm:text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>New Blank Quote</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setShowPreview((prev) => !prev)}
            className={`h-9 px-3.5 text-xs sm:text-sm font-medium border rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer ${
              showPreview
                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                : 'bg-white text-[#0F172A] border-slate-200 hover:bg-[#F8FAFC]'
            }`}
          >
            {showPreview ? (
              <>
                <EyeOff className="w-3.5 h-3.5" />
                <span>Hide A4 Preview</span>
              </>
            ) : (
              <>
                <Eye className="w-3.5 h-3.5" />
                <span>Live A4 Preview</span>
              </>
            )}
          </button>
        </div>
      </div>

      {validationError && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 text-red-700 text-sm px-4 py-3 rounded-md flex items-center justify-between gap-3"
        >
          <span>{validationError}</span>
          <button
            type="button"
            onClick={() => setValidationError('')}
            aria-label="Dismiss error"
            className="text-red-500 hover:text-red-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {feedbackMessage && (
        <div
          role="status"
          className="bg-[#F8FAFC] border border-slate-200 text-[#0F172A] text-sm px-4 py-3 rounded-md flex items-center justify-between gap-3"
        >
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{feedbackMessage}</span>
          </div>
          <button
            type="button"
            onClick={() => setFeedbackMessage('')}
            aria-label="Dismiss message"
            className="text-slate-400 hover:text-slate-600 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {pinnedSectionIds.length > 0 && (
        <div className="sticky top-[68px] z-20 bg-white/95 backdrop-blur-sm border border-slate-200 rounded-lg px-3 py-2 flex flex-wrap items-center gap-2">
          {pinnedSectionIds.map((sectionId) => {
            let label = '';
            if (sectionId === 'metadata') {
              label = 'Customer Details';
            } else if (sectionId === 'notes') {
              label = 'Notes';
            } else if (sectionId.startsWith('cat-')) {
              const gId = sectionId.slice(4);
              const idx = formState.groups.findIndex((g) => g.id === gId);
              if (idx === -1) return null;
              const name = formState.groups[idx].categoryName.trim() || 'Category';
              label = `${idx + 1}. ${name}`;
            }
            if (!label) return null;

            return (
              <div
                key={sectionId}
                className="inline-flex items-center bg-[#F8FAFC] border border-slate-200 rounded-md overflow-hidden"
              >
                <button
                  type="button"
                  onClick={() => scrollToSection(sectionId)}
                  className="h-7 px-2.5 text-xs font-medium text-[#0F172A] hover:bg-slate-100 transition-colors cursor-pointer"
                >
                  {label}
                </button>
                <button
                  type="button"
                  onClick={() => toggleSectionPin(sectionId)}
                  aria-label={`Unpin ${label}`}
                  aria-pressed={true}
                  title="Unpin"
                  className="h-7 w-7 inline-flex items-center justify-center bg-[#0F172A] text-white border-l border-[#0F172A] hover:bg-slate-800 transition-colors cursor-pointer"
                >
                  <Pin className="w-3 h-3 fill-current" />
                </button>
              </div>
            );
          })}
        </div>
      )}

      <div
        className={
          showPreview
            ? 'grid grid-cols-1 xl:grid-cols-12 gap-6 items-start'
            : 'space-y-6'
        }
      >
        {/* Main Builder Column */}
        <div className={showPreview ? 'xl:col-span-7 space-y-6' : 'space-y-6'}>
          {/* Quote Metadata & Customer Details Card */}
          <section
            ref={registerSectionRef('metadata')}
            className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-5 sm:p-6 space-y-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Quote Metadata &amp; Customer Details
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure the document banner title, reference number, issue date, and client details.
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggleSectionPin('metadata')}
                aria-label={
                  pinnedSectionIds.includes('metadata')
                    ? 'Unpin Quote Metadata & Customer Details'
                    : 'Pin Quote Metadata & Customer Details'
                }
                aria-pressed={pinnedSectionIds.includes('metadata')}
                title={pinnedSectionIds.includes('metadata') ? 'Unpin' : 'Pin'}
                className={`h-8 w-8 shrink-0 inline-flex items-center justify-center border rounded transition-colors cursor-pointer ${
                  pinnedSectionIds.includes('metadata')
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-slate-400 border-slate-200 hover:text-[#0F172A] hover:border-slate-300'
                }`}
              >
                <Pin
                  className={`w-3.5 h-3.5 ${
                    pinnedSectionIds.includes('metadata') ? 'fill-current' : 'rotate-45'
                  }`}
                />
              </button>
            </div>

            <div className="space-y-4">
              <div>
                <label
                  htmlFor="document-title"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Document Title
                </label>
                <input
                  id="document-title"
                  type="text"
                  value={formState.documentTitle}
                  onChange={(e) => updateField('documentTitle', e.target.value)}
                  placeholder="12 KW Quotation Hybrid Package Price"
                  className="w-full h-10 px-3 text-sm font-medium bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="quote-number"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Quote Number
                  </label>
                  <input
                    id="quote-number"
                    type="text"
                    value={formState.quoteNumber}
                    onChange={(e) => updateField('quoteNumber', e.target.value)}
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="issue-date"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Issue Date
                  </label>
                  <input
                    id="issue-date"
                    type="date"
                    value={formState.issueDate}
                    onChange={(e) => updateField('issueDate', e.target.value)}
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
              </div>
            </div>

            <div className="border-t border-slate-200 pt-5 space-y-4">
              <CustomerCombobox
                customers={customers}
                selectedCustomerId={formState.customerId}
                quoteCounts={customerQuoteCounts}
                onSelectCustomer={handleSelectSavedCustomer}
                onClearSelection={handleClearCustomerSelection}
              />

              {formState.customerId ? (
                <div className="bg-blue-50/70 border border-blue-200 rounded-md px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-start sm:items-center gap-2 text-xs text-slate-700">
                    <UserCheck className="w-4 h-4 text-[#2563EB] shrink-0 mt-0.5 sm:mt-0" />
                    <span>
                      Assigned to customer{' '}
                      <span className="font-semibold text-[#0F172A]">
                        {customers.find((c) => c.id === formState.customerId)?.name ||
                          formState.customerName}
                      </span>{' '}
                      (stored under the Customers tab).
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setValidationError('');
                      setFeedbackMessage('');
                      onChangeForm((prev) => ({
                        ...prev,
                        customerId: undefined,
                        assignToCustomer: false,
                      }));
                    }}
                    className="text-xs font-medium text-slate-600 hover:text-[#0F172A] hover:underline self-start sm:self-auto whitespace-nowrap cursor-pointer"
                  >
                    Unassign from Customer
                  </button>
                </div>
              ) : (
                <label className="bg-white border border-slate-200 rounded-md px-3.5 py-2.5 flex items-start gap-2.5 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={Boolean(formState.assignToCustomer)}
                    onChange={(e) =>
                      updateField('assignToCustomer', e.target.checked)
                    }
                    className="mt-0.5 w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <span className="text-xs text-slate-600 leading-relaxed">
                    <span className="font-medium text-[#0F172A]">
                      Assign to Customer on save
                    </span>{' '}
                    — saves this customer profile and moves the quotation to the Customers tab (leave unchecked to keep in Quotation History).
                  </span>
                </label>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="customer-name"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Full Name <span className="text-red-600">*</span>
                  </label>
                  <input
                    id="customer-name"
                    type="text"
                    required
                    value={formState.customerName}
                    onChange={(e) => updateField('customerName', e.target.value)}
                    placeholder="e.g. Marco Villareal"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="customer-company"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Company Name <span className="text-slate-400 font-normal">(optional)</span>
                  </label>
                  <input
                    id="customer-company"
                    type="text"
                    value={formState.customerCompany}
                    onChange={(e) => updateField('customerCompany', e.target.value)}
                    placeholder="e.g. Westgate Builders Inc."
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="customer-email"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Email Address
                  </label>
                  <input
                    id="customer-email"
                    type="email"
                    value={formState.customerEmail}
                    onChange={(e) => updateField('customerEmail', e.target.value)}
                    placeholder="customer@company.ph"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="customer-phone"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Phone Number
                  </label>
                  <input
                    id="customer-phone"
                    type="tel"
                    value={formState.customerPhone}
                    onChange={(e) => updateField('customerPhone', e.target.value)}
                    placeholder="+63 917 000 0000"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label
                    htmlFor="delivery-address"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Delivery / Project Address
                  </label>
                  <input
                    id="delivery-address"
                    type="text"
                    value={formState.deliveryAddress}
                    onChange={(e) => updateField('deliveryAddress', e.target.value)}
                    placeholder="Street, Barangay, City / Province"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
              </div>
            </div>
          </section>

          {/* Grouped Product Categories & Sub-Items Table */}
          <section className="bg-white border border-slate-200 rounded-lg">
            <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#0F172A]">
                  Itemized Products &amp; Materials
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Organize line items under numbered product categories. Leave Unit Price blank for bundled items.
                </p>
              </div>
              <span className="text-xs text-slate-500 tabular-nums shrink-0">
                {formState.groups.length}{' '}
                {formState.groups.length === 1 ? 'category' : 'categories'} ·{' '}
                {totalLineCount} {totalLineCount === 1 ? 'row' : 'rows'}
              </span>
            </div>

            <div className="divide-y divide-slate-200">
              {formState.groups.map((group, groupIndex) => {
                const catPinId = `cat-${group.id}`;
                const isCatPinned = pinnedSectionIds.includes(catPinId);
                return (
                <div
                  key={group.id}
                  ref={registerSectionRef(catPinId)}
                  className="p-4 sm:p-5 space-y-3"
                >
                  {/* Category Header Bar */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-[#DBEAFE]/50 border border-slate-200 rounded-md px-3.5 py-2.5">
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      <span className="w-7 h-7 bg-[#0F172A] text-white text-xs font-semibold rounded flex items-center justify-center tabular-nums shrink-0">
                        {groupIndex + 1}
                      </span>
                      <div className="flex-1 min-w-0">
                        <label
                          htmlFor={`cat-name-${group.id}`}
                          className="sr-only"
                        >
                          Product Category {groupIndex + 1}
                        </label>
                        <input
                          id={`cat-name-${group.id}`}
                          type="text"
                          value={group.categoryName}
                          onChange={(e) =>
                            handleUpdateCategoryName(group.id, e.target.value)
                          }
                          placeholder="Category name (e.g. Solar Panel, Inverter & controller, BREAKER)"
                          className="w-full h-8 px-2.5 text-sm font-semibold bg-white border border-slate-200 rounded text-[#0F172A] placeholder:text-slate-400 placeholder:font-normal focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                        />
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleAddSubItem(group.id)}
                        className="h-8 px-2.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add Sub-Item Row</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => toggleSectionPin(catPinId)}
                        aria-label={
                          isCatPinned
                            ? `Unpin category ${groupIndex + 1}`
                            : `Pin category ${groupIndex + 1}`
                        }
                        aria-pressed={isCatPinned}
                        title={isCatPinned ? 'Unpin' : 'Pin'}
                        className={`h-8 w-8 inline-flex items-center justify-center border rounded transition-colors cursor-pointer ${
                          isCatPinned
                            ? 'bg-[#0F172A] text-white border-[#0F172A]'
                            : 'bg-white text-slate-400 border-slate-200 hover:text-[#0F172A] hover:border-slate-300'
                        }`}
                      >
                        <Pin className={`w-3.5 h-3.5 ${isCatPinned ? 'fill-current' : 'rotate-45'}`} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveCategory(group.id)}
                        title="Remove category"
                        aria-label={`Remove category ${groupIndex + 1}`}
                        className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Sub-Items Table inside Category */}
                  <div className="overflow-x-auto border border-slate-200 rounded-md">
                    <table className="w-full border-collapse min-w-[740px]">
                      <thead>
                        <tr className="bg-[#F8FAFC] border-b border-slate-200 text-[11px] font-semibold text-slate-600">
                          <th className="py-2 pl-3 pr-2 text-left w-[30%]">
                            Product Detail
                          </th>
                          <th className="py-2 px-2 text-left w-[20%]">
                            Specs / Notes
                          </th>
                          <th className="py-2 px-2 text-right w-[9%]">QTY</th>
                          <th className="py-2 px-2 text-left w-[10%]">Unit</th>
                          <th className="py-2 px-2 text-right w-[13%]">
                            Unit Price (PHP)
                          </th>
                          <th className="py-2 px-2 text-right w-[14%]">
                            AMOUNT (PHP)
                          </th>
                          <th
                            className="py-2 pl-1 pr-2 text-right w-[4%]"
                            aria-label="Remove sub-item"
                          />
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-200">
                        {group.items.map((row) => {
                          const normalizedName = row.name.trim().toLowerCase();
                          const isCustomMaterial =
                            normalizedName.length > 0 &&
                            !row.catalogId &&
                            !catalogNameSet.has(normalizedName);
                          const hasUnitPrice =
                            row.unitPrice !== null &&
                            row.unitPrice !== undefined &&
                            Number.isFinite(row.unitPrice) &&
                            row.unitPrice > 0;
                          const effectiveAmount = getEffectiveLineAmount(row);

                          return (
                            <tr key={row.id} className="align-top bg-white">
                              <td className="py-2.5 pl-3 pr-2">
                                <MaterialCombobox
                                  value={row.name}
                                  catalog={catalog}
                                  pinnedMaterialIds={pinnedMaterialIds}
                                  onTogglePinMaterial={onTogglePinMaterial}
                                  onChangeName={(newName) => {
                                    const matched = catalogNameSet.get(
                                      newName.trim().toLowerCase()
                                    );
                                    updateSubItem(group.id, row.id, (prev) => ({
                                      ...prev,
                                      name: newName,
                                      catalogId: matched ? matched.id : undefined,
                                      saveToCatalog: matched
                                        ? false
                                        : prev.saveToCatalog,
                                    }));
                                  }}
                                  onSelectCatalogItem={(selected) => {
                                    updateSubItem(group.id, row.id, (prev) => {
                                      const qty = prev.quantity ?? 1;
                                      const hasPrice = selected.unitPrice > 0;
                                      const computed = hasPrice
                                        ? roundTwo(qty * selected.unitPrice)
                                        : null;
                                      const validComputed =
                                        computed !== null && computed > 0
                                          ? computed
                                          : null;
                                      return {
                                        ...prev,
                                        catalogId: selected.id,
                                        name: selected.name,
                                        specs: selected.specs,
                                        unit: selected.unit,
                                        quantity: qty,
                                        unitPrice: hasPrice ? selected.unitPrice : null,
                                        amount: validComputed,
                                        lineTotal: validComputed ?? undefined,
                                        saveToCatalog: false,
                                      };
                                    });
                                  }}
                                />
                                {isCustomMaterial && (
                                  <label className="mt-1.5 inline-flex items-center gap-1.5 text-[11px] text-slate-600 cursor-pointer select-none">
                                    <input
                                      type="checkbox"
                                      checked={row.saveToCatalog}
                                      onChange={(e) =>
                                        updateSubItem(group.id, row.id, (prev) => ({
                                          ...prev,
                                          saveToCatalog: e.target.checked,
                                        }))
                                      }
                                      className="w-3.5 h-3.5 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                                    />
                                    <span>Save to Catalog</span>
                                  </label>
                                )}
                              </td>
                              <td className="py-2.5 px-2">
                                <input
                                  type="text"
                                  value={row.specs}
                                  onChange={(e) =>
                                    updateSubItem(group.id, row.id, (prev) => ({
                                      ...prev,
                                      specs: e.target.value,
                                    }))
                                  }
                                  placeholder="Optional specs..."
                                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                                />
                              </td>
                              <td className="py-2.5 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="any"
                                  value={row.quantity ?? ''}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const parsed =
                                      raw === '' ? null : parseFloat(raw);
                                    updateSubItem(group.id, row.id, (prev) => {
                                      const nextQty =
                                        parsed === null || Number.isNaN(parsed)
                                          ? null
                                          : Math.max(0, parsed);
                                      const nextAmt =
                                        prev.unitPrice !== null &&
                                        prev.unitPrice !== undefined &&
                                        prev.unitPrice > 0
                                          ? (() => {
                                              const calc = roundTwo(
                                                (nextQty ?? 0) * prev.unitPrice
                                              );
                                              return calc > 0 ? calc : null;
                                            })()
                                          : prev.amount && prev.amount > 0
                                            ? prev.amount
                                            : null;
                                      return {
                                        ...prev,
                                        quantity: nextQty,
                                        amount: nextAmt,
                                        lineTotal: nextAmt ?? undefined,
                                      };
                                    });
                                  }}
                                  placeholder="—"
                                  className="w-full h-9 px-2 text-sm text-right bg-white border border-slate-200 rounded text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                                />
                              </td>
                              <td className="py-2.5 px-2">
                                <input
                                  type="text"
                                  list="common-material-units"
                                  value={row.unit}
                                  onChange={(e) =>
                                    updateSubItem(group.id, row.id, (prev) => ({
                                      ...prev,
                                      unit: e.target.value,
                                    }))
                                  }
                                  placeholder="pcs"
                                  className="w-full h-9 px-2 text-sm bg-white border border-slate-200 rounded text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                                />
                              </td>
                              <td className="py-2.5 px-2">
                                <input
                                  type="number"
                                  min="0"
                                  step="0.01"
                                  value={row.unitPrice ?? ''}
                                  onChange={(e) => {
                                    const raw = e.target.value;
                                    const parsed =
                                      raw === '' ? null : parseFloat(raw);
                                    updateSubItem(group.id, row.id, (prev) => {
                                      const nextPrice =
                                        parsed === null || Number.isNaN(parsed)
                                          ? null
                                          : Math.max(0, parsed);
                                      const hadPositivePrice =
                                        prev.unitPrice !== null &&
                                        prev.unitPrice !== undefined &&
                                        prev.unitPrice > 0;
                                      let nextAmt: number | null = null;
                                      if (nextPrice !== null && nextPrice > 0) {
                                        const calc = roundTwo(
                                          (prev.quantity ?? 0) * nextPrice
                                        );
                                        nextAmt = calc > 0 ? calc : null;
                                      } else if (
                                        !hadPositivePrice &&
                                        prev.amount !== null &&
                                        prev.amount !== undefined &&
                                        prev.amount > 0
                                      ) {
                                        nextAmt = prev.amount;
                                      }
                                      return {
                                        ...prev,
                                        unitPrice: nextPrice,
                                        amount: nextAmt,
                                        lineTotal: nextAmt ?? undefined,
                                      };
                                    });
                                  }}
                                  onBlur={() => {
                                    if (row.unitPrice !== null && row.unitPrice <= 0) {
                                      updateSubItem(group.id, row.id, (prev) => ({
                                        ...prev,
                                        unitPrice: null,
                                      }));
                                    }
                                  }}
                                  placeholder="Bundled"
                                  className="w-full h-9 px-2.5 text-sm text-right bg-white border border-slate-200 rounded text-[#0F172A] placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                                />
                              </td>
                              <td className="py-2.5 px-2">
                                {hasUnitPrice ? (
                                  <div className="h-9 px-2.5 flex items-center justify-end text-sm font-medium text-[#0F172A] bg-[#F8FAFC] border border-slate-200 rounded tabular-nums whitespace-nowrap">
                                    {effectiveAmount !== null && effectiveAmount > 0
                                      ? formatCurrency(effectiveAmount)
                                      : ''}
                                  </div>
                                ) : (
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.01"
                                    value={row.amount ?? ''}
                                    onChange={(e) => {
                                      const raw = e.target.value;
                                      const parsed =
                                        raw === '' ? null : parseFloat(raw);
                                      const nextAmt =
                                        parsed === null || Number.isNaN(parsed)
                                          ? null
                                          : roundTwo(Math.max(0, parsed));
                                      updateSubItem(group.id, row.id, (prev) => ({
                                        ...prev,
                                        amount: nextAmt,
                                        lineTotal:
                                          nextAmt !== null && nextAmt > 0
                                            ? nextAmt
                                            : undefined,
                                      }));
                                    }}
                                    onBlur={() => {
                                      if (row.amount !== null && row.amount <= 0) {
                                        updateSubItem(group.id, row.id, (prev) => ({
                                          ...prev,
                                          amount: null,
                                          lineTotal: undefined,
                                        }));
                                      }
                                    }}
                                    placeholder="Blank / Manual"
                                    className="w-full h-9 px-2.5 text-sm text-right bg-white border border-slate-200 rounded text-[#0F172A] placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                                  />
                                )}
                              </td>
                              <td className="py-2.5 pl-1 pr-2 text-right">
                                <button
                                  type="button"
                                  onClick={() =>
                                    handleRemoveSubItem(group.id, row.id)
                                  }
                                  title="Remove sub-item"
                                  aria-label="Remove sub-item row"
                                  className="h-9 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                                >
                                  <X className="w-4 h-4" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
                );
              })}
            </div>

            <datalist id="common-material-units">
              {COMMON_UNITS.map((u) => (
                <option key={u} value={u} />
              ))}
            </datalist>

            {/* Optional Labor Row Section */}
            <div className="px-5 py-4 border-t border-slate-200 bg-[#F8FAFC]/60 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <button
                  type="button"
                  onClick={handleAddCategory}
                  className="h-9 px-3.5 text-xs sm:text-sm font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
                >
                  <FolderPlus className="w-4 h-4" />
                  <span>Add Product Category</span>
                </button>

                <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-medium text-[#0F172A] cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={formState.labor.enabled}
                    onChange={(e) =>
                      updateLabor((prev) => ({
                        ...prev,
                        enabled: e.target.checked,
                      }))
                    }
                    className="w-4 h-4 rounded border-slate-300 text-[#2563EB] focus:ring-[#2563EB]"
                  />
                  <span>Include Labor Row</span>
                </label>
              </div>

              {formState.labor.enabled && (
                <div className="bg-white border border-slate-200 rounded-md p-3.5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-5">
                    <label
                      htmlFor="labor-detail"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Labor Detail
                    </label>
                    <input
                      id="labor-detail"
                      type="text"
                      value={formState.labor.detail}
                      onChange={(e) =>
                        updateLabor((prev) => ({ ...prev, detail: e.target.value }))
                      }
                      placeholder="Installation & Commissioning Labor"
                      className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="labor-qty"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      QTY
                    </label>
                    <input
                      id="labor-qty"
                      type="number"
                      min="0"
                      step="any"
                      value={formState.labor.quantity ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const parsed = raw === '' ? null : parseFloat(raw);
                        updateLabor((prev) => {
                          const nextQty =
                            parsed === null || Number.isNaN(parsed)
                              ? null
                              : Math.max(0, parsed);
                          const nextAmt =
                            prev.unitPrice !== null && prev.unitPrice !== undefined
                              ? roundTwo((nextQty ?? 0) * prev.unitPrice)
                              : prev.amount;
                          return {
                            ...prev,
                            quantity: nextQty,
                            amount: nextAmt,
                          };
                        });
                      }}
                      className="w-full h-9 px-2.5 text-sm text-right bg-white border border-slate-200 rounded text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label
                      htmlFor="labor-unit"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Unit
                    </label>
                    <input
                      id="labor-unit"
                      type="text"
                      value={formState.labor.unit}
                      onChange={(e) =>
                        updateLabor((prev) => ({ ...prev, unit: e.target.value }))
                      }
                      placeholder="lot"
                      className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label
                      htmlFor="labor-amount"
                      className="block text-[11px] font-medium text-slate-600 mb-1"
                    >
                      Labor Amount (PHP)
                    </label>
                    <input
                      id="labor-amount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={formState.labor.amount ?? ''}
                      onChange={(e) => {
                        const raw = e.target.value;
                        const parsed = raw === '' ? null : parseFloat(raw);
                        updateLabor((prev) => ({
                          ...prev,
                          unitPrice: null,
                          amount:
                            parsed === null || Number.isNaN(parsed)
                              ? null
                              : roundTwo(Math.max(0, parsed)),
                        }));
                      }}
                      onBlur={() => {
                        if (
                          formState.labor.amount !== null &&
                          formState.labor.amount <= 0
                        ) {
                          updateLabor((prev) => ({ ...prev, amount: null }));
                        }
                      }}
                      placeholder="Blank / Optional"
                      className="w-full h-9 px-2.5 text-sm text-right bg-white border border-slate-200 rounded text-[#0F172A] placeholder:text-slate-400 tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                </div>
              )}
            </div>
          </section>

          {/* Summary & Notes / Warranty Remarks Section */}
          <section className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            <div
              ref={registerSectionRef('notes')}
              className={`${
                isSummaryPinned ? 'lg:col-span-12' : 'lg:col-span-7'
              } bg-[#F8FAFC] border border-slate-200 rounded-lg p-5`}
            >
              <div className="flex items-start justify-between gap-3 mb-1">
                <label
                  htmlFor="quote-notes"
                  className="block text-sm font-semibold text-[#0F172A]"
                >
                  Notes / Warranty Remarks
                </label>
                <button
                  type="button"
                  onClick={() => toggleSectionPin('notes')}
                  aria-label={
                    pinnedSectionIds.includes('notes')
                      ? 'Unpin Notes / Warranty Remarks'
                      : 'Pin Notes / Warranty Remarks'
                  }
                  aria-pressed={pinnedSectionIds.includes('notes')}
                  title={pinnedSectionIds.includes('notes') ? 'Unpin' : 'Pin'}
                  className={`h-7 w-7 shrink-0 inline-flex items-center justify-center border rounded transition-colors cursor-pointer ${
                    pinnedSectionIds.includes('notes')
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white text-slate-400 border-slate-200 hover:text-[#0F172A] hover:border-slate-300'
                  }`}
                >
                  <Pin
                    className={`w-3.5 h-3.5 ${
                      pinnedSectionIds.includes('notes') ? 'fill-current' : 'rotate-45'
                    }`}
                  />
                </button>
              </div>
              <p className="text-xs text-slate-500 mb-3">
                Printed below the quotation table in the exported A4 PDF (optional).
              </p>
              <textarea
                id="quote-notes"
                rows={6}
                value={formState.notes}
                onChange={(e) => updateField('notes', e.target.value)}
                placeholder="e.g. Warranty coverage, installation timeline, payment milestones, or project notes..."
                className="w-full p-3 text-xs sm:text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 leading-relaxed focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>

            <div
              className={
                isSummaryPinned
                  ? 'fixed bottom-4 right-4 sm:right-6 z-30 w-[calc(100vw-2rem)] sm:w-[400px] max-h-[82vh] overflow-y-auto bg-[#F8FAFC] border-2 border-[#0F172A] rounded-lg p-5 space-y-4'
                  : 'lg:col-span-5 bg-[#F8FAFC] border border-slate-200 rounded-lg p-5 space-y-4'
              }
            >
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#0F172A]">Quotation Summary</h2>
                <button
                  type="button"
                  onClick={() => setIsSummaryPinned((prev) => !prev)}
                  aria-label={isSummaryPinned ? 'Unpin Quotation Summary' : 'Pin Quotation Summary'}
                  aria-pressed={isSummaryPinned}
                  title={isSummaryPinned ? 'Unpin' : 'Pin'}
                  className={`h-7 w-7 shrink-0 inline-flex items-center justify-center border rounded transition-colors cursor-pointer ${
                    isSummaryPinned
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-white text-slate-400 border-slate-200 hover:text-[#0F172A] hover:border-slate-300'
                  }`}
                >
                  <Pin
                    className={`w-3.5 h-3.5 ${
                      isSummaryPinned ? 'fill-current' : 'rotate-45'
                    }`}
                  />
                </button>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex items-center justify-between gap-4">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor="quote-subtotal" className="text-slate-600 whitespace-nowrap">
                      Subtotal
                    </label>
                    {isSubtotalOverridden && (
                      <button
                        type="button"
                        onClick={() => {
                          setIsEditingSubtotal(false);
                          setSubtotalDraft('');
                          updateField('subtotalOverride', null);
                        }}
                        title="Restore calculated subtotal"
                        aria-label="Restore calculated subtotal"
                        className="p-1 text-slate-400 hover:text-[#0F172A] rounded transition-colors cursor-pointer"
                      >
                        <RotateCcw className="w-3 h-3" />
                      </button>
                    )}
                  </div>
                  <div className="relative w-36">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      ₱
                    </span>
                    <input
                      id="quote-subtotal"
                      type="number"
                      min="0"
                      step="0.01"
                      value={
                        isEditingSubtotal
                          ? subtotalDraft
                          : String(formState.subtotalOverride ?? totals.subtotal)
                      }
                      onFocus={() => {
                        setIsEditingSubtotal(true);
                        setSubtotalDraft(
                          String(formState.subtotalOverride ?? totals.subtotal)
                        );
                      }}
                      onChange={(e) => {
                        const raw = e.target.value;
                        setSubtotalDraft(raw);
                        if (raw.trim() === '') {
                          updateField('subtotalOverride', null);
                          return;
                        }
                        const val = parseFloat(raw);
                        if (!Number.isNaN(val)) {
                          updateField('subtotalOverride', roundTwo(Math.max(0, val)));
                        }
                      }}
                      onBlur={() => {
                        setIsEditingSubtotal(false);
                        if (subtotalDraft.trim() === '') {
                          updateField('subtotalOverride', null);
                        }
                      }}
                      className="w-full h-9 pl-6 pr-2.5 text-sm font-medium text-right bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#0F172A] focus:ring-2 focus:ring-slate-900/10"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="delivery-fee" className="text-slate-600 whitespace-nowrap">
                    Delivery / Freight Fee
                  </label>
                  <div className="relative w-36">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      ₱
                    </span>
                    <input
                      id="delivery-fee"
                      type="number"
                      min="0"
                      step="0.01"
                      value={formState.deliveryFee}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        updateField('deliveryFee', Number.isNaN(val) ? 0 : Math.max(0, val));
                      }}
                      className="w-full h-9 pl-6 pr-2.5 text-sm text-right bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="quote-discount" className="text-slate-600 whitespace-nowrap">
                    Discount
                  </label>
                  <div className="relative w-36">
                    <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                      ₱
                    </span>
                    <input
                      id="quote-discount"
                      type="number"
                      min="0"
                      step="0.01"
                      value={formState.discount}
                      onChange={(e) => {
                        const val = parseFloat(e.target.value);
                        updateField('discount', Number.isNaN(val) ? 0 : Math.max(0, val));
                      }}
                      className="w-full h-9 pl-6 pr-2.5 text-sm text-right bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                </div>

                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <label htmlFor="tax-rate" className="text-slate-600 whitespace-nowrap">
                      Tax / VAT (%)
                    </label>
                    <button
                      type="button"
                      onClick={() => updateField('taxRate', formState.taxRate === 12 ? 0 : 12)}
                      className="text-[11px] font-medium text-[#2563EB] hover:underline cursor-pointer whitespace-nowrap"
                    >
                      {formState.taxRate === 12 ? 'Set 0%' : 'Apply 12%'}
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <div className="relative w-20">
                      <input
                        id="tax-rate"
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        value={formState.taxRate}
                        onChange={(e) => {
                          const val = parseFloat(e.target.value);
                          updateField(
                            'taxRate',
                            Number.isNaN(val) ? 0 : Math.min(100, Math.max(0, val))
                          );
                        }}
                        className="w-full h-9 pl-2 pr-6 text-sm text-right bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                      <span className="absolute right-2 top-1/2 -translate-y-1/2 text-xs text-slate-400">
                        %
                      </span>
                    </div>
                  </div>
                </div>

                {formState.taxRate > 0 && (
                  <div className="flex items-center justify-between text-xs text-slate-500">
                    <span>Computed VAT ({formState.taxRate}%)</span>
                    <span className="tabular-nums">{formatCurrency(totals.taxAmount)}</span>
                  </div>
                )}

                <div className="border-t border-slate-200 pt-3 flex items-center justify-between">
                  <span className="text-sm font-semibold text-[#0F172A]">Grand Total</span>
                  <span className="text-xl font-bold text-[#0F172A] tabular-nums">
                    {formatCurrency(totals.grandTotal)}
                  </span>
                </div>
              </div>
            </div>
          </section>

          {/* Action Bar */}
          <div className="bg-white border border-slate-200 rounded-lg px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="text-xs text-slate-500">
              Saves customer profile, document title, and locked category/sub-item pricing snapshot.
            </div>
            <div className="flex flex-wrap items-center gap-3 shrink-0">
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave(false)}
                className="h-10 px-4 text-sm font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-[#F8FAFC] disabled:opacity-60 rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Save className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Save Draft'}</span>
              </button>
              <button
                type="button"
                disabled={isSaving}
                onClick={() => void handleSave(true)}
                className="h-10 px-5 text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors inline-flex items-center gap-2 whitespace-nowrap cursor-pointer"
              >
                <Download className="w-4 h-4" />
                <span>{isSaving ? 'Saving...' : 'Save & Download PDF'}</span>
              </button>
            </div>
          </div>
        </div>

        {/* Optional Live A4 Preview Pane */}
        {showPreview && (
          <aside className="xl:col-span-5 xl:sticky xl:top-20 space-y-2">
            <div className="flex items-center justify-between text-xs text-slate-500 px-1">
              <span className="font-medium text-slate-700">Live A4 Document Preview</span>
              <span>Portrait · 210 × 297 mm</span>
            </div>
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-4 max-h-[calc(100vh-140px)] overflow-y-auto">
              <A4Preview
                quotation={previewQuotation}
                companyProfile={companyProfile}
              />
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};
