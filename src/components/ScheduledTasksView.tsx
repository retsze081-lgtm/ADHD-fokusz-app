import { useMemo } from "react";
import {
  Calendar,
  CalendarClock,
  CalendarPlus,
  Music,
  Pencil,
  Repeat,
  StickyNote,
  Trash2,
} from "lucide-react";
import type { LifeCategory, TaskItem } from "../types";
import { CategoryTag } from "../utils/categories";
import { getAlarmSoundLabel } from "../utils/celebration";
import { downloadTaskIcs } from "../utils/icsExport";
import { getRecurringStreakDisplay } from "../utils/lifecycle";
import {
  addDaysToDateKey,
  formatDueCountdownHu,
  formatDueDateHu,
  getEffectiveDueDate,
  getRecurrenceSummary,
  getTaskDueTimestampMs,
  parseDateKey,
} from "../utils/recurrence";

interface ScheduledTasksViewProps {
  tasks: TaskItem[];
  todayKey: string;
  nowMs?: number;
  categoryFilter: LifeCategory | "all";
  onResetFilter: () => void;
  onEditTask: (task: TaskItem) => void;
  onBringForwardToToday: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
}

type GroupKey = "tomorrow" | "thisWeek" | "later";

const GROUP_LABELS: Record<GroupKey, string> = {
  tomorrow: "Holnap",
  thisWeek: "Ezen a héten",
  later: "Később",
};

function formatFullDateHu(dateKey: string): string {
  const { year, month, day } = parseDateKey(dateKey);
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat("hu-HU", {
    month: "short",
    day: "numeric",
    weekday: "short",
  }).format(date);
}

export function ScheduledTasksView({
  tasks,
  todayKey,
  nowMs: propNowMs,
  categoryFilter,
  onResetFilter,
  onEditTask,
  onBringForwardToToday,
  onDeleteTask,
}: ScheduledTasksViewProps) {
  const nowMs = propNowMs ?? Date.now();
  const grouped = useMemo(() => {
    const tomorrowKey = addDaysToDateKey(todayKey, 1);
    const weekEndKey = addDaysToDateKey(todayKey, 7);

    const sorted = [...tasks].sort((a, b) => {
      const dueA = getEffectiveDueDate(a, todayKey);
      const dueB = getEffectiveDueDate(b, todayKey);
      if (dueA !== dueB) return dueA.localeCompare(dueB);
      return a.createdAt - b.createdAt;
    });

    const buckets: Record<GroupKey, TaskItem[]> = {
      tomorrow: [],
      thisWeek: [],
      later: [],
    };

    for (const task of sorted) {
      const due = getEffectiveDueDate(task, todayKey);
      if (due === tomorrowKey) {
        buckets.tomorrow.push(task);
      } else if (due <= weekEndKey) {
        buckets.thisWeek.push(task);
      } else {
        buckets.later.push(task);
      }
    }

    return buckets;
  }, [tasks, todayKey]);

  const groupOrder: GroupKey[] = ["tomorrow", "thisWeek", "later"];
  const hasAny = tasks.length > 0;

  return (
    <div aria-label="Ütemezett feladatok">
      <div className="mb-4">
        <h1
          className="font-display text-2xl font-extrabold tracking-tight text-[#1D2421] dark:text-[#EDF1F5]"
          style={{ textWrap: "balance" }}
        >
          Ütemezett feladatok
        </h1>
        <p className="mt-1 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
          Későbbre időzített egyszeri és ismétlődő teendők. Amint elérkezik a napjuk, automatikusan átkerülnek a Mai / Aktív listádba.
        </p>
      </div>

      {!hasAny ? (
        <div className="rounded-2xl border border-dashed border-black/15 bg-[#FFFFFF]/60 px-6 py-10 text-center dark:border-white/15 dark:bg-[#1A2029]/60">
          <Calendar className="mx-auto h-9 w-9 text-[#2D7A5E] dark:text-[#7FD4B0]" />
          <p className="mt-3 font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
            {categoryFilter === "all"
              ? "Még nincs későbbre ütemezett teendőd"
              : `Nincs ütemezett teendő ebben a kategóriában: ${categoryFilter}`}
          </p>
          <p className="mt-1 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
            {categoryFilter === "all"
              ? "Állíts be egy jövőbeli kezdőnapot vagy ismétlődést bármelyik feladatnál a Mai / Aktív nézetben."
              : "Próbálj egy másik szűrőt, vagy mutasd az összes ütemezett teendőt."}
          </p>
          {categoryFilter !== "all" && (
            <button
              type="button"
              onClick={onResetFilter}
              className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2D7A5E] px-4 py-2 text-sm font-semibold text-white transition-all hover:brightness-105 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
            >
              Összes ütemezett mutatása
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {groupOrder.map((key) => {
            const items = grouped[key];
            if (items.length === 0) return null;

            return (
              <div key={key}>
                <div className="mb-3 flex items-center justify-between">
                  <h2 className="text-sm font-bold tracking-wide text-[#5A6660] dark:text-[#9AA6B5]">
                    {GROUP_LABELS[key]} · {items.length}
                  </h2>
                </div>

                <div className="space-y-4">
                  {items.map((task) => {
                    const effectiveDue = getEffectiveDueDate(task, todayKey);
                    const recurrence = task.recurrence ?? "none";
                    const relativeLabel = formatDueDateHu(effectiveDue, todayKey);
                    const fullDate = formatFullDateHu(effectiveDue);
                    const streakDisplay = getRecurringStreakDisplay(task, todayKey);
                    const dueTs = getTaskDueTimestampMs(task, todayKey);
                    const dueCountdown =
                      dueTs !== null
                        ? formatDueCountdownHu(dueTs, nowMs, task.snoozedUntil)
                        : null;

                    return (
                      <article
                        key={task.id}
                        className="rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 transition-colors sm:p-6 dark:border-white/8 dark:bg-[#1A2029]"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h3 className="font-display text-base font-semibold leading-snug text-[#1D2421] sm:text-lg dark:text-[#EDF1F5]">
                              {task.title}
                            </h3>

                            <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                              <CategoryTag
                                category={task.category}
                                isCategorizing={task.isCategorizing}
                              />

                              <span
                                className={`inline-flex flex-wrap items-center gap-1.5 font-semibold ${
                                  dueCountdown?.isOverdue
                                    ? "text-red-600 dark:text-red-400"
                                    : "text-[#2D7A5E] dark:text-[#7FD4B0]"
                                }`}
                              >
                                <Calendar className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  {relativeLabel === "Holnap"
                                    ? `Holnap (${fullDate})`
                                    : fullDate}
                                  {task.dueTime ? ` · ${task.dueTime}` : ""}
                                </span>
                                {dueCountdown && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span className="font-mono-tabular">
                                      {dueCountdown.label}
                                    </span>
                                  </>
                                )}
                              </span>

                              {recurrence !== "none" && (
                                <span className="inline-flex items-center gap-1 font-medium text-[#C86D3B] dark:text-[#F5B983]">
                                  <Repeat className="h-3.5 w-3.5 shrink-0" />
                                  <span>{getRecurrenceSummary(task)}</span>
                                </span>
                              )}

                              {streakDisplay && (
                                <span
                                  className={`inline-flex flex-wrap items-center gap-1.5 font-semibold ${
                                    streakDisplay.isNewMomentum
                                      ? "text-[#2D7A5E] dark:text-[#7FD4B0]"
                                      : "text-[#C86D3B] dark:text-[#F5B983]"
                                  }`}
                                >
                                  <span>{streakDisplay.streakLabel}</span>
                                  {streakDisplay.totalLabel && (
                                    <>
                                      <span aria-hidden="true" className="opacity-60">
                                        ·
                                      </span>
                                      <span>{streakDisplay.totalLabel}</span>
                                    </>
                                  )}
                                </span>
                              )}

                              {task.alarmSound && (
                                <span className="inline-flex items-center gap-1 font-medium">
                                  <Music className="h-3.5 w-3.5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                                  <span>{getAlarmSoundLabel(task.alarmSound)}</span>
                                </span>
                              )}
                            </div>

                            {task.reminderNote && (
                              <p className="mt-2.5 flex items-start gap-2 text-xs leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]">
                                <StickyNote className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                                <span>{task.reminderNote}</span>
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            onClick={() => onDeleteTask(task.id)}
                            aria-label="Feladat törlése"
                            className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[#5A6660]/70 transition-colors hover:bg-red-500/10 hover:text-red-600 dark:text-[#9AA6B5]/70 dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-black/6 pt-3.5 dark:border-white/6">
                          <button
                            type="button"
                            onClick={() => onBringForwardToToday(task.id)}
                            className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2D7A5E] px-4 py-2 text-xs font-semibold text-white transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                          >
                            <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                            <span className="whitespace-nowrap">Előrehozás mára</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => onEditTask(task)}
                            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-black/10 bg-transparent px-3.5 py-2 text-xs font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] dark:border-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/10"
                          >
                            <Pencil className="h-3.5 w-3.5 shrink-0 text-[#5A6660] dark:text-[#9AA6B5]" />
                            <span className="whitespace-nowrap">Szerkesztés</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => downloadTaskIcs(task)}
                            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-black/10 bg-transparent px-3.5 py-2 text-xs font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] dark:border-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/10"
                          >
                            <CalendarPlus className="h-3.5 w-3.5 shrink-0 text-[#5A6660] dark:text-[#9AA6B5]" />
                            <span className="whitespace-nowrap">Naptárba (.ics)</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
