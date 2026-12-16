import { useEffect, useState } from "react";
import {
  AlarmClock,
  BellRing,
  CheckCircle2,
  Clock,
  Play,
  VolumeX,
} from "lucide-react";
import type { AlarmSoundStyle, TaskItem } from "../types";
import {
  playUrgentAlarmPattern,
  stopActiveAlarmAudio,
  stopAlarmVibration,
  triggerAlarmVibration,
} from "../utils/celebration";
import { formatDueCountdownHu, getTaskDueTimestampMs } from "../utils/recurrence";
import { getTodayKey } from "../utils/storage";

export type ActiveAlarmEvent =
  | {
      kind: "nudge";
      unfinishedCount: number;
      nextTask?: TaskItem;
      isTest?: boolean;
    }
  | {
      kind: "due_task";
      task: TaskItem;
      isTest?: boolean;
    };

interface NagAlarmOverlayProps {
  alarm: ActiveAlarmEvent | null;
  nowMs?: number;
  todayKey?: string;
  soundStyle: AlarmSoundStyle;
  volume: number;
  onAcknowledgeNudge: () => void;
  onCompleteDueTask: (taskId: string) => void;
  onSnoozeDueTask: (taskId: string) => void;
  onMuteDueTaskForTwoMinutes: (taskId: string) => void;
  onStartFocus: (task: TaskItem) => void;
}

export function NagAlarmOverlay({
  alarm,
  nowMs: propNowMs,
  todayKey: propTodayKey,
  soundStyle,
  volume,
  onAcknowledgeNudge,
  onCompleteDueTask,
  onSnoozeDueTask,
  onMuteDueTaskForTwoMinutes,
  onStartFocus,
}: NagAlarmOverlayProps) {
  const [flashPhase, setFlashPhase] = useState(false);

  const nowMs = propNowMs ?? Date.now();
  const todayKey = propTodayKey ?? getTodayKey();

  const resolvedSoundStyle: AlarmSoundStyle =
    alarm?.kind === "due_task"
      ? alarm.task.alarmSound ?? soundStyle
      : alarm?.nextTask?.alarmSound ?? soundStyle;

  // Continuous flashing + recurring synthesized sound & vibration while alarm overlay is open
  useEffect(() => {
    if (!alarm) {
      stopActiveAlarmAudio();
      stopAlarmVibration();
      return;
    }

    void playUrgentAlarmPattern(resolvedSoundStyle, volume);
    triggerAlarmVibration();

    const flashTimer = window.setInterval(() => {
      setFlashPhase((prev) => !prev);
    }, 380);

    const loopMs = resolvedSoundStyle === "tibetan_gong" ? 2600 : 2400;
    const soundLoopTimer = window.setInterval(() => {
      void playUrgentAlarmPattern(resolvedSoundStyle, volume);
      triggerAlarmVibration();
    }, loopMs);

    return () => {
      window.clearInterval(flashTimer);
      window.clearInterval(soundLoopTimer);
      stopActiveAlarmAudio();
      stopAlarmVibration();
    };
  }, [alarm, resolvedSoundStyle, volume]);

  if (!alarm) return null;

  const isDueTask = alarm.kind === "due_task";
  const dueTs = isDueTask ? getTaskDueTimestampMs(alarm.task, todayKey) : null;
  const dueCountdown =
    isDueTask && dueTs !== null ? formatDueCountdownHu(dueTs, nowMs) : null;

  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="nag-alarm-heading"
      className={`fixed inset-0 z-[90] flex items-center justify-center p-4 transition-colors duration-200 ${
        flashPhase
          ? "bg-red-600/95 dark:bg-red-700/95"
          : "bg-amber-500/95 dark:bg-orange-700/95"
      }`}
    >
      <div className="w-full max-w-md rounded-3xl border-2 border-white/40 bg-[#FFFFFF] p-6 text-center shadow-2xl dark:bg-[#11151B]">
        <div
          className={`mx-auto flex h-16 w-16 items-center justify-center rounded-2xl transition-transform duration-200 ${
            flashPhase ? "scale-110 bg-red-600 text-white" : "scale-100 bg-amber-500 text-black"
          }`}
        >
          {isDueTask ? (
            <AlarmClock className="h-9 w-9" />
          ) : (
            <BellRing className="h-9 w-9" />
          )}
        </div>

        <p className="mt-4 text-xs font-extrabold tracking-wider text-red-600 uppercase dark:text-amber-400">
          {isDueTask ? "Esedékes feladat riasztás" : "Nyaggató emlékeztető"}
        </p>

        <h2
          id="nag-alarm-heading"
          className="mt-1 font-display text-2xl font-extrabold leading-tight text-[#1D2421] sm:text-3xl dark:text-[#EDF1F5]"
          style={{ textWrap: "balance" }}
        >
          {isDueTask
            ? alarm.task.title
            : "DOLGOD VAN! Kattints a folytatáshoz!"}
        </h2>

        {isDueTask ? (
          <div className="mt-3 space-y-1.5 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
            {alarm.task.dueTime && (
              <p className="font-mono-tabular font-bold text-red-600 dark:text-red-400">
                Beállított időpont: {alarm.task.dueTime}
                {dueCountdown ? ` · ${dueCountdown.label}` : ""}
              </p>
            )}
            {alarm.task.reminderNote && (
              <p className="rounded-xl bg-[#F4F5F2] px-3 py-2 text-xs text-[#1D2421] dark:bg-[#1A2029] dark:text-[#EDF1F5]">
                {alarm.task.reminderNote}
              </p>
            )}
            <p className="text-xs">
              Addig 2 percenként újra szól, amíg rá nem nyomsz valamelyik gombra.
            </p>
          </div>
        ) : (
          <div className="mt-3 space-y-2 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
            <p>
              Még{" "}
              <strong className="font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                {alarm.unfinishedCount}
              </strong>{" "}
              befejezetlen mai feladat vár rád, és nincs elindítva a fókusz időzítő.
            </p>
            {alarm.nextTask && (
              <p className="rounded-xl bg-[#F4F5F2] px-3.5 py-2.5 text-sm font-semibold text-[#1D2421] dark:bg-[#1A2029] dark:text-[#EDF1F5]">
                Következő: {alarm.nextTask.title}
              </p>
            )}
          </div>
        )}

        <div className="mt-6 flex flex-col gap-2.5">
          {isDueTask ? (
            <>
              <button
                type="button"
                onClick={() => onCompleteDueTask(alarm.task.id)}
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-5 py-3 text-base font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
              >
                <CheckCircle2 className="h-5 w-5 shrink-0" />
                <span className="whitespace-nowrap">Kész, kipipálom ✅</span>
              </button>

              <button
                type="button"
                onClick={() => onSnoozeDueTask(alarm.task.id)}
                className="flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-amber-500 px-5 py-3 text-base font-bold text-[#1D2421] transition-all hover:brightness-105 active:scale-[0.98]"
              >
                <Clock className="h-5 w-5 shrink-0" />
                <span className="whitespace-nowrap">Halasztás 10 perccel ⏰</span>
              </button>

              <button
                type="button"
                onClick={() => onStartFocus(alarm.task)}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-black/10 bg-[#F4F5F2] px-4 py-2.5 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/10"
              >
                <Play className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                <span className="whitespace-nowrap">Indítás Fókusz módban</span>
              </button>

              <button
                type="button"
                onClick={() => onMuteDueTaskForTwoMinutes(alarm.task.id)}
                className="flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold text-[#5A6660] transition-colors hover:bg-black/5 dark:text-[#9AA6B5] dark:hover:bg-white/5"
              >
                <VolumeX className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Csak némítás (2 perc múlva újra szól)</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={onAcknowledgeNudge}
                className="flex min-h-[56px] w-full items-center justify-center gap-2 rounded-2xl bg-red-600 px-5 py-3 text-base font-extrabold text-white shadow-lg transition-all hover:bg-red-700 active:scale-[0.98]"
              >
                <span className="whitespace-nowrap">Kattints a folytatáshoz!</span>
              </button>

              {alarm.nextTask && (
                <button
                  type="button"
                  onClick={() => onStartFocus(alarm.nextTask!)}
                  className="flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-5 py-3 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                >
                  <Play className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">Indítom most a Fókusz módot</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
