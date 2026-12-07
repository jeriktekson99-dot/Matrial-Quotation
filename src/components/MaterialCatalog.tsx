import React, { useMemo, useState } from 'react';
import { Package, Pencil, Pin, Plus, Search, Trash2, X } from 'lucide-react';
import { COMMON_UNITS } from '../data/defaults';
import { MaterialItem } from '../types/quotation';
import { createUid, formatCurrency } from '../utils/format';

interface MaterialCatalogProps {
  materials: MaterialItem[];
  pinnedMaterialIds: string[];
  onTogglePinMaterial: (id: string) => void;
  onAddMaterial: (item: MaterialItem) => void;
  onUpdateMaterial: (item: MaterialItem) => void;
  onDeleteMaterial: (id: string) => void;
}

interface MaterialModalState {
  id?: string;
  name: string;
  specs: string;
  unit: string;
  unitPrice: string;
}

export const MaterialCatalog: React.FC<MaterialCatalogProps> = ({
  materials,
  pinnedMaterialIds,
  onTogglePinMaterial,
  onAddMaterial,
  onUpdateMaterial,
  onDeleteMaterial,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [modalState, setModalState] = useState<MaterialModalState | null>(null);
  const [formError, setFormError] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<MaterialItem | null>(null);

  const pinnedSet = useMemo(() => new Set(pinnedMaterialIds), [pinnedMaterialIds]);

  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = q
      ? materials.filter(
          (item) =>
            item.name.toLowerCase().includes(q) ||
            item.specs.toLowerCase().includes(q) ||
            item.unit.toLowerCase().includes(q)
        )
      : materials;

    return [...list].sort((a, b) => {
      const aPinned = pinnedSet.has(a.id) ? 0 : 1;
      const bPinned = pinnedSet.has(b.id) ? 0 : 1;
      return aPinned - bPinned;
    });
  }, [materials, pinnedSet, searchQuery]);

  const openAddModal = () => {
    setFormError('');
    setModalState({
      name: '',
      specs: '',
      unit: 'pcs',
      unitPrice: '0.00',
    });
  };

  const openEditModal = (item: MaterialItem) => {
    setFormError('');
    setModalState({
      id: item.id,
      name: item.name,
      specs: item.specs,
      unit: item.unit,
      unitPrice: item.unitPrice.toFixed(2),
    });
  };

  const handleSubmitModal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!modalState) return;

    const trimmedName = modalState.name.trim();
    if (!trimmedName) {
      setFormError('Material Name is required.');
      return;
    }

    const parsedPrice = parseFloat(modalState.unitPrice);
    if (Number.isNaN(parsedPrice) || parsedPrice < 0) {
      setFormError('Default Unit Price must be a valid non-negative number.');
      return;
    }

    const now = new Date().toISOString();
    if (modalState.id) {
      onUpdateMaterial({
        id: modalState.id,
        name: trimmedName,
        specs: modalState.specs.trim(),
        unit: modalState.unit.trim() || 'pcs',
        unitPrice: parsedPrice,
        updatedAt: now,
      });
    } else {
      onAddMaterial({
        id: createUid('mat'),
        name: trimmedName,
        specs: modalState.specs.trim(),
        unit: modalState.unit.trim() || 'pcs',
        unitPrice: parsedPrice,
        updatedAt: now,
      });
    }
    setModalState(null);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Material Catalog</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Maintain standard material specs, units, and default unit prices for quick quoting.
          </p>
        </div>

        <button
          type="button"
          onClick={openAddModal}
          className="h-9 px-4 text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>Add Material</span>
        </button>
      </div>

      {/* Search Bar */}
      <div className="bg-[#F8FAFC] border border-slate-200 rounded-lg p-4 flex items-center justify-between gap-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search materials by name, specs, or unit..."
            className="w-full h-9 pl-9 pr-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
          />
        </div>
        <span className="text-xs text-slate-500 tabular-nums whitespace-nowrap">
          {filteredMaterials.length} {filteredMaterials.length === 1 ? 'material' : 'materials'}
        </span>
      </div>

      {/* Catalog Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        {filteredMaterials.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse min-w-[700px]">
              <thead>
                <tr className="bg-[#F8FAFC] border-b border-slate-200 text-xs font-semibold text-slate-600">
                  <th className="py-3 pl-5 pr-3 text-left w-[28%]">Material Name</th>
                  <th className="py-3 px-3 text-left w-[38%]">
                    Default Specs / Description
                  </th>
                  <th className="py-3 px-3 text-left w-[10%]">Unit</th>
                  <th className="py-3 px-3 text-right w-[14%]">Default Unit Price</th>
                  <th className="py-3 pl-3 pr-5 text-right w-[10%]">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 text-sm">
                {filteredMaterials.map((item) => {
                  const isPinned = pinnedSet.has(item.id);
                  return (
                    <tr
                      key={item.id}
                      className={`transition-colors ${
                        isPinned ? 'bg-[#F8FAFC]' : 'hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <td className="py-3.5 pl-5 pr-3 font-medium text-[#0F172A]">
                        {item.name}
                      </td>
                      <td className="py-3.5 px-3 text-slate-600">
                        {item.specs || '—'}
                      </td>
                      <td className="py-3.5 px-3 text-slate-700">{item.unit}</td>
                      <td className="py-3.5 px-3 text-right font-medium text-[#0F172A] tabular-nums whitespace-nowrap">
                        {formatCurrency(item.unitPrice)}
                      </td>
                      <td className="py-3.5 pl-3 pr-5">
                        <div className="flex items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => onTogglePinMaterial(item.id)}
                            aria-label={isPinned ? `Unpin ${item.name}` : `Pin ${item.name}`}
                            aria-pressed={isPinned}
                            title={isPinned ? 'Unpin' : 'Pin'}
                            className={`h-8 w-8 inline-flex items-center justify-center border rounded transition-colors cursor-pointer ${
                              isPinned
                                ? 'bg-[#0F172A] text-white border-[#0F172A]'
                                : 'bg-white text-slate-400 border-slate-200 hover:text-[#0F172A] hover:border-slate-300'
                            }`}
                          >
                            <Pin className={`w-3.5 h-3.5 ${isPinned ? 'fill-current' : 'rotate-45'}`} />
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(item)}
                            title="Edit material"
                            aria-label={`Edit ${item.name}`}
                            className="h-8 w-8 inline-flex items-center justify-center text-slate-500 hover:text-[#0F172A] hover:bg-white border border-transparent hover:border-slate-200 rounded transition-colors cursor-pointer"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(item)}
                            title="Delete material"
                            aria-label={`Delete ${item.name}`}
                            className="h-8 w-8 inline-flex items-center justify-center text-slate-400 hover:text-red-600 hover:bg-red-50 rounded transition-colors cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="py-14 px-6 text-center">
            <Package className="w-8 h-8 text-slate-300 mx-auto mb-3" />
            <h3 className="text-sm font-medium text-[#0F172A]">No materials found</h3>
            <p className="text-xs text-slate-500 mt-1 max-w-sm mx-auto">
              {materials.length === 0
                ? 'Add materials to your catalog for fast reuse inside the Quotation Builder.'
                : 'No catalog items match your search filter.'}
            </p>
            {materials.length === 0 && (
              <button
                type="button"
                onClick={openAddModal}
                className="mt-4 h-9 px-4 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
              >
                Add First Material
              </button>
            )}
          </div>
        )}
      </div>

      {/* Add / Edit Material Modal */}
      {modalState && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="material-modal-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <h3 id="material-modal-title" className="text-base font-semibold text-[#0F172A]">
                {modalState.id ? 'Edit Material' : 'Add Material'}
              </h3>
              <button
                type="button"
                onClick={() => setModalState(null)}
                aria-label="Close modal"
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitModal} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="mat-name"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Material Name <span className="text-red-600">*</span>
                </label>
                <input
                  id="mat-name"
                  type="text"
                  required
                  value={modalState.name}
                  onChange={(e) =>
                    setModalState((prev) => (prev ? { ...prev, name: e.target.value } : null))
                  }
                  placeholder="e.g. Portland Cement (Type 1)"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="mat-specs"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Default Specs / Description
                </label>
                <input
                  id="mat-specs"
                  type="text"
                  value={modalState.specs}
                  onChange={(e) =>
                    setModalState((prev) => (prev ? { ...prev, specs: e.target.value } : null))
                  }
                  placeholder="Dimensions, grade, brand..."
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="mat-unit"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Unit
                  </label>
                  <input
                    id="mat-unit"
                    type="text"
                    list="catalog-units"
                    value={modalState.unit}
                    onChange={(e) =>
                      setModalState((prev) => (prev ? { ...prev, unit: e.target.value } : null))
                    }
                    placeholder="pcs"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                  <datalist id="catalog-units">
                    {COMMON_UNITS.map((u) => (
                      <option key={u} value={u} />
                    ))}
                  </datalist>
                </div>

                <div>
                  <label
                    htmlFor="mat-price"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Default Unit Price (₱)
                  </label>
                  <input
                    id="mat-price"
                    type="number"
                    min="0"
                    step="0.01"
                    value={modalState.unitPrice}
                    onChange={(e) =>
                      setModalState((prev) =>
                        prev ? { ...prev, unitPrice: e.target.value } : null
                      )
                    }
                    className="w-full h-9 px-3 text-sm text-right bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
              </div>

              {formError && (
                <div className="text-xs text-red-700 bg-red-50 border border-red-200 rounded-md px-3 py-2">
                  {formError}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalState(null)}
                  className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="h-9 px-4 text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
                >
                  {modalState.id ? 'Save Changes' : 'Add Material'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-mat-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-sm w-full p-6 space-y-4">
            <div>
              <h3 id="delete-mat-title" className="text-base font-semibold text-[#0F172A]">
                Delete Material
              </h3>
              <p className="text-sm text-slate-600 mt-1">
                Remove{' '}
                <span className="font-medium text-[#0F172A]">{deleteTarget.name}</span> from
                the Material Catalog? Existing saved quotations will not be affected.
              </p>
            </div>
            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setDeleteTarget(null)}
                className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  onDeleteMaterial(deleteTarget.id);
                  setDeleteTarget(null);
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
