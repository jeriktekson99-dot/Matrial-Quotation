import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown, Search, UserCheck, X } from 'lucide-react';
import { CustomerProfile } from '../types/quotation';

interface CustomerComboboxProps {
  customers: CustomerProfile[];
  selectedCustomerId?: string;
  quoteCounts: Record<string, number>;
  onSelectCustomer: (customer: CustomerProfile) => void;
  onClearSelection: () => void;
}

export const CustomerCombobox: React.FC<CustomerComboboxProps> = ({
  customers,
  selectedCustomerId,
  quoteCounts,
  onSelectCustomer,
  onClearSelection,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef<HTMLDivElement>(null);

  const selectedCustomer = customers.find((c) => c.id === selectedCustomerId) || null;

  const filteredCustomers = customers.filter((customer) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      customer.name.toLowerCase().includes(q) ||
      customer.company.toLowerCase().includes(q) ||
      customer.email.toLowerCase().includes(q) ||
      customer.phone.toLowerCase().includes(q)
    );
  });

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  return (
    <div ref={containerRef} className="relative">
      <div className="flex items-center justify-between gap-2 mb-1.5">
        <label
          htmlFor="saved-customer-select"
          className="block text-xs font-medium text-slate-700"
        >
          Select Saved Customer{' '}
          <span className="text-slate-400 font-normal">
            (or fill fields below for a new customer)
          </span>
        </label>
        {selectedCustomer && (
          <button
            type="button"
            onClick={() => {
              onClearSelection();
              setSearchQuery('');
            }}
            className="text-xs font-medium text-[#2563EB] hover:underline inline-flex items-center gap-1 cursor-pointer"
          >
            <X className="w-3 h-3" />
            <span>New Customer</span>
          </button>
        )}
      </div>

      <button
        id="saved-customer-select"
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md flex items-center justify-between gap-2 text-left focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer"
      >
        <div className="flex items-center gap-2 min-w-0">
          {selectedCustomer ? (
            <>
              <UserCheck className="w-4 h-4 text-[#2563EB] shrink-0" />
              <span className="font-medium text-[#0F172A] truncate">
                {selectedCustomer.name.trim() || 'Unnamed Customer'}
              </span>
              {selectedCustomer.company && (
                <span className="text-xs text-slate-500 truncate">
                  · {selectedCustomer.company}
                </span>
              )}
            </>
          ) : (
            <span className="text-slate-400">
              Search returning customers by name, company, or email...
            </span>
          )}
        </div>
        <ChevronDown className="w-4 h-4 text-slate-400 shrink-0" />
      </button>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white border border-slate-200 rounded-md overflow-hidden">
          <div className="p-2 border-b border-slate-200 bg-[#F8FAFC]">
            <div className="relative">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                autoFocus
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Filter saved customers..."
                className="w-full h-8 pl-8 pr-2.5 text-xs bg-white border border-slate-200 rounded text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
              />
            </div>
          </div>

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {filteredCustomers.length > 0 ? (
              filteredCustomers.map((customer) => {
                const count = quoteCounts[customer.id] || 0;
                const isSelected = customer.id === selectedCustomerId;
                return (
                  <button
                    key={customer.id}
                    type="button"
                    onClick={() => {
                      onSelectCustomer(customer);
                      setIsOpen(false);
                      setSearchQuery('');
                    }}
                    className={`w-full text-left px-3 py-2.5 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                      isSelected ? 'bg-[#F8FAFC]' : 'bg-white hover:bg-[#F8FAFC]'
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#0F172A] truncate">
                        {customer.name.trim() || 'Unnamed Customer'}
                        {customer.company && (
                          <span className="font-normal text-slate-500">
                            {' '}
                            · {customer.company}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate mt-0.5">
                        {[customer.email, customer.phone].filter(Boolean).join(' · ') ||
                          customer.deliveryAddress ||
                          'No contact info'}
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500 tabular-nums shrink-0">
                      {count} {count === 1 ? 'quote' : 'quotes'}
                    </span>
                  </button>
                );
              })
            ) : (
              <div className="px-3 py-4 text-xs text-slate-500 text-center">
                No saved customers match your search.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
