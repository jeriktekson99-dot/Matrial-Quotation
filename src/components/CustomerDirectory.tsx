import React, { useEffect, useMemo, useState } from 'react';
import {
  Copy,
  Download,
  FilePlus,
  ImageDown,
  Pencil,
  Pin,
  Search,
  UserMinus,
  Users,
} from 'lucide-react';
import { CustomerProfile, Quotation } from '../types/quotation';
import {
  formatCurrency,
  formatDisplayDate,
  getEffectiveLineAmount,
  getQuotationGroups,
} from '../utils/format';

interface CustomerDirectoryProps {
  customers: CustomerProfile[];
  quotations: Quotation[];
  onOpenQuotation: (quote: Quotation) => void;
  onDuplicateQuotation: (quote: Quotation) => void;
  onDownloadPdf: (quote: Quotation) => void;
  onDownloadImage: (quote: Quotation) => Promise<void> | void;
  onNewQuoteForCustomer: (customer: CustomerProfile) => void;
  onUnassignFromCustomer: (quote: Quotation) => void;
  onTogglePinCustomer: (customer: CustomerProfile) => void;
}

export const CustomerDirectory: React.FC<CustomerDirectoryProps> = ({
  customers,
  quotations,
  onOpenQuotation,
  onDuplicateQuotation,
  onDownloadPdf,
  onDownloadImage,
  onNewQuoteForCustomer,
  onUnassignFromCustomer,
  onTogglePinCustomer,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    null
  );
  const [exportingImageId, setExportingImageId] = useState<string | null>(null);

  const quotesByCustomer = useMemo(() => {
    const map = new Map<string, Quotation[]>();
    for (const quote of quotations) {
      if (!quote.customerId) continue;
      const existing = map.get(quote.customerId) || [];
      existing.push(quote);
      map.set(quote.customerId, existing);
    }
    for (const [key, list] of map.entries()) {
      map.set(
        key,
        [...list].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
      );
    }
    return map;
  }, [quotations]);

  const { pinnedCustomers, regularCustomers, orderedCustomers } = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const matched = q
      ? customers.filter(
          (c) =>
            c.name.toLowerCase().includes(q) ||
            c.company.toLowerCase().includes(q) ||
            c.email.toLowerCase().includes(q) ||
            c.phone.toLowerCase().includes(q)
        )
      : customers;

    const pinned = matched
      .filter((c) => Boolean(c.isPinned))
      .sort((a, b) =>
        (b.pinnedAt || b.updatedAt).localeCompare(a.pinnedAt || a.updatedAt)
      );

    const regular = matched
      .filter((c) => !c.isPinned)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

    return {
      pinnedCustomers: pinned,
      regularCustomers: regular,
      orderedCustomers: [...pinned, ...regular],
    };
  }, [customers, searchQuery]);

  const totalPinnedCount = useMemo(
    () => customers.filter((c) => Boolean(c.isPinned)).length,
    [customers]
  );

  useEffect(() => {
    if (
      orderedCustomers.length > 0 &&
      (!selectedCustomerId ||
        !orderedCustomers.some((c) => c.id === selectedCustomerId))
    ) {
      setSelectedCustomerId(orderedCustomers[0].id);
    } else if (orderedCustomers.length === 0) {
      setSelectedCustomerId(null);
    }
  }, [orderedCustomers, selectedCustomerId]);

  const selectedCustomer =
    orderedCustomers.find((c) => c.id === selectedCustomerId) || null;
  const selectedQuotes = selectedCustomer
    ? quotesByCustomer.get(selectedCustomer.id) || []
    : [];

  const renderCustomerRow = (customer: CustomerProfile) => {
    const customerQuotes = quotesByCustomer.get(customer.id) || [];
    const isActive = customer.id === selectedCustomerId;
    const isPinned = Boolean(customer.isPinned);
    const totalQuoted = customerQuotes.reduce((sum, q) => sum + q.grandTotal, 0);

    return (
      <div
        key={customer.id}
        className={`flex items-stretch transition-colors ${
          isActive
            ? 'bg-[#0F172A] text-white'
            : isPinned
              ? 'bg-[#F8FAFC] hover:bg-slate-100/80 text-[#0F172A] border-l-2 border-l-[#0F172A]'
              : 'bg-white hover:bg-[#F8FAFC] text-[#0F172A]'
        }`}
      >
        <button
          type="button"
          onClick={() => setSelectedCustomerId(customer.id)}
          className="flex-1 min-w-0 text-left px-4 py-3.5 cursor-pointer"
        >
          <div className="flex items-start justify-between gap-2">
            <div className="font-medium text-sm truncate">
              {customer.name.trim() || 'Unnamed Customer'}
            </div>
            <span
              className={`text-xs tabular-nums shrink-0 ${
                isActive ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              {customerQuotes.length}{' '}
              {customerQuotes.length === 1 ? 'quote' : 'quotes'}
            </span>
          </div>
          {customer.company && (
            <div
              className={`text-xs truncate mt-0.5 ${
                isActive ? 'text-slate-300' : 'text-slate-500'
              }`}
            >
              {customer.company}
            </div>
          )}
          <div
            className={`text-xs mt-1.5 flex items-center justify-between gap-2 ${
              isActive ? 'text-slate-300' : 'text-slate-500'
            }`}
          >
            <span className="truncate">
              {customer.phone || customer.email || 'No contact info'}
            </span>
            <span className="tabular-nums font-medium shrink-0">
              {formatCurrency(totalQuoted)}
            </span>
          </div>
        </button>

        {!isPinned && (
          <div className="flex items-start pt-3 pr-3 shrink-0">
            <button
              type="button"
              onClick={() => onTogglePinCustomer(customer)}
              aria-label={`Pin ${customer.name.trim() || 'Unnamed Customer'} to priority list`}
              aria-pressed={false}
              title="Pin to Priority List"
              className={`w-7 h-7 rounded flex items-center justify-center transition-colors cursor-pointer ${
                isActive
                  ? 'text-slate-300 hover:text-white hover:bg-slate-800'
                  : 'text-slate-400 hover:text-[#0F172A] hover:bg-slate-200/70'
              }`}
            >
              <Pin className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Saved Customers</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            View customer contact profiles alongside their assigned quotations, project needs, and locked pricing.
          </p>
        </div>
        <span className="text-xs text-slate-500 tabular-nums">
          {totalPinnedCount > 0 ? `${totalPinnedCount} priority · ` : ''}
          {customers.length} {customers.length === 1 ? 'customer' : 'customers'}
        </span>
      </div>

      {customers.length === 0 ? (
        <div className="bg-white border border-slate-200 rounded-lg py-16 px-6 text-center">
          <Users className="w-8 h-8 text-slate-300 mx-auto mb-3" />
          <h2 className="text-sm font-medium text-[#0F172A]">
            No saved customers yet
          </h2>
          <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
            Assign a quotation to a customer in the builder or from Quotation History to organize customer records here.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left: Customer List */}
          <div className="lg:col-span-4 bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="p-3 border-b border-slate-200 bg-[#F8FAFC]">
              <div className="relative">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search customers..."
                  className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>
            </div>

            <div className="max-h-[640px] overflow-y-auto divide-y divide-slate-200">
              {orderedCustomers.length > 0 ? (
                <>
                  {pinnedCustomers.length > 0 && (
                    <div>
                      <div className="px-4 py-2 bg-slate-100 border-b border-slate-200 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0F172A]">
                          <Pin className="w-3 h-3 fill-current" />
                          <span>Priority Customers</span>
                        </span>
                        <span className="text-[11px] font-medium text-slate-600 tabular-nums">
                          {pinnedCustomers.length}
                        </span>
                      </div>
                      <div className="divide-y divide-slate-200">
                        {pinnedCustomers.map(renderCustomerRow)}
                      </div>
                    </div>
                  )}

                  {regularCustomers.length > 0 && (
                    <div>
                      {pinnedCustomers.length > 0 && (
                        <div className="px-4 py-2 bg-[#F8FAFC] border-b border-slate-200 flex items-center justify-between">
                          <span className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                            All Customers
                          </span>
                          <span className="text-[11px] text-slate-500 tabular-nums">
                            {regularCustomers.length}
                          </span>
                        </div>
                      )}
                      <div className="divide-y divide-slate-200">
                        {regularCustomers.map(renderCustomerRow)}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <div className="p-8 text-center text-xs text-slate-500">
                  No customers match your search.
                </div>
              )}
            </div>
          </div>

          {/* Right: Selected Customer Profile & Assigned Quotations */}
          <div className="lg:col-span-8 space-y-6">
            {selectedCustomer ? (
              <>
                <section className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-5 sm:p-6">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h2 className="text-lg font-semibold text-[#0F172A]">
                          {selectedCustomer.name.trim() || 'Unnamed Customer'}
                        </h2>
                        {selectedCustomer.isPinned && (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-white border border-slate-300 text-[11px] font-medium text-[#0F172A]">
                            <Pin className="w-3 h-3 fill-current" />
                            <span>Priority</span>
                          </span>
                        )}
                      </div>
                      {selectedCustomer.company && (
                        <p className="text-sm text-slate-600 mt-0.5">
                          {selectedCustomer.company}
                        </p>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onTogglePinCustomer(selectedCustomer)}
                        aria-pressed={Boolean(selectedCustomer.isPinned)}
                        className={`h-9 px-3 text-xs sm:text-sm font-medium rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer border ${
                          selectedCustomer.isPinned
                            ? 'bg-white text-[#0F172A] border-slate-300 hover:bg-slate-100'
                            : 'bg-white text-slate-600 border-slate-200 hover:text-[#0F172A] hover:border-slate-300'
                        }`}
                      >
                        <Pin
                          className={`w-3.5 h-3.5 ${
                            selectedCustomer.isPinned ? 'fill-current' : ''
                          }`}
                        />
                        <span>
                          {selectedCustomer.isPinned ? 'Pinned' : 'Pin Customer'}
                        </span>
                      </button>

                      <button
                        type="button"
                        onClick={() => onNewQuoteForCustomer(selectedCustomer)}
                        className="h-9 px-3.5 text-xs sm:text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <FilePlus className="w-3.5 h-3.5" />
                        <span>New Quote for Customer</span>
                      </button>
                    </div>
                  </div>

                  <dl className="mt-4 pt-4 border-t border-slate-200 grid grid-cols-1 sm:grid-cols-3 gap-4 text-sm">
                    <div>
                      <dt className="text-xs text-slate-500">Email Address</dt>
                      <dd className="text-[#0F172A] mt-0.5 break-all">
                        {selectedCustomer.email || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Phone Number</dt>
                      <dd className="text-[#0F172A] mt-0.5">
                        {selectedCustomer.phone || '—'}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-xs text-slate-500">Delivery / Project Address</dt>
                      <dd className="text-[#0F172A] mt-0.5">
                        {selectedCustomer.deliveryAddress || '—'}
                      </dd>
                    </div>
                  </dl>
                </section>

                <section className="space-y-4">
                  <div className="flex items-center justify-between">
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      Assigned Quotations &amp; Requested Materials
                    </h3>
                    <span className="text-xs text-slate-500 tabular-nums">
                      {selectedQuotes.length}{' '}
                      {selectedQuotes.length === 1 ? 'record' : 'records'}
                    </span>
                  </div>

                  {selectedQuotes.length > 0 ? (
                    selectedQuotes.map((quote) => (
                      <article
                        key={quote.id}
                        className="bg-white border border-slate-200 rounded-lg overflow-hidden"
                      >
                        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                              <span className="text-sm font-semibold text-[#0F172A] tabular-nums">
                                {quote.quoteNumber}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="tabular-nums">
                                Issued {formatDisplayDate(quote.issueDate)}
                              </span>
                              <span aria-hidden="true">·</span>
                              <span className="font-medium text-[#0F172A]">
                                Status: {quote.status}
                              </span>
                            </div>
                            {quote.documentTitle && (
                              <div className="text-xs font-medium text-slate-700 mt-1 truncate">
                                {quote.documentTitle}
                              </div>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            <span className="text-sm font-semibold text-[#0F172A] tabular-nums mr-1">
                              {formatCurrency(quote.grandTotal)}
                            </span>
                            <button
                              type="button"
                              onClick={() => onOpenQuotation(quote)}
                              className="h-8 px-2.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                              <span>Edit / Open</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDuplicateQuotation(quote)}
                              className="h-8 px-2.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                              <span>Duplicate</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                if (exportingImageId) return;
                                setExportingImageId(quote.id);
                                Promise.resolve(onDownloadImage(quote)).finally(
                                  () =>
                                    setExportingImageId((curr) =>
                                      curr === quote.id ? null : curr
                                    )
                                );
                              }}
                              disabled={exportingImageId === quote.id}
                              title="Download PNG Image"
                              className="h-8 px-2.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <ImageDown className="w-3.5 h-3.5" />
                              <span>{exportingImageId === quote.id ? '...' : 'Image'}</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onDownloadPdf(quote)}
                              title="Download A4 PDF"
                              className="h-8 px-2.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              <span>PDF</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => onUnassignFromCustomer(quote)}
                              title="Move quotation back to uncategorized Quotation History"
                              className="h-8 px-2.5 text-xs font-medium text-slate-600 bg-white border border-slate-200 hover:text-[#0F172A] hover:bg-slate-50 rounded transition-colors inline-flex items-center gap-1 whitespace-nowrap cursor-pointer"
                            >
                              <UserMinus className="w-3.5 h-3.5" />
                              <span>Unassign from Customer</span>
                            </button>
                          </div>
                        </div>

                        {quote.notes?.trim() && (
                          <div className="px-5 py-3 border-b border-slate-200 text-xs text-slate-600">
                            <span className="font-semibold text-[#0F172A]">
                              Notes / Warranty Remarks:{' '}
                            </span>
                            <span>{quote.notes}</span>
                          </div>
                        )}

                        <div className="overflow-x-auto">
                          <table className="w-full border-collapse text-xs">
                            <thead>
                              <tr className="border-b border-slate-200 text-slate-500">
                                <th className="py-2 pl-5 pr-2 text-left font-medium">
                                  Category
                                </th>
                                <th className="py-2 px-2 text-left font-medium">
                                  Product Detail
                                </th>
                                <th className="py-2 px-2 text-left font-medium">
                                  Unit
                                </th>
                                <th className="py-2 px-2 text-right font-medium">
                                  Qty
                                </th>
                                <th className="py-2 px-2 text-right font-medium">
                                  Unit Price
                                </th>
                                <th className="py-2 pl-2 pr-5 text-right font-medium">
                                  Amount
                                </th>
                              </tr>
                            </thead>
                            <tbody className="divide-y divide-slate-100">
                              {getQuotationGroups(quote).flatMap((group) =>
                                group.items.map((item) => {
                                  const effectiveAmt = getEffectiveLineAmount(item);
                                  return (
                                    <tr key={item.id}>
                                      <td className="py-2.5 pl-5 pr-2 text-slate-600">
                                        {group.categoryName || '—'}
                                      </td>
                                      <td className="py-2.5 px-2">
                                        <div className="font-medium text-[#0F172A]">
                                          {item.name}
                                        </div>
                                        {item.specs && (
                                          <div className="text-[11px] text-slate-500">
                                            {item.specs}
                                          </div>
                                        )}
                                      </td>
                                      <td className="py-2.5 px-2 text-slate-600">
                                        {item.unit}
                                      </td>
                                      <td className="py-2.5 px-2 text-right text-slate-700 tabular-nums">
                                        {item.quantity ?? '—'}
                                      </td>
                                      <td className="py-2.5 px-2 text-right text-slate-700 tabular-nums whitespace-nowrap">
                                        {item.unitPrice !== null &&
                                        item.unitPrice !== undefined &&
                                        item.unitPrice > 0
                                          ? formatCurrency(item.unitPrice)
                                          : '—'}
                                      </td>
                                      <td className="py-2.5 pl-2 pr-5 text-right font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                                        {effectiveAmt !== null && effectiveAmt > 0
                                          ? formatCurrency(effectiveAmt)
                                          : '—'}
                                      </td>
                                    </tr>
                                  );
                                })
                              )}
                              {quote.labor?.enabled && (
                                <tr>
                                  <td className="py-2.5 pl-5 pr-2 text-slate-600">
                                    Labor
                                  </td>
                                  <td className="py-2.5 px-2 font-medium text-[#0F172A]">
                                    {quote.labor.detail}
                                  </td>
                                  <td className="py-2.5 px-2 text-slate-600">
                                    {quote.labor.unit}
                                  </td>
                                  <td className="py-2.5 px-2 text-right text-slate-700 tabular-nums">
                                    {quote.labor.quantity ?? '—'}
                                  </td>
                                  <td className="py-2.5 px-2 text-right text-slate-700 tabular-nums whitespace-nowrap">
                                    {quote.labor.unitPrice !== null &&
                                    quote.labor.unitPrice !== undefined &&
                                    quote.labor.unitPrice > 0
                                      ? formatCurrency(quote.labor.unitPrice)
                                      : '—'}
                                  </td>
                                  <td className="py-2.5 pl-2 pr-5 text-right font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                                    {(() => {
                                      const amt = getEffectiveLineAmount(quote.labor);
                                      return amt !== null && amt > 0
                                        ? formatCurrency(amt)
                                        : '—';
                                    })()}
                                  </td>
                                </tr>
                              )}
                            </tbody>
                          </table>
                        </div>
                      </article>
                    ))
                  ) : (
                    <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
                      No quotations currently assigned to this customer.
                    </div>
                  )}
                </section>
              </>
            ) : (
              <div className="bg-white border border-slate-200 rounded-lg p-10 text-center text-sm text-slate-500">
                Select a customer from the directory to view their quotation history.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
