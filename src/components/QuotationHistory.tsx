import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  FileText,
  ImageDown,
  Pencil,
  Plus,
  Search,
  Trash2,
  UserCheck,
  UserPlus,
  X,
} from 'lucide-react';
import {
  CustomerProfile,
  Quotation,
  QuotationStatus,
} from '../types/quotation';
import {
  countQuotationItems,
  formatCurrency,
  formatDisplayDate,
} from '../utils/format';

export interface AssignCustomerTarget {
  existingCustomerId?: string;
  newCustomer?: {
    name: string;
    email: string;
    phone: string;
    company: string;
    deliveryAddress: string;
  };
}

interface QuotationHistoryProps {
  quotations: Quotation[];
  customers: CustomerProfile[];
  onOpenQuotation: (quote: Quotation) => void;
  onDuplicateQuotation: (quote: Quotation) => void;
  onDownloadPdf: (quote: Quotation) => void;
  onDownloadImage: (quote: Quotation) => Promise<void> | void;
  onUpdateStatus: (quoteId: string, status: QuotationStatus) => void;
  onAssignToCustomer: (
    quote: Quotation,
    target: AssignCustomerTarget
  ) => Promise<boolean>;
  onDeleteQuotation: (quoteId: string) => void;
  onCreateNew: () => void;
}

const STATUS_OPTIONS: Array<'All' | QuotationStatus> = [
  'All',
  'Draft',
  'Sent',
  'Ongoing',
  'Approved',
];

function getStatusSelectClasses(status: QuotationStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Ongoing':
      return 'bg-amber-50 text-amber-700 border-amber-200';
    case 'Sent':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    default:
      return 'bg-[#F8FAFC] text-slate-700 border-slate-200';
  }
}

export const QuotationHistory: React.FC<QuotationHistoryProps> = ({
  quotations,
  customers,
  onOpenQuotation,
  onDuplicateQuotation,
  onDownloadPdf,
  onDownloadImage,
  onUpdateStatus,
  onAssignToCustomer,
  onDeleteQuotation,
  onCreateNew,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | QuotationStatus>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [exportingImageId, setExportingImageId] = useState<string | null>(null);

  const [assignTargetQuote, setAssignTargetQuote] = useState<Quotation | null>(null);
  const [assignMode, setAssignMode] = useState<'existing' | 'new'>('existing');
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string>('');
  const [newCustomerDraft, setNewCustomerDraft] = useState({
    name: '',
    company: '',
    email: '',
    phone: '',
    deliveryAddress: '',
  });
  const [assignError, setAssignError] = useState('');
  const [isAssigning, setIsAssigning] = useState(false);

  const filteredQuotations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotations
      .filter((item) => {
        if (item.customerId) return false;
        if (statusFilter !== 'All' && item.status !== statusFilter) {
          return false;
        }
        if (!q) return true;
        return (
          item.quoteNumber.toLowerCase().includes(q) ||
          (item.documentTitle || '').toLowerCase().includes(q) ||
          item.customerName.toLowerCase().includes(q) ||
          item.customerCompany.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [quotations, searchQuery, statusFilter]);

  const unassignedCount = useMemo(
    () => quotations.filter((q) => !q.customerId).length,
    [quotations]
  );

  const quotePendingDelete = useMemo(
    () => quotations.find((q) => q.id === confirmDeleteId) || null,
    [quotations, confirmDeleteId]
  );

  const filteredCustomers = useMemo(() => {
    const q = customerSearch.trim().toLowerCase();
    const list = q
      ? customers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.company.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q)
        )
      : customers;
    return [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  }, [customers, customerSearch]);

  const openAssignModal = (quote: Quotation) => {
    const matchedCustomer = customers.find(
      (c) =>
        (quote.customerEmail &&
          c.email &&
          c.email.trim().toLowerCase() ===
            quote.customerEmail.trim().toLowerCase()) ||
        (Boolean(quote.customerName.trim() || quote.customerCompany.trim()) &&
          c.name.trim().toLowerCase() ===
            quote.customerName.trim().toLowerCase() &&
          c.company.trim().toLowerCase() ===
            quote.customerCompany.trim().toLowerCase())
    );

    setAssignTargetQuote(quote);
    setAssignError('');
    setCustomerSearch('');
    setAssignMode(customers.length > 0 ? 'existing' : 'new');
    setSelectedCustomerId(matchedCustomer?.id || customers[0]?.id || '');
    setNewCustomerDraft({
      name: quote.customerName || '',
      company: quote.customerCompany || '',
      email: quote.customerEmail || '',
      phone: quote.customerPhone || '',
      deliveryAddress: quote.deliveryAddress || '',
    });
  };

  const handleConfirmAssign = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!assignTargetQuote || isAssigning) return;

    setAssignError('');
    if (assignMode === 'existing') {
      if (!selectedCustomerId) {
        setAssignError('Please select a customer or create a new customer.');
        return;
      }
      setIsAssigning(true);
      try {
        const ok = await onAssignToCustomer(assignTargetQuote, {
          existingCustomerId: selectedCustomerId,
        });
        if (ok) {
          setAssignTargetQuote(null);
        } else {
          setAssignError('Unable to assign quotation to customer.');
        }
      } finally {
        setIsAssigning(false);
      }
      return;
    }

    const trimmedName = newCustomerDraft.name.trim();

    setIsAssigning(true);
    try {
      const ok = await onAssignToCustomer(assignTargetQuote, {
        newCustomer: {
          name: trimmedName,
          company: newCustomerDraft.company.trim(),
          email: newCustomerDraft.email.trim(),
          phone: newCustomerDraft.phone.trim(),
          deliveryAddress: newCustomerDraft.deliveryAddress.trim(),
        },
      });
      if (ok) {
        setAssignTargetQuote(null);
      } else {
        setAssignError('Unable to create and assign customer.');
      }
    } finally {
      setIsAssigning(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Quotation History</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Uncategorized quotations not yet assigned to a customer. Assigning a quotation moves it to the Customers tab.
          </p>
        </div>

        <button
          type="button"
          onClick={onCreateNew}
          className="h-9 px-4 text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>New Quotation</span>
        </button>
      </div>

      {/* Filters Bar */}
      <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by Quote # or Customer Name..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>

        <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-md p-1 self-start sm:self-auto">
          {STATUS_OPTIONS.map((option) => {
            const active = statusFilter === option;
            return (
              <button
                key={option}
                type="button"
                onClick={() => setStatusFilter(option)}
                className={`px-3 py-1 text-xs font-medium rounded transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                {option}
              </button>
            );
          })}
        </div>
      </div>

      {/* History Data Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredQuotations.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[860px]">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-5 pr-3 text-left">Quote #</th>
                  <th className="py-3 px-3 text-left">Date</th>
                  <th className="py-3 px-3 text-left">Customer Name</th>
                  <th className="py-3 px-3 text-right">Items</th>
                  <th className="py-3 px-3 text-right">Grand Total</th>
                  <th className="py-3 px-3 text-left">Status</th>
                  <th className="py-3 pl-3 pr-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredQuotations.map((quote) => (
                  <tr
                    key={quote.id}
                    className="hover:bg-[#F8FAFC] transition-colors"
                  >
                    <td className="py-3.5 pl-5 pr-3">
                      <div className="font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                        {quote.quoteNumber}
                      </div>
                      {quote.documentTitle && (
                        <div className="text-xs text-slate-500 max-w-[220px] truncate">
                          {quote.documentTitle}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-slate-600 tabular-nums whitespace-nowrap">
                      {formatDisplayDate(quote.issueDate)}
                    </td>
                    <td className="py-3.5 px-3">
                      <div className="font-medium text-[#0F172A]">
                        {quote.customerName?.trim() || 'Unnamed Customer'}
                      </div>
                      {quote.customerCompany && (
                        <div className="text-xs text-slate-500">
                          {quote.customerCompany}
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-3 text-right text-slate-600 tabular-nums">
                      {countQuotationItems(quote)}
                    </td>
                    <td className="py-3.5 px-3 text-right font-semibold text-[#0F172A] tabular-nums whitespace-nowrap">
                      {formatCurrency(quote.grandTotal)}
                    </td>
                    <td className="py-3.5 px-3">
                      <select
                        aria-label={`Status for ${quote.quoteNumber}`}
                        value={quote.status}
                        onChange={(e) =>
                          onUpdateStatus(quote.id, e.target.value as QuotationStatus)
                        }
                        className={`h-8 px-2.5 text-xs font-medium border rounded-md focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer ${getStatusSelectClasses(
                          quote.status
                        )}`}
                      >
                        <option value="Draft">Draft</option>
                        <option value="Sent">Sent</option>
                        <option value="Ongoing">Ongoing</option>
                        <option value="Approved">Approved</option>
                      </select>
                    </td>
                    <td className="py-3.5 pl-3 pr-5">
                      <div className="flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => openAssignModal(quote)}
                          title="Assign to Customer"
                          className="h-8 px-2.5 text-xs font-medium text-[#2563EB] bg-blue-50/60 hover:bg-blue-50 border border-blue-200 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <UserPlus className="w-3.5 h-3.5" />
                          <span>Assign to Customer</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenQuotation(quote)}
                          title="Edit / Open"
                          className="h-8 px-2.5 text-xs font-medium text-slate-700 hover:text-[#0F172A] hover:bg-white border border-transparent hover:border-slate-200 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDuplicateQuotation(quote)}
                          title="Duplicate quotation"
                          className="h-8 px-2.5 text-xs font-medium text-slate-700 hover:text-[#0F172A] hover:bg-white border border-transparent hover:border-slate-200 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          <span>Duplicate</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (exportingImageId) return;
                            setExportingImageId(quote.id);
                            Promise.resolve(onDownloadImage(quote)).finally(() =>
                              setExportingImageId((curr) =>
                                curr === quote.id ? null : curr
                              )
                            );
                          }}
                          disabled={exportingImageId === quote.id}
                          title="Download PNG Image"
                          className="h-8 px-2.5 text-xs font-medium text-[#0F172A] hover:bg-white border border-slate-200 bg-[#F8FAFC] disabled:opacity-60 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <ImageDown className="w-3.5 h-3.5" />
                          <span>{exportingImageId === quote.id ? '...' : 'Image'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onDownloadPdf(quote)}
                          title="Download A4 PDF"
                          className="h-8 px-2.5 text-xs font-medium text-[#0F172A] hover:bg-white border border-slate-200 bg-[#F8FAFC] rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>PDF</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(quote.id)}
                          title="Delete quotation"
                          aria-label={`Delete ${quote.quoteNumber}`}
                          className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-14 px-6 text-center">
            <FileText className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-medium text-[#0F172A]">
              {unassignedCount === 0
                ? 'No uncategorized quotations'
                : 'No quotations found'}
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {unassignedCount === 0
                ? 'All assigned quotations are located under the Customers tab. Create a new quotation or unassign one from a customer to manage it here.'
                : 'Try adjusting your search query or status filter.'}
            </p>
            {unassignedCount === 0 && (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 h-9 px-4 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
              >
                Create Quotation
              </button>
            )}
          </div>
        )}
      </div>

      {/* Assign to Customer Modal */}
      {assignTargetQuote && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="assign-customer-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div>
                <h3
                  id="assign-customer-title"
                  className="text-base font-semibold text-[#0F172A]"
                >
                  Assign Quotation to Customer
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  Moves{' '}
                  <span className="font-medium text-[#0F172A]">
                    {assignTargetQuote.quoteNumber}
                  </span>{' '}
                  out of Quotation History and into the Customers tab with all details intact.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setAssignTargetQuote(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex items-center gap-1 bg-[#F8FAFC] border border-slate-200 rounded-md p-1">
              <button
                type="button"
                onClick={() => {
                  setAssignMode('existing');
                  setAssignError('');
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  assignMode === 'existing'
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Saved Customer ({customers.length})
              </button>
              <button
                type="button"
                onClick={() => {
                  setAssignMode('new');
                  setAssignError('');
                }}
                className={`flex-1 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer ${
                  assignMode === 'new'
                    ? 'bg-[#0F172A] text-white'
                    : 'text-slate-600 hover:text-[#0F172A]'
                }`}
              >
                Create New Customer
              </button>
            </div>

            <form onSubmit={(e) => void handleConfirmAssign(e)} className="space-y-4">
              {assignMode === 'existing' ? (
                customers.length > 0 ? (
                  <div className="space-y-3">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                      <input
                        type="text"
                        value={customerSearch}
                        onChange={(e) => setCustomerSearch(e.target.value)}
                        placeholder="Search saved customers..."
                        className="w-full h-9 pl-8 pr-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                    <div className="border border-slate-200 rounded-md max-h-56 overflow-y-auto divide-y divide-slate-100">
                      {filteredCustomers.length > 0 ? (
                        filteredCustomers.map((customer) => {
                          const isSelected = selectedCustomerId === customer.id;
                          return (
                            <button
                              key={customer.id}
                              type="button"
                              onClick={() => setSelectedCustomerId(customer.id)}
                              className={`w-full text-left px-3.5 py-2.5 transition-colors flex items-center justify-between gap-3 cursor-pointer ${
                                isSelected
                                  ? 'bg-blue-50/70'
                                  : 'bg-white hover:bg-[#F8FAFC]'
                              }`}
                            >
                              <div className="min-w-0">
                                <div className="text-xs font-semibold text-[#0F172A] truncate">
                                  {customer.name}
                                  {customer.company && (
                                    <span className="font-normal text-slate-500">
                                      {' '}
                                      · {customer.company}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] text-slate-500 truncate mt-0.5">
                                  {[customer.email, customer.phone]
                                    .filter(Boolean)
                                    .join(' · ') ||
                                    customer.deliveryAddress ||
                                    'No contact info'}
                                </div>
                              </div>
                              {isSelected && (
                                <UserCheck className="w-4 h-4 text-[#2563EB] shrink-0" />
                              )}
                            </button>
                          );
                        })
                      ) : (
                        <div className="p-4 text-center text-xs text-slate-500">
                          No saved customers match your search.
                        </div>
                      )}
                    </div>
                  </div>
                ) : (
                  <div className="bg-[#F8FAFC] border border-slate-200 rounded-md p-4 text-xs text-slate-600 text-center">
                    No saved customers yet. Switch to{' '}
                    <button
                      type="button"
                      onClick={() => setAssignMode('new')}
                      className="text-[#2563EB] font-medium hover:underline cursor-pointer"
                    >
                      Create New Customer
                    </button>{' '}
                    to create one from this quotation.
                  </div>
                )
              ) : (
                <div className="space-y-3">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label
                        htmlFor="assign-new-name"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Full Name <span className="text-slate-400 font-normal">(optional)</span>
                      </label>
                      <input
                        id="assign-new-name"
                        type="text"
                        value={newCustomerDraft.name}
                        onChange={(e) =>
                          setNewCustomerDraft((prev) => ({
                            ...prev,
                            name: e.target.value,
                          }))
                        }
                        placeholder="Customer full name"
                        className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="assign-new-company"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Company Name
                      </label>
                      <input
                        id="assign-new-company"
                        type="text"
                        value={newCustomerDraft.company}
                        onChange={(e) =>
                          setNewCustomerDraft((prev) => ({
                            ...prev,
                            company: e.target.value,
                          }))
                        }
                        placeholder="Optional company"
                        className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="assign-new-email"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Email Address
                      </label>
                      <input
                        id="assign-new-email"
                        type="email"
                        value={newCustomerDraft.email}
                        onChange={(e) =>
                          setNewCustomerDraft((prev) => ({
                            ...prev,
                            email: e.target.value,
                          }))
                        }
                        placeholder="customer@company.ph"
                        className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                    <div>
                      <label
                        htmlFor="assign-new-phone"
                        className="block text-xs font-medium text-slate-700 mb-1"
                      >
                        Phone Number
                      </label>
                      <input
                        id="assign-new-phone"
                        type="tel"
                        value={newCustomerDraft.phone}
                        onChange={(e) =>
                          setNewCustomerDraft((prev) => ({
                            ...prev,
                            phone: e.target.value,
                          }))
                        }
                        placeholder="+63 917 000 0000"
                        className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                      />
                    </div>
                  </div>
                  <div>
                    <label
                      htmlFor="assign-new-address"
                      className="block text-xs font-medium text-slate-700 mb-1"
                    >
                      Delivery / Project Address
                    </label>
                    <input
                      id="assign-new-address"
                      type="text"
                      value={newCustomerDraft.deliveryAddress}
                      onChange={(e) =>
                        setNewCustomerDraft((prev) => ({
                          ...prev,
                          deliveryAddress: e.target.value,
                        }))
                      }
                      placeholder="Delivery / Project address"
                      className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                    />
                  </div>
                </div>
              )}

              {assignError && (
                <p role="alert" className="text-xs text-red-600">
                  {assignError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200">
                <button
                  type="button"
                  onClick={() => setAssignTargetQuote(null)}
                  className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={
                    isAssigning || (assignMode === 'existing' && customers.length === 0)
                  }
                  className="h-9 px-4 text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  {isAssigning
                    ? 'Assigning...'
                    : assignMode === 'existing'
                      ? 'Assign to Customer'
                      : 'Create & Assign Customer'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {quotePendingDelete && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-quote-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-sm w-full p-6 space-y-4">
            <div>
              <h3 id="delete-quote-title" className="text-base font-semibold text-[#0F172A]">
                Delete Quotation
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Are you sure you want to delete{' '}
                <span className="font-medium text-[#0F172A]">
                  {quotePendingDelete.quoteNumber}
                </span>
                {quotePendingDelete.customerName?.trim()
                  ? ` for ${quotePendingDelete.customerName}`
                  : ''}
                ? This action cannot be undone.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteQuotation(quotePendingDelete.id);
                  setConfirmDeleteId(null);
                }}
                className="h-9 px-4 text-sm font-medium text-white bg-red-600 hover:bg-red-700 rounded-md transition-colors cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
