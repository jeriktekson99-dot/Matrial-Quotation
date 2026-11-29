import React, { useMemo, useState } from 'react';
import {
  Copy,
  Download,
  FileText,
  Pencil,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { Quotation, QuotationStatus } from '../types/quotation';
import {
  countQuotationItems,
  formatCurrency,
  formatDisplayDate,
} from '../utils/format';

interface QuotationHistoryProps {
  quotations: Quotation[];
  onOpenQuotation: (quote: Quotation) => void;
  onDuplicateQuotation: (quote: Quotation) => void;
  onDownloadPdf: (quote: Quotation) => void;
  onUpdateStatus: (quoteId: string, status: QuotationStatus) => void;
  onDeleteQuotation: (quoteId: string) => void;
  onCreateNew: () => void;
}

const STATUS_OPTIONS: Array<'All' | QuotationStatus> = [
  'All',
  'Draft',
  'Sent',
  'Approved',
];

function getStatusSelectClasses(status: QuotationStatus): string {
  switch (status) {
    case 'Approved':
      return 'bg-emerald-50 text-emerald-700 border-emerald-200';
    case 'Sent':
      return 'bg-blue-50 text-blue-700 border-blue-200';
    default:
      return 'bg-[#F8FAFC] text-slate-700 border-slate-200';
  }
}

export const QuotationHistory: React.FC<QuotationHistoryProps> = ({
  quotations,
  onOpenQuotation,
  onDuplicateQuotation,
  onDownloadPdf,
  onUpdateStatus,
  onDeleteQuotation,
  onCreateNew,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'All' | QuotationStatus>('All');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const filteredQuotations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return quotations
      .filter((item) => {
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

  const quotePendingDelete = useMemo(
    () => quotations.find((q) => q.id === confirmDeleteId) || null,
    [quotations, confirmDeleteId]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Quotation History</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Search, update status, duplicate, or re-download previously saved quotations.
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
            <table className="w-full border-collapse min-w-[780px]">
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
                        {quote.customerName}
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
                        <option value="Approved">Approved</option>
                      </select>
                    </td>
                    <td className="py-3.5 pl-3 pr-5">
                      <div className="flex items-center justify-end gap-1">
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
              No quotations found
            </h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {quotations.length === 0
                ? 'Save a draft or export your first quotation to view it here.'
                : 'Try adjusting your search query or status filter.'}
            </p>
            {quotations.length === 0 && (
              <button
                type="button"
                onClick={onCreateNew}
                className="mt-4 h-9 px-4 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
              >
                Create First Quotation
              </button>
            )}
          </div>
        )}
      </div>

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
                </span>{' '}
                for {quotePendingDelete.customerName}? This action cannot be undone.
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
