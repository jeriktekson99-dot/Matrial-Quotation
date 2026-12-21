import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  ImagePlus,
  LogOut,
  Menu,
  Pencil,
  Settings,
  Trash2,
  X,
} from 'lucide-react';
import { DEFAULT_COMPANY_TITLE } from '../data/defaults';
import { AppView, CompanyProfile } from '../types/quotation';

interface HeaderProps {
  companyProfile: CompanyProfile;
  onUpdateCompanyProfile: (profile: CompanyProfile) => void;
  activeView: AppView;
  onSelectView: (view: AppView) => void;
  onSignOut: () => void;
}

const NAV_ITEMS: Array<{ id: AppView; label: string }> = [
  { id: 'builder', label: 'New Quotation' },
  { id: 'history', label: 'Quotation History' },
  { id: 'customers', label: 'Customers' },
  { id: 'catalog', label: 'Material Catalog' },
  { id: 'calendar', label: 'Calendar' },
];

const ACCEPTED_LOGO_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/jpg',
  'image/svg+xml',
  'image/webp',
]);

const MAX_LOGO_FILE_BYTES = 5 * 1024 * 1024;
const MAX_LOGO_DIMENSION = 480;

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Could not read the selected file.'));
      }
    };
    reader.onerror = () => reject(new Error('Failed to read the selected file.'));
    reader.readAsDataURL(file);
  });
}

async function processLogoFile(file: File): Promise<string> {
  const isAcceptedMime = ACCEPTED_LOGO_TYPES.has(file.type.toLowerCase());
  const isAcceptedExt = /\.(png|jpe?g|svg|webp)$/i.test(file.name);
  if (!isAcceptedMime && !isAcceptedExt) {
    throw new Error('Please upload a PNG, JPG, SVG, or WebP image file.');
  }
  if (file.size > MAX_LOGO_FILE_BYTES) {
    throw new Error('Logo image must be 5 MB or smaller.');
  }

  const rawDataUrl = await readFileAsDataUrl(file);

  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const naturalW = img.naturalWidth || 360;
      const naturalH = img.naturalHeight || 180;
      const scale = Math.min(
        1,
        MAX_LOGO_DIMENSION / Math.max(naturalW, naturalH)
      );
      const targetW = Math.max(1, Math.round(naturalW * scale));
      const targetH = Math.max(1, Math.round(naturalH * scale));

      const canvas = document.createElement('canvas');
      canvas.width = targetW;
      canvas.height = targetH;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        if (file.type === 'image/png' || file.type === 'image/jpeg') {
          resolve(rawDataUrl);
          return;
        }
        reject(new Error('Unable to process logo image in this browser.'));
        return;
      }

      ctx.clearRect(0, 0, targetW, targetH);
      ctx.drawImage(img, 0, 0, targetW, targetH);

      const isJpeg =
        file.type.toLowerCase() === 'image/jpeg' ||
        file.type.toLowerCase() === 'image/jpg';
      const converted = isJpeg
        ? canvas.toDataURL('image/jpeg', 0.92)
        : canvas.toDataURL('image/png');
      resolve(converted);
    };
    img.onerror = () => {
      reject(new Error('Invalid or corrupted image file.'));
    };
    img.src = rawDataUrl;
  });
}

export const Header: React.FC<HeaderProps> = ({
  companyProfile,
  onUpdateCompanyProfile,
  activeView,
  onSelectView,
  onSignOut,
}) => {
  const [isEditingTitle, setIsEditingTitle] = useState(false);
  const [draftTitle, setDraftTitle] = useState(companyProfile.name);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [settingsDraft, setSettingsDraft] = useState<CompanyProfile>(companyProfile);
  const [logoError, setLogoError] = useState('');
  const [isProcessingLogo, setIsProcessingLogo] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);

  const inputRef = useRef<HTMLInputElement>(null);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const mobileMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setDraftTitle(companyProfile.name);
    setSettingsDraft(companyProfile);
  }, [companyProfile]);

  useEffect(() => {
    if (isEditingTitle && inputRef.current) {
      inputRef.current.focus();
      inputRef.current.select();
    }
  }, [isEditingTitle]);

  useEffect(() => {
    if (!isMobileMenuOpen) return;

    const handleClickOutside = (event: MouseEvent) => {
      if (
        mobileMenuRef.current &&
        !mobileMenuRef.current.contains(event.target as Node)
      ) {
        setIsMobileMenuOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setIsMobileMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isMobileMenuOpen]);

  const commitTitle = () => {
    const trimmed = draftTitle.trim() || DEFAULT_COMPANY_TITLE;
    onUpdateCompanyProfile({
      ...companyProfile,
      name: trimmed,
    });
    setDraftTitle(trimmed);
    setIsEditingTitle(false);
  };

  const cancelEdit = () => {
    setDraftTitle(companyProfile.name);
    setIsEditingTitle(false);
  };

  const handleLogoFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setLogoError('');
    setIsProcessingLogo(true);
    try {
      const normalizedDataUrl = await processLogoFile(file);
      setSettingsDraft((prev) => ({
        ...prev,
        logoUrl: normalizedDataUrl,
      }));
    } catch (err) {
      setLogoError(
        err instanceof Error ? err.message : 'Unable to upload logo image.'
      );
    } finally {
      setIsProcessingLogo(false);
    }
  };

  const handleRemoveLogo = () => {
    setLogoError('');
    setSettingsDraft((prev) => ({
      ...prev,
      logoUrl: '',
    }));
  };

  const handleSaveSettings = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateCompanyProfile({
      ...settingsDraft,
      name: settingsDraft.name.trim() || DEFAULT_COMPANY_TITLE,
      logoUrl: settingsDraft.logoUrl?.trim() || '',
      address: settingsDraft.address.trim(),
      phone: settingsDraft.phone.trim(),
      website: settingsDraft.website.trim(),
      email: settingsDraft.email.trim(),
      preparedByName: settingsDraft.preparedByName.trim() || 'Admin Staff',
      preparedByTitle: settingsDraft.preparedByTitle.trim(),
    });
    setIsSettingsOpen(false);
  };

  return (
    <>
      <header className="bg-white border-b border-slate-200 sticky top-0 z-30 w-full">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3 md:gap-6 flex-nowrap overflow-x-hidden">
          <div className="flex items-center gap-2 min-w-0 flex-1 md:flex-initial">
            {isEditingTitle ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  commitTitle();
                }}
                className="flex items-center gap-1.5 min-w-0 max-w-full"
              >
                <input
                  ref={inputRef}
                  type="text"
                  value={draftTitle}
                  onChange={(e) => setDraftTitle(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                      e.preventDefault();
                      cancelEdit();
                    }
                  }}
                  placeholder={DEFAULT_COMPANY_TITLE}
                  aria-label="Company title"
                  className="h-9 min-w-0 w-36 sm:w-52 px-2.5 text-sm font-semibold text-[#0F172A] bg-white border border-[#2563EB] rounded focus:outline-none focus:ring-2 focus:ring-[#2563EB]/20"
                />
                <button
                  type="submit"
                  aria-label="Save company title"
                  title="Save title"
                  className="h-9 w-9 inline-flex items-center justify-center text-white bg-[#0F172A] hover:bg-slate-800 rounded transition-colors cursor-pointer shrink-0"
                >
                  <Check className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={cancelEdit}
                  aria-label="Cancel editing company title"
                  title="Cancel"
                  className="h-9 w-9 inline-flex items-center justify-center text-slate-500 hover:text-[#0F172A] hover:bg-[#F8FAFC] border border-slate-200 rounded transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </form>
            ) : (
              <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
                {companyProfile.logoUrl && (
                  <img
                    src={companyProfile.logoUrl}
                    alt=""
                    className="h-7 w-auto max-w-[80px] sm:max-w-[100px] object-contain shrink-0"
                  />
                )}
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(true)}
                  title="Click to edit company title"
                  className="text-sm sm:text-base font-semibold text-[#0F172A] whitespace-nowrap truncate hover:text-[#2563EB] transition-colors cursor-pointer text-left min-w-0"
                >
                  {companyProfile.name || DEFAULT_COMPANY_TITLE}
                </button>
                <button
                  type="button"
                  onClick={() => setIsEditingTitle(true)}
                  aria-label="Edit company title"
                  title="Edit company title"
                  className="h-9 w-9 sm:h-7 sm:w-7 inline-flex items-center justify-center text-slate-400 hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded transition-colors cursor-pointer shrink-0"
                >
                  <Pencil className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLogoError('');
                    setSettingsDraft(companyProfile);
                    setIsMobileMenuOpen(false);
                    setIsSettingsOpen(true);
                  }}
                  aria-label="Company logo and PDF header settings"
                  title="Company Logo & PDF Settings"
                  className="h-9 w-9 sm:h-7 sm:w-7 inline-flex items-center justify-center text-slate-400 hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded transition-colors cursor-pointer shrink-0"
                >
                  <Settings className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>

          {/* Desktop Navigation (>= 768px) */}
          <nav
            aria-label="Primary Navigation"
            className="hidden md:flex items-center md:gap-1 lg:gap-2 shrink-0 flex-nowrap"
          >
            {NAV_ITEMS.map((item) => {
              const isActive = activeView === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectView(item.id)}
                  className={`md:px-2.5 lg:px-4 py-2 text-xs lg:text-sm font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    isActive
                      ? 'bg-[#0F172A] text-white'
                      : 'text-slate-600 hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}

            <div className="h-5 w-px bg-slate-200 mx-1 lg:mx-2 shrink-0" aria-hidden="true" />

            <button
              type="button"
              onClick={onSignOut}
              title="Sign out"
              className="md:px-2.5 lg:px-3 py-2 text-xs lg:text-sm font-medium text-slate-500 hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md transition-colors flex items-center gap-1.5 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden lg:inline">Sign Out</span>
            </button>
          </nav>

          {/* Mobile Right-Side Hamburger Toggle (< 768px) */}
          <div ref={mobileMenuRef} className="md:hidden shrink-0">
            <button
              type="button"
              onClick={() => setIsMobileMenuOpen((prev) => !prev)}
              aria-label={isMobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={isMobileMenuOpen}
              aria-controls="mobile-primary-nav"
              className={`h-10 w-10 inline-flex items-center justify-center rounded-md border transition-colors cursor-pointer ${
                isMobileMenuOpen
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-[#262626] border-slate-200 hover:bg-[#F8FAFC]'
              }`}
            >
              {isMobileMenuOpen ? (
                <X className="w-5 h-5" />
              ) : (
                <Menu className="w-5 h-5" />
              )}
            </button>

            {isMobileMenuOpen && (
              <nav
                id="mobile-primary-nav"
                aria-label="Mobile Primary Navigation"
                className="absolute right-4 top-[68px] z-40 w-60 bg-white border border-slate-200 rounded-lg shadow-md p-1.5 space-y-1"
              >
                {NAV_ITEMS.map((item) => {
                  const isActive = activeView === item.id;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        onSelectView(item.id);
                        setIsMobileMenuOpen(false);
                      }}
                      className={`w-full min-h-[40px] px-3 py-2 text-left text-sm font-medium rounded-md transition-colors flex items-center justify-between cursor-pointer ${
                        isActive
                          ? 'bg-[#262626] text-white'
                          : 'text-slate-700 hover:text-[#0F172A] hover:bg-[#F8FAFC]'
                      }`}
                    >
                      <span>{item.label}</span>
                    </button>
                  );
                })}

                <div className="my-1 border-t border-slate-200" aria-hidden="true" />

                <button
                  type="button"
                  onClick={() => {
                    setIsMobileMenuOpen(false);
                    onSignOut();
                  }}
                  className="w-full min-h-[40px] px-3 py-2 text-left text-sm font-medium text-slate-600 hover:text-[#0F172A] hover:bg-[#F8FAFC] rounded-md transition-colors flex items-center gap-2 cursor-pointer"
                >
                  <LogOut className="w-4 h-4" />
                  <span>Sign Out</span>
                </button>
              </nav>
            )}
          </div>
        </div>
      </header>

      {isSettingsOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="company-settings-title"
        >
          <div className="bg-white border border-slate-200 rounded-lg max-w-lg w-full p-6 max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-4 border-b border-slate-200">
              <div>
                <h2
                  id="company-settings-title"
                  className="text-base font-semibold text-[#0F172A]"
                >
                  Company &amp; PDF Header Settings
                </h2>
                <p className="text-xs text-slate-500 mt-0.5">
                  Configure your logo, company details, and signatory for exported A4 PDFs.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSettingsOpen(false)}
                aria-label="Close settings"
                className="text-slate-400 hover:text-slate-600 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveSettings} className="mt-4 space-y-4">
              {/* Company Logo Upload & Preview */}
              <div className="bg-[#F8FAFC] border border-slate-200 rounded-md p-3.5 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="text-xs font-medium text-slate-700">
                      Company Logo
                    </div>
                    <p className="text-[11px] text-slate-500">
                      PNG, JPG, SVG, or WebP (PNG/JPG recommended). Placed left of Company Name on PDFs.
                    </p>
                  </div>
                </div>

                {settingsDraft.logoUrl && (
                  <div className="bg-white border border-slate-200 rounded px-3 py-2.5 flex items-center gap-3">
                    <img
                      src={settingsDraft.logoUrl}
                      alt="Company logo preview"
                      className="h-10 w-auto max-w-[140px] object-contain shrink-0"
                    />
                    <span className="text-sm font-semibold text-[#0F172A] truncate">
                      {settingsDraft.name.trim() || DEFAULT_COMPANY_TITLE}
                    </span>
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    ref={logoInputRef}
                    type="file"
                    accept=".png,.jpg,.jpeg,.svg,.webp,image/png,image/jpeg,image/svg+xml,image/webp"
                    onChange={(e) => void handleLogoFileChange(e)}
                    className="hidden"
                  />
                  <button
                    type="button"
                    disabled={isProcessingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="h-8 px-3 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 disabled:opacity-60 rounded transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ImagePlus className="w-3.5 h-3.5" />
                    <span>
                      {isProcessingLogo
                        ? 'Processing...'
                        : settingsDraft.logoUrl
                          ? 'Change Logo'
                          : 'Upload Logo'}
                    </span>
                  </button>

                  {settingsDraft.logoUrl && (
                    <button
                      type="button"
                      onClick={handleRemoveLogo}
                      className="h-8 px-3 text-xs font-medium text-red-600 bg-white border border-slate-200 hover:bg-red-50 hover:border-red-200 rounded transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Remove Logo</span>
                    </button>
                  )}
                </div>

                {logoError && (
                  <p role="alert" className="text-xs text-red-600">
                    {logoError}
                  </p>
                )}
              </div>

              <div>
                <label
                  htmlFor="setting-company-name"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Company Name
                </label>
                <input
                  id="setting-company-name"
                  type="text"
                  value={settingsDraft.name}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, name: e.target.value }))
                  }
                  placeholder={DEFAULT_COMPANY_TITLE}
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="setting-company-address"
                  className="block text-xs font-medium text-slate-700 mb-1.5"
                >
                  Office Address
                </label>
                <input
                  id="setting-company-address"
                  type="text"
                  value={settingsDraft.address}
                  onChange={(e) =>
                    setSettingsDraft((prev) => ({ ...prev, address: e.target.value }))
                  }
                  placeholder="Office street, city, postal code"
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label
                    htmlFor="setting-company-phone"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Direct Inquiry Contact #
                  </label>
                  <input
                    id="setting-company-phone"
                    type="text"
                    value={settingsDraft.phone}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, phone: e.target.value }))
                    }
                    placeholder="+63 917 000 0000"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setting-company-website"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Website URL
                  </label>
                  <input
                    id="setting-company-website"
                    type="text"
                    value={settingsDraft.website}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({ ...prev, website: e.target.value }))
                    }
                    placeholder="www.company.ph"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200">
                <div>
                  <label
                    htmlFor="setting-prepared-name"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Prepared By (Name)
                  </label>
                  <input
                    id="setting-prepared-name"
                    type="text"
                    value={settingsDraft.preparedByName}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        preparedByName: e.target.value,
                      }))
                    }
                    placeholder="Admin Staff"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="setting-prepared-title"
                    className="block text-xs font-medium text-slate-700 mb-1.5"
                  >
                    Prepared By (Title)
                  </label>
                  <input
                    id="setting-prepared-title"
                    type="text"
                    value={settingsDraft.preparedByTitle}
                    onChange={(e) =>
                      setSettingsDraft((prev) => ({
                        ...prev,
                        preparedByTitle: e.target.value,
                      }))
                    }
                    placeholder="Sales Engineer"
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setIsSettingsOpen(false)}
                  className="h-9 px-4 text-sm font-medium text-slate-700 bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isProcessingLogo}
                  className="h-9 px-4 text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  Save Settings
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
