export type LifeCategory =
  | "Munka / Tanulás"
  | "Háztartás"
  | "Egészség / Mozgás"
  | "Pénzügyek / Ügyintézés"
  | "Személyes / Szabadidő";

export type RecurrenceType =
  | "none"
  | "daily"
  | "weekdays"
  | "weekends"
  | "custom_interval"
  | "specific_days"
  | "monthly";

export type IntervalUnit = "days" | "weeks";

export interface MicroStep {
  id: string;
  title: string;
  minutes: number;
  done: boolean;
}

export interface TaskItem {
  id: string;
  title: string;
  done: boolean;
  createdAt: number;
  steps: MicroStep[];
  expanded: boolean;
  category?: LifeCategory;
  isCategorizing?: boolean;
  startDate?: string; // YYYY-MM-DD, defaults to today
  dueTime?: string; // Optional HH:MM local time
  snoozedUntil?: number; // Epoch ms until which due-time alarm is snoozed
  recurrence?: RecurrenceType;
  intervalValue?: number; // e.g. 2 for "minden 2. napon" or "minden 2. héten"
  intervalUnit?: IntervalUnit; // "days" | "weeks"
  selectedWeekdays?: number[]; // JS getDay() values: 1=H, 2=K, 3=Sze, 4=Cs, 5=P, 6=Szo, 0=V
  nextDueDate?: string; // YYYY-MM-DD
  reminderNote?: string;
  alarmSound?: AlarmSoundStyle;
  source?: "photo_chaos" | "fridge_recipe";
  completedAt?: number;
  completedDateKey?: string; // YYYY-MM-DD when marked done
  totalCompletions?: number; // Cumulative completions (never resets on missed days)
  currentStreak?: number; // Uninterrupted streak count (resets to 1 on new momentum)
  lastCompletedDateKey?: string; // YYYY-MM-DD of most recent completion
  prevStreakSnapshot?: {
    totalCompletions: number;
    currentStreak: number;
    lastCompletedDateKey?: string;
  };
}

export interface BrainDumpIdea {
  id: string;
  text: string;
  createdAt: number;
  sessionDate?: string; // YYYY-MM-DD
  category?: LifeCategory;
  isCategorizing?: boolean;
}

export interface DailyProgress {
  dateKey: string;
  completedCount: number;
  dailyGoal: number;
  focusMinutes: number;
}

export interface CompletionLogEntry {
  id: string;
  dateKey: string;
  taskId: string;
  stepId?: string;
  title: string;
  parentTaskTitle?: string;
  category?: LifeCategory;
  completedAt: number;
  kind: "task" | "step" | "focus";
  minutes?: number;
}

export type NagIntervalMinutes = 15 | 30 | 60;

export type NagScope = "all_active" | "due_only";

export type AlarmSoundStyle =
  | "tibetan_gong"
  | "digital_alarm"
  | "spaceship_siren"
  | "retro_arcade";

export interface QuietHoursSettings {
  enabled: boolean;
  startTime: string; // HH:MM, default "21:00"
  endTime: string; // HH:MM, default "08:00"
}

export interface NagSettings {
  enabled: boolean;
  intervalMinutes: NagIntervalMinutes;
  scope: NagScope;
  quietHours: QuietHoursSettings;
  soundStyle: AlarmSoundStyle;
  volume: number; // 0.1 to 1.0
}

export interface RescueMeal {
  id: string;
  name: string;
  prepMinutes?: number;
}

export interface ShoppingItem {
  id: string;
  name: string;
  checked: boolean;
  createdAt: number;
  fromBrainDump?: boolean;
}

export interface AppBackupData {
  version: number;
  exportedAt: string;
  tasks: TaskItem[];
  ideas: BrainDumpIdea[];
  progress: DailyProgress;
  history: CompletionLogEntry[];
  theme: ThemeMode;
  nagSettings: NagSettings;
  rescueMeals?: RescueMeal[];
  shoppingItems?: ShoppingItem[];
}

export type ThemeMode = "dark" | "pastel";

export type ActiveTab = "tasks" | "scheduled" | "ideas" | "food" | "progress";

export interface FocusTarget {
  taskId: string;
  taskTitle: string;
  stepId?: string;
  stepTitle: string;
  suggestedMinutes: number;
  stepNumber?: number;
  totalSteps?: number;
  source?: "photo_chaos" | "fridge_recipe";
  kind?: "task" | "meal";
}
