import type { CompletionLogEntry, TaskItem } from "../types";
import {
  addDaysToDateKey,
  computeNextDueDateAfterCompletion,
  getEffectiveDueDate,
  isTaskScheduledForFuture,
} from "./recurrence";
import { createId, pruneHistoryLast30Days } from "./storage";

export interface RecurringStreakDisplay {
  streakLabel: string;
  totalLabel?: string;
  isNewMomentum: boolean;
}

export function applyStreakOnTaskCompletion(
  task: TaskItem,
  todayKey: string,
): Pick<
  TaskItem,
  | "totalCompletions"
  | "currentStreak"
  | "lastCompletedDateKey"
  | "prevStreakSnapshot"
> {
  const recurrence = task.recurrence ?? "none";
  if (recurrence === "none") {
    return {
      totalCompletions: task.totalCompletions,
      currentStreak: task.currentStreak,
      lastCompletedDateKey: task.lastCompletedDateKey,
      prevStreakSnapshot: undefined,
    };
  }

  const prevTotal = Math.max(0, task.totalCompletions ?? 0);
  const prevStreak = Math.max(0, task.currentStreak ?? 0);
  const prevStreakSnapshot = {
    totalCompletions: prevTotal,
    currentStreak: prevStreak,
    lastCompletedDateKey: task.lastCompletedDateKey,
  };

  const nextTotal = prevTotal + 1;
  const effectiveDue = getEffectiveDueDate(task, todayKey);
  const isUninterrupted = prevTotal === 0 || todayKey <= effectiveDue;
  const nextStreak = isUninterrupted ? Math.max(1, prevStreak + 1) : 1;

  return {
    totalCompletions: nextTotal,
    currentStreak: nextStreak,
    lastCompletedDateKey: todayKey,
    prevStreakSnapshot,
  };
}

export function revertStreakOnTaskUncheck(
  task: TaskItem,
): Pick<
  TaskItem,
  | "totalCompletions"
  | "currentStreak"
  | "lastCompletedDateKey"
  | "prevStreakSnapshot"
> {
  const recurrence = task.recurrence ?? "none";
  if (recurrence === "none") {
    return {
      totalCompletions: task.totalCompletions,
      currentStreak: task.currentStreak,
      lastCompletedDateKey: task.lastCompletedDateKey,
      prevStreakSnapshot: undefined,
    };
  }

  if (task.prevStreakSnapshot) {
    return {
      totalCompletions: task.prevStreakSnapshot.totalCompletions,
      currentStreak: task.prevStreakSnapshot.currentStreak,
      lastCompletedDateKey: task.prevStreakSnapshot.lastCompletedDateKey,
      prevStreakSnapshot: undefined,
    };
  }

  return {
    totalCompletions: Math.max(0, (task.totalCompletions ?? 1) - 1),
    currentStreak: Math.max(0, (task.currentStreak ?? 1) - 1),
    lastCompletedDateKey: task.lastCompletedDateKey,
    prevStreakSnapshot: undefined,
  };
}

export function getRecurringStreakDisplay(
  task: TaskItem,
  todayKey: string,
): RecurringStreakDisplay | null {
  if ((task.recurrence ?? "none") === "none") return null;

  const total = Math.max(0, task.totalCompletions ?? 0);
  const streak = Math.max(0, task.currentStreak ?? 0);
  const effectiveDue = getEffectiveDueDate(task, todayKey);
  const missedBeforeToday = !task.done && total > 0 && effectiveDue < todayKey;

  if (total === 0) {
    return {
      streakLabel: "🔥 0 alkalom",
      isNewMomentum: false,
    };
  }

  if (missedBeforeToday) {
    return {
      streakLabel: "🔥 Új lendület vár ma",
      totalLabel: `🌟 Összesen ${total}x teljesítve`,
      isNewMomentum: true,
    };
  }

  if (streak <= 1 && total > 1) {
    return {
      streakLabel: "🔥 Új lendület: 1. nap",
      totalLabel: `🌟 Összesen ${total}x teljesítve`,
      isNewMomentum: true,
    };
  }

  if (total > streak) {
    return {
      streakLabel: `🔥 ${streak} alkalom`,
      totalLabel: `🌟 Összesen ${total}x teljesítve`,
      isNewMomentum: false,
    };
  }

  return {
    streakLabel: `🔥 ${streak} alkalom`,
    isNewMomentum: false,
  };
}

function ensureTaskArchived(
  history: CompletionLogEntry[],
  task: TaskItem,
  dateKey: string,
): CompletionLogEntry[] {
  const alreadyLogged = history.some(
    (entry) =>
      entry.kind === "task" &&
      entry.taskId === task.id &&
      entry.dateKey === dateKey,
  );
  if (alreadyLogged) return history;

  const entry: CompletionLogEntry = {
    id: createId(),
    dateKey,
    taskId: task.id,
    title: task.title,
    category: task.category,
    completedAt: task.completedAt ?? Date.now(),
    kind: "task",
  };
  return [entry, ...history];
}

export function rolloverCompletedTasksForDayChange(
  tasks: TaskItem[],
  history: CompletionLogEntry[],
  currentTodayKey: string,
  lastActiveDateKey?: string | null,
): {
  nextTasks: TaskItem[];
  nextHistory: CompletionLogEntry[];
  changed: boolean;
} {
  let nextHistory = [...history];
  const nextTasks: TaskItem[] = [];
  let changed = false;

  for (const task of tasks) {
    if (!task.done) {
      nextTasks.push(task);
      continue;
    }

    const completedDay =
      task.completedDateKey ??
      (lastActiveDateKey && lastActiveDateKey < currentTodayKey
        ? lastActiveDateKey
        : currentTodayKey);

    if (completedDay >= currentTodayKey) {
      nextTasks.push(task);
      continue;
    }

    changed = true;
    nextHistory = ensureTaskArchived(nextHistory, task, completedDay);

    const recurrence = task.recurrence ?? "none";
    if (recurrence === "none") {
      // Once-off completed task: remove from active/daily view (preserved in 30-day archive)
      continue;
    }

    // Recurring completed task: reset and advance to next due date
    const nextDue = computeNextDueDateAfterCompletion(task, completedDay);
    nextTasks.push({
      ...task,
      done: false,
      completedAt: undefined,
      completedDateKey: undefined,
      prevStreakSnapshot: undefined,
      snoozedUntil: undefined,
      nextDueDate: nextDue,
      steps: task.steps.map((s) => ({ ...s, done: false })),
    });
  }

  return {
    nextTasks,
    nextHistory: pruneHistoryLast30Days(nextHistory, currentTodayKey),
    changed,
  };
}

export function closeDayAndArchiveTasks(
  tasks: TaskItem[],
  history: CompletionLogEntry[],
  todayKey: string,
): {
  nextTasks: TaskItem[];
  nextHistory: CompletionLogEntry[];
  archivedOnceCount: number;
  rescheduledRecurringCount: number;
  rolledUnfinishedCount: number;
} {
  const tomorrowKey = addDaysToDateKey(todayKey, 1);
  let nextHistory = [...history];
  const nextTasks: TaskItem[] = [];
  let archivedOnceCount = 0;
  let rescheduledRecurringCount = 0;
  let rolledUnfinishedCount = 0;

  for (const task of tasks) {
    if (task.done) {
      const completedDay = task.completedDateKey ?? todayKey;
      nextHistory = ensureTaskArchived(nextHistory, task, completedDay);

      const recurrence = task.recurrence ?? "none";
      if (recurrence === "none") {
        archivedOnceCount += 1;
        continue;
      }

      rescheduledRecurringCount += 1;
      const nextDue = computeNextDueDateAfterCompletion(task, completedDay);
      nextTasks.push({
        ...task,
        done: false,
        completedAt: undefined,
        completedDateKey: undefined,
        prevStreakSnapshot: undefined,
        snoozedUntil: undefined,
        nextDueDate: nextDue,
        steps: task.steps.map((s) => ({ ...s, done: false })),
      });
      continue;
    }

    if (!isTaskScheduledForFuture(task, todayKey)) {
      rolledUnfinishedCount += 1;
      const currentStart = task.startDate || todayKey;
      nextTasks.push({
        ...task,
        snoozedUntil: undefined,
        startDate: currentStart < tomorrowKey ? tomorrowKey : currentStart,
        nextDueDate: tomorrowKey,
      });
      continue;
    }

    nextTasks.push(task);
  }

  return {
    nextTasks,
    nextHistory: pruneHistoryLast30Days(nextHistory, todayKey),
    archivedOnceCount,
    rescheduledRecurringCount,
    rolledUnfinishedCount,
  };
}
