import { useEffect, useState } from "react";
import { Calendar, Clock, Music, Repeat, StickyNote, Tag, Volume2, X } from "lucide-react";
import type {
  AlarmSoundStyle,
  IntervalUnit,
  LifeCategory,
  RecurrenceType,
  TaskItem,
} from "../types";
import { CATEGORY_META, LIFE_CATEGORIES } from "../utils/categories";
import { ALARM_SOUND_OPTIONS } from "../utils/celebration";
import {
  getWeekdayFromDateKey,
  RECURRENCE_OPTIONS,
  WEEKDAY_BUTTONS,
} from "../utils/recurrence";
import { getTodayKey } from "../utils/storage";

export interface TaskEditPayload {
  title: string;
  category?: LifeCategory;
  reminderNote?: string;
  startDate: string;
  dueTime?: string;
  recurrence: RecurrenceType;
  intervalValue?: number;
  intervalUnit?: IntervalUnit;
  selectedWeekdays?: number[];
  alarmSound?: AlarmSoundStyle;
}

interface TaskEditModalProps {
  task: TaskItem | null;
  onClose: () => void;
  onSave: (taskId: string, payload: TaskEditPayload) => void;
  onPreviewAlarmSound: (style?: AlarmSoundStyle) => void;
}

export function TaskEditModal({
  task,
  onClose,
  onSave,
  onPreviewAlarmSound,
}: TaskEditModalProps) {
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<LifeCategory | "">("");
  const [reminderNote, setReminderNote] = useState("");
  const [startDate, setStartDate] = useState(() => getTodayKey());
  const [dueTime, setDueTime] = useState("");
  const [recurrence, setRecurrence] = useState<RecurrenceType>("none");
  const [intervalValue, setIntervalValue] = useState(2);
  const [intervalUnit, setIntervalUnit] = useState<IntervalUnit>("days");
  const [selectedWeekdays, setSelectedWeekdays] = useState<number[]>([1]);
  const [alarmSound, setAlarmSound] = useState<AlarmSoundStyle | "">("");

  useEffect(() => {
    if (!task) return;
    const fallbackStart = task.startDate || getTodayKey();
    setTitle(task.title);
    setCategory(task.category ?? "");
    setReminderNote(task.reminderNote ?? "");
    setStartDate(fallbackStart);
    setDueTime(task.dueTime ?? "");
    setRecurrence(task.recurrence ?? "none");
    setIntervalValue(Math.max(1, task.intervalValue ?? 2));
    setIntervalUnit(task.intervalUnit ?? "days");
    setSelectedWeekdays(
      task.selectedWeekdays && task.selectedWeekdays.length > 0
        ? task.selectedWeekdays
        : [getWeekdayFromDateKey(fallbackStart)],
    );
    setAlarmSound(task.alarmSound ?? "");
  }, [task]);

  useEffect(() => {
    if (!task) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [task, onClose]);

  if (!task) return null;

  const handleToggleWeekday = (day: number) => {
    setSelectedWeekdays((prev) => {
      const exists = prev.includes(day);
      if (exists && prev.length === 1) return prev;
      return exists ? prev.filter((d) => d !== day) : [...prev, day];
    });
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedTitle = title.trim();
    if (!trimmedTitle) return;

    const trimmedNote = reminderNote.trim();
    onSave(task.id, {
      title: trimmedTitle,
      category: category === "" ? undefined : category,
      reminderNote: trimmedNote ? trimmedNote : undefined,
      startDate: startDate || getTodayKey(),
      dueTime: dueTime && /^\d{2}:\d{2}$/.test(dueTime) ? dueTime : undefined,
      recurrence,
      intervalValue:
        recurrence === "custom_interval" ? Math.max(1, intervalValue) : undefined,
      intervalUnit:
        recurrence === "custom_interval" ? intervalUnit : undefined,
      selectedWeekdays:
        recurrence === "specific_days"
          ? selectedWeekdays.length > 0
            ? selectedWeekdays
            : [getWeekdayFromDateKey(startDate || getTodayKey())]
          : undefined,
      alarmSound: alarmSound === "" ? undefined : alarmSound,
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-task-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-8 shadow-2xl sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2
            id="edit-task-title"
            className="font-display text-lg font-extrabold text-[#1D2421] dark:text-[#EDF1F5]"
          >
            Ütemezett feladat szerkesztése
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Bezárás"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 dark:text-[#9AA6B5] dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Task Title */}
          <div>
            <label
              htmlFor="edit-task-name"
              className="mb-1.5 block text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]"
            >
              Feladat szövege
            </label>
            <input
              id="edit-task-name"
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
              placeholder="Mi a teendő?"
              className="min-h-[48px] w-full rounded-2xl border border-black/10 bg-[#F4F5F2] px-4 text-base text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
            />
          </div>

          {/* Life Category */}
          <div>
            <span className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
              <Tag className="h-3.5 w-3.5" />
              <span>Életterület</span>
            </span>
            <div className="flex flex-wrap gap-2">
              {LIFE_CATEGORIES.map((cat) => {
                const meta = CATEGORY_META[cat];
                const Icon = meta.icon;
                const active = category === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory((prev) => (prev === cat ? "" : cat))}
                    aria-pressed={active}
                    className={`flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? meta.activeFilterClass
                        : "border-black/10 bg-[#F4F5F2] text-[#5A6660] hover:text-[#1D2421] dark:border-white/10 dark:bg-[#11151B] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                    }`}
                  >
                    <Icon
                      className={`h-3.5 w-3.5 shrink-0 ${
                        active ? "" : meta.iconClass
                      }`}
                    />
                    <span>{cat}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Reminder Note */}
          <div>
            <label
              htmlFor="edit-task-reminder"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]"
            >
              <StickyNote className="h-3.5 w-3.5" />
              <span>Emlékeztető / megjegyzés (opcionális)</span>
            </label>
            <textarea
              id="edit-task-reminder"
              rows={2}
              value={reminderNote}
              onChange={(e) => setReminderNote(e.target.value)}
              placeholder="Pl. reggel 9-kor, vidd magaddal a TAJ-kártyát..."
              className="w-full rounded-2xl border border-black/10 bg-[#F4F5F2] px-4 py-3 text-sm text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
            />
          </div>

          {/* Start Date, Optional Due Time & Recurrence */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="edit-task-start-date"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]"
              >
                <Calendar className="h-3.5 w-3.5 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                <span>Kezdőnap</span>
              </label>
              <input
                id="edit-task-start-date"
                type="date"
                value={startDate}
                onChange={(e) => {
                  if (e.target.value) setStartDate(e.target.value);
                }}
                className="font-mono-tabular min-h-[46px] w-full rounded-2xl border border-black/10 bg-[#F4F5F2] px-3.5 text-sm font-semibold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
              />
            </div>

            <div>
              <label
                htmlFor="edit-task-due-time"
                className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]"
              >
                <Clock className="h-3.5 w-3.5 text-[#C86D3B] dark:text-[#F5B983]" />
                <span>Időpont (opcionális)</span>
              </label>
              <div className="flex items-center gap-1.5">
                <input
                  id="edit-task-due-time"
                  type="time"
                  value={dueTime}
                  onChange={(e) => setDueTime(e.target.value)}
                  className="font-mono-tabular min-h-[46px] flex-1 rounded-2xl border border-black/10 bg-[#F4F5F2] px-3.5 text-sm font-semibold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
                />
                {dueTime && (
                  <button
                    type="button"
                    onClick={() => setDueTime("")}
                    aria-label="Időpont törlése"
                    className="flex min-h-[46px] min-w-[44px] items-center justify-center rounded-2xl border border-black/10 bg-[#F4F5F2] text-[#5A6660] hover:text-[#1D2421] dark:border-white/10 dark:bg-[#11151B] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label
              htmlFor="edit-task-recurrence"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]"
            >
              <Repeat className="h-3.5 w-3.5 text-[#C86D3B] dark:text-[#F5B983]" />
              <span>Ismétlődési ritmus</span>
            </label>
            <select
              id="edit-task-recurrence"
              value={recurrence}
              onChange={(e) => setRecurrence(e.target.value as RecurrenceType)}
              className="min-h-[46px] w-full cursor-pointer rounded-2xl border border-black/10 bg-[#F4F5F2] px-3.5 text-sm font-semibold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
            >
              {RECURRENCE_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          {recurrence === "custom_interval" && (
            <div className="flex flex-wrap items-center gap-2 rounded-2xl bg-[#F4F5F2] p-3 text-xs font-semibold text-[#1D2421] dark:bg-[#11151B] dark:text-[#EDF1F5]">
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
                    setIntervalValue(Math.min(365, parsed));
                  }
                }}
                aria-label="Ismétlődési időköz száma"
                className="font-mono-tabular min-h-[40px] w-16 rounded-xl border border-black/10 bg-[#FFFFFF] px-2 text-center text-sm font-bold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
              />
              <select
                value={intervalUnit}
                onChange={(e) => setIntervalUnit(e.target.value as IntervalUnit)}
                aria-label="Időköz mértékegysége"
                className="min-h-[40px] cursor-pointer rounded-xl border border-black/10 bg-[#FFFFFF] px-3 text-xs font-semibold text-[#1D2421] focus:outline-none dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5]"
              >
                <option value="days">napon</option>
                <option value="weeks">héten</option>
              </select>
            </div>
          )}

          {recurrence === "specific_days" && (
            <div
              className="flex flex-wrap items-center gap-1.5 rounded-2xl bg-[#F4F5F2] p-3 dark:bg-[#11151B]"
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
                    className={`min-h-[42px] min-w-[42px] rounded-xl border px-2.5 text-xs font-bold transition-colors ${
                      active
                        ? "border-[#2D7A5E] bg-[#2D7A5E] text-white dark:border-[#7FD4B0] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                        : "border-black/10 bg-[#FFFFFF] text-[#5A6660] hover:text-[#1D2421] dark:border-white/10 dark:bg-[#1A2029] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                    }`}
                  >
                    {btn.short}
                  </button>
                );
              })}
            </div>
          )}

          {/* Task-Specific Alarm Sound Picker */}
          <div>
            <label
              htmlFor="edit-task-alarm-sound"
              className="mb-1.5 flex items-center gap-1.5 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]"
            >
              <Music className="h-3.5 w-3.5 text-[#C86D3B] dark:text-[#F5B983]" />
              <span>Riasztási hang ehhez a feladathoz</span>
            </label>
            <div className="flex items-center gap-2">
              <select
                id="edit-task-alarm-sound"
                value={alarmSound}
                onChange={(e) =>
                  setAlarmSound((e.target.value as AlarmSoundStyle) || "")
                }
                className="min-h-[46px] min-w-0 flex-1 cursor-pointer rounded-2xl border border-black/10 bg-[#F4F5F2] px-3.5 text-sm font-semibold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
              >
                <option value="">Alapértelmezett (Beállítások szerinti hang)</option>
                {ALARM_SOUND_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() =>
                  onPreviewAlarmSound(alarmSound === "" ? undefined : alarmSound)
                }
                className="inline-flex min-h-[46px] shrink-0 items-center gap-1.5 rounded-2xl border border-black/10 bg-[#F4F5F2] px-3.5 text-xs font-bold text-[#1D2421] whitespace-nowrap transition-colors hover:bg-black/5 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
              >
                <Volume2 className="h-4 w-4 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                <span>Hangpróba</span>
              </button>
            </div>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] rounded-2xl border border-black/10 px-4 py-2.5 text-sm font-semibold text-[#5A6660] transition-colors hover:bg-black/5 dark:border-white/10 dark:text-[#9AA6B5] dark:hover:bg-white/5"
            >
              Mégse
            </button>
            <button
              type="submit"
              disabled={!title.trim()}
              className="min-h-[48px] rounded-2xl bg-[#2D7A5E] px-5 py-2.5 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-40 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
            >
              Mentés
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
