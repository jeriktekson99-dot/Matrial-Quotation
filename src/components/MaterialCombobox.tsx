import React, { useEffect, useRef, useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { MaterialItem } from '../types/quotation';
import { formatCurrency } from '../utils/format';

interface MaterialComboboxProps {
  value: string;
  catalog: MaterialItem[];
  onChangeName: (name: string) => void;
  onSelectCatalogItem: (item: MaterialItem) => void;
}

export const MaterialCombobox: React.FC<MaterialComboboxProps> = ({
  value,
  catalog,
  onChangeName,
  onSelectCatalogItem,
}) => {
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const containerRef = useRef<HTMLDivElement>(null);

  const query = value.trim().toLowerCase();
  const filteredCatalog = query
    ? catalog.filter(
        (item) =>
          item.name.toLowerCase().includes(query) ||
          item.specs.toLowerCase().includes(query)
      )
    : catalog;

  useEffect(() => {
    setActiveIndex(0);
  }, [value, isOpen]);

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

  const handleSelect = (item: MaterialItem) => {
    onSelectCatalogItem(item);
    setIsOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsOpen(true);
      return;
    }

    if (!isOpen) return;

    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredCatalog.length > 0 ? (prev + 1) % filteredCatalog.length : 0
      );
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) =>
        filteredCatalog.length > 0
          ? (prev - 1 + filteredCatalog.length) % filteredCatalog.length
          : 0
      );
    } else if (e.key === 'Enter' && filteredCatalog[activeIndex]) {
      e.preventDefault();
      handleSelect(filteredCatalog[activeIndex]);
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div ref={containerRef} className="relative w-full">
      <div className="relative flex items-center">
        <input
          type="text"
          value={value}
          onFocus={() => setIsOpen(true)}
          onChange={(e) => {
            onChangeName(e.target.value);
            if (!isOpen) setIsOpen(true);
          }}
          onKeyDown={handleKeyDown}
          placeholder="Search catalog or type material..."
          className="w-full h-9 pl-2.5 pr-7 text-sm bg-white border border-slate-200 rounded text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
        />
        <button
          type="button"
          tabIndex={-1}
          aria-label="Toggle material catalog dropdown"
          onClick={() => setIsOpen((prev) => !prev)}
          className="absolute right-1.5 p-1 text-slate-400 hover:text-slate-600 cursor-pointer"
        >
          <ChevronDown className="w-3.5 h-3.5" />
        </button>
      </div>

      {isOpen && (
        <div className="absolute left-0 right-0 top-full mt-1 z-40 bg-white border border-slate-200 rounded-md max-h-60 overflow-y-auto divide-y divide-slate-100">
          {filteredCatalog.length > 0 ? (
            filteredCatalog.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                onMouseDown={(e) => {
                  e.preventDefault();
                  handleSelect(item);
                }}
                onMouseEnter={() => setActiveIndex(idx)}
                className={`w-full text-left px-3 py-2 transition-colors flex items-start justify-between gap-3 cursor-pointer ${
                  idx === activeIndex ? 'bg-[#F8FAFC]' : 'bg-white hover:bg-[#F8FAFC]'
                }`}
              >
                <div className="min-w-0">
                  <div className="text-xs font-medium text-[#0F172A] truncate">
                    {item.name}
                  </div>
                  {item.specs && (
                    <div className="text-[11px] text-slate-500 truncate mt-0.5">
                      {item.specs}
                    </div>
                  )}
                </div>
                <div className="text-right shrink-0">
                  <div className="text-xs font-medium text-[#0F172A] tabular-nums">
                    {item.unitPrice > 0 ? formatCurrency(item.unitPrice) : '—'}
                  </div>
                  <div className="text-[11px] text-slate-400">per {item.unit}</div>
                </div>
              </button>
            ))
          ) : (
            <div className="px-3 py-2.5 text-xs text-slate-500">
              No catalog match. Keep typing to use custom material.
            </div>
          )}
        </div>
      )}
    </div>
  );
};
