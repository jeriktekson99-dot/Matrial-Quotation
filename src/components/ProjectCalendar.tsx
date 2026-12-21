import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Calendar as CalendarIcon,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  ExternalLink,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  CalendarEntry,
  CalendarEntryStatus,
  CompanyProfile,
  Quotation,
} from '../types/quotation';
import { createUid, formatDisplayDate, getTodayIsoDate } from '../utils/format';
import { openQuotationPdfInNewTab } from '../utils/pdfExport';

interface ProjectCalendarProps {
  entries: CalendarEntry[];
  quotations: Quotation[];
  companyProfile: CompanyProfile;
  onSaveEntry: (entry: CalendarEntry) => Promise<void>;
  onDeleteEntry: (entryId: string) => Promise<void>;
}

type CalendarFilter = 'all' | 'priority' | 'in_progress' | 'completed';

type DurationLevel = 'good' | 'priority' | 'completed';

interface ComputedEntryInfo {
  entry: CalendarEntry;
  linkedQuote: Quotation | null;
  completedDate: string | null;
  daysInProgress: number;
  level: DurationLevel;
  badgeText: string;
}

type DateRelation = 'started' | 'scheduled' | 'active' | 'completed_on';

interface EntryDraft {
  entryDate: string;
  title: string;
  quotationId: string;
  status: CalendarEntryStatus;
  notes: string;
}

const WEEKDAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MS_PER_DAY = 24 * 60 * 60 * 1000;

function parseIsoDateLocal(isoDate: string): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(isoDate.trim());
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (Number.isNaN(date.getTime())) return null;
  return date;
}

function getLocalDateOnly(value?: string | null): Date {
  if (value) {
    const asIso = parseIsoDateLocal(value.slice(0, 10));
    if (asIso) return asIso;
    const parsed = new Date(value);
    if (!Number.isNaN(parsed.getTime())) {
      return new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
    }
  }
  const now = new Date();
  return new Date(now.getFullYear(), now.getMonth(), now.getDate());
}

function toIsoDateString(year: number, monthIndex: number, day: number): string {
  return `${year}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getDaysInProgress(
  startDateIso: string,
  status: CalendarEntryStatus,
  completedAt?: string | null
): number {
  const start = parseIsoDateLocal(startDateIso);
  if (!start) return 0;

  const end =
    status === 'completed' && completedAt
      ? getLocalDateOnly(completedAt)
      : getLocalDateOnly();

  const startUtc = Date.UTC(
    start.getFullYear(),
    start.getMonth(),
    start.getDate()
  );
  const endUtc = Date.UTC(end.getFullYear(), end.getMonth(), end.getDate());
  const diffDays = Math.floor((endUtc - startUtc) / MS_PER_DAY);
  if (diffDays < 0) return 0;
  return diffDays + 1;
}

function resolveEntryInfo(
  entry: CalendarEntry,
  quotationMap: Map<string, Quotation>
): ComputedEntryInfo {
  const linkedQuote = entry.quotationId
    ? quotationMap.get(entry.quotationId) ?? null
    : null;
  const daysInProgress = getDaysInProgress(
    entry.entryDate,
    entry.status,
    entry.completedAt
  );

  let level: DurationLevel;
  let badgeText: string;

  if (entry.status === 'completed') {
    level = 'completed';
    badgeText =
      daysInProgress > 0 ? `Completed • ${daysInProgress}d` : 'Completed';
  } else if (daysInProgress >= 3) {
    level = 'priority';
    badgeText = `Priority • ${daysInProgress}d`;
  } else {
    level = 'good';
    badgeText =
      daysInProgress > 0 ? `Good • ${daysInProgress}d` : 'Good • 0d';
  }

  const completedDate =
    entry.status === 'completed' && entry.completedAt
      ? (() => {
          const d = getLocalDateOnly(entry.completedAt);
          return toIsoDateString(d.getFullYear(), d.getMonth(), d.getDate());
        })()
      : null;

  return {
    entry,
    linkedQuote,
    completedDate,
    daysInProgress,
    level,
    badgeText,
  };
}

function getDateRelation(
  info: ComputedEntryInfo,
  dateIso: string,
  todayIso: string
): DateRelation | null {
  if (info.entry.entryDate === dateIso) {
    return dateIso > todayIso ? 'scheduled' : 'started';
  }
  if (info.entry.status === 'completed' && info.completedDate === dateIso) {
    return 'completed_on';
  }
  if (
    info.entry.status === 'in_progress' &&
    info.entry.entryDate < dateIso &&
    dateIso <= todayIso
  ) {
    return 'active';
  }
  if (
    info.entry.status === 'completed' &&
    info.completedDate &&
    info.entry.entryDate < dateIso &&
    dateIso < info.completedDate
  ) {
    return 'active';
  }
  return null;
}

function getRelationLabel(relation: DateRelation): string {
  switch (relation) {
    case 'scheduled':
      return 'Scheduled';
    case 'started':
      return 'Started';
    case 'completed_on':
      return 'Completed';
    case 'active':
      return 'Active';
  }
}

function getPillClasses(level: DurationLevel): string {
  switch (level) {
    case 'priority':
      return 'bg-red-50 border-red-200 text-red-800 hover:bg-red-100/80';
    case 'good':
      return 'bg-emerald-50 border-emerald-200 text-emerald-800 hover:bg-emerald-100/80';
    case 'completed':
      return 'bg-emerald-50 border-emerald-300 text-emerald-800 hover:bg-emerald-100/80';
  }
}

function getDotClasses(level: DurationLevel): string {
  switch (level) {
    case 'priority':
      return 'bg-red-500';
    case 'good':
      return 'bg-emerald-500';
    case 'completed':
      return 'bg-emerald-600';
  }
}

function getStatusBadgeClasses(level: DurationLevel): string {
  switch (level) {
    case 'priority':
      return 'bg-red-50 border-red-200 text-red-700';
    case 'good':
      return 'bg-emerald-50 border-emerald-200 text-emerald-700';
    case 'completed':
      return 'bg-emerald-50 border-emerald-300 text-emerald-700';
  }
}

function formatQuoteOptionLabel(quote: Quotation): string {
  const title =
    quote.documentTitle?.trim() ||
    quote.customerName?.trim() ||
    'Untitled Quote';
  const customer = quote.customerName?.trim();
  if (customer && title !== customer) {
    return `${quote.quoteNumber} — ${title} (${customer})`;
  }
  return `${quote.quoteNumber} — ${title}`;
}

export const ProjectCalendar: React.FC<ProjectCalendarProps> = ({
  entries,
  quotations,
  companyProfile,
  onSaveEntry,
  onDeleteEntry,
}) => {
  const todayIso = getTodayIsoDate();
  const [viewDate, setViewDate] = useState<Date>(() => {
    const now = new Date();
    return new Date(now.getFullYear(), now.getMonth(), 1);
  });
  const viewYear = viewDate.getFullYear();
  const viewMonth = viewDate.getMonth();
  const [selectedDateIso, setSelectedDateIso] = useState<string>(todayIso);
  const [filter, setFilter] = useState<CalendarFilter>('all');

  // Drag-and-Drop Reschedule & Toast State
  const [draggedEntryId, setDraggedEntryId] = useState<string | null>(null);
  const [dragOverDateIso, setDragOverDateIso] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState('');
  const [toastLink, setToastLink] = useState<{ url: string; label: string } | null>(
    null
  );
  const toastTimerRef = useRef<number | null>(null);
  const fallbackBlobUrlRef = useRef<string | null>(null);
  const fallbackRevokeTimerRef = useRef<number | null>(null);

  // Add Entry Modal State
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [addDraft, setAddDraft] = useState<EntryDraft>({
    entryDate: todayIso,
    title: '',
    quotationId: '',
    status: 'in_progress',
    notes: '',
  });
  const [addError, setAddError] = useState('');

  // Detail / Edit Modal State
  const [selectedEntryId, setSelectedEntryId] = useState<string | null>(null);
  const [rescheduleDate, setRescheduleDate] = useState<string>('');
  const [editDraft, setEditDraft] = useState<EntryDraft>({
    entryDate: todayIso,
    title: '',
    quotationId: '',
    status: 'in_progress',
    notes: '',
  });
  const [editError, setEditError] = useState('');
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const revokeFallbackBlobUrl = () => {
    if (fallbackRevokeTimerRef.current !== null) {
      window.clearTimeout(fallbackRevokeTimerRef.current);
      fallbackRevokeTimerRef.current = null;
    }
    if (fallbackBlobUrlRef.current) {
      URL.revokeObjectURL(fallbackBlobUrlRef.current);
      fallbackBlobUrlRef.current = null;
    }
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
      revokeFallbackBlobUrl();
    };
  }, []);

  const dismissToast = () => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
      toastTimerRef.current = null;
    }
    setToastMessage('');
    setToastLink(null);
    revokeFallbackBlobUrl();
  };

  const showToast = (
    message: string,
    options?: {
      link?: { url: string; label: string };
      durationMs?: number;
    }
  ) => {
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    if (!options?.link) {
      revokeFallbackBlobUrl();
    }
    setToastMessage(message);
    setToastLink(options?.link ?? null);
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage('');
      setToastLink(null);
      toastTimerRef.current = null;
      if (options?.link) {
        // Keep the URL valid for a brief moment after toast auto-dismiss
        fallbackRevokeTimerRef.current = window.setTimeout(() => {
          revokeFallbackBlobUrl();
        }, 15_000);
      }
    }, options?.durationMs ?? 3500);
  };

  const handleOpenQuoteInNewTab = (quote: Quotation) => {
    const result = openQuotationPdfInNewTab(quote, companyProfile);
    if (!result) {
      showToast('Unable to generate PDF for this quotation.');
      return;
    }
    if (!result.opened && result.fallbackUrl) {
      revokeFallbackBlobUrl();
      fallbackBlobUrlRef.current = result.fallbackUrl;
      fallbackRevokeTimerRef.current = window.setTimeout(() => {
        revokeFallbackBlobUrl();
      }, 60_000);
      showToast(
        `Pop-up blocked for ${result.filename}. Use the link to open it.`,
        {
          link: { url: result.fallbackUrl, label: 'Open PDF' },
          durationMs: 12_000,
        }
      );
    }
  };

  const quotationMap = useMemo(() => {
    const map = new Map<string, Quotation>();
    for (const q of quotations) {
      map.set(q.id, q);
    }
    return map;
  }, [quotations]);

  const sortedQuotations = useMemo(
    () =>
      [...quotations].sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      ),
    [quotations]
  );

  const entryInfos = useMemo(
    () => entries.map((entry) => resolveEntryInfo(entry, quotationMap)),
    [entries, quotationMap]
  );

  const filteredInfos = useMemo(() => {
    if (filter === 'priority') {
      return entryInfos.filter((info) => info.level === 'priority');
    }
    if (filter === 'in_progress') {
      return entryInfos.filter((info) => info.entry.status === 'in_progress');
    }
    if (filter === 'completed') {
      return entryInfos.filter((info) => info.entry.status === 'completed');
    }
    return entryInfos;
  }, [entryInfos, filter]);

  const activeByDate = useMemo(() => {
    const map = new Map<string, number>();
    for (const info of filteredInfos) {
      if (info.entry.status !== 'in_progress') continue;
      if (info.entry.entryDate >= todayIso) continue;
      const start = parseIsoDateLocal(info.entry.entryDate);
      const end = parseIsoDateLocal(todayIso);
      if (!start || !end) continue;

      const windowStart = new Date(viewYear, viewMonth, -6);
      const windowEnd = new Date(viewYear, viewMonth + 1, 7);
      const iterStart =
        start > windowStart
          ? new Date(start.getFullYear(), start.getMonth(), start.getDate() + 1)
          : windowStart;
      const iterEnd = end < windowEnd ? end : windowEnd;

      const cursor = new Date(
        iterStart.getFullYear(),
        iterStart.getMonth(),
        iterStart.getDate()
      );
      while (cursor <= iterEnd) {
        const iso = toIsoDateString(
          cursor.getFullYear(),
          cursor.getMonth(),
          cursor.getDate()
        );
        if (iso > info.entry.entryDate && iso <= todayIso) {
          map.set(iso, (map.get(iso) || 0) + 1);
        }
        cursor.setDate(cursor.getDate() + 1);
      }
    }
    return map;
  }, [filteredInfos, todayIso, viewYear, viewMonth]);

  const selectedDateEntries = useMemo(() => {
    const items: Array<{ info: ComputedEntryInfo; relation: DateRelation }> = [];
    for (const info of filteredInfos) {
      const relation = getDateRelation(info, selectedDateIso, todayIso);
      if (relation) {
        items.push({ info, relation });
      }
    }
    const levelRank: Record<DurationLevel, number> = {
      priority: 0,
      good: 1,
      completed: 2,
    };
    const relationRank: Record<DateRelation, number> = {
      started: 0,
      scheduled: 1,
      active: 2,
      completed_on: 3,
    };
    return items.sort((a, b) => {
      if (levelRank[a.info.level] !== levelRank[b.info.level]) {
        return levelRank[a.info.level] - levelRank[b.info.level];
      }
      if (relationRank[a.relation] !== relationRank[b.relation]) {
        return relationRank[a.relation] - relationRank[b.relation];
      }
      return a.info.entry.title.localeCompare(b.info.entry.title);
    });
  }, [filteredInfos, selectedDateIso, todayIso]);

  const entriesByDate = useMemo(() => {
    const map = new Map<string, ComputedEntryInfo[]>();
    for (const info of filteredInfos) {
      const existing = map.get(info.entry.entryDate) || [];
      existing.push(info);
      map.set(info.entry.entryDate, existing);
    }
    for (const [dateKey, list] of map.entries()) {
      map.set(
        dateKey,
        [...list].sort((a, b) => {
          const rank: Record<DurationLevel, number> = {
            priority: 0,
            good: 1,
            completed: 2,
          };
          if (rank[a.level] !== rank[b.level]) return rank[a.level] - rank[b.level];
          return a.entry.title.localeCompare(b.entry.title);
        })
      );
    }
    return map;
  }, [filteredInfos]);

  const calendarCells = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1);
    const startWeekday = firstDayOfMonth.getDay();
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate();

    const cells: Array<{
      dateIso: string;
      dayNumber: number;
      inCurrentMonth: boolean;
    }> = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const prevDate = new Date(viewYear, viewMonth - 1, daysInPrevMonth - i);
      cells.push({
        dateIso: toIsoDateString(
          prevDate.getFullYear(),
          prevDate.getMonth(),
          prevDate.getDate()
        ),
        dayNumber: prevDate.getDate(),
        inCurrentMonth: false,
      });
    }

    for (let day = 1; day <= daysInMonth; day++) {
      cells.push({
        dateIso: toIsoDateString(viewYear, viewMonth, day),
        dayNumber: day,
        inCurrentMonth: true,
      });
    }

    const remainder = cells.length % 7;
    if (remainder !== 0) {
      const needed = 7 - remainder;
      for (let day = 1; day <= needed; day++) {
        const nextDate = new Date(viewYear, viewMonth + 1, day);
        cells.push({
          dateIso: toIsoDateString(
            nextDate.getFullYear(),
            nextDate.getMonth(),
            nextDate.getDate()
          ),
          dayNumber: nextDate.getDate(),
          inCurrentMonth: false,
        });
      }
    }

    return cells;
  }, [viewYear, viewMonth]);

  const selectedInfo = useMemo(
    () => entryInfos.find((info) => info.entry.id === selectedEntryId) || null,
    [entryInfos, selectedEntryId]
  );

  const monthYearLabel = useMemo(
    () =>
      viewDate.toLocaleDateString('en-US', {
        month: 'long',
        year: 'numeric',
      }),
    [viewDate]
  );

  const selectedDateHeading = useMemo(() => {
    const parsed = parseIsoDateLocal(selectedDateIso);
    if (!parsed) return formatDisplayDate(selectedDateIso);
    return parsed.toLocaleDateString('en-US', {
      weekday: 'long',
      month: 'long',
      day: 'numeric',
      year: 'numeric',
    });
  }, [selectedDateIso]);

  const openAddModal = (dateIso?: string) => {
    const initialDate = dateIso || selectedDateIso || todayIso;
    setSelectedDateIso(initialDate);
    setAddDraft({
      entryDate: initialDate,
      title: '',
      quotationId: '',
      status: 'in_progress',
      notes: '',
    });
    setAddError('');
    setIsAddOpen(true);
  };

  const openEntryModal = (info: ComputedEntryInfo) => {
    setSelectedEntryId(info.entry.id);
    setRescheduleDate(info.entry.entryDate);
    setEditDraft({
      entryDate: info.entry.entryDate,
      title: info.entry.title,
      quotationId: info.entry.quotationId || '',
      status: info.entry.status,
      notes: info.entry.notes || '',
    });
    setEditError('');
    setIsConfirmingDelete(false);
  };

  const closeEntryModal = () => {
    setSelectedEntryId(null);
    setRescheduleDate('');
    setIsConfirmingDelete(false);
    setEditError('');
  };

  const handleRescheduleEntry = async (
    entryId: string,
    targetDateIso: string,
    source: 'modal' | 'drag'
  ) => {
    if (!targetDateIso || !parseIsoDateLocal(targetDateIso) || isSubmitting) return;
    const targetEntry = entries.find((e) => e.id === entryId);
    if (!targetEntry || targetEntry.entryDate === targetDateIso) return;

    const updated: CalendarEntry = {
      ...targetEntry,
      entryDate: targetDateIso,
      updatedAt: new Date().toISOString(),
    };

    setIsSubmitting(true);
    if (source === 'modal') setEditError('');
    try {
      await onSaveEntry(updated);
      const parsed = parseIsoDateLocal(targetDateIso);
      if (parsed) {
        setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
      }
      setSelectedDateIso(targetDateIso);
      if (selectedEntryId === entryId) {
        setRescheduleDate(targetDateIso);
        setEditDraft((prev) => ({ ...prev, entryDate: targetDateIso }));
      }
      showToast(
        `Rescheduled "${targetEntry.title}" to ${formatDisplayDate(targetDateIso)}.`
      );
    } catch {
      if (source === 'modal') {
        setEditError('Failed to reschedule entry. Please try again.');
      } else {
        showToast('Failed to reschedule entry. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSelectDate = (dateIso: string, inCurrentMonth: boolean) => {
    setSelectedDateIso(dateIso);
    if (!inCurrentMonth) {
      const parsed = parseIsoDateLocal(dateIso);
      if (parsed) {
        setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
      }
    }
  };

  const handlePrevMonth = () => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() - 1, 1));
  };

  const handleNextMonth = () => {
    setViewDate((prev) => new Date(prev.getFullYear(), prev.getMonth() + 1, 1));
  };

  const handleJumpToDate = (dateIso: string) => {
    const parsed = parseIsoDateLocal(dateIso);
    if (!parsed) return;
    setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
    setSelectedDateIso(dateIso);
  };

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = addDraft.title.trim();
    if (!addDraft.entryDate || !parseIsoDateLocal(addDraft.entryDate)) {
      setAddError('Please select a valid start date.');
      return;
    }
    if (!trimmedTitle) {
      setAddError('Please enter a title or project name.');
      return;
    }
    if (isSubmitting) return;

    const now = new Date().toISOString();
    const newEntry: CalendarEntry = {
      id: createUid('cal'),
      title: trimmedTitle,
      entryDate: addDraft.entryDate,
      quotationId: addDraft.quotationId || null,
      status: addDraft.status,
      notes: addDraft.notes.trim(),
      completedAt: addDraft.status === 'completed' ? now : null,
      createdAt: now,
      updatedAt: now,
    };

    setIsSubmitting(true);
    setAddError('');
    try {
      await onSaveEntry(newEntry);
      const parsed = parseIsoDateLocal(newEntry.entryDate);
      if (parsed) {
        setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
      }
      setSelectedDateIso(newEntry.entryDate);
      setIsAddOpen(false);
    } catch {
      setAddError('Failed to save calendar entry. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleUpdateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedInfo || isSubmitting) return;
    const trimmedTitle = editDraft.title.trim();
    if (!editDraft.entryDate || !parseIsoDateLocal(editDraft.entryDate)) {
      setEditError('Please select a valid start date.');
      return;
    }
    if (!trimmedTitle) {
      setEditError('Please enter a title or project name.');
      return;
    }

    const now = new Date().toISOString();
    const nextCompletedAt =
      editDraft.status === 'completed'
        ? selectedInfo.entry.completedAt || now
        : null;

    const updated: CalendarEntry = {
      ...selectedInfo.entry,
      title: trimmedTitle,
      entryDate: editDraft.entryDate,
      quotationId: editDraft.quotationId || null,
      status: editDraft.status,
      notes: editDraft.notes.trim(),
      completedAt: nextCompletedAt,
      updatedAt: now,
    };

    setIsSubmitting(true);
    setEditError('');
    try {
      await onSaveEntry(updated);
      const parsed = parseIsoDateLocal(updated.entryDate);
      if (parsed) {
        setViewDate(new Date(parsed.getFullYear(), parsed.getMonth(), 1));
      }
      setSelectedDateIso(updated.entryDate);
      setRescheduleDate(updated.entryDate);
      if (updated.entryDate !== selectedInfo.entry.entryDate) {
        showToast(
          `Rescheduled "${updated.title}" to ${formatDisplayDate(updated.entryDate)}.`
        );
      }
    } catch {
      setEditError('Failed to update calendar entry. Please try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleQuickToggleStatus = async (nextStatus: CalendarEntryStatus) => {
    if (!selectedInfo || isSubmitting) return;
    const now = new Date().toISOString();
    const updated: CalendarEntry = {
      ...selectedInfo.entry,
      status: nextStatus,
      completedAt:
        nextStatus === 'completed'
          ? selectedInfo.entry.completedAt || now
          : null,
      updatedAt: now,
    };
    setEditDraft((prev) => ({ ...prev, status: nextStatus }));
    setIsSubmitting(true);
    setEditError('');
    try {
      await onSaveEntry(updated);
    } catch {
      setEditError('Failed to update entry status.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!selectedInfo || isSubmitting) return;
    setIsSubmitting(true);
    setEditError('');
    try {
      await onDeleteEntry(selectedInfo.entry.id);
      closeEntryModal();
    } catch {
      setEditError('Failed to delete calendar entry.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-semibold text-[#0F172A]">Calendar</h1>
          <p className="text-sm text-slate-500 mt-0.5">
            Schedule and track project entries manually across any past, current, or future date.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={handlePrevMonth}
              aria-label="Previous month"
              className="h-9 w-9 inline-flex items-center justify-center bg-white border border-slate-200 hover:bg-[#F8FAFC] text-[#0F172A] rounded-md transition-colors cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span
              aria-live="polite"
              className="min-w-[138px] px-2 text-center text-sm sm:text-base font-semibold text-[#0F172A] tabular-nums whitespace-nowrap"
            >
              {monthYearLabel}
            </span>
            <button
              type="button"
              onClick={handleNextMonth}
              aria-label="Next month"
              className="h-9 w-9 inline-flex items-center justify-center bg-white border border-slate-200 hover:bg-[#F8FAFC] text-[#0F172A] rounded-md transition-colors cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          <input
            type="date"
            aria-label="Jump to date"
            title="Jump to date"
            value={selectedDateIso}
            onChange={(e) => handleJumpToDate(e.target.value)}
            className="h-9 px-2.5 text-xs sm:text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer"
          />

          <select
            aria-label="Filter calendar entries"
            value={filter}
            onChange={(e) => setFilter(e.target.value as CalendarFilter)}
            className="h-9 px-2.5 text-xs sm:text-sm font-medium bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer"
          >
            <option value="all">All</option>
            <option value="priority">Priority Only</option>
            <option value="in_progress">In Progress</option>
            <option value="completed">Completed</option>
          </select>

          <button
            type="button"
            onClick={() => openAddModal(selectedDateIso)}
            className="h-9 px-3.5 text-xs sm:text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors inline-flex items-center gap-1.5 whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>Add Entry</span>
          </button>
        </div>
      </div>

      {/* Monthly Calendar Grid */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <div className="min-w-[840px]">
            <div className="grid grid-cols-7 bg-[#F8FAFC] border-b border-slate-200">
              {WEEKDAY_LABELS.map((day) => (
                <div
                  key={day}
                  className="py-2.5 px-3 text-xs font-semibold text-slate-600 border-r border-slate-200 last:border-r-0"
                >
                  {day}
                </div>
              ))}
            </div>

            <div className="grid grid-cols-7 divide-x divide-slate-200">
              {calendarCells.map((cell, idx) => {
                const isToday = cell.dateIso === todayIso;
                const isSelected = cell.dateIso === selectedDateIso;
                const isDropTarget = dragOverDateIso === cell.dateIso && Boolean(draggedEntryId);
                const cellEntries = entriesByDate.get(cell.dateIso) || [];
                const activeCount = activeByDate.get(cell.dateIso) || 0;
                const isFirstRow = idx < 7;

                return (
                  <div
                    key={cell.dateIso}
                    role="button"
                    tabIndex={0}
                    aria-label={`Select ${formatDisplayDate(cell.dateIso)}`}
                    aria-pressed={isSelected}
                    onClick={() =>
                      handleSelectDate(cell.dateIso, cell.inCurrentMonth)
                    }
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        handleSelectDate(cell.dateIso, cell.inCurrentMonth);
                      }
                    }}
                    onDragOver={(e) => {
                      if (!draggedEntryId) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (dragOverDateIso !== cell.dateIso) {
                        setDragOverDateIso(cell.dateIso);
                      }
                    }}
                    onDragLeave={(e) => {
                      if (!e.currentTarget.contains(e.relatedTarget as Node | null)) {
                        if (dragOverDateIso === cell.dateIso) {
                          setDragOverDateIso(null);
                        }
                      }
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      const droppedId =
                        e.dataTransfer.getData('text/plain') || draggedEntryId;
                      setDragOverDateIso(null);
                      setDraggedEntryId(null);
                      if (droppedId) {
                        void handleRescheduleEntry(droppedId, cell.dateIso, 'drag');
                      }
                    }}
                    className={`group min-h-[118px] p-2 flex flex-col gap-1.5 transition-colors cursor-pointer focus:outline-none focus:ring-2 focus:ring-inset focus:ring-[#2563EB]/40 ${
                      !isFirstRow ? 'border-t border-slate-200' : ''
                    } ${
                      isDropTarget
                        ? 'bg-blue-50 ring-2 ring-inset ring-[#2563EB]'
                        : isSelected
                          ? 'bg-blue-50/40 ring-2 ring-inset ring-[#2563EB]/60'
                          : cell.inCurrentMonth
                            ? 'bg-white hover:bg-[#F8FAFC]'
                            : 'bg-[#F8FAFC]/70 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-xs font-medium tabular-nums inline-flex items-center justify-center ${
                          isToday
                            ? 'w-6 h-6 rounded-full bg-[#0F172A] text-white'
                            : isSelected
                              ? 'w-6 h-6 rounded-full bg-[#2563EB] text-white'
                              : cell.inCurrentMonth
                                ? 'text-[#0F172A]'
                                : 'text-slate-400'
                        }`}
                      >
                        {cell.dayNumber}
                      </span>

                      <div className="flex items-center gap-1">
                        {activeCount > 0 && (
                          <span
                            title={`${activeCount} active in-progress ${
                              activeCount === 1 ? 'entry' : 'entries'
                            } on this date`}
                            className="text-[10px] font-medium text-slate-500 bg-slate-100 border border-slate-200 px-1.5 py-0.5 rounded tabular-nums leading-none"
                          >
                            {activeCount} active
                          </span>
                        )}
                        <button
                          type="button"
                          aria-label={`Add entry on ${formatDisplayDate(cell.dateIso)}`}
                          title={`Add entry on ${formatDisplayDate(cell.dateIso)}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            openAddModal(cell.dateIso);
                          }}
                          className="w-5 h-5 inline-flex items-center justify-center rounded text-slate-400 hover:text-[#0F172A] hover:bg-slate-200/70 opacity-0 group-hover:opacity-100 focus:opacity-100 transition-opacity cursor-pointer"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>

                    <div className="space-y-1">
                      {cellEntries.map((info) => {
                        const isDragging = draggedEntryId === info.entry.id;
                        return (
                          <button
                            key={info.entry.id}
                            type="button"
                            draggable
                            onDragStart={(e) => {
                              setDraggedEntryId(info.entry.id);
                              e.dataTransfer.effectAllowed = 'move';
                              e.dataTransfer.setData('text/plain', info.entry.id);
                            }}
                            onDragEnd={() => {
                              setDraggedEntryId(null);
                              setDragOverDateIso(null);
                            }}
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedDateIso(cell.dateIso);
                              openEntryModal(info);
                            }}
                            title={`${info.entry.title} — ${info.badgeText} (drag to reschedule)`}
                            className={`w-full text-left px-2 py-1 rounded border text-[11px] leading-tight transition-colors cursor-grab active:cursor-grabbing ${
                              isDragging ? 'opacity-50' : ''
                            } ${getPillClasses(info.level)}`}
                          >
                            <div className="flex items-center gap-1.5 min-w-0">
                              {info.level === 'completed' ? (
                                <Check className="w-3 h-3 shrink-0 text-emerald-600" />
                              ) : (
                                <span
                                  className={`w-1.5 h-1.5 rounded-full shrink-0 ${getDotClasses(
                                    info.level
                                  )}`}
                                />
                              )}
                              <span className="font-medium truncate">
                                {info.entry.title}
                              </span>
                            </div>
                            <div className="text-[10px] opacity-85 mt-0.5 pl-3 tabular-nums truncate">
                              {info.badgeText}
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </div>

      {/* Selected Date Entries Panel */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 bg-[#F8FAFC] border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <CalendarIcon className="w-4 h-4 text-slate-500 shrink-0" />
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Selected Date Entries
            </h2>
            <span className="text-sm text-slate-600 tabular-nums">
              — {selectedDateHeading}
            </span>
            {selectedDateIso === todayIso && (
              <span className="px-2 py-0.5 text-[11px] font-medium bg-[#0F172A] text-white rounded">
                Today
              </span>
            )}
          </div>
          <span className="text-xs font-medium text-slate-500 tabular-nums">
            {selectedDateEntries.length}{' '}
            {selectedDateEntries.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {selectedDateEntries.length === 0 ? (
          <div className="py-10 px-6 text-center">
            <CalendarIcon className="w-7 h-7 text-slate-300 mx-auto mb-2.5" />
            <p className="text-sm font-medium text-[#0F172A]">
              No entries on {formatDisplayDate(selectedDateIso)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              {filter === 'all'
                ? 'Click "+ Add Entry" or hover a date cell to schedule a project manually.'
                : 'Try switching the filter to All or select another date on the calendar.'}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-slate-200">
            {selectedDateEntries.map(({ info, relation }) => (
              <li key={info.entry.id}>
                <button
                  type="button"
                  onClick={() => openEntryModal(info)}
                  className="w-full px-5 py-3.5 text-left hover:bg-[#F8FAFC] transition-colors flex flex-col sm:flex-row sm:items-center justify-between gap-3 cursor-pointer"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-sm font-medium text-[#0F172A] truncate">
                        {info.entry.title}
                      </span>
                      <span className="px-1.5 py-0.5 text-[10px] font-medium text-slate-600 bg-slate-100 border border-slate-200 rounded">
                        {getRelationLabel(relation)}
                      </span>
                      {info.linkedQuote && (
                        <span className="text-xs text-slate-500 tabular-nums">
                          {info.linkedQuote.quoteNumber}
                        </span>
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-xs text-slate-500">
                      <span className="tabular-nums">
                        Start: {formatDisplayDate(info.entry.entryDate)}
                      </span>
                      {info.linkedQuote && (
                        <span>
                          Customer:{' '}
                          <span className="text-slate-700">
                            {info.linkedQuote.customerName?.trim() ||
                              'Unnamed Customer'}
                          </span>
                        </span>
                      )}
                      {info.entry.notes && (
                        <span className="truncate max-w-md text-slate-500">
                          {info.entry.notes}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <span
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium border rounded whitespace-nowrap tabular-nums ${getStatusBadgeClasses(
                        info.level
                      )}`}
                    >
                      {info.level === 'completed' ? (
                        <CheckCircle2 className="w-3.5 h-3.5" />
                      ) : info.level === 'priority' ? (
                        <AlertTriangle className="w-3.5 h-3.5" />
                      ) : (
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${getDotClasses(
                            info.level
                          )}`}
                        />
                      )}
                      <span>{info.badgeText}</span>
                    </span>
                    <ChevronRight className="w-4 h-4 text-slate-400" />
                  </div>
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      {/* Add Manual Entry Modal */}
      {isAddOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-entry-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) setIsAddOpen(false);
          }}
        >
          <form
            onSubmit={(e) => void handleCreateEntry(e)}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full p-6 space-y-4"
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-200">
              <h2
                id="add-entry-title"
                className="text-base font-semibold text-[#0F172A]"
              >
                Add Calendar Entry
              </h2>
              <button
                type="button"
                onClick={() => setIsAddOpen(false)}
                aria-label="Close add entry modal"
                className="text-slate-400 hover:text-[#0F172A] p-1 rounded cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-md"
              >
                {addError}
              </div>
            )}

            <div className="space-y-3.5">
              <div>
                <label
                  htmlFor="add-entry-date"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Date (Start Date)
                </label>
                <input
                  id="add-entry-date"
                  type="date"
                  value={addDraft.entryDate}
                  onChange={(e) =>
                    setAddDraft((prev) => ({ ...prev, entryDate: e.target.value }))
                  }
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="add-entry-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Title / Project Name
                </label>
                <input
                  id="add-entry-name"
                  type="text"
                  placeholder="12kW Hybrid Installation — Dasmariñas"
                  value={addDraft.title}
                  onChange={(e) =>
                    setAddDraft((prev) => ({ ...prev, title: e.target.value }))
                  }
                  autoFocus
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="add-entry-quote"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Link Existing Quotation <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <select
                  id="add-entry-quote"
                  value={addDraft.quotationId}
                  onChange={(e) =>
                    setAddDraft((prev) => ({
                      ...prev,
                      quotationId: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer"
                >
                  <option value="">None</option>
                  {sortedQuotations.map((q) => (
                    <option key={q.id} value={q.id}>
                      {formatQuoteOptionLabel(q)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="add-entry-status"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Status
                </label>
                <select
                  id="add-entry-status"
                  value={addDraft.status}
                  onChange={(e) =>
                    setAddDraft((prev) => ({
                      ...prev,
                      status: e.target.value as CalendarEntryStatus,
                    }))
                  }
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer"
                >
                  <option value="in_progress">In Progress</option>
                  <option value="completed">Completed</option>
                </select>
              </div>

              <div>
                <label
                  htmlFor="add-entry-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Notes <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  id="add-entry-notes"
                  rows={2}
                  placeholder="Short scheduling or site notes..."
                  value={addDraft.notes}
                  onChange={(e) =>
                    setAddDraft((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 resize-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-3 border-t border-slate-200">
              <button
                type="button"
                disabled={isSubmitting}
                onClick={() => setIsAddOpen(false)}
                className="h-9 px-3.5 text-xs sm:text-sm font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded-md transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="h-9 px-4 text-xs sm:text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                <span>{isSubmitting ? 'Saving...' : 'Add Entry'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Entry Details / Edit Modal */}
      {selectedInfo && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/30 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="entry-detail-title"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isSubmitting) closeEntryModal();
          }}
        >
          <form
            onSubmit={(e) => void handleUpdateEntry(e)}
            className="bg-white border border-slate-200 rounded-lg max-w-md w-full max-h-[90vh] overflow-y-auto p-6 space-y-4"
          >
            <div className="flex items-start justify-between gap-3 pb-3 border-b border-slate-200">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span
                    className={`inline-flex items-center gap-1.5 px-2 py-0.5 text-[11px] font-medium border rounded tabular-nums ${getStatusBadgeClasses(
                      selectedInfo.level
                    )}`}
                  >
                    {selectedInfo.level === 'completed' ? (
                      <CheckCircle2 className="w-3 h-3" />
                    ) : selectedInfo.level === 'priority' ? (
                      <AlertTriangle className="w-3 h-3" />
                    ) : (
                      <span
                        className={`w-1.5 h-1.5 rounded-full ${getDotClasses(
                          selectedInfo.level
                        )}`}
                      />
                    )}
                    <span>{selectedInfo.badgeText}</span>
                  </span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {selectedInfo.daysInProgress}{' '}
                    {selectedInfo.daysInProgress === 1 ? 'day' : 'days'}
                  </span>
                </div>
                <h2
                  id="entry-detail-title"
                  className="text-base font-semibold text-[#0F172A] mt-2 break-words"
                >
                  {selectedInfo.entry.title}
                </h2>
                {selectedInfo.linkedQuote && (
                  <p className="text-xs text-slate-500 mt-0.5">
                    Linked:{' '}
                    <span className="text-[#0F172A] font-medium">
                      {formatQuoteOptionLabel(selectedInfo.linkedQuote)}
                    </span>
                  </p>
                )}
              </div>

              <button
                type="button"
                onClick={closeEntryModal}
                aria-label="Close entry details"
                className="text-slate-400 hover:text-[#0F172A] p-1 rounded cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {editError && (
              <div
                role="alert"
                className="text-xs text-red-700 bg-red-50 border border-red-200 px-3 py-2 rounded-md"
              >
                {editError}
              </div>
            )}

            {/* Reschedule Control */}
            <div className="bg-[#F8FAFC] border border-slate-200 rounded-md p-3 space-y-2">
              <label
                htmlFor="reschedule-entry-date"
                className="block text-xs font-medium text-slate-700"
              >
                Reschedule Date
              </label>
              <div className="flex items-center gap-2">
                <input
                  id="reschedule-entry-date"
                  type="date"
                  value={rescheduleDate}
                  onChange={(e) => {
                    const nextDate = e.target.value;
                    setRescheduleDate(nextDate);
                    setEditDraft((prev) => ({ ...prev, entryDate: nextDate }));
                  }}
                  className="flex-1 h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
                <button
                  type="button"
                  disabled={
                    isSubmitting ||
                    !rescheduleDate ||
                    !parseIsoDateLocal(rescheduleDate) ||
                    rescheduleDate === selectedInfo.entry.entryDate
                  }
                  onClick={() =>
                    void handleRescheduleEntry(
                      selectedInfo.entry.id,
                      rescheduleDate,
                      'modal'
                    )
                  }
                  className="h-9 px-3 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-100 disabled:opacity-50 rounded-md transition-colors whitespace-nowrap cursor-pointer"
                >
                  Save New Date
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="edit-entry-date"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Date (Start Date)
                  </label>
                  <input
                    id="edit-entry-date"
                    type="date"
                    value={editDraft.entryDate}
                    onChange={(e) => {
                      const nextDate = e.target.value;
                      setEditDraft((prev) => ({
                        ...prev,
                        entryDate: nextDate,
                      }));
                      setRescheduleDate(nextDate);
                    }}
                    className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] tabular-nums focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                  />
                </div>
                <div>
                  <label
                    htmlFor="edit-entry-status"
                    className="block text-xs font-medium text-slate-700 mb-1"
                  >
                    Status
                  </label>
                  <select
                    id="edit-entry-status"
                    value={editDraft.status}
                    onChange={(e) =>
                      setEditDraft((prev) => ({
                        ...prev,
                        status: e.target.value as CalendarEntryStatus,
                      }))
                    }
                    className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer"
                  >
                    <option value="in_progress">In Progress</option>
                    <option value="completed">Completed</option>
                  </select>
                </div>
              </div>

              <div>
                <label
                  htmlFor="edit-entry-name"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Title / Project Name
                </label>
                <input
                  id="edit-entry-name"
                  type="text"
                  value={editDraft.title}
                  onChange={(e) =>
                    setEditDraft((prev) => ({ ...prev, title: e.target.value }))
                  }
                  className="w-full h-9 px-3 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20"
                />
              </div>

              <div>
                <label
                  htmlFor="edit-entry-quote"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Link Existing Quotation <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <select
                  id="edit-entry-quote"
                  value={editDraft.quotationId}
                  onChange={(e) =>
                    setEditDraft((prev) => ({
                      ...prev,
                      quotationId: e.target.value,
                    }))
                  }
                  className="w-full h-9 px-2.5 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 cursor-pointer"
                >
                  <option value="">None</option>
                  {sortedQuotations.map((q) => (
                    <option key={q.id} value={q.id}>
                      {formatQuoteOptionLabel(q)}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="edit-entry-notes"
                  className="block text-xs font-medium text-slate-700 mb-1"
                >
                  Notes <span className="text-slate-400 font-normal">(Optional)</span>
                </label>
                <textarea
                  id="edit-entry-notes"
                  rows={2}
                  value={editDraft.notes}
                  onChange={(e) =>
                    setEditDraft((prev) => ({ ...prev, notes: e.target.value }))
                  }
                  placeholder="Short scheduling or site notes..."
                  className="w-full px-3 py-2 text-sm bg-white border border-slate-200 rounded-md text-[#0F172A] placeholder:text-slate-400 focus:outline-none focus:border-[#2563EB] focus:ring-2 focus:ring-[#2563EB]/20 resize-none"
                />
              </div>
            </div>

            {/* Save & Quick Actions */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-200">
              <div className="flex flex-wrap items-center gap-2">
                {selectedInfo.linkedQuote ? (
                  <button
                    type="button"
                    onClick={() => {
                      const target = selectedInfo.linkedQuote;
                      if (!target) return;
                      handleOpenQuoteInNewTab(target);
                    }}
                    className="h-9 px-3 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-[#F8FAFC] rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Quote</span>
                  </button>
                ) : (
                  <div className="inline-flex items-center gap-2">
                    <button
                      type="button"
                      disabled
                      className="h-9 px-3 text-xs font-medium text-slate-400 bg-slate-50 border border-slate-200 rounded-md inline-flex items-center gap-1.5 cursor-not-allowed"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>Open Quote</span>
                    </button>
                    <span className="text-[11px] text-slate-400">
                      No quotation linked
                    </span>
                  </div>
                )}

                {isConfirmingDelete ? (
                  <div className="inline-flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => void handleDelete()}
                      className="h-9 px-2.5 text-xs font-medium text-white bg-red-600 hover:bg-red-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                    >
                      Confirm Delete
                    </button>
                    <button
                      type="button"
                      disabled={isSubmitting}
                      onClick={() => setIsConfirmingDelete(false)}
                      className="h-9 px-2.5 text-xs font-medium text-slate-600 bg-slate-100 hover:bg-slate-200 rounded-md transition-colors cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => setIsConfirmingDelete(true)}
                    aria-label="Delete entry"
                    className="h-9 px-2.5 text-xs font-medium text-red-600 bg-white border border-red-200 hover:bg-red-50 rounded-md transition-colors inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {selectedInfo.entry.status === 'completed' ? (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleQuickToggleStatus('in_progress')}
                    className="h-9 px-3 text-xs font-medium text-slate-700 bg-slate-100 hover:bg-slate-200 disabled:opacity-60 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    <span>In Progress</span>
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={isSubmitting}
                    onClick={() => void handleQuickToggleStatus('completed')}
                    className="h-9 px-3 text-xs font-medium text-emerald-700 bg-emerald-50 border border-emerald-200 hover:bg-emerald-100 disabled:opacity-60 rounded-md transition-colors inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5" />
                    <span>Complete</span>
                  </button>
                )}

                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="h-9 px-3.5 text-xs sm:text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  {isSubmitting ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </div>
          </form>
        </div>
      )}

      {/* Reschedule / Pop-up Blocked Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-[70] bg-[#0F172A] text-white text-xs sm:text-sm font-medium px-4 py-2.5 rounded-md shadow-lg flex flex-wrap items-center gap-2 border border-slate-700 max-w-md"
        >
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <span className="break-words">{toastMessage}</span>
          {toastLink && (
            <a
              href={toastLink.url}
              target="_blank"
              rel="noopener noreferrer"
              className="underline text-blue-300 hover:text-blue-200 whitespace-nowrap"
            >
              {toastLink.label}
            </a>
          )}
          <button
            type="button"
            onClick={dismissToast}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-white ml-1 cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};
