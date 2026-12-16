import type {
  AlarmSoundStyle,
  AppBackupData,
  BrainDumpIdea,
  CompletionLogEntry,
  DailyProgress,
  NagIntervalMinutes,
  NagScope,
  NagSettings,
  QuietHoursSettings,
  RescueMeal,
  ShoppingItem,
  TaskItem,
  ThemeMode,
} from "../types";

const TASKS_KEY = "csakegy_tasks_v1";
const IDEAS_KEY = "csakegy_ideas_v1";
const PROGRESS_KEY = "csakegy_progress_v1";
const THEME_KEY = "csakegy_theme_v1";
const HISTORY_KEY = "csakegy_history_v1";
const NAG_KEY = "csakegy_nag_v1";
const BACKUP_META_KEY = "csakegy_backup_meta_v1";
const LAST_ACTIVE_DATE_KEY = "csakegy_last_active_date_v1";
const RESCUE_MEALS_KEY = "csakegy_rescue_meals_v1";
const SHOPPING_ITEMS_KEY = "csakegy_shopping_v1";
const WEEKLY_REMINDER_MS = 7 * 24 * 60 * 60 * 1000;

export interface BackupReminderMeta {
  lastBackupAt?: number;
  lastDismissedAt?: number;
}

export function loadLastActiveDateKey(): string | null {
  try {
    const raw = localStorage.getItem(LAST_ACTIVE_DATE_KEY);
    if (raw && /^\d{4}-\d{2}-\d{2}$/.test(raw)) return raw;
    return null;
  } catch {
    return null;
  }
}

export function saveLastActiveDateKey(dateKey: string): void {
  try {
    localStorage.setItem(LAST_ACTIVE_DATE_KEY, dateKey);
  } catch {
    // Ignore
  }
}

export function getTodayKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

const DEFAULT_TASKS: TaskItem[] = [
  {
    id: "starter-1",
    title: "Íróasztal és szoba gyors rendbetétele",
    done: false,
    createdAt: Date.now() - 300000,
    expanded: true,
    category: "Háztartás",
    steps: [
      {
        id: "starter-1-s1",
        title: "Gyűjtsd össze a bögréket és vidd ki a konyhába",
        minutes: 2,
        done: false,
      },
      {
        id: "starter-1-s2",
        title: "Tegyél egy halomba minden papírt az asztalon",
        minutes: 3,
        done: false,
      },
      {
        id: "starter-1-s3",
        title: "Dobd ki a látható szemetet 2 perc alatt",
        minutes: 2,
        done: false,
      },
    ],
  },
  {
    id: "starter-2",
    title: "Halogatott fontos e-mail megírása",
    done: false,
    createdAt: Date.now() - 200000,
    expanded: false,
    category: "Munka / Tanulás",
    steps: [],
  },
  {
    id: "starter-3",
    title: "Bevásárlólista összeállítása a hétre",
    done: false,
    createdAt: Date.now() - 100000,
    expanded: false,
    category: "Háztartás",
    steps: [],
  },
];

const DEFAULT_IDEAS: BrainDumpIdea[] = [
  {
    id: "idea-starter-1",
    text: "Utánanézni egy jó zajszűrős fülhallgatónak munkához",
    createdAt: Date.now() - 500000,
    category: "Személyes / Szabadidő",
  },
];

export function sanitizeTasksList(rawList: unknown[]): TaskItem[] {
  const today = getTodayKey();
  return rawList
    .filter((entry): entry is Record<string, unknown> => Boolean(entry && typeof entry === "object"))
    .map((rawItem) => {
      const item = rawItem as unknown as Omit<TaskItem, "recurrence"> & { recurrence?: string };
      const isLegacyWeekly = item.recurrence === "weekly";
      const migratedRecurrence = isLegacyWeekly ? "custom_interval" : item.recurrence;
      const migratedIntervalValue = isLegacyWeekly ? 1 : item.intervalValue;
      const migratedIntervalUnit = isLegacyWeekly ? "weeks" : item.intervalUnit;

      return {
        ...item,
        id: typeof item.id === "string" && item.id ? item.id : createId(),
        title: typeof item.title === "string" ? item.title : "Névtelen feladat",
        done: Boolean(item.done),
        createdAt: typeof item.createdAt === "number" ? item.createdAt : Date.now(),
        steps: Array.isArray(item.steps) ? item.steps : [],
        expanded: Boolean(item.expanded),
        isCategorizing: false,
        startDate: item.startDate || today,
        dueTime:
          typeof item.dueTime === "string" && /^\d{2}:\d{2}$/.test(item.dueTime)
            ? item.dueTime
            : undefined,
        snoozedUntil:
          typeof item.snoozedUntil === "number" ? item.snoozedUntil : undefined,
        recurrence: (migratedRecurrence as TaskItem["recurrence"]) ?? "none",
        intervalValue: migratedIntervalValue,
        intervalUnit: migratedIntervalUnit,
        alarmSound: VALID_SOUND_STYLES.includes(item.alarmSound as AlarmSoundStyle)
          ? (item.alarmSound as AlarmSoundStyle)
          : undefined,
        completedAt:
          typeof item.completedAt === "number" ? item.completedAt : undefined,
        completedDateKey:
          typeof item.completedDateKey === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(item.completedDateKey)
            ? item.completedDateKey
            : undefined,
        totalCompletions:
          typeof item.totalCompletions === "number" && item.totalCompletions >= 0
            ? Math.floor(item.totalCompletions)
            : undefined,
        currentStreak:
          typeof item.currentStreak === "number" && item.currentStreak >= 0
            ? Math.floor(item.currentStreak)
            : undefined,
        lastCompletedDateKey:
          typeof item.lastCompletedDateKey === "string" &&
          /^\d{4}-\d{2}-\d{2}$/.test(item.lastCompletedDateKey)
            ? item.lastCompletedDateKey
            : undefined,
        prevStreakSnapshot:
          item.prevStreakSnapshot &&
          typeof item.prevStreakSnapshot === "object" &&
          typeof item.prevStreakSnapshot.totalCompletions === "number" &&
          typeof item.prevStreakSnapshot.currentStreak === "number"
            ? {
                totalCompletions: Math.max(
                  0,
                  Math.floor(item.prevStreakSnapshot.totalCompletions),
                ),
                currentStreak: Math.max(
                  0,
                  Math.floor(item.prevStreakSnapshot.currentStreak),
                ),
                lastCompletedDateKey:
                  typeof item.prevStreakSnapshot.lastCompletedDateKey === "string" &&
                  /^\d{4}-\d{2}-\d{2}$/.test(item.prevStreakSnapshot.lastCompletedDateKey)
                    ? item.prevStreakSnapshot.lastCompletedDateKey
                    : undefined,
              }
            : undefined,
      };
    });
}

export function loadTasks(): TaskItem[] {
  try {
    const raw = localStorage.getItem(TASKS_KEY);
    if (!raw) return DEFAULT_TASKS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_TASKS;
    return sanitizeTasksList(parsed);
  } catch {
    return DEFAULT_TASKS;
  }
}

export function saveTasks(tasks: TaskItem[]): void {
  try {
    localStorage.setItem(TASKS_KEY, JSON.stringify(tasks));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadIdeas(): BrainDumpIdea[] {
  try {
    const raw = localStorage.getItem(IDEAS_KEY);
    if (!raw) return DEFAULT_IDEAS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_IDEAS;
    return parsed
      .filter((item): item is Record<string, unknown> =>
        Boolean(item && typeof item === "object" && typeof item.text === "string"),
      )
      .map((item) => {
        const typed = item as unknown as BrainDumpIdea;
        return {
          ...typed,
          sessionDate:
            typeof typed.sessionDate === "string" &&
            /^\d{4}-\d{2}-\d{2}$/.test(typed.sessionDate)
              ? typed.sessionDate
              : undefined,
          isCategorizing: false,
        };
      });
  } catch {
    return DEFAULT_IDEAS;
  }
}

export function saveIdeas(ideas: BrainDumpIdea[]): void {
  try {
    localStorage.setItem(IDEAS_KEY, JSON.stringify(ideas));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadProgress(): DailyProgress {
  const today = getTodayKey();
  try {
    const raw = localStorage.getItem(PROGRESS_KEY);
    if (!raw) {
      return { dateKey: today, completedCount: 0, dailyGoal: 6, focusMinutes: 0 };
    }
    const parsed = JSON.parse(raw) as Partial<DailyProgress>;
    if (parsed.dateKey !== today) {
      return {
        dateKey: today,
        completedCount: 0,
        dailyGoal: typeof parsed.dailyGoal === "number" ? parsed.dailyGoal : 6,
        focusMinutes: 0,
      };
    }
    return {
      dateKey: today,
      completedCount: typeof parsed.completedCount === "number" ? parsed.completedCount : 0,
      dailyGoal: typeof parsed.dailyGoal === "number" ? parsed.dailyGoal : 6,
      focusMinutes: typeof parsed.focusMinutes === "number" ? parsed.focusMinutes : 0,
    };
  } catch {
    return { dateKey: today, completedCount: 0, dailyGoal: 6, focusMinutes: 0 };
  }
}

export function saveProgress(progress: DailyProgress): void {
  try {
    localStorage.setItem(PROGRESS_KEY, JSON.stringify(progress));
  } catch {
    // Ignore storage quota errors silently
  }
}

export function loadTheme(): ThemeMode {
  try {
    const raw = localStorage.getItem(THEME_KEY);
    if (raw === "pastel" || raw === "dark") return raw;
    return "dark";
  } catch {
    return "dark";
  }
}

export function saveTheme(theme: ThemeMode): void {
  try {
    localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore
  }
}

function getCutoffDateKey30Days(referenceDateKey: string = getTodayKey()): string {
  const [y, m, d] = referenceDateKey.split("-").map((n) => parseInt(n, 10));
  const date = new Date(
    Number.isFinite(y) ? y : new Date().getFullYear(),
    (Number.isFinite(m) ? m : new Date().getMonth() + 1) - 1,
    (Number.isFinite(d) ? d : new Date().getDate()) - 29,
  );
  const ry = date.getFullYear();
  const rm = String(date.getMonth() + 1).padStart(2, "0");
  const rd = String(date.getDate()).padStart(2, "0");
  return `${ry}-${rm}-${rd}`;
}

export function pruneHistoryLast30Days(
  history: CompletionLogEntry[],
  referenceDateKey: string = getTodayKey(),
): CompletionLogEntry[] {
  const cutoff = getCutoffDateKey30Days(referenceDateKey);
  return history
    .filter((entry) => entry.dateKey >= cutoff)
    .sort((a, b) => b.completedAt - a.completedAt)
    .slice(0, 1500);
}

export function loadHistory(): CompletionLogEntry[] {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const valid = parsed.filter(
      (entry): entry is CompletionLogEntry =>
        Boolean(entry && typeof entry === "object" && typeof entry.dateKey === "string" && typeof entry.title === "string"),
    );
    return pruneHistoryLast30Days(valid);
  } catch {
    return [];
  }
}

export function saveHistory(history: CompletionLogEntry[]): void {
  try {
    const trimmed = pruneHistoryLast30Days(history);
    localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage quota errors silently
  }
}

const VALID_NAG_INTERVALS: NagIntervalMinutes[] = [15, 30, 60];
const VALID_NAG_SCOPES: NagScope[] = ["all_active", "due_only"];
const VALID_SOUND_STYLES: AlarmSoundStyle[] = [
  "tibetan_gong",
  "digital_alarm",
  "spaceship_siren",
  "retro_arcade",
];
const DEFAULT_QUIET_HOURS: QuietHoursSettings = {
  enabled: false,
  startTime: "21:00",
  endTime: "08:00",
};

function sanitizeVolume(raw: unknown): number {
  if (typeof raw !== "number" || !Number.isFinite(raw)) return 0.75;
  return Math.min(1, Math.max(0.1, Math.round(raw * 20) / 20));
}

function sanitizeSoundStyle(raw: unknown): AlarmSoundStyle {
  return VALID_SOUND_STYLES.includes(raw as AlarmSoundStyle)
    ? (raw as AlarmSoundStyle)
    : "spaceship_siren";
}

function sanitizeQuietHours(raw?: Partial<QuietHoursSettings>): QuietHoursSettings {
  const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/;
  return {
    enabled: Boolean(raw?.enabled),
    startTime:
      typeof raw?.startTime === "string" && timePattern.test(raw.startTime)
        ? raw.startTime
        : DEFAULT_QUIET_HOURS.startTime,
    endTime:
      typeof raw?.endTime === "string" && timePattern.test(raw.endTime)
        ? raw.endTime
        : DEFAULT_QUIET_HOURS.endTime,
  };
}

export function loadNagSettings(): NagSettings {
  try {
    const raw = localStorage.getItem(NAG_KEY);
    if (!raw) {
      return {
        enabled: false,
        intervalMinutes: 30,
        scope: "all_active",
        quietHours: { ...DEFAULT_QUIET_HOURS },
        soundStyle: "spaceship_siren",
        volume: 0.75,
      };
    }
    const parsed = JSON.parse(raw) as Partial<NagSettings>;
    const interval = VALID_NAG_INTERVALS.includes(parsed.intervalMinutes as NagIntervalMinutes)
      ? (parsed.intervalMinutes as NagIntervalMinutes)
      : 30;
    const scope = VALID_NAG_SCOPES.includes(parsed.scope as NagScope)
      ? (parsed.scope as NagScope)
      : "all_active";
    return {
      enabled: Boolean(parsed.enabled),
      intervalMinutes: interval,
      scope,
      quietHours: sanitizeQuietHours(parsed.quietHours),
      soundStyle: sanitizeSoundStyle(parsed.soundStyle),
      volume: sanitizeVolume(parsed.volume),
    };
  } catch {
    return {
      enabled: false,
      intervalMinutes: 30,
      scope: "all_active",
      quietHours: { ...DEFAULT_QUIET_HOURS },
      soundStyle: "spaceship_siren",
      volume: 0.75,
    };
  }
}

export function saveNagSettings(settings: NagSettings): void {
  try {
    localStorage.setItem(NAG_KEY, JSON.stringify(settings));
  } catch {
    // Ignore
  }
}

export function loadBackupReminderMeta(): BackupReminderMeta {
  try {
    const raw = localStorage.getItem(BACKUP_META_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<BackupReminderMeta>;
    return {
      lastBackupAt:
        typeof parsed.lastBackupAt === "number" ? parsed.lastBackupAt : undefined,
      lastDismissedAt:
        typeof parsed.lastDismissedAt === "number"
          ? parsed.lastDismissedAt
          : undefined,
    };
  } catch {
    return {};
  }
}

export function saveBackupReminderMeta(meta: BackupReminderMeta): void {
  try {
    localStorage.setItem(BACKUP_META_KEY, JSON.stringify(meta));
  } catch {
    // Ignore
  }
}

export const DEFAULT_RESCUE_MEALS: RescueMeal[] = [
  { id: "meal-1", name: "Kefir + kifli", prepMinutes: 1 },
  { id: "meal-2", name: "Kész humusz + répa", prepMinutes: 2 },
  { id: "meal-3", name: "Tojásrántotta", prepMinutes: 5 },
  { id: "meal-4", name: "Mogyoróvajas pirítós", prepMinutes: 3 },
  { id: "meal-5", name: "Tonhalkonzerv + puffasztott rizs", prepMinutes: 2 },
];

export function sanitizeRescueMeals(rawList: unknown[]): RescueMeal[] {
  return rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object"),
    )
    .map((item) => ({
      id: typeof item.id === "string" && item.id ? item.id : createId(),
      name: typeof item.name === "string" ? item.name.trim() : "",
      prepMinutes:
        typeof item.prepMinutes === "number" && item.prepMinutes > 0
          ? Math.min(30, Math.round(item.prepMinutes))
          : 3,
    }))
    .filter((m) => m.name.length > 0);
}

export function loadRescueMeals(): RescueMeal[] {
  try {
    const raw = localStorage.getItem(RESCUE_MEALS_KEY);
    if (!raw) return DEFAULT_RESCUE_MEALS;
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return DEFAULT_RESCUE_MEALS;
    return sanitizeRescueMeals(parsed);
  } catch {
    return DEFAULT_RESCUE_MEALS;
  }
}

export function saveRescueMeals(meals: RescueMeal[]): void {
  try {
    localStorage.setItem(RESCUE_MEALS_KEY, JSON.stringify(meals));
  } catch {
    // Ignore
  }
}

export function sanitizeShoppingItems(rawList: unknown[]): ShoppingItem[] {
  return rawList
    .filter((entry): entry is Record<string, unknown> =>
      Boolean(entry && typeof entry === "object"),
    )
    .map((item) => ({
      id: typeof item.id === "string" && item.id ? item.id : createId(),
      name: typeof item.name === "string" ? item.name.trim() : "",
      checked: Boolean(item.checked),
      createdAt:
        typeof item.createdAt === "number" ? item.createdAt : Date.now(),
      fromBrainDump: Boolean(item.fromBrainDump),
    }))
    .filter((i) => i.name.length > 0);
}

export function loadShoppingItems(): ShoppingItem[] {
  try {
    const raw = localStorage.getItem(SHOPPING_ITEMS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return sanitizeShoppingItems(parsed);
  } catch {
    return [];
  }
}

export function saveShoppingItems(items: ShoppingItem[]): void {
  try {
    localStorage.setItem(SHOPPING_ITEMS_KEY, JSON.stringify(items));
  } catch {
    // Ignore
  }
}

export function shouldShowWeeklyBackupReminder(
  meta: BackupReminderMeta,
  now: number = Date.now(),
): boolean {
  const latestTouch = Math.max(meta.lastBackupAt ?? 0, meta.lastDismissedAt ?? 0);
  if (latestTouch === 0) return true;
  return now - latestTouch >= WEEKLY_REMINDER_MS;
}

function buildBackupPayload(
  payload: Omit<AppBackupData, "version" | "exportedAt">,
): { filename: string; blob: Blob; file: File } {
  const fullData: AppBackupData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  const filename = `adhd-seged-mentes-${getTodayKey()}.json`;
  const json = JSON.stringify(fullData, null, 2);
  const blob = new Blob([json], { type: "application/json;charset=utf-8" });
  const file = new File([blob], filename, { type: "application/json" });
  return { filename, blob, file };
}

function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}

export function downloadBackupJson(
  payload: Omit<AppBackupData, "version" | "exportedAt">,
): void {
  const { blob, filename } = buildBackupPayload(payload);
  triggerBlobDownload(blob, filename);
}

export type BackupShareOutcome = "shared" | "downloaded" | "cancelled";

export async function shareOrDownloadBackupJson(
  payload: Omit<AppBackupData, "version" | "exportedAt">,
): Promise<BackupShareOutcome> {
  const { file, blob, filename } = buildBackupPayload(payload);

  const canShareFiles =
    typeof navigator !== "undefined" &&
    typeof navigator.share === "function" &&
    typeof navigator.canShare === "function" &&
    (() => {
      try {
        return navigator.canShare({ files: [file] });
      } catch {
        return false;
      }
    })();

  if (canShareFiles) {
    try {
      await navigator.share({
        title: "CsakEgy biztonsági mentés",
        text: "Heti biztonsági mentés (teendők, szabályok és előzmények)",
        files: [file],
      });
      return "shared";
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        return "cancelled";
      }
      // Fallback to direct file download if share failed (e.g. desktop / iframe policy)
    }
  }

  triggerBlobDownload(blob, filename);
  return "downloaded";
}

export function parseBackupJson(rawText: string): AppBackupData {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error("A kiválasztott fájl nem érvényes JSON formátumú.");
  }

  if (!parsed || typeof parsed !== "object") {
    throw new Error("A fájl szerkezete nem felismerhető.");
  }

  const obj = parsed as Partial<AppBackupData>;
  if (!Array.isArray(obj.tasks) && !Array.isArray(obj.ideas)) {
    throw new Error("Ez a fájl nem tartalmaz CsakEgy teendőket vagy ötleteket.");
  }

  const today = getTodayKey();
  const tasks = Array.isArray(obj.tasks) ? sanitizeTasksList(obj.tasks) : [];
  const ideas = Array.isArray(obj.ideas)
    ? obj.ideas
        .filter((i): i is BrainDumpIdea => Boolean(i && typeof i === "object" && typeof i.text === "string"))
        .map((i) => ({
          ...i,
          sessionDate:
            typeof i.sessionDate === "string" && /^\d{4}-\d{2}-\d{2}$/.test(i.sessionDate)
              ? i.sessionDate
              : undefined,
          isCategorizing: false,
        }))
    : [];

  const history = Array.isArray(obj.history)
    ? pruneHistoryLast30Days(
        obj.history.filter(
          (h): h is CompletionLogEntry =>
            Boolean(h && typeof h === "object" && typeof h.dateKey === "string" && typeof h.title === "string"),
        ),
        today,
      )
    : [];

  const rawProgress = obj.progress;
  const progress: DailyProgress =
    rawProgress && typeof rawProgress === "object"
      ? {
          dateKey: typeof rawProgress.dateKey === "string" ? rawProgress.dateKey : today,
          completedCount:
            typeof rawProgress.completedCount === "number" ? rawProgress.completedCount : 0,
          dailyGoal: typeof rawProgress.dailyGoal === "number" ? rawProgress.dailyGoal : 6,
          focusMinutes:
            typeof rawProgress.focusMinutes === "number" ? rawProgress.focusMinutes : 0,
        }
      : { dateKey: today, completedCount: 0, dailyGoal: 6, focusMinutes: 0 };

  const theme: ThemeMode = obj.theme === "pastel" ? "pastel" : "dark";
  const interval = VALID_NAG_INTERVALS.includes(obj.nagSettings?.intervalMinutes as NagIntervalMinutes)
    ? (obj.nagSettings!.intervalMinutes as NagIntervalMinutes)
    : 30;
  const scope = VALID_NAG_SCOPES.includes(obj.nagSettings?.scope as NagScope)
    ? (obj.nagSettings!.scope as NagScope)
    : "all_active";
  const nagSettings: NagSettings = {
    enabled: Boolean(obj.nagSettings?.enabled),
    intervalMinutes: interval,
    scope,
    quietHours: sanitizeQuietHours(obj.nagSettings?.quietHours),
    soundStyle: sanitizeSoundStyle(obj.nagSettings?.soundStyle),
    volume: sanitizeVolume(obj.nagSettings?.volume),
  };

  const rescueMeals = Array.isArray(obj.rescueMeals)
    ? sanitizeRescueMeals(obj.rescueMeals)
    : undefined;
  const shoppingItems = Array.isArray(obj.shoppingItems)
    ? sanitizeShoppingItems(obj.shoppingItems)
    : undefined;

  return {
    version: typeof obj.version === "number" ? obj.version : 1,
    exportedAt: typeof obj.exportedAt === "string" ? obj.exportedAt : new Date().toISOString(),
    tasks,
    ideas,
    progress,
    history,
    theme,
    nagSettings,
    ...(rescueMeals !== undefined ? { rescueMeals } : {}),
    ...(shoppingItems !== undefined ? { shoppingItems } : {}),
  };
}
