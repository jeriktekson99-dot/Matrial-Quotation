import React from 'react';
import { DEFAULT_COMPANY_PROFILE } from '../data/defaults';
import { CompanyProfile, Quotation } from '../types/quotation';
import {
  formatDisplayDate,
  formatNumber,
  getEffectiveLineAmount,
  getQuotationGroups,
} from '../utils/format';

interface A4PreviewProps {
  quotation: Quotation;
  companyProfile: CompanyProfile;
}

export const A4Preview: React.FC<A4PreviewProps> = ({
  quotation,
  companyProfile,
}) => {
  const resolvedCompanyName =
    companyProfile.name?.trim() || DEFAULT_COMPANY_PROFILE.name;
  const groups = getQuotationGroups(quotation);
  const hasAdjustments =
    quotation.deliveryFee > 0 ||
    quotation.discount > 0 ||
    quotation.taxRate > 0;

  return (
    <div className="bg-white border border-slate-300 p-5 sm:p-6 text-[#0F172A] w-full text-[11px]">
      {/* Top Company Header + Quote # / Issue Date */}
      <div className="flex items-center justify-between gap-4 mb-2.5">
        <div className="flex items-center gap-2.5 min-w-0">
          {companyProfile.logoUrl && (
            <img
              src={companyProfile.logoUrl}
              alt={resolvedCompanyName}
              className="h-9 w-auto max-w-[130px] object-contain shrink-0"
            />
          )}
          <div className="text-sm font-bold text-[#0F172A] leading-tight">
            {resolvedCompanyName}
          </div>
        </div>
        <div className="text-right text-[10px] text-slate-600 leading-snug tabular-nums shrink-0">
          <div>Quote #: {quotation.quoteNumber || '—'}</div>
          <div>Issue Date: {formatDisplayDate(quotation.issueDate)}</div>
        </div>
      </div>

      {/* Top Client & Company Info Box */}
      <table className="w-full border-collapse border border-slate-900 text-[10px] mb-1.5">
        <tbody>
          <tr className="bg-[#DBEAFE]">
            <td className="border border-slate-900 px-2.5 py-1.5 font-semibold w-[58%] align-top">
              <div>
                Client Name: {quotation.customerName || '—'}
                {quotation.customerCompany ? ` (${quotation.customerCompany})` : ''}
              </div>
              {(quotation.customerPhone || quotation.customerEmail) && (
                <div className="font-normal text-slate-700 mt-0.5">
                  {[
                    quotation.customerPhone ? `Tel: ${quotation.customerPhone}` : '',
                    quotation.customerEmail ? `Email: ${quotation.customerEmail}` : '',
                  ]
                    .filter(Boolean)
                    .join('  |  ')}
                </div>
              )}
            </td>
            <td className="border border-slate-900 px-2.5 py-1.5 font-semibold w-[42%] align-top">
              Address: {quotation.deliveryAddress || '—'}
            </td>
          </tr>
          <tr className="bg-white">
            <td className="border border-slate-900 px-2.5 py-1.5 text-slate-700 align-top">
              <div>{companyProfile.address || '—'}</div>
              {companyProfile.phone && (
                <div className="mt-0.5">Direct Inquiry: {companyProfile.phone}</div>
              )}
            </td>
            <td className="border border-slate-900 px-2.5 py-1.5 text-slate-700 align-top">
              Website: {companyProfile.website || '—'}
            </td>
          </tr>
        </tbody>
      </table>

      {/* Document Title Banner */}
      <div className="border border-slate-900 bg-[#D9D9D9] py-1.5 px-3 text-center font-bold text-xs text-[#0F172A]">
        {quotation.documentTitle?.trim() || 'MATERIAL QUOTATION'}
      </div>

      {/* Main Itemized Grid Table */}
      <div className="overflow-x-auto">
        <table className="w-full border-collapse border-x border-b border-slate-900 text-[10px]">
          <thead>
            <tr className="bg-white font-bold text-[#0F172A]">
              <th
                rowSpan={2}
                className="border border-slate-900 border-t-0 px-2 py-1 text-center w-10 whitespace-nowrap"
              >
                NO.
              </th>
              <th
                rowSpan={2}
                className="border border-slate-900 border-t-0 px-2 py-1 text-center w-[22%]"
              >
                Product
              </th>
              <th
                rowSpan={2}
                className="border border-slate-900 border-t-0 px-2 py-1 text-center"
              >
                Product Detail
              </th>
              <th
                rowSpan={2}
                className="border border-slate-900 border-t-0 px-1.5 py-1 text-center w-10"
              >
                QTY
              </th>
              <th
                rowSpan={2}
                className="border border-slate-900 border-t-0 px-1.5 py-1 text-center w-12"
              >
                Unit
              </th>
              <th className="border border-slate-900 border-t-0 px-2 py-1 text-center w-20">
                Unit Price
              </th>
              <th className="border border-slate-900 border-t-0 px-2 py-1 text-center w-22">
                AMOUNT
              </th>
            </tr>
            <tr className="bg-white font-bold text-[#0F172A]">
              <th className="border border-slate-900 px-2 py-0.5 text-center text-[9px]">
                PHP
              </th>
              <th className="border border-slate-900 px-2 py-0.5 text-center text-[9px]">
                PHP
              </th>
            </tr>
          </thead>
          <tbody>
            {groups.map((group, groupIdx) => {
              const items = group.items;
              if (items.length === 0) {
                return (
                  <tr key={group.id}>
                    <td className="border border-slate-900 px-1.5 py-1.5 text-center font-bold">
                      {groupIdx + 1}
                    </td>
                    <td className="border border-slate-900 px-2 py-1.5 text-center font-bold bg-[#B4C6E7]">
                      {group.categoryName || 'Category'}
                    </td>
                    <td className="border border-slate-900 px-2 py-1.5 font-bold">—</td>
                    <td className="border border-slate-900 px-1.5 py-1.5 text-center" />
                    <td className="border border-slate-900 px-1.5 py-1.5 text-center" />
                    <td className="border border-slate-900 px-2 py-1.5 text-right" />
                    <td className="border border-slate-900 px-2 py-1.5 text-right" />
                  </tr>
                );
              }

              return items.map((item, itemIdx) => {
                const effectiveAmt = getEffectiveLineAmount(item);
                return (
                  <tr key={item.id}>
                    {itemIdx === 0 && (
                      <>
                        <td
                          rowSpan={items.length}
                          className="border border-slate-900 px-1.5 py-1.5 text-center font-bold align-middle tabular-nums"
                        >
                          {groupIdx + 1}
                        </td>
                        <td
                          rowSpan={items.length}
                          className="border border-slate-900 px-2 py-1.5 text-center font-bold align-middle bg-[#B4C6E7]"
                        >
                          {group.categoryName || 'Category'}
                        </td>
                      </>
                    )}
                    <td className="border border-slate-900 px-2 py-1.5 font-bold">
                      <div>{item.name || 'Unnamed Item'}</div>
                      {item.specs && (
                        <div className="font-normal text-[9px] text-slate-600 mt-0.5">
                          {item.specs}
                        </div>
                      )}
                    </td>
                    <td className="border border-slate-900 px-1.5 py-1.5 text-center tabular-nums">
                      {item.quantity !== null && item.quantity !== undefined
                        ? item.quantity
                        : ''}
                    </td>
                    <td className="border border-slate-900 px-1.5 py-1.5 text-center">
                      {item.unit}
                    </td>
                    <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                      {item.unitPrice !== null &&
                      item.unitPrice !== undefined &&
                      item.unitPrice > 0
                        ? formatNumber(item.unitPrice)
                        : ''}
                    </td>
                    <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                      {effectiveAmt !== null && effectiveAmt > 0
                        ? formatNumber(effectiveAmt)
                        : ''}
                    </td>
                  </tr>
                );
              });
            })}

            {quotation.labor?.enabled && (
              <tr>
                <td className="border border-slate-900 px-1.5 py-1.5 text-center font-bold tabular-nums">
                  {groups.length + 1}
                </td>
                <td className="border border-slate-900 px-2 py-1.5 text-center font-bold bg-[#B4C6E7]">
                  Labor
                </td>
                <td className="border border-slate-900 px-2 py-1.5 font-bold">
                  {quotation.labor.detail || 'Installation & Labor'}
                </td>
                <td className="border border-slate-900 px-1.5 py-1.5 text-center tabular-nums">
                  {quotation.labor.quantity ?? ''}
                </td>
                <td className="border border-slate-900 px-1.5 py-1.5 text-center">
                  {quotation.labor.unit}
                </td>
                <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                  {quotation.labor.unitPrice !== null &&
                  quotation.labor.unitPrice !== undefined &&
                  quotation.labor.unitPrice > 0
                    ? formatNumber(quotation.labor.unitPrice)
                    : ''}
                </td>
                <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                  {(() => {
                    const amt = getEffectiveLineAmount(quotation.labor);
                    return amt !== null && amt > 0 ? formatNumber(amt) : '';
                  })()}
                </td>
              </tr>
            )}

            {hasAdjustments && (
              <>
                <tr>
                  <td colSpan={3} className="border border-slate-900 px-2 py-1" />
                  <td
                    colSpan={2}
                    className="border border-slate-900 px-2 py-1 text-right font-semibold whitespace-nowrap"
                  >
                    Subtotal:
                  </td>
                  <td className="border border-slate-900 px-2 py-1" />
                  <td className="border border-slate-900 px-2 py-1 text-right tabular-nums">
                    {formatNumber(quotation.subtotal)}
                  </td>
                </tr>
                {quotation.deliveryFee > 0 && (
                  <tr>
                    <td colSpan={3} className="border border-slate-900 px-2 py-1" />
                    <td
                      colSpan={2}
                      className="border border-slate-900 px-2 py-1 text-right whitespace-nowrap"
                    >
                      Delivery:
                    </td>
                    <td className="border border-slate-900 px-2 py-1" />
                    <td className="border border-slate-900 px-2 py-1 text-right tabular-nums">
                      {formatNumber(quotation.deliveryFee)}
                    </td>
                  </tr>
                )}
                {quotation.discount > 0 && (
                  <tr>
                    <td colSpan={3} className="border border-slate-900 px-2 py-1" />
                    <td
                      colSpan={2}
                      className="border border-slate-900 px-2 py-1 text-right whitespace-nowrap"
                    >
                      Discount:
                    </td>
                    <td className="border border-slate-900 px-2 py-1" />
                    <td className="border border-slate-900 px-2 py-1 text-right tabular-nums">
                      -{formatNumber(quotation.discount)}
                    </td>
                  </tr>
                )}
                {quotation.taxRate > 0 && (
                  <tr>
                    <td colSpan={3} className="border border-slate-900 px-2 py-1" />
                    <td
                      colSpan={2}
                      className="border border-slate-900 px-2 py-1 text-right whitespace-nowrap"
                    >
                      VAT ({quotation.taxRate}%):
                    </td>
                    <td className="border border-slate-900 px-2 py-1" />
                    <td className="border border-slate-900 px-2 py-1 text-right tabular-nums">
                      {formatNumber(quotation.taxAmount)}
                    </td>
                  </tr>
                )}
              </>
            )}

            {/* Total Row */}
            <tr className="bg-[#F8FAFC] font-bold">
              <td colSpan={3} className="border border-slate-900 px-2 py-1.5" />
              <td
                colSpan={2}
                className="border border-slate-900 px-2 py-1.5 text-right whitespace-nowrap"
              >
                Total:
              </td>
              <td className="border border-slate-900 px-2 py-1.5" />
              <td className="border border-slate-900 px-2 py-1.5 text-right tabular-nums whitespace-nowrap">
                {formatNumber(quotation.grandTotal)}
              </td>
            </tr>
          </tbody>
        </table>
      </div>

      {/* Notes / Warranty Remarks */}
      {quotation.notes?.trim() && (
        <div className="mt-4">
          <div className="text-[10px] font-bold text-[#0F172A]">
            Notes / Warranty Remarks:
          </div>
          <p className="text-[10px] text-slate-600 whitespace-pre-line leading-relaxed mt-0.5">
            {quotation.notes}
          </p>
        </div>
      )}

      {/* Signatory Block */}
      <div className="mt-8 grid grid-cols-2 gap-8 items-end">
        <div>
          <div className="text-[10px] text-slate-600 mb-6">Prepared By:</div>
          <div className="border-t border-slate-900 pt-1 w-44">
            <div className="text-[10px] font-bold text-[#0F172A]">
              {companyProfile.preparedByName?.trim() || 'Admin Staff'}
            </div>
            {companyProfile.preparedByTitle?.trim() && (
              <div className="text-[9px] text-slate-600">
                {companyProfile.preparedByTitle}
              </div>
            )}
          </div>
        </div>

        <div className="flex flex-col items-end">
          <div className="w-44">
            <div className="text-[10px] text-slate-600 mb-6">Conforme:</div>
            <div className="border-t border-slate-900 pt-1 text-[9px] text-slate-600">
              Customer Signature Over Printed Name
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
