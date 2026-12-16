import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { User } from "firebase/auth";
import {
  Archive,
  ArrowUpRight,
  BarChart3,
  BellRing,
  Calendar,
  CalendarClock,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Cloud,
  Dices,
  HelpCircle,
  Lightbulb,
  ListTodo,
  LogOut,
  Moon,
  MoonStar,
  Play,
  Plus,
  Settings,
  Share2,
  ShieldCheck,
  Sparkles,
  Sun,
  Trash2,
  UploadCloud,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  X,
} from "lucide-react";
import { BrainDumpModal } from "./components/BrainDumpModal";
import { ConfettiBurst } from "./components/ConfettiBurst";
import { DailyWrapUpModal } from "./components/DailyWrapUpModal";
import { DecisionSpinnerModal } from "./components/DecisionSpinnerModal";
import { FocusModeView } from "./components/FocusModeView";
import { FoodAndShoppingView } from "./components/FoodAndShoppingView";
import type { FridgeRecipePayload } from "./components/FoodAndShoppingView";
import { GoogleSignInButton } from "./components/GoogleSignInButton";
import { HelpGuideModal } from "./components/HelpGuideModal";
import { HistoryArchiveModal } from "./components/HistoryArchiveModal";
import { MealSpinnerModal } from "./components/MealSpinnerModal";
import { NagAlarmOverlay } from "./components/NagAlarmOverlay";
import type { ActiveAlarmEvent } from "./components/NagAlarmOverlay";
import { PhotoChaosModal } from "./components/PhotoChaosModal";
import type { PhotoChaosBreakdownPayload } from "./components/PhotoChaosModal";
import { OfflineIndicator, PWAInstallButton } from "./components/PWAInstallButton";
import { ScheduledTasksView } from "./components/ScheduledTasksView";
import { SettingsModal } from "./components/SettingsModal";
import { TaskCard } from "./components/TaskCard";
import type { ScheduleUpdate } from "./components/TaskCard";
import { TaskEditModal } from "./components/TaskEditModal";
import type { TaskEditPayload } from "./components/TaskEditModal";
import type {
  ActiveTab,
  AlarmSoundStyle,
  AppBackupData,
  BrainDumpIdea,
  CompletionLogEntry,
  DailyProgress,
  FocusTarget,
  LifeCategory,
  MicroStep,
  NagIntervalMinutes,
  NagScope,
  NagSettings,
  RescueMeal,
  ShoppingItem,
  TaskItem,
  ThemeMode,
} from "./types";
import {
  CATEGORY_META,
  CategoryTag,
  LIFE_CATEGORIES,
} from "./utils/categories";
import {
  addDaysToDateKey,
  computeInitialDueDate,
  computeNextDueDateAfterCompletion,
  formatDueDateHu,
  formatSessionDateDotHu,
  getTaskDueTimestampMs,
  getWeekdayFromDateKey,
  isTaskScheduledForFuture,
  isWithinQuietHours,
  toDateKey,
} from "./utils/recurrence";
import {
  ensureAudioResumed,
  pickEncouragingMessage,
  playSoftChime,
  playUrgentAlarmPattern,
  triggerAlarmVibration,
  unlockAudio,
} from "./utils/celebration";
import {
  requestNotificationPermission,
  sendDueTaskNotification,
} from "./utils/notifications";
import { initAuth, googleSignIn, logoutGoogle } from "./utils/googleAuth";
import {
  DriveAuthExpiredError,
  deleteDriveBackupFile,
  downloadDriveBackupFile,
  listDriveBackupFiles,
  overwriteDriveBackupFile,
  uploadBackupToDrive,
} from "./utils/googleDrive";
import type { DriveBackupFile } from "./utils/googleDrive";
import {
  applyStreakOnTaskCompletion,
  closeDayAndArchiveTasks,
  revertStreakOnTaskUncheck,
  rolloverCompletedTasksForDayChange,
} from "./utils/lifecycle";
import {
  createId,
  downloadBackupJson,
  getTodayKey,
  loadBackupReminderMeta,
  loadHistory,
  loadIdeas,
  loadLastActiveDateKey,
  loadNagSettings,
  loadProgress,
  loadRescueMeals,
  loadShoppingItems,
  loadTasks,
  loadTheme,
  parseBackupJson,
  pruneHistoryLast30Days,
  saveBackupReminderMeta,
  saveHistory,
  saveIdeas,
  saveLastActiveDateKey,
  saveNagSettings,
  saveProgress,
  saveRescueMeals,
  saveShoppingItems,
  saveTasks,
  saveTheme,
  shareOrDownloadBackupJson,
  shouldShowWeeklyBackupReminder,
} from "./utils/storage";
import type { BackupReminderMeta } from "./utils/storage";

interface ScreenWakeLock {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface CelebrationBanner {
  id: number;
  message: string;
  subtext: string;
}

export default function App() {
  const [initialLifecycle] = useState(() => {
    const currentToday = getTodayKey();
    const lastActive = loadLastActiveDateKey();
    const rawTasks = loadTasks();
    const rawHistory = loadHistory();
    const result = rolloverCompletedTasksForDayChange(
      rawTasks,
      rawHistory,
      currentToday,
      lastActive,
    );
    saveLastActiveDateKey(currentToday);
    return result;
  });

  const [theme, setTheme] = useState<ThemeMode>(() => loadTheme());
  const [tasks, setTasks] = useState<TaskItem[]>(() => initialLifecycle.nextTasks);
  const [ideas, setIdeas] = useState<BrainDumpIdea[]>(() => loadIdeas());
  const [progress, setProgress] = useState<DailyProgress>(() => loadProgress());
  const [history, setHistory] = useState<CompletionLogEntry[]>(() => initialLifecycle.nextHistory);
  const [nagSettings, setNagSettings] = useState<NagSettings>(() => loadNagSettings());
  const [backupMeta, setBackupMeta] = useState<BackupReminderMeta>(() =>
    loadBackupReminderMeta(),
  );
  const [rescueMeals, setRescueMeals] = useState<RescueMeal[]>(() =>
    loadRescueMeals(),
  );
  const [shoppingItems, setShoppingItems] = useState<ShoppingItem[]>(() =>
    loadShoppingItems(),
  );

  const [activeTab, setActiveTab] = useState<ActiveTab>("tasks");
  const [categoryFilter, setCategoryFilter] = useState<LifeCategory | "all">("all");
  const [newTaskTitle, setNewTaskTitle] = useState("");
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [completedExpanded, setCompletedExpanded] = useState(false);

  const [brainDumpOpen, setBrainDumpOpen] = useState(false);
  const [photoChaosOpen, setPhotoChaosOpen] = useState(false);
  const [spinnerOpen, setSpinnerOpen] = useState(false);
  const [mealSpinnerOpen, setMealSpinnerOpen] = useState(false);
  const [focusTarget, setFocusTarget] = useState<FocusTarget | null>(null);
  const [focusAdvancingNotice, setFocusAdvancingNotice] = useState<string | null>(null);
  const focusAdvanceTimeoutRef = useRef<number | null>(null);
  const [isFocusTimerRunning, setIsFocusTimerRunning] = useState(false);
  const [editingTaskId, setEditingTaskId] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [helpOpen, setHelpOpen] = useState(false);
  const [wrapUpOpen, setWrapUpOpen] = useState(false);
  const [archiveOpen, setArchiveOpen] = useState(false);
  const [dayClosedDateKey, setDayClosedDateKey] = useState<string | null>(null);

  const [activeAlarm, setActiveAlarm] = useState<ActiveAlarmEvent | null>(null);
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [nagCountdownSec, setNagCountdownSec] = useState<number | null>(null);
  const [wakeLockActive, setWakeLockActive] = useState(false);
  const [isQuietHoursActive, setIsQuietHoursActive] = useState<boolean>(() =>
    isWithinQuietHours(nagSettings.quietHours),
  );

  const wakeLockSupported =
    typeof navigator !== "undefined" && "wakeLock" in navigator;
  const wakeLockSentinelRef = useRef<ScreenWakeLock | null>(null);
  const nextNudgeAtRef = useRef<number | null>(null);
  const lastDueRingByTaskRef = useRef<Record<string, number>>({});
  const nagSettingsRef = useRef(nagSettings);
  const activeAlarmRef = useRef(activeAlarm);
  const isFocusTimerRunningRef = useRef(isFocusTimerRunning);
  const dayClosedDateKeyRef = useRef(dayClosedDateKey);
  const activeTasksRef = useRef<TaskItem[]>([]);
  const filteredActiveTasksRef = useRef<TaskItem[]>([]);

  const [breakingDownIds, setBreakingDownIds] = useState<Record<string, boolean>>({});
  const [breakdownErrors, setBreakdownErrors] = useState<Record<string, string>>({});

  const [burstKey, setBurstKey] = useState(0);
  const [celebration, setCelebration] = useState<CelebrationBanner | null>(null);
  const [ideaToast, setIdeaToast] = useState<string | null>(null);
  const [lastMessage, setLastMessage] = useState<string | undefined>(undefined);

  // Google Drive auth & file state (access token cached strictly in memory)
  const [driveUserEmail, setDriveUserEmail] = useState<string | null>(null);
  const [needsDriveAuth, setNeedsDriveAuth] = useState<boolean>(true);
  const [isDriveSigningIn, setIsDriveSigningIn] = useState(false);
  const [isDriveBusy, setIsDriveBusy] = useState(false);
  const [driveStatus, setDriveStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [driveFiles, setDriveFiles] = useState<DriveBackupFile[]>([]);

  useEffect(() => {
    const unsubscribe = initAuth(
      (user: User) => {
        setDriveUserEmail(user.email ?? user.displayName ?? "Google-fiók");
        setNeedsDriveAuth(false);
      },
      () => {
        setDriveUserEmail(null);
        setNeedsDriveAuth(true);
        setDriveFiles([]);
      },
    );
    return unsubscribe;
  }, []);

  useEffect(() => {
    return () => {
      if (focusAdvanceTimeoutRef.current !== null) {
        window.clearTimeout(focusAdvanceTimeoutRef.current);
      }
    };
  }, []);

  // Sync theme class on <html> and persist
  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark") {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    saveTheme(theme);
  }, [theme]);

  // Persist tasks, ideas, daily progress, history, and alarm settings
  useEffect(() => {
    saveTasks(tasks);
  }, [tasks]);

  useEffect(() => {
    saveIdeas(ideas);
  }, [ideas]);

  useEffect(() => {
    saveProgress(progress);
  }, [progress]);

  useEffect(() => {
    saveHistory(history);
  }, [history]);

  useEffect(() => {
    saveNagSettings(nagSettings);
  }, [nagSettings]);

  useEffect(() => {
    saveRescueMeals(rescueMeals);
  }, [rescueMeals]);

  useEffect(() => {
    saveShoppingItems(shoppingItems);
  }, [shoppingItems]);

  // Auto-hide celebration banner
  useEffect(() => {
    if (!celebration) return;
    const timer = setTimeout(() => {
      setCelebration(null);
    }, 3600);
    return () => clearTimeout(timer);
  }, [celebration]);

  // Auto-hide idea toast
  useEffect(() => {
    if (!ideaToast) return;
    const timer = setTimeout(() => {
      setIdeaToast(null);
    }, 4200);
    return () => clearTimeout(timer);
  }, [ideaToast]);

  const [todayKey, setTodayKey] = useState<string>(() => getTodayKey());
  const todayKeyRef = useRef(todayKey);
  const tasksRef = useRef(tasks);
  const historyRef = useRef(history);

  useEffect(() => {
    todayKeyRef.current = todayKey;
    tasksRef.current = tasks;
    historyRef.current = history;
  }, [todayKey, tasks, history]);

  // Automatically archive/roll over completed & scheduled tasks when the calendar day changes or the tab resumes
  useEffect(() => {
    const syncDate = () => {
      const current = getTodayKey();
      const prevDay = todayKeyRef.current;
      if (prevDay !== current) {
        todayKeyRef.current = current;
        setTodayKey(current);
        setDayClosedDateKey(null);
        setProgress((p) =>
          p.dateKey === current
            ? p
            : {
                dateKey: current,
                completedCount: 0,
                dailyGoal: p.dailyGoal,
                focusMinutes: 0,
              },
        );
        const rolled = rolloverCompletedTasksForDayChange(
          tasksRef.current,
          historyRef.current,
          current,
          prevDay,
        );
        if (rolled.changed) {
          setTasks(rolled.nextTasks);
        }
        setHistory(rolled.nextHistory);
        saveLastActiveDateKey(current);
      }
    };

    const interval = window.setInterval(syncDate, 30_000);
    window.addEventListener("focus", syncDate);
    window.addEventListener("pageshow", syncDate);
    document.addEventListener("visibilitychange", syncDate);

    return () => {
      window.clearInterval(interval);
      window.removeEventListener("focus", syncDate);
      window.removeEventListener("pageshow", syncDate);
      document.removeEventListener("visibilitychange", syncDate);
    };
  }, []);

  const editingTask = useMemo(
    () => tasks.find((t) => t.id === editingTaskId) ?? null,
    [tasks, editingTaskId],
  );

  const activeTasks = useMemo(
    () => tasks.filter((t) => !t.done && !isTaskScheduledForFuture(t, todayKey)),
    [tasks, todayKey],
  );
  const scheduledTasks = useMemo(
    () => tasks.filter((t) => isTaskScheduledForFuture(t, todayKey)),
    [tasks, todayKey],
  );
  const completedTasks = useMemo(() => tasks.filter((t) => t.done), [tasks]);

  const todayCompletions = useMemo(
    () => history.filter((entry) => entry.dateKey === todayKey),
    [history, todayKey],
  );

  const filteredActiveTasks = useMemo(
    () =>
      categoryFilter === "all"
        ? activeTasks
        : activeTasks.filter((t) => t.category === categoryFilter),
    [activeTasks, categoryFilter],
  );

  const filteredScheduledTasks = useMemo(
    () =>
      categoryFilter === "all"
        ? scheduledTasks
        : scheduledTasks.filter((t) => t.category === categoryFilter),
    [scheduledTasks, categoryFilter],
  );

  const filteredCompletedTasks = useMemo(
    () =>
      categoryFilter === "all"
        ? completedTasks
        : completedTasks.filter((t) => t.category === categoryFilter),
    [completedTasks, categoryFilter],
  );

  const filteredIdeas = useMemo(
    () =>
      categoryFilter === "all"
        ? ideas
        : ideas.filter((i) => i.category === categoryFilter),
    [ideas, categoryFilter],
  );

  // Keep Quiet Hours ("Csendes órák") indicator synced with local clock
  useEffect(() => {
    const syncQuietState = () => {
      setIsQuietHoursActive(isWithinQuietHours(nagSettings.quietHours));
    };
    syncQuietState();
    const timer = window.setInterval(syncQuietState, 5000);
    window.addEventListener("focus", syncQuietState);
    window.addEventListener("pageshow", syncQuietState);
    document.addEventListener("visibilitychange", syncQuietState);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", syncQuietState);
      window.removeEventListener("pageshow", syncQuietState);
      document.removeEventListener("visibilitychange", syncQuietState);
    };
  }, [nagSettings.quietHours]);

  // Screen Wake Lock lifecycle for Alarm ("Nyaggató") mode (releases during Quiet Hours so phone can sleep)
  const requestScreenWakeLock = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !("wakeLock" in navigator) ||
      document.visibilityState !== "visible"
    ) {
      return;
    }
    try {
      const wakeLockApi = (
        navigator as unknown as {
          wakeLock: { request: (type: "screen") => Promise<ScreenWakeLock> };
        }
      ).wakeLock;
      const sentinel = await wakeLockApi.request("screen");
      wakeLockSentinelRef.current = sentinel;
      setWakeLockActive(true);
      sentinel.addEventListener?.("release", () => {
        if (wakeLockSentinelRef.current === sentinel) {
          wakeLockSentinelRef.current = null;
          setWakeLockActive(false);
        }
      });
    } catch {
      setWakeLockActive(false);
    }
  }, []);

  const shouldHoldWakeLock = nagSettings.enabled && !isQuietHoursActive;

  useEffect(() => {
    if (!shouldHoldWakeLock) {
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release().catch(() => {});
        wakeLockSentinelRef.current = null;
      }
      setWakeLockActive(false);
      if (!nagSettings.enabled) {
        nextNudgeAtRef.current = null;
      }
      return;
    }

    void requestScreenWakeLock();

    const handleVisibility = () => {
      if (document.visibilityState === "visible" && shouldHoldWakeLock) {
        void requestScreenWakeLock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (wakeLockSentinelRef.current) {
        void wakeLockSentinelRef.current.release().catch(() => {});
        wakeLockSentinelRef.current = null;
      }
      setWakeLockActive(false);
    };
  }, [shouldHoldWakeLock, nagSettings.enabled, requestScreenWakeLock]);

  // Unlock Web Audio on first user interaction anywhere in the app
  useEffect(() => {
    const handleFirstGesture = () => {
      unlockAudio();
    };
    window.addEventListener("pointerdown", handleFirstGesture, { passive: true, once: true });
    window.addEventListener("keydown", handleFirstGesture, { passive: true, once: true });
    window.addEventListener("touchstart", handleFirstGesture, { passive: true, once: true });
    return () => {
      window.removeEventListener("pointerdown", handleFirstGesture);
      window.removeEventListener("keydown", handleFirstGesture);
      window.removeEventListener("touchstart", handleFirstGesture);
    };
  }, []);

  // Keep refs synchronized for the uninterrupted 1-second alarm clock loop
  useEffect(() => {
    nagSettingsRef.current = nagSettings;
  }, [nagSettings]);

  useEffect(() => {
    activeAlarmRef.current = activeAlarm;
  }, [activeAlarm]);

  useEffect(() => {
    isFocusTimerRunningRef.current = isFocusTimerRunning;
  }, [isFocusTimerRunning]);

  useEffect(() => {
    dayClosedDateKeyRef.current = dayClosedDateKey;
  }, [dayClosedDateKey]);

  useEffect(() => {
    activeTasksRef.current = activeTasks;
    filteredActiveTasksRef.current = filteredActiveTasks;
  }, [activeTasks, filteredActiveTasks]);

  // Continuous 1-second system-clock check:
  // 1) Specific date + HH:MM due tasks ALWAYS ring & pop up (even during Quiet Hours or when Nag Mode is off), repeating every 2 minutes until checked off or snoozed 10m.
  // 2) General periodic Nagging Mode respects Nag toggle, Quiet Hours, Focus Timer, and Scope.
  useEffect(() => {
    const evaluateAlarms = () => {
      const systemNow = new Date();
      const now = systemNow.getTime();
      const currentTodayKey = toDateKey(systemNow);
      setNowMs(now);

      const currentNag = nagSettingsRef.current;
      const currentAlarm = activeAlarmRef.current;
      const currentTasks = tasksRef.current;
      const currentActiveTasks = activeTasksRef.current;
      const currentFilteredActive = filteredActiveTasksRef.current;
      const quietNow = isWithinQuietHours(currentNag.quietHours, systemNow);
      setIsQuietHoursActive((prev) => (prev === quietNow ? prev : quietNow));

      // A) Evaluate ALL incomplete timed tasks against exact system time (overrides Quiet Hours & Nag Mode toggle!)
      const dueCandidates = currentTasks
        .filter((task) => !task.done && Boolean(task.dueTime))
        .map((task) => ({
          task,
          dueTs: getTaskDueTimestampMs(task, currentTodayKey),
        }))
        .filter(
          (item): item is { task: TaskItem; dueTs: number } =>
            item.dueTs !== null &&
            now >= item.dueTs &&
            !(item.task.snoozedUntil && now < item.task.snoozedUntil),
        )
        .sort((a, b) => a.dueTs - b.dueTs);

      // If a due_task alarm is currently open, verify it is still unacknowledged or trigger 2-minute repeat
      if (currentAlarm?.kind === "due_task") {
        const matching = dueCandidates.find(
          (item) => item.task.id === currentAlarm.task.id,
        );
        if (!matching) {
          if (!currentAlarm.isTest) {
            setActiveAlarm(null);
            activeAlarmRef.current = null;
          }
          return;
        }

        const lastRing = lastDueRingByTaskRef.current[matching.task.id] ?? 0;
        if (now - lastRing >= 120_000) {
          lastDueRingByTaskRef.current[matching.task.id] = now;
          void playUrgentAlarmPattern(
            matching.task.alarmSound ?? currentNag.soundStyle,
            currentNag.volume,
          );
          triggerAlarmVibration();
          sendDueTaskNotification(matching.task);
        }
        return;
      }

      // Trigger due_task immediately if none is open (superseding any periodic nudge!)
      for (const { task } of dueCandidates) {
        const lastRing = lastDueRingByTaskRef.current[task.id] ?? 0;
        if (now - lastRing >= 120_000) {
          lastDueRingByTaskRef.current[task.id] = now;
          void ensureAudioResumed();
          triggerAlarmVibration();
          sendDueTaskNotification(task);
          const nextDueAlarm: ActiveAlarmEvent = { kind: "due_task", task };
          activeAlarmRef.current = nextDueAlarm;
          setActiveAlarm(nextDueAlarm);
          return;
        }
      }

      // B) Periodic general Nagging Mode (respects Quiet Hours, enabled toggle, standby, closed day, focus timer, and scope)
      if (!currentNag.enabled) {
        nextNudgeAtRef.current = null;
        setNagCountdownSec(null);
        if (currentAlarm && !currentAlarm.isTest) {
          activeAlarmRef.current = null;
          setActiveAlarm(null);
        }
        return;
      }

      if (quietNow) {
        nextNudgeAtRef.current = null;
        setNagCountdownSec(null);
        if (currentAlarm && !currentAlarm.isTest) {
          activeAlarmRef.current = null;
          setActiveAlarm(null);
        }
        return;
      }

      if (currentActiveTasks.length === 0) {
        nextNudgeAtRef.current = null;
        setNagCountdownSec(null);
        if (currentAlarm && !currentAlarm.isTest) {
          activeAlarmRef.current = null;
          setActiveAlarm(null);
        }
        return;
      }

      if (
        dayClosedDateKeyRef.current === currentTodayKey ||
        isFocusTimerRunningRef.current ||
        currentNag.scope === "due_only"
      ) {
        nextNudgeAtRef.current = null;
        setNagCountdownSec(null);
        return;
      }

      if (nextNudgeAtRef.current === null) {
        nextNudgeAtRef.current = now + currentNag.intervalMinutes * 60_000;
      }

      const remainingSec = Math.max(
        0,
        Math.ceil((nextNudgeAtRef.current - now) / 1000),
      );
      setNagCountdownSec(remainingSec);

      if (!currentAlarm && now >= nextNudgeAtRef.current) {
        nextNudgeAtRef.current = now + currentNag.intervalMinutes * 60_000;
        setNagCountdownSec(currentNag.intervalMinutes * 60);
        const nudgeAlarm: ActiveAlarmEvent = {
          kind: "nudge",
          unfinishedCount: currentActiveTasks.length,
          nextTask: currentFilteredActive[0] ?? currentActiveTasks[0],
        };
        activeAlarmRef.current = nudgeAlarm;
        setActiveAlarm(nudgeAlarm);
      }
    };

    evaluateAlarms();
    const timer = window.setInterval(evaluateAlarms, 1000);
    window.addEventListener("focus", evaluateAlarms);
    window.addEventListener("pageshow", evaluateAlarms);
    document.addEventListener("visibilitychange", evaluateAlarms);

    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", evaluateAlarms);
      window.removeEventListener("pageshow", evaluateAlarms);
      document.removeEventListener("visibilitychange", evaluateAlarms);
    };
  }, []);

  const triggerReward = (subtext = "+1 lépés a mai haladásodhoz", extraMinutes = 0) => {
    const today = getTodayKey();
    setProgress((prev) => ({
      dateKey: today,
      dailyGoal: prev.dailyGoal,
      completedCount: (prev.dateKey === today ? prev.completedCount : 0) + 1,
      focusMinutes: (prev.dateKey === today ? prev.focusMinutes : 0) + extraMinutes,
    }));

    const message = pickEncouragingMessage(lastMessage);
    setLastMessage(message);
    setBurstKey((prev) => prev + 1);
    setCelebration({ id: Date.now(), message, subtext });
    if (soundEnabled) {
      playSoftChime();
    }
  };

  const categorizeWithAI = async (
    id: string,
    text: string,
    targetType: "task" | "idea",
  ) => {
    try {
      const response = await fetch("/api/categorize", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
      });

      const data = (await response.json()) as {
        category?: LifeCategory;
        error?: string;
      };

      if (!response.ok || !data.category) {
        throw new Error(data.error ?? "Sikertelen AI kategorizálás.");
      }

      const assignedCategory = data.category;

      if (targetType === "task") {
        setTasks((prev) =>
          prev.map((t) =>
            t.id === id
              ? { ...t, category: assignedCategory, isCategorizing: false }
              : t,
          ),
        );
      } else {
        setIdeas((prev) =>
          prev.map((i) =>
            i.id === id
              ? { ...i, category: assignedCategory, isCategorizing: false }
              : i,
          ),
        );
      }
    } catch (err) {
      if (targetType === "task") {
        setTasks((prev) =>
          prev.map((t) => (t.id === id ? { ...t, isCategorizing: false } : t)),
        );
      } else {
        setIdeas((prev) =>
          prev.map((i) => (i.id === id ? { ...i, isCategorizing: false } : i)),
        );
      }
      const msg =
        err instanceof Error
          ? err.message
          : "Az automatikus kategorizálás most nem sikerült.";
      setIdeaToast(msg);
    }
  };

  const parseBrainDumpWithAI = async (
    text: string,
    currentTodayKey: string,
  ): Promise<
    Array<{
      title: string;
      kind: "task" | "shopping";
      category: LifeCategory;
      startDate?: string;
      dueTime?: string;
    }>
  > => {
    const response = await fetch("/api/brain-dump-parse", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, todayKey: currentTodayKey }),
    });

    const rawText = await response.text();
    let data: {
      items?: Array<{
        title: string;
        kind?: "task" | "shopping";
        category: LifeCategory;
        startDate?: string;
        dueTime?: string;
      }>;
      error?: string;
    } | null = null;
    try {
      data = JSON.parse(rawText) as {
        items?: Array<{
          title: string;
          kind?: "task" | "shopping";
          category: LifeCategory;
          startDate?: string;
          dueTime?: string;
        }>;
        error?: string;
      };
    } catch {
      data = null;
    }

    if (
      !data ||
      !response.ok ||
      !Array.isArray(data.items) ||
      data.items.length === 0
    ) {
      throw new Error(
        data?.error ??
          "Nem sikerült elemezni a gondolataidat az AI segítségével.",
      );
    }

    return data.items.map((item) => ({
      ...item,
      kind: item.kind === "shopping" ? "shopping" : "task",
    }));
  };

  const handleAddTask = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newTaskTitle.trim();
    if (!trimmed) return;
    const id = createId();
    const created: TaskItem = {
      id,
      title: trimmed,
      done: false,
      createdAt: Date.now(),
      steps: [],
      expanded: false,
      isCategorizing: true,
      startDate: getTodayKey(),
      recurrence: "none",
    };
    setTasks((prev) => [created, ...prev]);
    setNewTaskTitle("");
    void categorizeWithAI(id, trimmed, "task");
  };

  const recordCompletion = (entry: Omit<CompletionLogEntry, "id" | "dateKey" | "completedAt">) => {
    const today = getTodayKey();
    setHistory((prev) =>
      pruneHistoryLast30Days(
        [
          {
            id: createId(),
            dateKey: today,
            completedAt: Date.now(),
            ...entry,
          },
          ...prev,
        ],
        today,
      ),
    );
  };

  const handleToggleTask = (taskId: string) => {
    const target = tasks.find((t) => t.id === taskId);
    if (!target) return;

    const recurrence = target.recurrence ?? "none";
    const becomingDone = !target.done;
    delete lastDueRingByTaskRef.current[taskId];

    const streakPreview = becomingDone
      ? applyStreakOnTaskCompletion(target, todayKey)
      : revertStreakOnTaskUncheck(target);

    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const streakPatch = becomingDone
          ? applyStreakOnTaskCompletion(t, todayKey)
          : revertStreakOnTaskUncheck(t);
        return {
          ...t,
          done: becomingDone,
          completedAt: becomingDone ? Date.now() : undefined,
          completedDateKey: becomingDone ? todayKey : undefined,
          snoozedUntil: undefined,
          ...streakPatch,
        };
      }),
    );

    if (becomingDone) {
      recordCompletion({
        taskId: target.id,
        title: target.title,
        category: target.category,
        kind: "task",
      });
      if (recurrence !== "none") {
        const nextDue = computeNextDueDateAfterCompletion(target, todayKey);
        const streak = streakPreview.currentStreak ?? 1;
        const total = streakPreview.totalCompletions ?? 1;
        const streakHeadline =
          streak === 1 && total > 1
            ? `Új lendület: 1. nap 🔥 · Összesen ${total}x teljesítve 🌟`
            : `🔥 ${streak} alkalom!`;
        triggerReward(
          `${streakHeadline} (Következő: ${nextDue ? formatDueDateHu(nextDue, todayKey) : "Holnap"})`,
        );
      } else {
        triggerReward("Egy teljes teendőt kipipáltál!");
      }
    } else {
      setHistory((prev) =>
        prev.filter(
          (item) =>
            !(item.dateKey === todayKey && item.kind === "task" && item.taskId === taskId),
        ),
      );
      setProgress((prev) => ({
        ...prev,
        completedCount: Math.max(0, prev.completedCount - 1),
      }));
    }
  };

  const handleUpdateSchedule = (taskId: string, update: ScheduleUpdate) => {
    unlockAudio();
    if (update.dueTime) {
      void requestNotificationPermission();
    }
    const currentToday = getTodayKey();
    let movedToFutureDue: string | null = null;

    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;

        const nextStartDate = update.startDate ?? t.startDate ?? currentToday;
        const nextDueTime =
          update.dueTime === null ? undefined : (update.dueTime ?? t.dueTime);
        const nextRecurrence = update.recurrence ?? t.recurrence ?? "none";
        const nextIntervalValue =
          update.intervalValue ??
          t.intervalValue ??
          (nextRecurrence === "custom_interval" ? 2 : undefined);
        const nextIntervalUnit =
          update.intervalUnit ??
          t.intervalUnit ??
          (nextRecurrence === "custom_interval" ? "days" : undefined);

        let nextWeekdays = update.selectedWeekdays ?? t.selectedWeekdays;
        if (
          nextRecurrence === "specific_days" &&
          (!nextWeekdays || nextWeekdays.length === 0)
        ) {
          nextWeekdays = [getWeekdayFromDateKey(nextStartDate)];
        }

        const nextAlarmSound =
          update.alarmSound === null
            ? undefined
            : (update.alarmSound ?? t.alarmSound);

        const draft = {
          ...t,
          startDate: nextStartDate,
          dueTime: nextDueTime,
          snoozedUntil: update.dueTime !== undefined ? undefined : t.snoozedUntil,
          recurrence: nextRecurrence,
          intervalValue: nextIntervalValue,
          intervalUnit: nextIntervalUnit,
          selectedWeekdays: nextWeekdays,
          alarmSound: nextAlarmSound,
        };

        if (update.dueTime !== undefined) {
          delete lastDueRingByTaskRef.current[taskId];
        }

        const computedDue = computeInitialDueDate(draft, currentToday);
        const updatedTask: TaskItem = {
          ...draft,
          done: nextRecurrence !== "none" || nextStartDate > currentToday ? false : t.done,
          nextDueDate:
            nextRecurrence === "none" && nextStartDate <= currentToday
              ? undefined
              : computedDue,
        };

        if (isTaskScheduledForFuture(updatedTask, currentToday)) {
          movedToFutureDue = formatDueDateHu(computedDue, currentToday);
        }

        return updatedTask;
      }),
    );

    if (movedToFutureDue && activeTab === "tasks") {
      setIdeaToast(`Átkerült az Ütemezett fülre (${movedToFutureDue}).`);
    }
  };

  const handleBringForwardToToday = (taskId: string) => {
    const currentToday = getTodayKey();
    delete lastDueRingByTaskRef.current[taskId];
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const currentStart = t.startDate || currentToday;
        return {
          ...t,
          done: false,
          snoozedUntil: undefined,
          startDate: currentStart > currentToday ? currentToday : currentStart,
          nextDueDate: currentToday,
        };
      }),
    );
    setIdeaToast("Előrehozva a Mai / Aktív listádba!");
  };

  const handleSaveTaskEdit = (taskId: string, payload: TaskEditPayload) => {
    unlockAudio();
    if (payload.dueTime) {
      void requestNotificationPermission();
    }
    const currentToday = getTodayKey();
    delete lastDueRingByTaskRef.current[taskId];
    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;

        const draft = {
          ...t,
          title: payload.title,
          category: payload.category,
          reminderNote: payload.reminderNote,
          startDate: payload.startDate,
          dueTime: payload.dueTime,
          snoozedUntil: undefined,
          recurrence: payload.recurrence,
          intervalValue: payload.intervalValue,
          intervalUnit: payload.intervalUnit,
          selectedWeekdays: payload.selectedWeekdays,
          alarmSound: payload.alarmSound,
        };

        const computedDue = computeInitialDueDate(draft, currentToday);

        return {
          ...draft,
          done:
            payload.recurrence !== "none" || payload.startDate > currentToday
              ? false
              : t.done,
          nextDueDate:
            payload.recurrence === "none" && payload.startDate <= currentToday
              ? undefined
              : computedDue,
        };
      }),
    );
    setIdeaToast("Ütemezett feladat frissítve!");
  };

  const handleDeleteTask = (taskId: string) => {
    delete lastDueRingByTaskRef.current[taskId];
    setTasks((prev) => prev.filter((t) => t.id !== taskId));
  };

  const handleToggleExpand = (taskId: string) => {
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, expanded: !t.expanded } : t)),
    );
  };

  const handleBreakdown = async (taskId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    if (!task) return;

    setBreakingDownIds((prev) => ({ ...prev, [taskId]: true }));
    setBreakdownErrors((prev) => {
      const next = { ...prev };
      delete next[taskId];
      return next;
    });

    try {
      const response = await fetch("/api/breakdown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          taskTitle: task.title,
          existingSteps: task.steps.map((s) => s.title),
        }),
      });

      const data = (await response.json()) as {
        steps?: Array<{ title: string; minutes: number }>;
        error?: string;
      };

      if (!response.ok || !Array.isArray(data.steps)) {
        throw new Error(
          data.error ?? "Nem sikerült feldarabolni a feladatot. Próbáld meg újra.",
        );
      }

      const newSteps: MicroStep[] = data.steps.map((s) => ({
        id: createId(),
        title: s.title,
        minutes: s.minutes,
        done: false,
      }));

      setTasks((prev) =>
        prev.map((t) =>
          t.id === taskId
            ? {
                ...t,
                expanded: true,
                steps: newSteps,
              }
            : t,
        ),
      );
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Hiba történt az AI darabolás közben.";
      setBreakdownErrors((prev) => ({ ...prev, [taskId]: msg }));
    } finally {
      setBreakingDownIds((prev) => ({ ...prev, [taskId]: false }));
    }
  };

  const handleToggleStep = (taskId: string, stepId: string) => {
    const task = tasks.find((t) => t.id === taskId);
    const step = task?.steps.find((s) => s.id === stepId);
    if (!task || !step) return;

    const becomingDone = !step.done;
    const recurrence = task.recurrence ?? "none";

    const updatedStepsPreview = task.steps.map((s) =>
      s.id === stepId ? { ...s, done: becomingDone } : s,
    );
    const allDoneNow =
      updatedStepsPreview.length > 0 && updatedStepsPreview.every((s) => s.done);
    const taskBecomingDoneNow = becomingDone && allDoneNow && !task.done;

    if (becomingDone && allDoneNow) {
      delete lastDueRingByTaskRef.current[taskId];
    }

    const streakPreview = taskBecomingDoneNow
      ? applyStreakOnTaskCompletion(task, todayKey)
      : undefined;

    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== taskId) return t;
        const updatedSteps = t.steps.map((s) =>
          s.id === stepId ? { ...s, done: becomingDone } : s,
        );
        const allDone =
          updatedSteps.length > 0 && updatedSteps.every((s) => s.done);
        const streakPatch =
          becomingDone && allDone && !t.done
            ? applyStreakOnTaskCompletion(t, todayKey)
            : !becomingDone && t.done
              ? revertStreakOnTaskUncheck(t)
              : {};
        return {
          ...t,
          steps: updatedSteps,
          done: becomingDone ? (allDone ? true : t.done) : false,
          completedAt: becomingDone && allDone ? Date.now() : becomingDone ? t.completedAt : undefined,
          completedDateKey: becomingDone && allDone ? todayKey : becomingDone ? t.completedDateKey : undefined,
          ...streakPatch,
        };
      }),
    );

    if (becomingDone) {
      recordCompletion({
        taskId: task.id,
        stepId: step.id,
        title: step.title,
        parentTaskTitle: task.title,
        category: task.category,
        kind: "step",
      });

      if (allDoneNow) {
        recordCompletion({
          taskId: task.id,
          title: task.title,
          category: task.category,
          kind: "task",
        });
        if (recurrence !== "none" && streakPreview) {
          const nextDue = computeNextDueDateAfterCompletion(task, todayKey);
          const streak = streakPreview.currentStreak ?? 1;
          const total = streakPreview.totalCompletions ?? 1;
          const streakHeadline =
            streak === 1 && total > 1
              ? `Új lendület: 1. nap 🔥 · Összesen ${total}x 🌟`
              : `🔥 ${streak} alkalom!`;
          triggerReward(
            `Minden lépés kész! ${streakHeadline} (Következő: ${nextDue ? formatDueDateHu(nextDue, todayKey) : "Holnap"})`,
          );
        } else {
          triggerReward("Minden lépés kész – a feladat is elkészült!");
        }
      } else {
        triggerReward("+1 mikro-lépés teljesítve!");
      }
    } else {
      setHistory((prev) =>
        prev.filter(
          (item) =>
            !(
              item.dateKey === todayKey &&
              item.taskId === taskId &&
              ((item.kind === "step" && item.stepId === stepId) ||
                item.kind === "task")
            ),
        ),
      );
      setProgress((prev) => ({
        ...prev,
        completedCount: Math.max(0, prev.completedCount - 1),
      }));
    }
  };

  const handleAddManualStep = (taskId: string, title: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? {
              ...t,
              expanded: true,
              steps: [
                ...t.steps,
                { id: createId(), title, minutes: 3, done: false },
              ],
            }
          : t,
      ),
    );
  };

  const handleDeleteStep = (taskId: string, stepId: string) => {
    setTasks((prev) =>
      prev.map((t) =>
        t.id === taskId
          ? { ...t, steps: t.steps.filter((s) => s.id !== stepId) }
          : t,
      ),
    );
  };

  const handleExitFocus = () => {
    if (focusAdvanceTimeoutRef.current !== null) {
      window.clearTimeout(focusAdvanceTimeoutRef.current);
      focusAdvanceTimeoutRef.current = null;
    }
    setFocusAdvancingNotice(null);
    setFocusTarget(null);
  };

  const handleOpenFocus = (task: TaskItem, step?: MicroStep) => {
    if (focusAdvanceTimeoutRef.current !== null) {
      window.clearTimeout(focusAdvanceTimeoutRef.current);
      focusAdvanceTimeoutRef.current = null;
    }
    setFocusAdvancingNotice(null);
    const chosenStep = step ?? task.steps.find((s) => !s.done);
    const chosenIndex = chosenStep
      ? task.steps.findIndex((s) => s.id === chosenStep.id)
      : -1;
    setSpinnerOpen(false);
    setFocusTarget({
      taskId: task.id,
      taskTitle: task.title,
      stepId: chosenStep?.id,
      stepTitle: chosenStep ? chosenStep.title : task.title,
      suggestedMinutes: chosenStep ? chosenStep.minutes : 10,
      stepNumber: chosenIndex >= 0 ? chosenIndex + 1 : undefined,
      totalSteps: task.steps.length > 0 ? task.steps.length : undefined,
      source: task.source,
    });
  };

  const handleQuickFocusFirst = () => {
    const first = filteredActiveTasks[0] ?? activeTasks[0];
    if (!first) return;
    handleOpenFocus(first);
  };

  const handleCompleteFocus = (target: FocusTarget, elapsedMinutes: number) => {
    if (focusAdvanceTimeoutRef.current !== null) {
      window.clearTimeout(focusAdvanceTimeoutRef.current);
      focusAdvanceTimeoutRef.current = null;
    }

    if (target.kind === "meal") {
      recordCompletion({
        taskId: target.taskId,
        title: target.stepTitle,
        category: "Egészség / Mozgás",
        kind: "focus",
        minutes: elapsedMinutes,
      });
      setFocusTarget(null);
      triggerReward(
        `${elapsedMinutes} perc · Jó étvágyat, megcsináltad!`,
        elapsedMinutes,
      );
      return;
    }

    const sourceTask = tasks.find((t) => t.id === target.taskId);
    const recurrence = sourceTask?.recurrence ?? "none";

    let updatedSteps: MicroStep[] = [];
    let nextRemainingStep: MicroStep | undefined;
    let taskFinishedNow = !target.stepId;

    if (sourceTask && target.stepId) {
      updatedSteps = sourceTask.steps.map((s) =>
        s.id === target.stepId ? { ...s, done: true } : s,
      );
      nextRemainingStep = updatedSteps.find((s) => !s.done);
      taskFinishedNow = updatedSteps.length > 0 && !nextRemainingStep;
    }

    if (taskFinishedNow) {
      delete lastDueRingByTaskRef.current[target.taskId];
    }

    const streakPreview =
      taskFinishedNow && sourceTask && !sourceTask.done
        ? applyStreakOnTaskCompletion(sourceTask, todayKey)
        : undefined;

    setTasks((prev) =>
      prev.map((t) => {
        if (t.id !== target.taskId) return t;
        if (target.stepId) {
          const nextSteps = t.steps.map((s) =>
            s.id === target.stepId ? { ...s, done: true } : s,
          );
          const allDone =
            nextSteps.length > 0 && nextSteps.every((s) => s.done);
          const streakPatch =
            allDone && !t.done ? applyStreakOnTaskCompletion(t, todayKey) : {};
          return {
            ...t,
            steps: nextSteps,
            done: allDone ? true : t.done,
            completedAt: allDone ? Date.now() : t.completedAt,
            completedDateKey: allDone ? todayKey : t.completedDateKey,
            ...streakPatch,
          };
        }
        const streakPatch = !t.done ? applyStreakOnTaskCompletion(t, todayKey) : {};
        return {
          ...t,
          done: true,
          completedAt: Date.now(),
          completedDateKey: todayKey,
          snoozedUntil: undefined,
          ...streakPatch,
        };
      }),
    );

    recordCompletion({
      taskId: target.taskId,
      stepId: target.stepId,
      title: target.stepTitle,
      parentTaskTitle: target.stepId ? target.taskTitle : undefined,
      category: sourceTask?.category,
      kind: "focus",
      minutes: elapsedMinutes,
    });

    if (sourceTask && taskFinishedNow && target.stepId) {
      recordCompletion({
        taskId: sourceTask.id,
        title: sourceTask.title,
        category: sourceTask.category,
        kind: "task",
      });
    }

    const nextDuePreview =
      taskFinishedNow && sourceTask && recurrence !== "none"
        ? computeNextDueDateAfterCompletion(sourceTask, todayKey)
        : undefined;

    const streakText =
      streakPreview && recurrence !== "none"
        ? (streakPreview.currentStreak ?? 1) === 1 &&
          (streakPreview.totalCompletions ?? 1) > 1
          ? `Új lendület: 1. nap 🔥 · Összesen ${streakPreview.totalCompletions}x 🌟`
          : `🔥 ${streakPreview.currentStreak ?? 1} alkalom!`
        : undefined;

    if (sourceTask && target.stepId && nextRemainingStep) {
      const nextStepIdx = updatedSteps.findIndex(
        (s) => s.id === nextRemainingStep!.id,
      );
      const completedNum = updatedSteps.filter((s) => s.done).length;
      triggerReward(
        `${completedNum}/${updatedSteps.length}. lépés kész! Jön a következő...`,
        elapsedMinutes,
      );
      setFocusAdvancingNotice("Szép volt! Jön a következő apró lépés...");
      const nextStepSnapshot = nextRemainingStep;
      focusAdvanceTimeoutRef.current = window.setTimeout(() => {
        focusAdvanceTimeoutRef.current = null;
        setFocusAdvancingNotice(null);
        setFocusTarget({
          taskId: sourceTask.id,
          taskTitle: sourceTask.title,
          stepId: nextStepSnapshot.id,
          stepTitle: nextStepSnapshot.title,
          suggestedMinutes: nextStepSnapshot.minutes,
          stepNumber: nextStepIdx >= 0 ? nextStepIdx + 1 : undefined,
          totalSteps: updatedSteps.length,
          source: sourceTask.source,
        });
      }, 1150);
      return;
    }

    if (target.stepId && taskFinishedNow) {
      triggerReward(
        nextDuePreview
          ? `${elapsedMinutes} perc fókusz · ${streakText ?? ""} (Következő: ${formatDueDateHu(nextDuePreview, todayKey)})`
          : "Minden lépés kész – a teljes mini-projekt elkészült!",
        elapsedMinutes,
      );
      setFocusAdvancingNotice("Minden lépés kész! Szép munka!");
      focusAdvanceTimeoutRef.current = window.setTimeout(() => {
        focusAdvanceTimeoutRef.current = null;
        setFocusAdvancingNotice(null);
        setFocusTarget(null);
      }, 1150);
      return;
    }

    setFocusTarget(null);
    triggerReward(
      nextDuePreview
        ? `${elapsedMinutes} perc fókusz · ${streakText ?? ""} (Következő: ${formatDueDateHu(nextDuePreview, todayKey)})`
        : `${elapsedMinutes} perc fókusz · Megcsináltad!`,
      elapsedMinutes,
    );
  };

  const handleToggleNagMode = () => {
    unlockAudio();
    void requestNotificationPermission();
    setNagSettings((prev) => {
      const nextEnabled = !prev.enabled;
      const quietNow = isWithinQuietHours(prev.quietHours);
      if (nextEnabled) {
        setSoundEnabled(true);
        if (quietNow) {
          nextNudgeAtRef.current = null;
          setNagCountdownSec(null);
          setIdeaToast(
            `Riasztó mód bekapcsolva – jelenleg Csendes óra van, ${prev.quietHours.endTime}-kor indul újra.`,
          );
        } else if (activeTasks.length === 0) {
          nextNudgeAtRef.current = null;
          setIdeaToast(
            "Riasztó mód készenlétben! Minden mai dolgod kész, most szabadon pihenhetsz!",
          );
        } else if (prev.scope === "due_only") {
          nextNudgeAtRef.current = null;
          setIdeaToast(
            "Riasztó mód BEKAPCSOLVA (csak lejárt óra:perc határidőnél riaszt).",
          );
        } else {
          nextNudgeAtRef.current = Date.now() + prev.intervalMinutes * 60_000;
          setIdeaToast(
            `Riasztó mód BEKAPCSOLVA (${prev.intervalMinutes} perces nyaggatás, hang + rezgés + ébren tartás).`,
          );
        }
      } else {
        nextNudgeAtRef.current = null;
        setNagCountdownSec(null);
        setActiveAlarm((cur) => (cur?.kind === "due_task" ? cur : null));
        setIdeaToast("Általános nyaggató mód kikapcsolva (a pontos időpontos riasztások aktívak maradnak).");
      }
      return { ...prev, enabled: nextEnabled };
    });
  };

  const handleChangeNagInterval = (minutes: NagIntervalMinutes) => {
    unlockAudio();
    setNagSettings((prev) => ({ ...prev, intervalMinutes: minutes }));
    if (
      nagSettings.enabled &&
      !isQuietHoursActive &&
      activeTasks.length > 0 &&
      nagSettings.scope === "all_active" &&
      dayClosedDateKey !== todayKey &&
      !isFocusTimerRunning
    ) {
      nextNudgeAtRef.current = Date.now() + minutes * 60_000;
      setNagCountdownSec(minutes * 60);
    }
    setIdeaToast(`Nyaggató időköz beállítva: ${minutes} percenként.`);
  };

  const handleChangeNagScope = (scope: NagScope) => {
    unlockAudio();
    setNagSettings((prev) => ({ ...prev, scope }));
    if (scope === "due_only") {
      nextNudgeAtRef.current = null;
      setNagCountdownSec(null);
      setIdeaToast("Csak a beállított óra:perc határidejű feladatoknál fog riasztani.");
    } else {
      if (
        nagSettings.enabled &&
        !isQuietHoursActive &&
        activeTasks.length > 0 &&
        dayClosedDateKey !== todayKey &&
        !isFocusTimerRunning
      ) {
        nextNudgeAtRef.current = Date.now() + nagSettings.intervalMinutes * 60_000;
        setNagCountdownSec(nagSettings.intervalMinutes * 60);
      }
      setIdeaToast("Minden mai aktív feladatra nyaggatni fog.");
    }
  };

  const handleToggleQuietHours = () => {
    setNagSettings((prev) => {
      const nextEnabled = !prev.quietHours.enabled;
      const nextQuiet = { ...prev.quietHours, enabled: nextEnabled };
      const quietNow = isWithinQuietHours(nextQuiet);
      setIsQuietHoursActive(quietNow);
      if (quietNow) {
        nextNudgeAtRef.current = null;
        setNagCountdownSec(null);
        setActiveAlarm((a) =>
          a && !a.isTest && a.kind !== "due_task" ? null : a,
        );
      }
      setIdeaToast(
        nextEnabled
          ? `Csendes órák bekapcsolva (${nextQuiet.startTime} – ${nextQuiet.endTime}).`
          : "Csendes órák kikapcsolva.",
      );
      return { ...prev, quietHours: nextQuiet };
    });
  };

  const handleChangeQuietHoursTime = (
    field: "startTime" | "endTime",
    value: string,
  ) => {
    if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(value)) return;
    setNagSettings((prev) => {
      const nextQuiet = { ...prev.quietHours, [field]: value };
      const quietNow = isWithinQuietHours(nextQuiet);
      setIsQuietHoursActive(quietNow);
      if (quietNow) {
        nextNudgeAtRef.current = null;
        setNagCountdownSec(null);
        setActiveAlarm((a) =>
          a && !a.isTest && a.kind !== "due_task" ? null : a,
        );
      }
      return { ...prev, quietHours: nextQuiet };
    });
  };

  const handleChangeSoundStyle = (soundStyle: AlarmSoundStyle) => {
    unlockAudio();
    setNagSettings((prev) => ({ ...prev, soundStyle }));
  };

  const handleChangeVolume = (volume: number) => {
    const clamped = Math.min(1, Math.max(0.1, Math.round(volume * 20) / 20));
    setNagSettings((prev) => ({ ...prev, volume: clamped }));
  };

  const handlePreviewSoundStyle = (style?: AlarmSoundStyle) => {
    unlockAudio();
    playUrgentAlarmPattern(style ?? nagSettings.soundStyle, nagSettings.volume);
  };

  const handleSnoozeDueTask = (taskId: string) => {
    const snoozeUntil = Date.now() + 10 * 60_000;
    lastDueRingByTaskRef.current[taskId] = Date.now();
    setTasks((prev) =>
      prev.map((t) => (t.id === taskId ? { ...t, snoozedUntil: snoozeUntil } : t)),
    );
    setActiveAlarm(null);
    setIdeaToast("Elhalasztva 10 perccel.");
  };

  const handleMuteDueTaskForTwoMinutes = (taskId: string) => {
    lastDueRingByTaskRef.current[taskId] = Date.now();
    setActiveAlarm(null);
    setIdeaToast("Elhallgattatva – 2 perc múlva újra riaszt, amíg el nem végzed.");
  };

  const handleCloseDayAndRollover = () => {
    const result = closeDayAndArchiveTasks(tasks, history, todayKey);
    lastDueRingByTaskRef.current = {};
    setTasks(result.nextTasks);
    setHistory(result.nextHistory);
    saveLastActiveDateKey(todayKey);
    setDayClosedDateKey(todayKey);
    setActiveAlarm(null);

    const notes: string[] = [];
    if (result.archivedOnceCount > 0) {
      notes.push(`${result.archivedOnceCount} kész feladat archiválva`);
    }
    if (result.rescheduledRecurringCount > 0) {
      notes.push(`${result.rescheduledRecurringCount} ismétlődő átütemezve`);
    }
    if (result.rolledUnfinishedCount > 0) {
      notes.push(`${result.rolledUnfinishedCount} nyitott teendő holnapra téve`);
    }

    setIdeaToast(
      notes.length > 0
        ? `Nap lezárva! (${notes.join(", ")}.)`
        : "Szép estét! A mai napodat lezártad.",
    );
  };

  const markBackupCompleted = () => {
    const nextMeta: BackupReminderMeta = {
      ...backupMeta,
      lastBackupAt: Date.now(),
    };
    setBackupMeta(nextMeta);
    saveBackupReminderMeta(nextMeta);
  };

  const handleDismissWeeklyBackupBanner = () => {
    const nextMeta: BackupReminderMeta = {
      ...backupMeta,
      lastDismissedAt: Date.now(),
    };
    setBackupMeta(nextMeta);
    saveBackupReminderMeta(nextMeta);
  };

  const handleShareOrDownloadBackup = async () => {
    const outcome = await shareOrDownloadBackupJson({
      tasks,
      ideas,
      progress,
      history,
      theme,
      nagSettings,
      rescueMeals,
      shoppingItems,
    });
    if (outcome === "cancelled") {
      return;
    }
    markBackupCompleted();
    setIdeaToast(
      outcome === "shared"
        ? "Biztonsági mentés megosztva!"
        : `Biztonsági mentés letöltve (adhd-seged-mentes-${getTodayKey()}.json).`,
    );
  };

  const handleExportJson = () => {
    downloadBackupJson({
      tasks,
      ideas,
      progress,
      history,
      theme,
      nagSettings,
      rescueMeals,
      shoppingItems,
    });
    markBackupCompleted();
    setIdeaToast(`Biztonsági mentés letöltve (adhd-seged-mentes-${getTodayKey()}.json).`);
  };

  const buildBackupPayload = useCallback(
    () => ({
      tasks,
      ideas,
      progress,
      history,
      theme,
      nagSettings,
      rescueMeals,
      shoppingItems,
    }),
    [tasks, ideas, progress, history, theme, nagSettings, rescueMeals, shoppingItems],
  );

  const applyRestoredBackup = useCallback((restored: AppBackupData) => {
    setTasks(restored.tasks);
    setIdeas(restored.ideas);
    setProgress(restored.progress);
    setHistory(restored.history);
    setTheme(restored.theme);
    setNagSettings(restored.nagSettings);
    if (restored.rescueMeals) {
      setRescueMeals(restored.rescueMeals);
    }
    if (restored.shoppingItems) {
      setShoppingItems(restored.shoppingItems);
    }
    lastDueRingByTaskRef.current = {};
  }, []);

  const handleImportJsonFile = async (file: File) => {
    const rawText = await file.text();
    const restored = parseBackupJson(rawText);
    applyRestoredBackup(restored);
    setIdeaToast("Adatok sikeresen visszaállítva fájlból!");
  };

  const handleDriveError = (err: unknown, fallbackMessage: string) => {
    if (err instanceof DriveAuthExpiredError) {
      setNeedsDriveAuth(true);
      setDriveFiles([]);
      setDriveStatus({ type: "error", text: err.message });
      return;
    }
    setDriveStatus({
      type: "error",
      text: err instanceof Error ? err.message : fallbackMessage,
    });
  };

  const handleRefreshDriveFiles = async () => {
    setIsDriveBusy(true);
    setDriveStatus(null);
    try {
      const files = await listDriveBackupFiles();
      setDriveFiles(files);
    } catch (err) {
      handleDriveError(err, "Nem sikerült lekérdezni a Google Drive fájlokat.");
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setIsDriveSigningIn(true);
    setDriveStatus(null);
    try {
      const { user } = await googleSignIn();
      setDriveUserEmail(user.email ?? user.displayName ?? "Google-fiók");
      setNeedsDriveAuth(false);
      setIsDriveBusy(true);
      const files = await listDriveBackupFiles();
      setDriveFiles(files);
      setDriveStatus({
        type: "success",
        text: "Sikeresen csatlakoztál a Google Drive-hoz!",
      });
      setIdeaToast("Google Drive csatlakoztatva!");
    } catch (err) {
      handleDriveError(err, "A Google-bejelentkezés megszakadt vagy sikertelen volt.");
    } finally {
      setIsDriveSigningIn(false);
      setIsDriveBusy(false);
    }
  };

  const handleGoogleLogout = async () => {
    setIsDriveBusy(true);
    try {
      await logoutGoogle();
      setDriveUserEmail(null);
      setNeedsDriveAuth(true);
      setDriveFiles([]);
      setDriveStatus({
        type: "success",
        text: "Kijelentkeztél a Google Drive-ból.",
      });
    } catch (err) {
      handleDriveError(err, "Nem sikerült kijelentkezni.");
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleUploadToDrive = async () => {
    setIsDriveBusy(true);
    setDriveStatus(null);
    try {
      const uploaded = await uploadBackupToDrive(buildBackupPayload());
      markBackupCompleted();
      const files = await listDriveBackupFiles();
      setDriveFiles(files);
      setDriveStatus({
        type: "success",
        text: `Elmentve a Google Drive-ba: ${uploaded.name}`,
      });
      setIdeaToast("Biztonsági mentés feltöltve a Google Drive-ba!");
    } catch (err) {
      handleDriveError(err, "Nem sikerült feltölteni a mentést a Google Drive-ba.");
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleOverwriteDriveFile = async (file: DriveBackupFile) => {
    setIsDriveBusy(true);
    setDriveStatus(null);
    try {
      const updated = await overwriteDriveBackupFile(file.id, buildBackupPayload());
      markBackupCompleted();
      const files = await listDriveBackupFiles();
      setDriveFiles(files);
      setDriveStatus({
        type: "success",
        text: `Sikeresen frissítve a Drive-on: ${updated.name}`,
      });
      setIdeaToast("Google Drive mentés frissítve!");
    } catch (err) {
      handleDriveError(err, "Nem sikerült felülírni a Google Drive fájlt.");
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleRestoreFromDriveFile = async (file: DriveBackupFile) => {
    setIsDriveBusy(true);
    setDriveStatus(null);
    try {
      const restored = await downloadDriveBackupFile(file.id);
      applyRestoredBackup(restored);
      setDriveStatus({
        type: "success",
        text: `Sikeresen visszatöltve a Drive-ról: ${file.name}`,
      });
      setIdeaToast("Adatok visszatöltve Google Drive-ból!");
    } catch (err) {
      handleDriveError(err, "Nem sikerült betölteni a Google Drive mentést.");
    } finally {
      setIsDriveBusy(false);
    }
  };

  const handleDeleteDriveFile = async (file: DriveBackupFile) => {
    setIsDriveBusy(true);
    setDriveStatus(null);
    try {
      await deleteDriveBackupFile(file.id);
      setDriveFiles((prev) => prev.filter((item) => item.id !== file.id));
      setDriveStatus({
        type: "success",
        text: `Törölve a Google Drive-ból: ${file.name}`,
      });
      setIdeaToast("Google Drive mentés törölve.");
    } catch (err) {
      handleDriveError(err, "Nem sikerült törölni a Google Drive fájlt.");
    } finally {
      setIsDriveBusy(false);
    }
  };

  const appendBrainDumpShoppingItems = (
    shoppingEntries: Array<{ title: string }>,
  ): number => {
    if (shoppingEntries.length === 0) return 0;
    const baseTime = Date.now();
    const existingOpenNames = new Set(
      shoppingItems
        .filter((i) => !i.checked)
        .map((i) => i.name.trim().toLowerCase()),
    );
    const created: ShoppingItem[] = [];
    for (let idx = 0; idx < shoppingEntries.length; idx++) {
      const cleanName = shoppingEntries[idx].title.trim();
      if (!cleanName) continue;
      const lower = cleanName.toLowerCase();
      if (existingOpenNames.has(lower)) continue;
      existingOpenNames.add(lower);
      created.push({
        id: createId(),
        name: cleanName,
        checked: false,
        createdAt: baseTime + idx,
        fromBrainDump: true,
      });
    }
    if (created.length > 0) {
      setShoppingItems((prev) => [...created, ...prev]);
    }
    return created.length > 0 ? created.length : shoppingEntries.length;
  };

  const handleSaveBrainDumpIdea = async (text: string) => {
    const currentToday = getTodayKey();
    const parsedItems = await parseBrainDumpWithAI(text, currentToday);
    const shoppingRaw = parsedItems.filter((i) => i.kind === "shopping");
    const ideaRaw = parsedItems.filter((i) => i.kind !== "shopping");
    const baseTime = Date.now();

    const addedShoppingCount = appendBrainDumpShoppingItems(shoppingRaw);

    const createdIdeas: BrainDumpIdea[] = ideaRaw.map((item, idx) => {
      const displayText = item.dueTime
        ? `${item.title} (${item.dueTime})`
        : item.title;

      return {
        id: createId(),
        text: displayText,
        createdAt: baseTime + idx,
        sessionDate: item.startDate ?? currentToday,
        category: item.category,
        isCategorizing: false,
      };
    });

    if (createdIdeas.length > 0) {
      setIdeas((prev) => [...createdIdeas, ...prev]);
    }

    if (addedShoppingCount > 0 && createdIdeas.length === 0) {
      setIdeaToast(
        `${addedShoppingCount} tétel automatikusan átkerült az Étkezés & Bolt bevásárlólistára!`,
      );
    } else if (addedShoppingCount > 0 && createdIdeas.length > 0) {
      setIdeaToast(
        `Szuper, ${createdIdeas.length} jegyzet mentve és ${addedShoppingCount} tétel a Bevásárlólistára téve!`,
      );
    } else if (createdIdeas.length > 1) {
      setIdeaToast(
        `Szuper, ${createdIdeas.length} külön jegyzetre bontottam és elmentettem a gondolataidat!`,
      );
    } else if (createdIdeas.length === 1) {
      const onlyIdea = createdIdeas[0];
      const dateLabel = onlyIdea.sessionDate
        ? ` (${formatSessionDateDotHu(onlyIdea.sessionDate)})`
        : "";
      setIdeaToast(
        `Elmentve a Későbbi ötletek közé${dateLabel}.`,
      );
    }
  };

  const handleSaveBrainDumpAsTask = async (text: string) => {
    const currentToday = getTodayKey();
    const parsedItems = await parseBrainDumpWithAI(text, currentToday);
    const shoppingRaw = parsedItems.filter((i) => i.kind === "shopping");
    const taskRaw = parsedItems.filter((i) => i.kind !== "shopping");
    const baseTime = Date.now();

    const addedShoppingCount = appendBrainDumpShoppingItems(shoppingRaw);

    const createdTasks: TaskItem[] = taskRaw.map((item, idx) => {
      const startDate = item.startDate || currentToday;
      const isFuture = startDate > currentToday;

      return {
        id: createId(),
        title: item.title,
        done: false,
        createdAt: baseTime + idx,
        steps: [],
        expanded: false,
        category: item.category,
        isCategorizing: false,
        startDate,
        dueTime: item.dueTime,
        recurrence: "none",
        ...(isFuture ? { nextDueDate: startDate } : {}),
      };
    });

    if (createdTasks.length > 0) {
      if (createdTasks.some((t) => Boolean(t.dueTime))) {
        void requestNotificationPermission();
      }
      setTasks((prev) => [...createdTasks, ...prev]);
    }

    if (addedShoppingCount > 0 && createdTasks.length === 0) {
      setIdeaToast(
        `${addedShoppingCount} tétel automatikusan átkerült az Étkezés & Bolt bevásárlólistára!`,
      );
    } else if (addedShoppingCount > 0 && createdTasks.length > 0) {
      setIdeaToast(
        `Szuper, ${createdTasks.length} feladat mentve és ${addedShoppingCount} tétel a Bevásárlólistára téve!`,
      );
    } else if (createdTasks.length > 1) {
      setIdeaToast(
        `Szuper, ${createdTasks.length} külön feladatra bontottam és elmentettem a gondolataidat!`,
      );
    } else if (createdTasks.length === 1) {
      const only = createdTasks[0];
      const effectiveDate = only.nextDueDate || only.startDate || currentToday;
      if (effectiveDate > currentToday) {
        setIdeaToast(
          `Szuper, elmentettem és beütemeztem: ${formatDueDateHu(effectiveDate, currentToday)}${only.dueTime ? ` ${only.dueTime}` : ""}!`,
        );
      } else {
        setIdeaToast(
          `Szuper, elmentettem és besoroltam a feladatodat (${only.category})!`,
        );
      }
    }
  };

  const handleSavePhotoChaosProject = (
    payload: PhotoChaosBreakdownPayload,
    startFocusImmediately: boolean,
  ) => {
    const steps: MicroStep[] = payload.steps.map((s) => ({
      id: createId(),
      title: s.title,
      minutes: s.minutes,
      done: false,
    }));

    const newTask: TaskItem = {
      id: createId(),
      title: payload.projectTitle,
      done: false,
      createdAt: Date.now(),
      steps,
      expanded: true,
      category: payload.category,
      isCategorizing: false,
      startDate: getTodayKey(),
      recurrence: "none",
      reminderNote: payload.encouragement,
      source: "photo_chaos",
    };

    setTasks((prev) => [newTask, ...prev]);
    setPhotoChaosOpen(false);
    setActiveTab("tasks");

    if (startFocusImmediately && steps.length > 0) {
      handleOpenFocus(newTask, steps[0]);
    } else {
      setIdeaToast(
        `Fotós mini-projekt elmentve (${steps.length} apró lépéssel)!`,
      );
    }
  };

  const handleAddRescueMeal = (name: string, prepMinutes?: number) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setRescueMeals((prev) => [
      { id: createId(), name: trimmed, prepMinutes: prepMinutes ?? 3 },
      ...prev,
    ]);
    setIdeaToast("Mentőétel hozzáadva a listádhoz!");
  };

  const handleDeleteRescueMeal = (id: string) => {
    setRescueMeals((prev) => prev.filter((m) => m.id !== id));
  };

  const handleStartMealFocus = (meal: RescueMeal) => {
    if (focusAdvanceTimeoutRef.current !== null) {
      window.clearTimeout(focusAdvanceTimeoutRef.current);
      focusAdvanceTimeoutRef.current = null;
    }
    setFocusAdvancingNotice(null);
    setMealSpinnerOpen(false);
    setFocusTarget({
      taskId: meal.id,
      taskTitle: "Vészhelyzeti mentőétel",
      stepTitle: meal.name,
      suggestedMinutes: meal.prepMinutes ?? 5,
      kind: "meal",
    });
  };

  const handleSaveFridgeRecipe = (
    recipe: FridgeRecipePayload,
    startFocusImmediately: boolean,
  ) => {
    const steps: MicroStep[] = recipe.steps.map((s) => ({
      id: createId(),
      title: s.title,
      minutes: s.minutes,
      done: false,
    }));

    const note =
      recipe.detectedIngredients.length > 0
        ? `Alapanyagok: ${recipe.detectedIngredients.join(", ")}`
        : undefined;

    const newTask: TaskItem = {
      id: createId(),
      title: recipe.recipeName,
      done: false,
      createdAt: Date.now(),
      steps,
      expanded: true,
      category: "Háztartás",
      isCategorizing: false,
      startDate: getTodayKey(),
      recurrence: "none",
      reminderNote: note,
      source: "fridge_recipe",
    };

    setTasks((prev) => [newTask, ...prev]);

    if (startFocusImmediately && steps.length > 0) {
      handleOpenFocus(newTask, steps[0]);
    } else {
      setActiveTab("tasks");
      setIdeaToast(
        `Gyors recept elmentve (${steps.length} lépéssel) a mai teendőkhöz!`,
      );
    }
  };

  const handleAddShoppingItem = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    setShoppingItems((prev) => [
      {
        id: createId(),
        name: trimmed,
        checked: false,
        createdAt: Date.now(),
      },
      ...prev,
    ]);
  };

  const handleToggleShoppingItem = (id: string) => {
    setShoppingItems((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, checked: !item.checked } : item,
      ),
    );
  };

  const handleDeleteShoppingItem = (id: string) => {
    setShoppingItems((prev) => prev.filter((item) => item.id !== id));
  };

  const handleClearCheckedShoppingItems = () => {
    setShoppingItems((prev) => prev.filter((item) => !item.checked));
    setIdeaToast("A kosárban lévő tételek törölve.");
  };

  const uncheckedShoppingCount = shoppingItems.filter((i) => !i.checked).length;

  const handlePromoteIdeaToTask = (idea: BrainDumpIdea) => {
    const newTask: TaskItem = {
      id: createId(),
      title: idea.text,
      done: false,
      createdAt: Date.now(),
      steps: [],
      expanded: false,
      category: idea.category,
      startDate: getTodayKey(),
      recurrence: "none",
    };
    setTasks((prev) => [newTask, ...prev]);
    setIdeas((prev) => prev.filter((i) => i.id !== idea.id));
    setIdeaToast("Áthelyezve a teendők közé!");
    setActiveTab("tasks");
  };

  const handleUpdateIdeaSessionDate = (id: string, newDateKey: string) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(newDateKey)) return;
    setIdeas((prev) =>
      prev.map((idea) =>
        idea.id === id ? { ...idea, sessionDate: newDateKey } : idea,
      ),
    );
    setIdeaToast(`Dátum frissítve: ${formatSessionDateDotHu(newDateKey)}`);
  };

  const handleDeleteIdea = (id: string) => {
    setIdeas((prev) => prev.filter((i) => i.id !== id));
  };

  const progressRatio = Math.min(
    1,
    progress.dailyGoal > 0 ? progress.completedCount / progress.dailyGoal : 0,
  );
  const progressPercent = Math.round(progressRatio * 100);

  return (
    <div className="min-h-screen bg-[#F4F5F2] text-[#1D2421] transition-colors duration-200 dark:bg-[#11151B] dark:text-[#EDF1F5]">
      <ConfettiBurst burstKey={burstKey} />

      {/* Dopamine Celebration Banner */}
      {celebration && (
        <div
          key={celebration.id}
          role="status"
          aria-live="polite"
          onClick={() => setCelebration(null)}
          className="fixed top-4 left-1/2 z-[65] w-[calc(100%-2rem)] max-w-md -translate-x-1/2 cursor-pointer rounded-2xl border border-[#2D7A5E]/25 bg-[#FFFFFF] px-4 py-3.5 shadow-xl dark:border-[#7FD4B0]/30 dark:bg-[#1A2029]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2D7A5E]/15 text-[#2D7A5E] dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0]">
              <Sparkles className="h-5 w-5" />
            </div>
            <div className="min-w-0 flex-1">
              <p className="font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                {celebration.message}
              </p>
              <p className="text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
                {celebration.subtext}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Quiet Brain Dump confirmation toast */}
      {ideaToast && !celebration && (
        <div
          role="status"
          aria-live="polite"
          className="fixed top-4 left-1/2 z-[60] w-[calc(100%-2rem)] max-w-sm -translate-x-1/2 rounded-2xl border border-black/10 bg-[#FFFFFF] px-4 py-3 text-center text-sm font-medium text-[#1D2421] shadow-lg dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5]"
        >
          {ideaToast}
        </div>
      )}

      {/* Top Bar */}
      <header className="border-b border-black/8 bg-[#F4F5F2] dark:border-white/8 dark:bg-[#11151B]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3.5 sm:px-6 lg:px-8">
          <span className="font-display text-xl font-extrabold tracking-tight text-[#1D2421] whitespace-nowrap shrink-0 dark:text-[#EDF1F5]">
            CsakEgy
          </span>

          <nav
            className="hidden lg:flex items-center gap-6 text-sm font-medium text-[#5A6660] dark:text-[#9AA6B5]"
            aria-label="Fő nézetek"
          >
            <button
              type="button"
              onClick={() => setActiveTab("tasks")}
              className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                activeTab === "tasks"
                  ? "font-semibold text-[#1D2421] underline decoration-[#2D7A5E] decoration-2 underline-offset-8 dark:text-[#EDF1F5] dark:decoration-[#7FD4B0]"
                  : "hover:text-[#1D2421] dark:hover:text-[#EDF1F5]"
              }`}
            >
              Mai ({activeTasks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("scheduled")}
              className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                activeTab === "scheduled"
                  ? "font-semibold text-[#1D2421] underline decoration-[#2D7A5E] decoration-2 underline-offset-8 dark:text-[#EDF1F5] dark:decoration-[#7FD4B0]"
                  : "hover:text-[#1D2421] dark:hover:text-[#EDF1F5]"
              }`}
            >
              Ütemezett ({scheduledTasks.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("ideas")}
              className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                activeTab === "ideas"
                  ? "font-semibold text-[#1D2421] underline decoration-[#2D7A5E] decoration-2 underline-offset-8 dark:text-[#EDF1F5] dark:decoration-[#7FD4B0]"
                  : "hover:text-[#1D2421] dark:hover:text-[#EDF1F5]"
              }`}
            >
              Ötletek ({ideas.length})
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("food")}
              className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                activeTab === "food"
                  ? "font-semibold text-[#1D2421] underline decoration-[#2D7A5E] decoration-2 underline-offset-8 dark:text-[#EDF1F5] dark:decoration-[#7FD4B0]"
                  : "hover:text-[#1D2421] dark:hover:text-[#EDF1F5]"
              }`}
            >
              Étkezés & Bolt{uncheckedShoppingCount > 0 ? ` (${uncheckedShoppingCount})` : ""}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab("progress")}
              className={`min-h-[44px] whitespace-nowrap shrink-0 transition-colors ${
                activeTab === "progress"
                  ? "font-semibold text-[#1D2421] underline decoration-[#2D7A5E] decoration-2 underline-offset-8 dark:text-[#EDF1F5] dark:decoration-[#7FD4B0]"
                  : "hover:text-[#1D2421] dark:hover:text-[#EDF1F5]"
              }`}
            >
              Haladás
            </button>
          </nav>

          <div className="flex items-center gap-1.5 shrink-0">
            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setHelpOpen(true)}
              aria-label="Hogyan használd? – 1 perces súgó"
              title="Hogyan használd?"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
            >
              <HelpCircle className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={handleToggleNagMode}
              aria-label={
                nagSettings.enabled
                  ? isQuietHoursActive
                    ? `Riasztó szünetel (Csendes óra ${nagSettings.quietHours.startTime}–${nagSettings.quietHours.endTime}) – kikapcsolás`
                    : "Riasztó mód aktív – kikapcsolás"
                  : "Riasztó mód bekapcsolása"
              }
              title={
                nagSettings.enabled
                  ? isQuietHoursActive
                    ? "Riasztó (Csendes óra)"
                    : "Riasztó aktív"
                  : "Riasztó bekapcsolása"
              }
              className={`flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl transition-colors ${
                nagSettings.enabled
                  ? isQuietHoursActive
                    ? "bg-indigo-500/12 text-indigo-600 hover:bg-indigo-500/20 dark:bg-indigo-400/15 dark:text-indigo-300"
                    : "bg-[#C86D3B]/15 text-[#C86D3B] hover:bg-[#C86D3B]/25 dark:bg-[#F5B983]/15 dark:text-[#F5B983]"
                  : "text-[#5A6660] hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
              }`}
            >
              {nagSettings.enabled && isQuietHoursActive ? (
                <Moon className="h-5 w-5" />
              ) : (
                <BellRing className="h-5 w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSoundEnabled((s) => !s)}
              aria-label={soundEnabled ? "Hangjelzés kikapcsolása" : "Hangjelzés bekapcsolása"}
              title={soundEnabled ? "Hang bekapcsolva" : "Hang kikapcsolva"}
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
            >
              {soundEnabled ? (
                <Volume2 className="h-5 w-5" />
              ) : (
                <VolumeX className="h-5 w-5" />
              )}
            </button>

            <button
              type="button"
              onClick={() => setSettingsOpen(true)}
              aria-label="Beállítások és adatmentés"
              title="Beállítások és adatmentés"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
            >
              <Settings className="h-5 w-5" />
            </button>

            <button
              type="button"
              onClick={() => setTheme((t) => (t === "dark" ? "pastel" : "dark"))}
              aria-label={theme === "dark" ? "Pasztell mód" : "Sötét mód"}
              title={theme === "dark" ? "Pasztell mód" : "Sötét mód"}
              className="flex min-h-[44px] items-center gap-2 rounded-xl border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1D2421] transition-colors hover:bg-black/5 whitespace-nowrap shrink-0 dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/5"
            >
              {theme === "dark" ? (
                <>
                  <Sun className="h-4 w-4 text-[#F5B983]" />
                  <span className="hidden sm:inline">Pasztell</span>
                </>
              ) : (
                <>
                  <Moon className="h-4 w-4 text-[#2D7A5E]" />
                  <span className="hidden sm:inline">Sötét</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Main Content Container */}
      <main
        className={`mx-auto px-4 pt-6 pb-36 sm:px-6 lg:px-8 lg:pt-10 lg:pb-24 ${
          activeTab === "food" ? "max-w-5xl" : "max-w-3xl"
        }`}
      >
        {/* Weekly Friendly Backup Reminder Strip */}
        {shouldShowWeeklyBackupReminder(backupMeta) && (
          <div
            role="region"
            aria-label="Heti biztonsági mentés emlékeztető"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-[#2D7A5E]/25 bg-[#2D7A5E]/10 px-4 py-3 dark:border-[#7FD4B0]/25 dark:bg-[#7FD4B0]/10"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              <ShieldCheck className="h-5 w-5 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
              <p className="text-xs font-semibold text-[#1D2421] sm:text-sm dark:text-[#EDF1F5]">
                Készíts gyors biztonsági mentést a heti adataidról!
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => void handleShareOrDownloadBackup()}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2D7A5E] px-3.5 py-2 text-xs font-bold text-white whitespace-nowrap transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
              >
                <Share2 className="h-3.5 w-3.5 shrink-0" />
                <span>Mentés most</span>
              </button>

              <button
                type="button"
                onClick={handleDismissWeeklyBackupBanner}
                aria-label="Heti mentési emlékeztető elrejtése"
                title="Elrejtés erre a hétre"
                className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/10 dark:hover:text-[#EDF1F5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          </div>
        )}

        {/* Slim Nag Mode Status Strip (only visible when enabled) */}
        {nagSettings.enabled && (
          <div
            role="status"
            aria-label="Riasztó mód állapota"
            className="mb-6 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-black/8 bg-[#FFFFFF] px-4 py-3 text-xs dark:border-white/8 dark:bg-[#1A2029]"
          >
            <div className="flex min-w-0 flex-1 items-center gap-2.5">
              {isQuietHoursActive ? (
                <Moon className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" />
              ) : (
                <BellRing className="h-4 w-4 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
              )}
              <p className="truncate font-medium text-[#1D2421] dark:text-[#EDF1F5]">
                {isQuietHoursActive
                  ? `Csendes óra (${nagSettings.quietHours.startTime}–${nagSettings.quietHours.endTime})`
                  : activeTasks.length === 0
                    ? "Riasztó készenlétben · Nincs aktív feladat"
                    : dayClosedDateKey === todayKey
                      ? "Mai nap lezárva · Riasztó ma estére elcsendesedett"
                      : isFocusTimerRunning
                        ? "Fókusz fut · Riasztó szünetel"
                        : nagSettings.scope === "due_only"
                          ? (() => {
                              const nextTimed = activeTasks
                                .map((t) => ({ t, ts: getTaskDueTimestampMs(t, todayKey) }))
                                .filter((item) => item.ts !== null)
                                .sort((a, b) => (a.ts ?? 0) - (b.ts ?? 0))[0];
                              return nextTimed
                                ? `Határidős riasztó · Következő: ${nextTimed.t.dueTime}`
                                : "Csak pontos időpontnál riaszt";
                            })()
                          : `Riasztó aktív (${nagSettings.intervalMinutes}p) · Következő: ${
                              nagCountdownSec !== null
                                ? `${String(Math.floor(nagCountdownSec / 60)).padStart(2, "0")}:${String(nagCountdownSec % 60).padStart(2, "0")}`
                                : `${nagSettings.intervalMinutes}:00`
                            }`}
                {wakeLockActive && !isQuietHoursActive ? " · Ébren tartás" : ""}
              </p>
            </div>

            <div className="flex shrink-0 items-center gap-1">
              <button
                type="button"
                onClick={() => setSettingsOpen(true)}
                className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/10 dark:hover:text-[#EDF1F5]"
              >
                Beállítások
              </button>
              <button
                type="button"
                onClick={handleToggleNagMode}
                className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
              >
                Kikapcsolás
              </button>
            </div>
          </div>
        )}

        {/* Dedicated Single-Tab Views */}
        {activeTab === "food" && (
          <FoodAndShoppingView
            rescueMeals={rescueMeals}
            shoppingItems={shoppingItems}
            onOpenMealSpinner={() => setMealSpinnerOpen(true)}
            onAddRescueMeal={handleAddRescueMeal}
            onDeleteRescueMeal={handleDeleteRescueMeal}
            onStartMealFocus={handleStartMealFocus}
            onSaveFridgeRecipe={handleSaveFridgeRecipe}
            onAddShoppingItem={handleAddShoppingItem}
            onToggleShoppingItem={handleToggleShoppingItem}
            onDeleteShoppingItem={handleDeleteShoppingItem}
            onClearCheckedShoppingItems={handleClearCheckedShoppingItems}
          />
        )}

        {(activeTab === "tasks" || activeTab === "scheduled" || activeTab === "ideas") && (
          <section aria-label="Szűrés életterületek szerint" className="mb-7">
            <div className="flex items-center gap-2 overflow-x-auto pb-1">
              {(() => {
                const countSource =
                  activeTab === "scheduled"
                    ? scheduledTasks
                    : activeTab === "ideas"
                      ? ideas
                      : activeTasks;
                return (
                  <>
                    <button
                      type="button"
                      onClick={() => setCategoryFilter("all")}
                      className={`min-h-[44px] shrink-0 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                        categoryFilter === "all"
                          ? "border-[#2D7A5E] bg-[#2D7A5E] text-white dark:border-[#7FD4B0] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                          : "border-black/8 bg-[#FFFFFF] text-[#5A6660] hover:text-[#1D2421] dark:border-white/8 dark:bg-[#1A2029] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                      }`}
                    >
                      Összes ({countSource.length})
                    </button>

                    {LIFE_CATEGORIES.map((category) => {
                      const meta = CATEGORY_META[category];
                      const Icon = meta.icon;
                      const isSelected = categoryFilter === category;
                      const count = countSource.filter(
                        (item) => item.category === category,
                      ).length;

                      return (
                        <button
                          key={category}
                          type="button"
                          onClick={() =>
                            setCategoryFilter((prev) =>
                              prev === category ? "all" : category,
                            )
                          }
                          className={`flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold whitespace-nowrap transition-colors ${
                            isSelected
                              ? meta.activeFilterClass
                              : "border-black/8 bg-[#FFFFFF] text-[#5A6660] hover:text-[#1D2421] dark:border-white/8 dark:bg-[#1A2029] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                          }`}
                        >
                          <Icon
                            className={`h-3.5 w-3.5 shrink-0 ${
                              isSelected ? "" : meta.iconClass
                            }`}
                          />
                          <span>{category}</span>
                          {count > 0 && (
                            <span className="font-mono-tabular opacity-75">
                              ({count})
                            </span>
                          )}
                        </button>
                      );
                    })}
                  </>
                );
              })()}
            </div>
          </section>
        )}

        {/* TAB 1: MAI TEENDŐK */}
        {activeTab === "tasks" && (
          <section aria-label="Mai teendők listája">
            <h1
              className="font-display mb-5 text-2xl font-extrabold tracking-tight text-[#1D2421] sm:text-3xl dark:text-[#EDF1F5]"
              style={{ textWrap: "balance" }}
            >
              Mi legyen a következő apró lépés?
            </h1>

            {/* Add New Task Form */}
            <form onSubmit={handleAddTask} className="mb-4 flex items-center gap-2.5">
              <label htmlFor="new-task-input" className="sr-only">
                Új teendő hozzáadása
              </label>
              <input
                id="new-task-input"
                type="text"
                value={newTaskTitle}
                onChange={(e) => setNewTaskTitle(e.target.value)}
                placeholder="Írj be egy feladatot (pl. Adóbevallás átnézése)..."
                className="min-h-[52px] flex-1 rounded-2xl border border-black/10 bg-[#FFFFFF] px-4 text-base text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
              />
              <button
                type="submit"
                disabled={!newTaskTitle.trim()}
                className="flex min-h-[52px] min-w-[52px] items-center justify-center gap-2 rounded-2xl border border-black/10 bg-[#FFFFFF] px-4 text-sm font-bold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] disabled:opacity-40 sm:px-5 dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/10"
              >
                <Plus className="h-5 w-5 shrink-0" />
                <span className="hidden sm:inline whitespace-nowrap">Hozzáad</span>
              </button>
            </form>

            {/* Primary Focus CTA + Calm Helper Actions */}
            <div className="mb-8 flex flex-wrap items-center gap-2.5">
              {activeTasks.length > 0 && (
                <>
                  <button
                    type="button"
                    onClick={handleQuickFocusFirst}
                    className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-5 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] sm:flex-initial sm:text-base dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                  >
                    <Play className="h-5 w-5 shrink-0" />
                    <span className="whitespace-nowrap">Csak EGY dolog mód</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setSpinnerOpen(true)}
                    className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-black/10 bg-[#FFFFFF] px-4 py-3 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                  >
                    <Dices className="h-4 w-4 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                    <span className="whitespace-nowrap">Sorsolj egyet!</span>
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => setPhotoChaosOpen(true)}
                className="flex min-h-[52px] items-center justify-center gap-2 rounded-2xl border border-black/10 bg-[#FFFFFF] px-4 py-3 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/10"
              >
                <Camera className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                <span className="whitespace-nowrap">Fotó alapján segítsetek!</span>
              </button>
            </div>

            {/* Active Tasks List */}
            {filteredActiveTasks.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/15 bg-[#FFFFFF]/60 px-6 py-12 text-center dark:border-white/15 dark:bg-[#1A2029]/60">
                <CheckCircle2 className="mx-auto h-9 w-9 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                <p className="mt-3 font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                  {categoryFilter === "all"
                    ? "Minden mai teendőd kész, vagy üres a lista!"
                    : `Nincs aktív teendő ebben a kategóriában: ${categoryFilter}`}
                </p>
                <p className="mt-1.5 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                  {categoryFilter === "all"
                    ? "Adj hozzá egy új feladatot fent, vagy emelj át egy gondolatot az Ötletek fülről."
                    : "Próbálj egy másik szűrőt, vagy mutasd az összes teendőt."}
                </p>
                {categoryFilter !== "all" && (
                  <button
                    type="button"
                    onClick={() => setCategoryFilter("all")}
                    className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#2D7A5E] px-4 py-2 text-sm font-semibold text-white transition-all hover:brightness-105 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                  >
                    Összes teendő mutatása
                  </button>
                )}
              </div>
            ) : (
              <div className="space-y-4">
                {filteredActiveTasks.map((task) => (
                  <TaskCard
                    key={task.id}
                    task={task}
                    nowMs={nowMs}
                    isBreakingDown={Boolean(breakingDownIds[task.id])}
                    breakdownError={breakdownErrors[task.id]}
                    onToggleTask={handleToggleTask}
                    onDeleteTask={handleDeleteTask}
                    onToggleExpand={handleToggleExpand}
                    onBreakdown={handleBreakdown}
                    onToggleStep={handleToggleStep}
                    onAddManualStep={handleAddManualStep}
                    onDeleteStep={handleDeleteStep}
                    onFocusTask={handleOpenFocus}
                    onUpdateSchedule={handleUpdateSchedule}
                    onPreviewAlarmSound={handlePreviewSoundStyle}
                  />
                ))}
              </div>
            )}

            {/* Completed Tasks Section (Default Collapsed: "Ma már kész (X db)") */}
            {filteredCompletedTasks.length > 0 && (
              <div className="mt-10">
                <button
                  type="button"
                  onClick={() => setCompletedExpanded((prev) => !prev)}
                  aria-expanded={completedExpanded}
                  className="flex min-h-[48px] w-full items-center justify-between gap-3 rounded-2xl border border-black/8 bg-[#FFFFFF] px-4 py-3 text-left transition-colors hover:bg-black/[0.02] dark:border-white/8 dark:bg-[#1A2029] dark:hover:bg-white/[0.03]"
                >
                  <div className="flex items-center gap-2.5">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                    <span className="font-display text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                      Ma már kész ({filteredCompletedTasks.length} db)
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
                    <span className="hidden sm:inline">
                      {completedExpanded ? "Összecsukás" : "Megtekintés / visszavonás"}
                    </span>
                    {completedExpanded ? (
                      <ChevronUp className="h-4 w-4 shrink-0" />
                    ) : (
                      <ChevronDown className="h-4 w-4 shrink-0" />
                    )}
                  </div>
                </button>

                {completedExpanded && (
                  <div className="mt-4 space-y-4">
                    {filteredCompletedTasks.map((task) => (
                      <TaskCard
                        key={task.id}
                        task={task}
                        nowMs={nowMs}
                        isBreakingDown={false}
                        onToggleTask={handleToggleTask}
                        onDeleteTask={handleDeleteTask}
                        onToggleExpand={handleToggleExpand}
                        onBreakdown={handleBreakdown}
                        onToggleStep={handleToggleStep}
                        onAddManualStep={handleAddManualStep}
                        onDeleteStep={handleDeleteStep}
                        onFocusTask={handleOpenFocus}
                        onUpdateSchedule={handleUpdateSchedule}
                        onPreviewAlarmSound={handlePreviewSoundStyle}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </section>
        )}

        {/* TAB 2: ÜTEMEZETT FELADATOK */}
        {activeTab === "scheduled" && (
          <section aria-label="Ütemezett feladatok listája">
            <ScheduledTasksView
              tasks={filteredScheduledTasks}
              todayKey={todayKey}
              nowMs={nowMs}
              categoryFilter={categoryFilter}
              onResetFilter={() => setCategoryFilter("all")}
              onEditTask={(task) => setEditingTaskId(task.id)}
              onBringForwardToToday={handleBringForwardToToday}
              onDeleteTask={handleDeleteTask}
            />
          </section>
        )}

        {/* TAB 3: KÉSŐBBI ÖTLETEK */}
        {activeTab === "ideas" && (
          <section aria-label="Későbbi ötletek" className="space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h1
                  className="font-display text-2xl font-extrabold tracking-tight text-[#1D2421] dark:text-[#EDF1F5]"
                  style={{ textWrap: "balance" }}
                >
                  Későbbi ötletek
                </h1>
                <p className="mt-1 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                  Biztonságos parkoló a beugró gondolatoknak, hogy most ne terheljenek.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setBrainDumpOpen(true)}
                className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2D7A5E] px-4 py-2 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Új gondolat</span>
              </button>
            </div>

            {filteredIdeas.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-black/15 bg-[#FFFFFF]/60 px-6 py-12 text-center dark:border-white/15 dark:bg-[#1A2029]/60">
                <Lightbulb className="mx-auto h-9 w-9 text-[#C86D3B] dark:text-[#F5B983]" />
                <p className="mt-3 font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                  {categoryFilter === "all"
                    ? "Még nincs félretett ötleted."
                    : `Nincs mentett ötlet ebben a kategóriában: ${categoryFilter}.`}
                </p>
                <p className="mt-1 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                  Használd bármikor az Agyleeresztő gombot, ha hirtelen eszedbe jut valami.
                </p>
              </div>
            ) : (
              <div className="rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 sm:p-6 dark:border-white/8 dark:bg-[#1A2029]">
                <ul className="divide-y divide-black/6 dark:divide-white/6">
                  {filteredIdeas.map((idea) => {
                    const sessionDateKey =
                      idea.sessionDate && /^\d{4}-\d{2}-\d{2}$/.test(idea.sessionDate)
                        ? idea.sessionDate
                        : toDateKey(new Date(idea.createdAt));
                    const formattedSessionDate = formatSessionDateDotHu(sessionDateKey);

                    return (
                      <li
                        key={idea.id}
                        className="flex flex-wrap items-center justify-between gap-3 py-4 first:pt-1 last:pb-1"
                      >
                        <div className="min-w-0 flex-1">
                          <p className="text-base leading-snug font-medium text-[#1D2421] dark:text-[#EDF1F5]">
                            {idea.text}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1">
                            <label
                              title="Dátum szerkesztése"
                              className="relative -ml-2 inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-2 py-1 text-xs font-semibold text-[#2D7A5E] transition-colors hover:bg-[#2D7A5E]/10 dark:text-[#7FD4B0] dark:hover:bg-[#7FD4B0]/12"
                            >
                              <Calendar className="h-3.5 w-3.5 shrink-0" />
                              <span className="font-mono-tabular whitespace-nowrap">
                                {formattedSessionDate}
                              </span>
                              <input
                                type="date"
                                value={sessionDateKey}
                                onChange={(e) => {
                                  if (e.target.value) {
                                    handleUpdateIdeaSessionDate(idea.id, e.target.value);
                                  }
                                }}
                                aria-label={`Dátum szerkesztése: ${idea.text}`}
                                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                              />
                            </label>
                            {(idea.category || idea.isCategorizing) && (
                              <CategoryTag
                                category={idea.category}
                                isCategorizing={idea.isCategorizing}
                              />
                            )}
                          </div>
                        </div>

                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handlePromoteIdeaToTask(idea)}
                            title="Áthelyezés a mai teendőkhöz"
                            className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-black/10 px-3.5 py-2 text-xs font-semibold text-[#1D2421] transition-colors hover:bg-black/5 dark:border-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/10"
                          >
                            <ArrowUpRight className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                            <span className="whitespace-nowrap">Ma csinálom</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteIdea(idea.id)}
                            aria-label="Ötlet törlése"
                            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-red-500/10 hover:text-red-600 dark:text-[#9AA6B5] dark:hover:text-red-400"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </li>
                    );
                  })}
                </ul>
              </div>
            )}
          </section>
        )}

        {/* TAB 5: HALADÁS & NAPLÓ & FELHŐMENTÉS */}
        {activeTab === "progress" && (
          <div className="space-y-6">
            <div>
              <h1
                className="font-display text-2xl font-extrabold tracking-tight text-[#1D2421] dark:text-[#EDF1F5]"
                style={{ textWrap: "balance" }}
              >
                Napi haladás & Előzmények
              </h1>
              <p className="mt-1 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                Kövesd a napi lendületedet, zárd le a napot és mentsd biztonságba az adataidat.
              </p>
            </div>

            {/* Mai lendület */}
            <section
              aria-label="Mai lendület"
              className="rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 sm:p-6 dark:border-white/8 dark:bg-[#1A2029]"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    Mai lendület
                  </h2>
                  <p className="mt-0.5 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                    Minden kipipált apró lépés előrébb visz.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-3">
                  <p className="font-mono-tabular text-sm font-bold text-[#2D7A5E] sm:text-base dark:text-[#7FD4B0]">
                    {progress.completedCount} / {progress.dailyGoal} lépés ({progressPercent}%)
                  </p>
                  <button
                    type="button"
                    onClick={() => setWrapUpOpen(true)}
                    className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-black/10 bg-[#F4F5F2] px-3.5 py-2 text-xs font-bold text-[#1D2421] transition-colors hover:bg-black/5 whitespace-nowrap dark:border-white/10 dark:bg-[#222A35] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                  >
                    <MoonStar className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                    <span>Esti lezárás</span>
                  </button>
                </div>
              </div>

              <div
                className="mt-4 h-3 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/8"
                role="progressbar"
                aria-valuenow={progress.completedCount}
                aria-valuemin={0}
                aria-valuemax={progress.dailyGoal}
              >
                <div
                  className="h-full rounded-full bg-[#2D7A5E] transition-[width] duration-500 ease-out dark:bg-[#7FD4B0]"
                  style={{ width: `${progressPercent}%` }}
                />
              </div>
            </section>

            {/* Napi Haladás & Célbeállítás */}
            <section
              aria-label="Napi statisztika és cél"
              className="rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 sm:p-6 dark:border-white/8 dark:bg-[#1A2029]"
            >
              <div className="flex items-center gap-2.5">
                <BarChart3 className="h-5 w-5 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                <h2 className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                  Mai eredmények
                </h2>
              </div>

              <div className="mt-4 grid grid-cols-2 gap-3.5">
                <div className="rounded-xl bg-[#F4F5F2] p-4 dark:bg-[#11151B]">
                  <p className="text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
                    Teljesített lépések
                  </p>
                  <p className="font-mono-tabular mt-1 text-2xl font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    {progress.completedCount}
                  </p>
                </div>

                <div className="rounded-xl bg-[#F4F5F2] p-4 dark:bg-[#11151B]">
                  <p className="text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
                    Fókusz percek
                  </p>
                  <p className="font-mono-tabular mt-1 text-2xl font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    {progress.focusMinutes} p
                  </p>
                </div>
              </div>

              <div className="mt-5 border-t border-black/8 pt-5 dark:border-white/8">
                <p className="text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
                  Napi lépéscél (válaszd azt, ami ma reális és kíméletes):
                </p>
                <div className="mt-3 grid grid-cols-4 gap-2.5">
                  {[4, 6, 8, 10].map((goal) => {
                    const active = progress.dailyGoal === goal;
                    return (
                      <button
                        key={goal}
                        type="button"
                        onClick={() =>
                          setProgress((prev) => ({ ...prev, dailyGoal: goal }))
                        }
                        className={`min-h-[44px] rounded-xl text-sm font-semibold transition-colors ${
                          active
                            ? "bg-[#2D7A5E] text-white dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                            : "bg-[#F4F5F2] text-[#5A6660] hover:text-[#1D2421] dark:bg-[#11151B] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                        }`}
                      >
                        {goal}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-5 grid grid-cols-1 gap-2.5 border-t border-black/8 pt-5 sm:grid-cols-2 dark:border-white/8">
                <button
                  type="button"
                  onClick={() => setWrapUpOpen(true)}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-4 py-2.5 text-xs font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                >
                  <MoonStar className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">Napi összegzés / Esti lezárás</span>
                </button>
                <button
                  type="button"
                  onClick={() => setArchiveOpen(true)}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-black/10 bg-[#F4F5F2] px-4 py-2.5 text-xs font-bold text-[#1D2421] transition-colors hover:bg-black/5 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                >
                  <Archive className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                  <span className="whitespace-nowrap">
                    Korábbi sikerek / Napló{history.length > 0 ? ` (${history.length})` : ""}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setSettingsOpen(true)}
                  className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-black/10 bg-[#F4F5F2] px-4 py-2.5 text-xs font-bold text-[#1D2421] transition-colors hover:bg-black/5 sm:col-span-2 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                >
                  <Settings className="h-4 w-4 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                  <span className="whitespace-nowrap">Adatmentés és Riasztó</span>
                </button>
              </div>
            </section>

            {/* Google Drive Felhőmentés */}
            <section
              aria-label="Google Drive felhőmentés"
              className="rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 sm:p-6 dark:border-white/8 dark:bg-[#1A2029]"
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Cloud className="h-5 w-5 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                  <h2 className="font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    Google Drive felhőmentés
                  </h2>
                </div>
                {driveUserEmail && !needsDriveAuth && (
                  <button
                    type="button"
                    onClick={() => void handleGoogleLogout()}
                    disabled={isDriveBusy}
                    aria-label="Kijelentkezés a Google Drive-ból"
                    className="inline-flex min-h-[36px] items-center gap-1 rounded-lg px-2.5 py-1 text-xs font-semibold text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] disabled:opacity-50 dark:text-[#9AA6B5] dark:hover:bg-white/10 dark:hover:text-[#EDF1F5]"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    <span>Kilépés</span>
                  </button>
                )}
              </div>

              {!driveUserEmail || needsDriveAuth ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <p className="text-xs leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]">
                    Ments és tölts vissza közvetlenül a saját Google Drive-odról.
                  </p>
                  <GoogleSignInButton
                    onClick={() => void handleGoogleSignIn()}
                    disabled={isDriveSigningIn}
                  />
                </div>
              ) : (
                <div className="mt-3 space-y-3">
                  <p className="truncate text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                    Bejelentkezve:{" "}
                    <span className="font-semibold text-[#1D2421] dark:text-[#EDF1F5]">
                      {driveUserEmail}
                    </span>
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleUploadToDrive()}
                      disabled={isDriveBusy}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#2D7A5E] px-4 py-2 text-xs font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-60 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                    >
                      <UploadCloud className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">
                        {isDriveBusy ? "Mentés..." : "Mentés Drive-ba"}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setSettingsOpen(true)}
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-black/10 bg-[#F4F5F2] px-4 py-2 text-xs font-semibold text-[#1D2421] transition-colors hover:bg-black/5 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                    >
                      <span className="whitespace-nowrap">
                        Mentések ({driveFiles.length})
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </section>
          </div>
        )}
      </main>

      {/* Single Calm Floating Brain Dump Trigger */}
      <div className="fixed right-4 bottom-20 z-30 lg:right-8 lg:bottom-8">
        <button
          type="button"
          onClick={() => setBrainDumpOpen(true)}
          className="flex min-h-[52px] items-center gap-2 rounded-2xl bg-[#F5B983] px-5 py-3 text-sm font-bold text-[#2C180A] shadow-lg shadow-black/15 transition-all hover:brightness-105 active:scale-[0.97]"
        >
          <Lightbulb className="h-5 w-5 shrink-0" />
          <span className="whitespace-nowrap">Agyleeresztő</span>
        </button>
      </div>

      {/* Mobile Bottom Navigation Bar (< 1024px) */}
      <nav
        aria-label="Mobil navigáció"
        className="fixed right-0 bottom-0 left-0 z-40 border-t border-black/8 bg-[#FFFFFF]/95 backdrop-blur-md lg:hidden dark:border-white/8 dark:bg-[#1A2029]/95"
      >
        <div className="grid h-16 grid-cols-5 items-center pb-safe">
          <button
            type="button"
            onClick={() => setActiveTab("tasks")}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-0.5 transition-colors ${
              activeTab === "tasks"
                ? "text-[#2D7A5E] dark:text-[#7FD4B0]"
                : "text-[#5A6660] dark:text-[#9AA6B5]"
            }`}
          >
            <ListTodo className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Mai ({activeTasks.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("scheduled")}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-0.5 transition-colors ${
              activeTab === "scheduled"
                ? "text-[#2D7A5E] dark:text-[#7FD4B0]"
                : "text-[#5A6660] dark:text-[#9AA6B5]"
            }`}
          >
            <CalendarClock className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Ütemezett ({scheduledTasks.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("ideas")}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-0.5 transition-colors ${
              activeTab === "ideas"
                ? "text-[#2D7A5E] dark:text-[#7FD4B0]"
                : "text-[#5A6660] dark:text-[#9AA6B5]"
            }`}
          >
            <Lightbulb className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Ötletek ({ideas.length})
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("food")}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-0.5 transition-colors ${
              activeTab === "food"
                ? "text-[#2D7A5E] dark:text-[#7FD4B0]"
                : "text-[#5A6660] dark:text-[#9AA6B5]"
            }`}
          >
            <UtensilsCrossed className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Étkezés{uncheckedShoppingCount > 0 ? ` (${uncheckedShoppingCount})` : ""}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab("progress")}
            className={`flex min-h-[48px] flex-col items-center justify-center gap-0.5 px-0.5 transition-colors ${
              activeTab === "progress"
                ? "text-[#2D7A5E] dark:text-[#7FD4B0]"
                : "text-[#5A6660] dark:text-[#9AA6B5]"
            }`}
          >
            <BarChart3 className="h-5 w-5" />
            <span className="text-[10px] font-semibold tracking-tight whitespace-nowrap">
              Haladás
            </span>
          </button>
        </div>
      </nav>

      {/* Modals & Distraction-Free Focus View */}
      <BrainDumpModal
        open={brainDumpOpen}
        onClose={() => setBrainDumpOpen(false)}
        onSaveIdea={handleSaveBrainDumpIdea}
        onSaveAsTask={handleSaveBrainDumpAsTask}
      />

      <PhotoChaosModal
        open={photoChaosOpen}
        onClose={() => setPhotoChaosOpen(false)}
        onSaveProject={handleSavePhotoChaosProject}
      />

      <DecisionSpinnerModal
        open={spinnerOpen}
        tasks={filteredActiveTasks.length > 0 ? filteredActiveTasks : activeTasks}
        onClose={() => setSpinnerOpen(false)}
        onStartFocus={(task) => handleOpenFocus(task)}
      />

      <MealSpinnerModal
        open={mealSpinnerOpen}
        meals={rescueMeals}
        onClose={() => setMealSpinnerOpen(false)}
        onStartMealFocus={handleStartMealFocus}
      />

      <TaskEditModal
        task={editingTask}
        onClose={() => setEditingTaskId(null)}
        onSave={handleSaveTaskEdit}
        onPreviewAlarmSound={handlePreviewSoundStyle}
      />

      <DailyWrapUpModal
        open={wrapUpOpen}
        todayKey={todayKey}
        progress={progress}
        todayCompletions={todayCompletions}
        unfinishedTodayCount={activeTasks.length}
        dayClosedForToday={dayClosedDateKey === todayKey}
        onClose={() => setWrapUpOpen(false)}
        onCloseDayAndRollover={handleCloseDayAndRollover}
        onOpenArchive={() => setArchiveOpen(true)}
      />

      <HistoryArchiveModal
        open={archiveOpen}
        todayKey={todayKey}
        history={history}
        onClose={() => setArchiveOpen(false)}
      />

      <HelpGuideModal
        open={helpOpen}
        onClose={() => setHelpOpen(false)}
      />

      <SettingsModal
        open={settingsOpen}
        nagSettings={nagSettings}
        activeTasksCount={activeTasks.length}
        isQuietHoursActive={isQuietHoursActive}
        wakeLockSupported={wakeLockSupported}
        wakeLockActive={wakeLockActive}
        lastBackupAt={backupMeta.lastBackupAt}
        driveUserEmail={driveUserEmail}
        needsDriveAuth={needsDriveAuth}
        isDriveSigningIn={isDriveSigningIn}
        isDriveBusy={isDriveBusy}
        driveStatus={driveStatus}
        driveFiles={driveFiles}
        onClose={() => setSettingsOpen(false)}
        onGoogleSignIn={handleGoogleSignIn}
        onGoogleLogout={handleGoogleLogout}
        onRefreshDriveFiles={handleRefreshDriveFiles}
        onUploadToDrive={handleUploadToDrive}
        onOverwriteDriveFile={handleOverwriteDriveFile}
        onRestoreFromDrive={handleRestoreFromDriveFile}
        onDeleteDriveFile={handleDeleteDriveFile}
        onShareBackup={handleShareOrDownloadBackup}
        onExportJson={handleExportJson}
        onImportJsonFile={handleImportJsonFile}
        onToggleNagEnabled={handleToggleNagMode}
        onChangeNagInterval={handleChangeNagInterval}
        onChangeNagScope={handleChangeNagScope}
        onChangeSoundStyle={handleChangeSoundStyle}
        onChangeVolume={handleChangeVolume}
        onPreviewSoundStyle={handlePreviewSoundStyle}
        onToggleQuietHours={handleToggleQuietHours}
        onChangeQuietHoursTime={handleChangeQuietHoursTime}
        onTriggerTestAlarm={() => {
          unlockAudio();
          setActiveAlarm({
            kind: "nudge",
            unfinishedCount: Math.max(1, activeTasks.length),
            nextTask: filteredActiveTasks[0] ?? activeTasks[0],
            isTest: true,
          });
        }}
      />

      <NagAlarmOverlay
        alarm={activeAlarm}
        nowMs={nowMs}
        todayKey={todayKey}
        soundStyle={nagSettings.soundStyle}
        volume={nagSettings.volume}
        onAcknowledgeNudge={() => {
          nextNudgeAtRef.current = Date.now() + nagSettings.intervalMinutes * 60_000;
          setActiveAlarm(null);
        }}
        onCompleteDueTask={(taskId) => {
          handleToggleTask(taskId);
          setActiveAlarm(null);
        }}
        onSnoozeDueTask={handleSnoozeDueTask}
        onMuteDueTaskForTwoMinutes={handleMuteDueTaskForTwoMinutes}
        onStartFocus={(task) => {
          setActiveAlarm(null);
          handleOpenFocus(task);
        }}
      />

      {focusTarget && (
        <FocusModeView
          target={focusTarget}
          soundEnabled={soundEnabled}
          advancingNotice={focusAdvancingNotice}
          onExit={handleExitFocus}
          onComplete={handleCompleteFocus}
          onRunningChange={setIsFocusTimerRunning}
        />
      )}

      <OfflineIndicator />
    </div>
  );
}
