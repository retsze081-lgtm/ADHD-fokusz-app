import { useState } from "react";
import {
  Calendar,
  CalendarClock,
  CalendarPlus,
  Camera,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Loader2,
  Music,
  Play,
  Plus,
  Repeat,
  SlidersHorizontal,
  StickyNote,
  Trash2,
  UtensilsCrossed,
  Volume2,
  Wand2,
  X,
} from "lucide-react";
import type {
  AlarmSoundStyle,
  IntervalUnit,
  MicroStep,
  RecurrenceType,
  TaskItem,
} from "../types";
import { CategoryTag } from "../utils/categories";
import { ALARM_SOUND_OPTIONS, getAlarmSoundLabel } from "../utils/celebration";
import { downloadTaskIcs } from "../utils/icsExport";
import { getRecurringStreakDisplay } from "../utils/lifecycle";
import {
  formatDueCountdownHu,
  formatDueDateHu,
  getEffectiveDueDate,
  getRecurrenceSummary,
  getTaskDueTimestampMs,
  RECURRENCE_OPTIONS,
  WEEKDAY_BUTTONS,
} from "../utils/recurrence";
import { getTodayKey } from "../utils/storage";

export interface ScheduleUpdate {
  startDate?: string;
  dueTime?: string | null;
  recurrence?: RecurrenceType;
  intervalValue?: number;
  intervalUnit?: IntervalUnit;
  selectedWeekdays?: number[];
  alarmSound?: AlarmSoundStyle | null;
}

interface TaskCardProps {
  task: TaskItem;
  nowMs?: number;
  isBreakingDown: boolean;
  breakdownError?: string;
  scheduledForFuture?: boolean;
  onToggleTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onToggleExpand: (taskId: string) => void;
  onBreakdown: (taskId: string) => void;
  onToggleStep: (taskId: string, stepId: string) => void;
  onAddManualStep: (taskId: string, title: string) => void;
  onDeleteStep: (taskId: string, stepId: string) => void;
  onFocusTask: (task: TaskItem, step?: MicroStep) => void;
  onUpdateSchedule: (taskId: string, update: ScheduleUpdate) => void;
  onPreviewAlarmSound: (style?: AlarmSoundStyle) => void;
  onBringForwardToToday?: (taskId: string) => void;
}

export function TaskCard({
  task,
  nowMs: propNowMs,
  isBreakingDown,
  breakdownError,
  scheduledForFuture = false,
  onToggleTask,
  onDeleteTask,
  onToggleExpand,
  onBreakdown,
  onToggleStep,
  onAddManualStep,
  onDeleteStep,
  onFocusTask,
  onUpdateSchedule,
  onPreviewAlarmSound,
  onBringForwardToToday,
}: TaskCardProps) {
  const [newStepText, setNewStepText] = useState("");
  const [scheduleExpanded, setScheduleExpanded] = useState(false);

  const nowMs = propNowMs ?? Date.now();
  const todayKey = getTodayKey();
  const startDate = task.startDate || todayKey;
  const recurrence: RecurrenceType = task.recurrence ?? "none";
  const intervalValue = Math.max(1, task.intervalValue ?? 2);
  const intervalUnit: IntervalUnit = task.intervalUnit ?? "days";
  const selectedWeekdays = task.selectedWeekdays ?? [];
  const effectiveDueDate = getEffectiveDueDate(task, todayKey);
  const dueTs = getTaskDueTimestampMs(task, todayKey);
  const dueCountdown =
    !task.done && dueTs !== null
      ? formatDueCountdownHu(dueTs, nowMs, task.snoozedUntil)
      : null;
  const isOverdueNow = Boolean(dueCountdown?.isOverdue);
  const streakDisplay = getRecurringStreakDisplay(task, todayKey);

  const hasCustomSchedule =
    recurrence !== "none" ||
    Boolean(task.dueTime) ||
    Boolean(task.alarmSound) ||
    startDate > todayKey;

  const doneSteps = task.steps.filter((s) => s.done).length;
  const totalSteps = task.steps.length;
  const nextStep = task.steps.find((s) => !s.done);

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newStepText.trim();
    if (!trimmed) return;
    onAddManualStep(task.id, trimmed);
    setNewStepText("");
  };

  const handleToggleWeekday = (day: number) => {
    const exists = selectedWeekdays.includes(day);
    if (exists && selectedWeekdays.length === 1) {
      return;
    }
    const next = exists
      ? selectedWeekdays.filter((d) => d !== day)
      : [...selectedWeekdays, day];
    onUpdateSchedule(task.id, { selectedWeekdays: next });
  };

  return (
    <article
      className={`rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 transition-colors sm:p-6 dark:border-white/8 dark:bg-[#1A2029] ${
        task.done || scheduledForFuture ? "opacity-80" : ""
      }`}
    >
      {/* Task Header Row */}
      <div className="flex items-start gap-3.5">
        <button
          type="button"
          onClick={() => onToggleTask(task.id)}
          aria-label={task.done ? "Feladat visszavonása" : "Feladat késznek jelölése"}
          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5"
        >
          <span
            className={`flex h-6 w-6 items-center justify-center rounded-lg border-2 transition-colors ${
              task.done
                ? "border-[#2D7A5E] bg-[#2D7A5E] text-white dark:border-[#7FD4B0] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                : "border-black/25 dark:border-white/25"
            }`}
          >
            {task.done && <Check className="h-4 w-4 stroke-[3]" />}
          </span>
        </button>

        <div className="min-w-0 flex-1 pt-1">
          <h3
            className={`font-display text-base font-semibold leading-snug sm:text-lg ${
              task.done
                ? "line-through text-[#5A6660] dark:text-[#9AA6B5]"
                : "text-[#1D2421] dark:text-[#EDF1F5]"
            }`}
          >
            {task.title}
          </h3>

          {/* Clean unboxed inline metadata line */}
          <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
            <CategoryTag
              category={task.category}
              isCategorizing={task.isCategorizing}
            />

            {task.source === "photo_chaos" && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#2D7A5E] dark:text-[#7FD4B0]">
                <Camera className="h-3 w-3 shrink-0" />
                <span>Fotós mini-projekt</span>
              </span>
            )}

            {task.source === "fridge_recipe" && (
              <span className="inline-flex items-center gap-1 font-semibold text-[#2D7A5E] dark:text-[#7FD4B0]">
                <UtensilsCrossed className="h-3 w-3 shrink-0" />
                <span>Hűtő-recept</span>
              </span>
            )}

            {(recurrence !== "none" || scheduledForFuture || task.dueTime) && (
              <span
                className={`inline-flex flex-wrap items-center gap-1.5 font-medium ${
                  isOverdueNow
                    ? "font-bold text-red-600 dark:text-red-400"
                    : dueCountdown?.isUrgentSoon
                      ? "font-semibold text-[#C86D3B] dark:text-[#F5B983]"
                      : "text-[#2D7A5E] dark:text-[#7FD4B0]"
                }`}
              >
                {recurrence !== "none" ? (
                  <Repeat className="h-3.5 w-3.5 shrink-0" />
                ) : task.dueTime ? (
                  <Clock className="h-3.5 w-3.5 shrink-0" />
                ) : (
                  <Calendar className="h-3.5 w-3.5 shrink-0" />
                )}
                {recurrence !== "none" && (
                  <span>{getRecurrenceSummary(task)}</span>
                )}
                {task.dueTime && (
                  <>
                    {recurrence !== "none" && <span aria-hidden="true">·</span>}
                    <span className="font-mono-tabular">{task.dueTime}</span>
                    {dueCountdown && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`font-mono-tabular ${
                            dueCountdown.isOverdue
                              ? "font-extrabold text-red-600 dark:text-red-400"
                              : dueCountdown.isSnoozed
                                ? "font-semibold text-[#C86D3B] dark:text-[#F5B983]"
                                : dueCountdown.isUrgentSoon
                                  ? "font-bold text-[#C86D3B] dark:text-[#F5B983]"
                                  : ""
                          }`}
                        >
                          {dueCountdown.label}
                        </span>
                      </>
                    )}
                  </>
                )}
                {scheduledForFuture && (
                  <>
                    {(recurrence !== "none" || task.dueTime) && (
                      <span aria-hidden="true">·</span>
                    )}
                    <span>
                      {startDate > todayKey && effectiveDueDate === startDate
                        ? `Kezdés: ${formatDueDateHu(startDate, todayKey)}`
                        : `Következő: ${formatDueDateHu(effectiveDueDate, todayKey)}`}
                    </span>
                  </>
                )}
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
              <span className="inline-flex items-center gap-1 font-medium text-[#C86D3B] dark:text-[#F5B983]">
                <Music className="h-3.5 w-3.5 shrink-0" />
                <span>{getAlarmSoundLabel(task.alarmSound)}</span>
              </span>
            )}

            {totalSteps > 0 && (
              <span className="font-medium">
                {doneSteps}/{totalSteps} lépés
                {nextStep && !task.done && !scheduledForFuture
                  ? ` · ~${nextStep.minutes} perc`
                  : ""}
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

      {/* Primary Calm Action Row: Only ONE colored CTA ("Csak EGY dolog"), secondary buttons quiet */}
      <div className="mt-4 flex flex-wrap items-center gap-2 pl-1">
        {!task.done && !scheduledForFuture && (
          <>
            <button
              type="button"
              onClick={() => onFocusTask(task, nextStep)}
              className="flex min-h-[44px] items-center gap-2 rounded-xl bg-[#2D7A5E] px-4 py-2 text-sm font-semibold text-white transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
            >
              <Play className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">Csak EGY dolog</span>
            </button>

            <button
              type="button"
              disabled={isBreakingDown}
              onClick={() => onBreakdown(task.id)}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-black/10 bg-transparent px-3.5 py-2 text-sm font-medium text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] disabled:cursor-wait disabled:opacity-70 dark:border-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/5"
            >
              {isBreakingDown ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin text-[#2D7A5E] dark:text-[#7FD4B0]" />
              ) : (
                <Wand2 className="h-4 w-4 shrink-0 text-[#5A6660] dark:text-[#9AA6B5]" />
              )}
              <span className="whitespace-nowrap">
                {isBreakingDown
                  ? "Darabolás..."
                  : totalSteps > 0
                    ? "Újra darabolás"
                    : "Darabolás"}
              </span>
            </button>
          </>
        )}

        {scheduledForFuture && onBringForwardToToday && (
          <button
            type="button"
            onClick={() => onBringForwardToToday(task.id)}
            className="flex min-h-[44px] items-center gap-2 rounded-xl border border-black/10 bg-transparent px-4 py-2 text-sm font-semibold text-[#1D2421] transition-all hover:bg-black/5 active:scale-[0.98] dark:border-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/10"
          >
            <CalendarClock className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
            <span className="whitespace-nowrap">Előrehozás mára</span>
          </button>
        )}

        <div className="ml-auto flex items-center gap-1">
          {!task.done && totalSteps > 0 && (
            <button
              type="button"
              onClick={() => onToggleExpand(task.id)}
              aria-expanded={task.expanded}
              className="flex min-h-[44px] items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
            >
              <span className="whitespace-nowrap">
                {task.expanded ? "Lépések elrejtése" : `Lépések (${totalSteps})`}
              </span>
              {task.expanded ? (
                <ChevronUp className="h-4 w-4" />
              ) : (
                <ChevronDown className="h-4 w-4" />
              )}
            </button>
          )}

          {!task.done && (
            <button
              type="button"
              onClick={() => setScheduleExpanded((prev) => !prev)}
              aria-expanded={scheduleExpanded}
              className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                scheduleExpanded || hasCustomSchedule
                  ? "text-[#2D7A5E] hover:bg-[#2D7A5E]/10 dark:text-[#7FD4B0] dark:hover:bg-[#7FD4B0]/10"
                  : "text-[#5A6660] hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
              <span className="whitespace-nowrap">Ütemezés</span>
              {scheduleExpanded ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
          )}
        </div>
      </div>

      {/* Collapsible Start Date, Recurrence, Sound & Calendar Controls */}
      {scheduleExpanded && !task.done && (
        <div className="mt-4 space-y-3 border-t border-black/6 pt-4 pl-1 dark:border-white/6">
          <div className="flex flex-wrap items-center gap-2.5">
            <label className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-black/8 bg-[#F4F5F2] px-3 py-1.5 text-xs font-semibold text-[#5A6660] dark:border-white/8 dark:bg-[#11151B] dark:text-[#9AA6B5]">
              <Calendar className="h-3.5 w-3.5 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
              <span className="whitespace-nowrap">Kezdőnap:</span>
              <input
                type="date"
                value={startDate}
                onChange={(e) => {
                  if (e.target.value) {
                    onUpdateSchedule(task.id, { startDate: e.target.value });
                  }
                }}
                aria-label="Kezdőnap kiválasztása"
                className="font-mono-tabular cursor-pointer bg-transparent text-xs font-semibold text-[#1D2421] focus:outline-none dark:text-[#EDF1F5]"
              />
            </label>

            <div className="flex min-h-[42px] items-center gap-1 rounded-xl border border-black/8 bg-[#F4F5F2] px-3 py-1.5 text-xs font-semibold text-[#5A6660] dark:border-white/8 dark:bg-[#11151B] dark:text-[#9AA6B5]">
              <Clock className="h-3.5 w-3.5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
              <span className="whitespace-nowrap">Időpont:</span>
              <input
                type="time"
                value={task.dueTime ?? ""}
                onChange={(e) =>
                  onUpdateSchedule(task.id, {
                    dueTime: e.target.value ? e.target.value : null,
                  })
                }
                aria-label="Feladat pontos időpontja"
                className="font-mono-tabular cursor-pointer bg-transparent text-xs font-semibold text-[#1D2421] focus:outline-none dark:text-[#EDF1F5]"
              />
              {task.dueTime && (
                <button
                  type="button"
                  onClick={() => onUpdateSchedule(task.id, { dueTime: null })}
                  aria-label="Időpont törlése"
                  className="ml-0.5 flex h-6 w-6 items-center justify-center rounded-md hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            <label className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-black/8 bg-[#F4F5F2] px-3 py-1.5 text-xs font-semibold text-[#5A6660] dark:border-white/8 dark:bg-[#11151B] dark:text-[#9AA6B5]">
              <Repeat className="h-3.5 w-3.5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
              <span className="sr-only">Ismétlődési ritmus</span>
              <select
                value={recurrence}
                onChange={(e) =>
                  onUpdateSchedule(task.id, {
                    recurrence: e.target.value as RecurrenceType,
                  })
                }
                aria-label="Ismétlődési ritmus"
                className="cursor-pointer bg-transparent pr-1 text-xs font-semibold text-[#1D2421] focus:outline-none dark:bg-[#11151B] dark:text-[#EDF1F5]"
              >
                {RECURRENCE_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </label>

            <div className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-black/8 bg-[#F4F5F2] px-3 py-1 text-xs font-semibold text-[#5A6660] dark:border-white/8 dark:bg-[#11151B] dark:text-[#9AA6B5]">
              <Music className="h-3.5 w-3.5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
              <select
                value={task.alarmSound ?? ""}
                onChange={(e) =>
                  onUpdateSchedule(task.id, {
                    alarmSound: e.target.value
                      ? (e.target.value as AlarmSoundStyle)
                      : null,
                  })
                }
                aria-label="Feladat riasztási hangja"
                className="max-w-[175px] cursor-pointer truncate bg-transparent pr-1 text-xs font-semibold text-[#1D2421] focus:outline-none dark:bg-[#11151B] dark:text-[#EDF1F5]"
              >
                <option value="">Alapértelmezett hang</option>
                {ALARM_SOUND_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => onPreviewAlarmSound(task.alarmSound)}
                title="Hangpróba (Teszt)"
                aria-label="Feladat hangjának kipróbálása"
                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-black/5 text-[#1D2421] transition-colors hover:bg-black/10 dark:bg-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/15"
              >
                <Volume2 className="h-3.5 w-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => downloadTaskIcs(task)}
              className="flex min-h-[42px] items-center gap-1.5 rounded-xl border border-black/8 bg-[#F4F5F2] px-3 py-1.5 text-xs font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] dark:border-white/8 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
            >
              <CalendarPlus className="h-3.5 w-3.5 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
              <span className="whitespace-nowrap">Naptárba (.ics)</span>
            </button>
          </div>

          {recurrence === "custom_interval" && (
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#1D2421] dark:text-[#EDF1F5]">
              <span className="text-[#5A6660] dark:text-[#9AA6B5]">Minden</span>
              <input
                type="number"
                inputMode="numeric"
                min={1}
                max={365}
                value={intervalValue}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (Number.isFinite(parsed) && parsed >= 1) {
                    onUpdateSchedule(task.id, {
                      intervalValue: Math.min(365, parsed),
                    });
                  }
                }}
                aria-label="Ismétlődési időköz száma"
                className="font-mono-tabular min-h-[40px] w-16 rounded-xl border border-black/10 bg-[#F4F5F2] px-2 text-center text-sm font-bold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
              />
              <select
                value={intervalUnit}
                onChange={(e) =>
                  onUpdateSchedule(task.id, {
                    intervalUnit: e.target.value as IntervalUnit,
                  })
                }
                aria-label="Időköz mértékegysége"
                className="min-h-[40px] cursor-pointer rounded-xl border border-black/10 bg-[#F4F5F2] px-3 text-xs font-semibold text-[#1D2421] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5]"
              >
                <option value="days">napon</option>
                <option value="weeks">héten</option>
              </select>
            </div>
          )}

          {recurrence === "specific_days" && (
            <div
              className="flex flex-wrap items-center gap-1.5"
              role="group"
              aria-label="A hét napjainak kiválasztása"
            >
              {WEEKDAY_BUTTONS.map((btn) => {
                const active = selectedWeekdays.includes(btn.day);
                return (
                  <button
                    key={btn.day}
                    type="button"
                    onClick={() => handleToggleWeekday(btn.day)}
                    aria-pressed={active}
                    title={btn.full}
                    className={`min-h-[40px] min-w-[40px] rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                      active
                        ? "border-[#2D7A5E] bg-[#2D7A5E] text-white dark:border-[#7FD4B0] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                        : "border-black/10 bg-[#F4F5F2] text-[#5A6660] hover:text-[#1D2421] dark:border-white/10 dark:bg-[#11151B] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                    }`}
                  >
                    {btn.short}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {breakdownError && (
        <p
          role="alert"
          className="mt-3 rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
        >
          {breakdownError}
        </p>
      )}

      {/* Micro-steps list (separated cleanly by hairline divider, no nested card clutter) */}
      {task.expanded && totalSteps > 0 && (
        <div className="mt-4 border-t border-black/8 pt-3 dark:border-white/8">
          <ul className="divide-y divide-black/6 dark:divide-white/6">
            {task.steps.map((step) => (
              <li
                key={step.id}
                className="flex items-center gap-2 py-1.5"
              >
                <button
                  type="button"
                  onClick={() => onToggleStep(task.id, step.id)}
                  aria-label={
                    step.done ? "Lépés visszavonása" : "Lépés késznek jelölése"
                  }
                  className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                >
                  <span
                    className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors ${
                      step.done
                        ? "border-[#2D7A5E] bg-[#2D7A5E] text-white dark:border-[#7FD4B0] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                        : "border-black/25 dark:border-white/25"
                    }`}
                  >
                    {step.done && <Check className="h-3.5 w-3.5 stroke-[3]" />}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => onToggleStep(task.id, step.id)}
                  className="min-w-0 flex-1 py-2 text-left"
                >
                  <span
                    className={`block text-sm leading-snug sm:text-base ${
                      step.done
                        ? "line-through text-[#5A6660] dark:text-[#9AA6B5]"
                        : "text-[#1D2421] dark:text-[#EDF1F5]"
                    }`}
                  >
                    {step.title}
                  </span>
                  <span className="mt-0.5 block text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                    {step.minutes} perc
                  </span>
                </button>

                {!step.done && !scheduledForFuture && (
                  <button
                    type="button"
                    onClick={() => onFocusTask(task, step)}
                    aria-label={`Fókusz mód indítása: ${step.title}`}
                    className="flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#2D7A5E] transition-colors hover:bg-[#2D7A5E]/10 dark:text-[#7FD4B0] dark:hover:bg-[#7FD4B0]/10"
                  >
                    <Play className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">Fókusz</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onDeleteStep(task.id, step.id)}
                  aria-label="Mikro-lépés törlése"
                  className="flex min-h-[44px] min-w-[40px] shrink-0 items-center justify-center rounded-xl text-[#5A6660]/70 transition-colors hover:text-red-600 dark:text-[#9AA6B5]/60 dark:hover:text-red-400"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>

          {/* Add manual micro-step */}
          <form onSubmit={handleManualSubmit} className="mt-2 flex items-center gap-2 pt-1">
            <input
              type="text"
              value={newStepText}
              onChange={(e) => setNewStepText(e.target.value)}
              placeholder="+ Saját apró lépés hozzáadása..."
              className="min-h-[44px] flex-1 rounded-xl border border-black/8 bg-[#F4F5F2] px-3.5 text-sm text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none dark:border-white/8 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
            />
            <button
              type="submit"
              disabled={!newStepText.trim()}
              aria-label="Lépés hozzáadása"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-black/5 text-[#1D2421] transition-colors hover:bg-black/10 disabled:opacity-40 dark:bg-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/15"
            >
              <Plus className="h-4 w-4" />
            </button>
          </form>
        </div>
      )}
    </article>
  );
}
