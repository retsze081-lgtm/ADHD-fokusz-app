import { useMemo, useState } from "react";
import {
  Archive,
  CalendarDays,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Sparkles,
  X,
} from "lucide-react";
import type { CompletionLogEntry } from "../types";
import { CategoryTag } from "../utils/categories";
import { addDaysToDateKey, parseDateKey } from "../utils/recurrence";
import { pruneHistoryLast30Days } from "../utils/storage";

interface HistoryArchiveModalProps {
  open: boolean;
  todayKey: string;
  history: CompletionLogEntry[];
  onClose: () => void;
}

interface DayGroup {
  dateKey: string;
  entries: CompletionLogEntry[];
  focusMinutes: number;
}

function formatArchiveDateHeader(dateKey: string, todayKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const date = new Date(year, month - 1, day);
  const formatted = new Intl.DateTimeFormat("hu-HU", {
    month: "short",
    day: "numeric",
    weekday: "long",
  }).format(date);

  if (dateKey === todayKey) return `Ma · ${formatted}`;
  if (dateKey === addDaysToDateKey(todayKey, -1)) return `Tegnap · ${formatted}`;
  return `${year}. ${formatted}`;
}

function formatTimeHu(timestamp: number): string {
  return new Intl.DateTimeFormat("hu-HU", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function HistoryArchiveModal({
  open,
  todayKey,
  history,
  onClose,
}: HistoryArchiveModalProps) {
  const [collapsedDates, setCollapsedDates] = useState<Record<string, boolean>>({});

  const prunedHistory = useMemo(
    () => pruneHistoryLast30Days(history, todayKey),
    [history, todayKey],
  );

  const dayGroups = useMemo<DayGroup[]>(() => {
    const map = new Map<string, CompletionLogEntry[]>();
    for (const entry of prunedHistory) {
      const existing = map.get(entry.dateKey);
      if (existing) {
        existing.push(entry);
      } else {
        map.set(entry.dateKey, [entry]);
      }
    }

    return Array.from(map.entries())
      .sort(([a], [b]) => b.localeCompare(a))
      .map(([dateKey, entries]) => ({
        dateKey,
        entries: [...entries].sort((a, b) => b.completedAt - a.completedAt),
        focusMinutes: entries.reduce((sum, item) => sum + (item.minutes ?? 0), 0),
      }));
  }, [prunedHistory]);

  if (!open) return null;

  const totalFocusMinutes = dayGroups.reduce((sum, g) => sum + g.focusMinutes, 0);

  const isGroupExpanded = (dateKey: string, idx: number): boolean => {
    if (dateKey in collapsedDates) {
      return !collapsedDates[dateKey];
    }
    return idx < 3;
  };

  const toggleGroup = (dateKey: string, idx: number) => {
    const currentlyExpanded = isGroupExpanded(dateKey, idx);
    setCollapsedDates((prev) => ({
      ...prev,
      [dateKey]: currentlyExpanded,
    }));
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="history-archive-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-8 shadow-2xl sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Archive className="h-5 w-5 text-[#2D7A5E] dark:text-[#7FD4B0]" />
            <h2
              id="history-archive-title"
              className="font-display text-lg font-extrabold text-[#1D2421] sm:text-xl dark:text-[#EDF1F5]"
            >
              Korábbi sikerek / Napló
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Bezárás"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 dark:text-[#9AA6B5] dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="text-sm text-[#5A6660] dark:text-[#9AA6B5]">
          Az elmúlt 30 nap minden teljesített feladata, mikro-lépése és fókuszblokkja, dátum szerint csoportosítva.
        </p>

        {/* 30-day Summary Metrics */}
        <div className="mt-4 grid grid-cols-3 gap-2.5">
          <div className="rounded-xl bg-[#F4F5F2] p-3 dark:bg-[#11151B]">
            <p className="text-[11px] font-medium text-[#5A6660] dark:text-[#9AA6B5]">
              30 napos sikerek
            </p>
            <p className="font-mono-tabular mt-0.5 text-xl font-bold text-[#2D7A5E] dark:text-[#7FD4B0]">
              {prunedHistory.length}
            </p>
          </div>
          <div className="rounded-xl bg-[#F4F5F2] p-3 dark:bg-[#11151B]">
            <p className="text-[11px] font-medium text-[#5A6660] dark:text-[#9AA6B5]">
              Aktív napok
            </p>
            <p className="font-mono-tabular mt-0.5 text-xl font-bold text-[#1D2421] dark:text-[#EDF1F5]">
              {dayGroups.length}
            </p>
          </div>
          <div className="rounded-xl bg-[#F4F5F2] p-3 dark:bg-[#11151B]">
            <p className="text-[11px] font-medium text-[#5A6660] dark:text-[#9AA6B5]">
              Fókuszidő
            </p>
            <p className="font-mono-tabular mt-0.5 text-xl font-bold text-[#1D2421] dark:text-[#EDF1F5]">
              {totalFocusMinutes} p
            </p>
          </div>
        </div>

        {/* Date-grouped Archive List */}
        <div className="mt-5 space-y-3">
          {dayGroups.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-black/15 bg-[#F4F5F2]/70 px-5 py-8 text-center dark:border-white/15 dark:bg-[#11151B]/70">
              <Sparkles className="mx-auto h-8 w-8 text-[#2D7A5E] dark:text-[#7FD4B0]" />
              <p className="mt-2.5 font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                Még üres az elmúlt 30 napos naplód
              </p>
              <p className="mt-1 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                Amint kipipálsz egy feladatot vagy lezársz egy napot, itt bármikor visszanézheted az eredményeidet.
              </p>
            </div>
          ) : (
            dayGroups.map((group, idx) => {
              const expanded = isGroupExpanded(group.dateKey, idx);
              return (
                <section
                  key={group.dateKey}
                  className="overflow-hidden rounded-2xl border border-black/8 bg-[#F4F5F2]/60 dark:border-white/8 dark:bg-[#11151B]/60"
                >
                  <button
                    type="button"
                    onClick={() => toggleGroup(group.dateKey, idx)}
                    aria-expanded={expanded}
                    className="flex min-h-[48px] w-full items-center justify-between gap-3 px-4 py-3 text-left transition-colors hover:bg-black/4 dark:hover:bg-white/4"
                  >
                    <div className="flex min-w-0 items-center gap-2">
                      <CalendarDays className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                      <span className="truncate font-display text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                        {formatArchiveDateHeader(group.dateKey, todayKey)}
                      </span>
                    </div>

                    <div className="flex shrink-0 items-center gap-2">
                      <span className="font-mono-tabular text-xs font-bold text-[#2D7A5E] dark:text-[#7FD4B0]">
                        {group.entries.length} db
                      </span>
                      {expanded ? (
                        <ChevronUp className="h-4 w-4 text-[#5A6660] dark:text-[#9AA6B5]" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-[#5A6660] dark:text-[#9AA6B5]" />
                      )}
                    </div>
                  </button>

                  {expanded && (
                    <ul className="divide-y divide-black/6 border-t border-black/6 bg-[#FFFFFF] px-4 dark:divide-white/6 dark:border-white/6 dark:bg-[#1A2029]">
                      {group.entries.map((entry) => (
                        <li
                          key={entry.id}
                          className="flex items-start gap-2.5 py-2.5"
                        >
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[#1D2421] dark:text-[#EDF1F5]">
                              {entry.title}
                            </p>
                            <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                              <span className="inline-flex items-center gap-1 font-mono-tabular">
                                <Clock className="h-3 w-3" />
                                {formatTimeHu(entry.completedAt)}
                              </span>
                              {entry.parentTaskTitle && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span className="truncate">
                                    {entry.parentTaskTitle}
                                  </span>
                                </>
                              )}
                              {entry.kind === "focus" && entry.minutes && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>{entry.minutes} perc fókusz</span>
                                </>
                              )}
                              {entry.kind === "task" && (
                                <>
                                  <span aria-hidden="true">·</span>
                                  <span>Teljes feladat</span>
                                </>
                              )}
                              {entry.category && (
                                <CategoryTag category={entry.category} />
                              )}
                            </div>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
}
