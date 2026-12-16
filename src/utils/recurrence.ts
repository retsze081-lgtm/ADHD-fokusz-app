import type {
  IntervalUnit,
  QuietHoursSettings,
  RecurrenceType,
  TaskItem,
} from "../types";
import { getTodayKey } from "./storage";

export const RECURRENCE_OPTIONS: Array<{ value: RecurrenceType; label: string }> = [
  { value: "none", label: "Nincs (egyszeri)" },
  { value: "daily", label: "Naponta" },
  { value: "weekdays", label: "Minden hétköznap (H–P)" },
  { value: "weekends", label: "Minden hétvégén (Szo–V)" },
  { value: "custom_interval", label: "Egyedi napközönként" },
  { value: "specific_days", label: "A hét kiválasztott napjain" },
  { value: "monthly", label: "Havonta (kezdőnap szerint)" },
];

export const WEEKDAY_BUTTONS: Array<{ day: number; short: string; full: string }> = [
  { day: 1, short: "H", full: "Hétfő" },
  { day: 2, short: "K", full: "Kedd" },
  { day: 3, short: "Sze", full: "Szerda" },
  { day: 4, short: "Cs", full: "Csütörtök" },
  { day: 5, short: "P", full: "Péntek" },
  { day: 6, short: "Szo", full: "Szombat" },
  { day: 0, short: "V", full: "Vasárnap" },
];

export function parseDateKey(dateKey: string): { year: number; month: number; day: number } {
  const [y, m, d] = dateKey.split("-").map((n) => parseInt(n, 10));
  return {
    year: Number.isFinite(y) ? y : new Date().getFullYear(),
    month: Number.isFinite(m) ? m : new Date().getMonth() + 1,
    day: Number.isFinite(d) ? d : new Date().getDate(),
  };
}

export function toDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function getWeekdayFromDateKey(dateKey: string): number {
  const { year, month, day } = parseDateKey(dateKey);
  return new Date(year, month - 1, day).getDay();
}

export function addDaysToDateKey(dateKey: string, days: number): string {
  const { year, month, day } = parseDateKey(dateKey);
  return toDateKey(new Date(year, month - 1, day + days));
}

function addMonthsAnchored(dateKey: string, anchorDay: number): string {
  const { year, month } = parseDateKey(dateKey);
  const nextMonthIndex = month; // 1-based month -> 0-based next month
  const daysInTargetMonth = new Date(year, nextMonthIndex + 1, 0).getDate();
  const clampedDay = Math.min(anchorDay, daysInTargetMonth);
  return toDateKey(new Date(year, nextMonthIndex, clampedDay));
}

function findMatchingDateOnOrAfter(
  startFromKey: string,
  predicate: (dateKey: string) => boolean,
  maxLookahead = 14,
): string {
  for (let offset = 0; offset <= maxLookahead; offset++) {
    const candidate = addDaysToDateKey(startFromKey, offset);
    if (predicate(candidate)) {
      return candidate;
    }
  }
  return startFromKey;
}

export function computeInitialDueDate(
  task: Pick<
    TaskItem,
    "startDate" | "recurrence" | "intervalValue" | "intervalUnit" | "selectedWeekdays"
  >,
  todayKey: string = getTodayKey(),
): string {
  const startDate = task.startDate || todayKey;
  const recurrence = task.recurrence ?? "none";

  if (recurrence === "none" || recurrence === "daily" || recurrence === "custom_interval" || recurrence === "monthly") {
    return startDate;
  }

  if (recurrence === "weekdays") {
    return findMatchingDateOnOrAfter(startDate, (k) => {
      const dow = getWeekdayFromDateKey(k);
      return dow >= 1 && dow <= 5;
    });
  }

  if (recurrence === "weekends") {
    return findMatchingDateOnOrAfter(startDate, (k) => {
      const dow = getWeekdayFromDateKey(k);
      return dow === 0 || dow === 6;
    });
  }

  if (recurrence === "specific_days") {
    const days = task.selectedWeekdays ?? [];
    if (days.length === 0) return startDate;
    return findMatchingDateOnOrAfter(startDate, (k) =>
      days.includes(getWeekdayFromDateKey(k)),
    );
  }

  return startDate;
}

export function computeNextDueDateAfterCompletion(
  task: Pick<
    TaskItem,
    "startDate" | "recurrence" | "intervalValue" | "intervalUnit" | "selectedWeekdays" | "nextDueDate"
  >,
  todayKey: string = getTodayKey(),
): string | undefined {
  const recurrence = task.recurrence ?? "none";
  if (recurrence === "none") return undefined;

  const startDate = task.startDate || todayKey;
  const baseDate = todayKey >= startDate ? todayKey : startDate;
  const tomorrow = addDaysToDateKey(baseDate, 1);

  if (recurrence === "daily") {
    return tomorrow;
  }

  if (recurrence === "weekdays") {
    return findMatchingDateOnOrAfter(tomorrow, (k) => {
      const dow = getWeekdayFromDateKey(k);
      return dow >= 1 && dow <= 5;
    });
  }

  if (recurrence === "weekends") {
    return findMatchingDateOnOrAfter(tomorrow, (k) => {
      const dow = getWeekdayFromDateKey(k);
      return dow === 0 || dow === 6;
    });
  }

  if (recurrence === "custom_interval") {
    const n = Math.max(1, task.intervalValue ?? 2);
    const unit: IntervalUnit = task.intervalUnit ?? "days";
    const stepDays = unit === "weeks" ? n * 7 : n;
    let candidate = startDate;
    while (candidate <= baseDate) {
      candidate = addDaysToDateKey(candidate, stepDays);
    }
    return candidate;
  }

  if (recurrence === "specific_days") {
    const days =
      task.selectedWeekdays && task.selectedWeekdays.length > 0
        ? task.selectedWeekdays
        : [getWeekdayFromDateKey(baseDate)];
    return findMatchingDateOnOrAfter(tomorrow, (k) =>
      days.includes(getWeekdayFromDateKey(k)),
    );
  }

  if (recurrence === "monthly") {
    const anchorDay = parseDateKey(startDate).day;
    return addMonthsAnchored(baseDate, anchorDay);
  }

  return tomorrow;
}

const ICS_DAY_CODES: Record<number, string> = {
  1: "MO",
  2: "TU",
  3: "WE",
  4: "TH",
  5: "FR",
  6: "SA",
  0: "SU",
};

export function buildRRule(
  task: Pick<
    TaskItem,
    "startDate" | "recurrence" | "intervalValue" | "intervalUnit" | "selectedWeekdays"
  >,
  todayKey: string = getTodayKey(),
): string | undefined {
  const recurrence = task.recurrence ?? "none";
  switch (recurrence) {
    case "none":
      return undefined;
    case "daily":
      return "FREQ=DAILY";
    case "weekdays":
      return "FREQ=WEEKLY;BYDAY=MO,TU,WE,TH,FR";
    case "weekends":
      return "FREQ=WEEKLY;BYDAY=SA,SU";
    case "custom_interval": {
      const n = Math.max(1, task.intervalValue ?? 2);
      const unit: IntervalUnit = task.intervalUnit ?? "days";
      if (unit === "weeks") {
        return n > 1 ? `FREQ=WEEKLY;INTERVAL=${n}` : "FREQ=WEEKLY";
      }
      return n > 1 ? `FREQ=DAILY;INTERVAL=${n}` : "FREQ=DAILY";
    }
    case "specific_days": {
      const startDate = task.startDate || todayKey;
      const rawDays =
        task.selectedWeekdays && task.selectedWeekdays.length > 0
          ? task.selectedWeekdays
          : [getWeekdayFromDateKey(startDate)];
      const ordered = WEEKDAY_BUTTONS.filter((b) => rawDays.includes(b.day)).map(
        (b) => ICS_DAY_CODES[b.day],
      );
      return `FREQ=WEEKLY;BYDAY=${ordered.join(",")}`;
    }
    case "monthly": {
      const startDate = task.startDate || todayKey;
      const anchorDay = parseDateKey(startDate).day;
      return `FREQ=MONTHLY;BYMONTHDAY=${anchorDay}`;
    }
    default:
      return undefined;
  }
}

export function getRecurrenceSummary(task: Pick<
  TaskItem,
  "recurrence" | "intervalValue" | "intervalUnit" | "selectedWeekdays" | "startDate"
>): string {
  const recurrence = task.recurrence ?? "none";
  switch (recurrence) {
    case "daily":
      return "Naponta";
    case "weekdays":
      return "Hétköznapokon";
    case "weekends":
      return "Hétvégente";
    case "custom_interval": {
      const n = Math.max(1, task.intervalValue ?? 2);
      const unit = task.intervalUnit ?? "days";
      return unit === "weeks" ? `Minden ${n}. héten` : `Minden ${n}. napon`;
    }
    case "specific_days": {
      const days = task.selectedWeekdays ?? [];
      if (days.length === 0) return "Kiválasztott napokon";
      const labels = WEEKDAY_BUTTONS.filter((b) => days.includes(b.day)).map(
        (b) => b.short,
      );
      return labels.join(", ");
    }
    case "monthly": {
      const anchorDay = task.startDate ? parseDateKey(task.startDate).day : undefined;
      return anchorDay ? `Havonta (${anchorDay}.)` : "Havonta";
    }
    default:
      return "Nincs";
  }
}

export function formatDueDateHu(
  dateKey: string,
  todayKey: string = getTodayKey(),
): string {
  if (dateKey === todayKey) return "Ma";

  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  if (dateKey === tomorrowKey) return "Holnap";

  const { year, month, day } = parseDateKey(dateKey);
  const date = new Date(year, month - 1, day);
  return new Intl.DateTimeFormat("hu-HU", {
    month: "short",
    day: "numeric",
  }).format(date);
}

export function formatSessionDateDotHu(dateKey: string): string {
  if (/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    const [y, m, d] = dateKey.split("-");
    return `${y}. ${m}. ${d}.`;
  }
  const today = getTodayKey();
  const [y, m, d] = today.split("-");
  return `${y}. ${m}. ${d}.`;
}

export function getEffectiveDueDate(
  task: TaskItem,
  todayKey: string = getTodayKey(),
): string {
  if (task.nextDueDate) {
    if (task.startDate && task.startDate > task.nextDueDate) {
      return task.startDate;
    }
    return task.nextDueDate;
  }
  return task.startDate || todayKey;
}

export function isTaskScheduledForFuture(
  task: TaskItem,
  todayKey: string = getTodayKey(),
): boolean {
  if (task.done) return false;
  const effectiveDue = getEffectiveDueDate(task, todayKey);
  return effectiveDue > todayKey;
}

export function getTaskDueTimestampMs(
  task: TaskItem,
  todayKey: string = getTodayKey(),
): number | null {
  if (!task.dueTime || !/^\d{2}:\d{2}$/.test(task.dueTime)) {
    return null;
  }
  const effectiveDue = getEffectiveDueDate(task, todayKey);
  const { year, month, day } = parseDateKey(effectiveDue);
  const [hh, mm] = task.dueTime.split("-")[0].split(":").map((n) => parseInt(n, 10));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  return new Date(year, month - 1, day, hh, mm, 0, 0).getTime();
}

function parseTimeToMinutes(hhmm: string): number | null {
  if (!/^\d{2}:\d{2}$/.test(hhmm)) return null;
  const [hh, mm] = hhmm.split(":").map((n) => parseInt(n, 10));
  if (!Number.isFinite(hh) || !Number.isFinite(mm)) return null;
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

export function isWithinQuietHours(
  quietHours: QuietHoursSettings,
  now: Date = new Date(),
): boolean {
  if (!quietHours.enabled) return false;
  const startMin = parseTimeToMinutes(quietHours.startTime);
  const endMin = parseTimeToMinutes(quietHours.endTime);
  if (startMin === null || endMin === null || startMin === endMin) return false;

  const currentMin = now.getHours() * 60 + now.getMinutes();
  if (startMin < endMin) {
    return currentMin >= startMin && currentMin < endMin;
  }
  // Overnight window (e.g., 21:00 -> 08:00)
  return currentMin >= startMin || currentMin < endMin;
}

export interface DueCountdownInfo {
  label: string;
  isOverdue: boolean;
  isUrgentSoon: boolean;
  isSnoozed: boolean;
}

export function formatDueCountdownHu(
  dueTs: number,
  nowMs: number,
  snoozedUntil?: number,
): DueCountdownInfo {
  if (snoozedUntil && snoozedUntil > nowMs) {
    const diffSec = Math.max(1, Math.ceil((snoozedUntil - nowMs) / 1000));
    const mins = Math.floor(diffSec / 60);
    const secs = diffSec % 60;
    const label =
      mins >= 1
        ? `Halasztva: ${mins} p ${String(secs).padStart(2, "0")} mp múlva`
        : `Halasztva: ${secs} mp múlva`;
    return {
      label,
      isOverdue: false,
      isUrgentSoon: diffSec <= 60,
      isSnoozed: true,
    };
  }

  const diffMs = dueTs - nowMs;

  if (diffMs <= 0) {
    const elapsedSec = Math.floor(Math.abs(diffMs) / 1000);
    const elapsedMin = Math.floor(elapsedSec / 60);

    let label: string;
    if (elapsedSec < 60) {
      label = elapsedSec < 10 ? "MOST ESEDÉKES!" : `LEJÁRT ${elapsedSec} mp-e!`;
    } else if (elapsedMin < 60) {
      label = `LEJÁRT ${elapsedMin} perce!`;
    } else if (elapsedMin < 1440) {
      const hours = Math.floor(elapsedMin / 60);
      const remMin = elapsedMin % 60;
      label =
        remMin > 0
          ? `LEJÁRT ${hours} órája ${remMin} perce!`
          : `LEJÁRT ${hours} órája!`;
    } else {
      const days = Math.floor(elapsedMin / 1440);
      label = `LEJÁRT ${days} napja!`;
    }

    return {
      label,
      isOverdue: true,
      isUrgentSoon: true,
      isSnoozed: false,
    };
  }

  const totalSec = Math.ceil(diffMs / 1000);
  if (totalSec < 60) {
    return {
      label: `Esedékes: ${totalSec} mp múlva`,
      isOverdue: false,
      isUrgentSoon: true,
      isSnoozed: false,
    };
  }

  const totalMin = Math.ceil(diffMs / 60_000);
  if (totalMin < 60) {
    return {
      label: `Esedékes: ${totalMin} perc múlva`,
      isOverdue: false,
      isUrgentSoon: totalMin <= 5,
      isSnoozed: false,
    };
  }

  const totalHours = Math.floor(diffMs / 3_600_000);
  if (totalHours < 24) {
    const remMin = Math.floor((diffMs % 3_600_000) / 60_000);
    return {
      label:
        remMin > 0
          ? `Esedékes: ${totalHours} óra ${remMin} perc múlva`
          : `Esedékes: ${totalHours} óra múlva`,
      isOverdue: false,
      isUrgentSoon: false,
      isSnoozed: false,
    };
  }

  const days = Math.floor(diffMs / 86_400_000);
  const remHours = Math.floor((diffMs % 86_400_000) / 3_600_000);
  return {
    label:
      remHours > 0
        ? `Esedékes: ${days} nap ${remHours} óra múlva`
        : `Esedékes: ${days} nap múlva`,
    isOverdue: false,
    isUrgentSoon: false,
    isSnoozed: false,
  };
}

