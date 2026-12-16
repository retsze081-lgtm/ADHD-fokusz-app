import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  Camera,
  CheckCircle2,
  Minus,
  Pause,
  Play,
  Plus,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  UtensilsCrossed,
} from "lucide-react";
import type { FocusTarget } from "../types";
import { playSoftChime, unlockAudio } from "../utils/celebration";

interface FocusModeViewProps {
  target: FocusTarget;
  soundEnabled?: boolean;
  advancingNotice?: string | null;
  onExit: () => void;
  onComplete: (target: FocusTarget, elapsedMinutes: number) => void;
  onRunningChange?: (isRunning: boolean) => void;
}

const PRESET_MINUTES = [5, 10, 15] as const;

export function FocusModeView({
  target,
  soundEnabled = true,
  advancingNotice = null,
  onExit,
  onComplete,
  onRunningChange,
}: FocusModeViewProps) {
  const initialPreset =
    target.suggestedMinutes >= 12 ? 15 : target.suggestedMinutes >= 8 ? 10 : 5;

  const [totalDurationSec, setTotalDurationSec] = useState<number>(initialPreset * 60);
  const [secondsLeft, setSecondsLeft] = useState<number>(initialPreset * 60);
  const [isRunning, setIsRunning] = useState<boolean>(false);
  const [timerFinished, setTimerFinished] = useState<boolean>(false);

  const [isCustomMode, setIsCustomMode] = useState<boolean>(false);
  const [customMinInput, setCustomMinInput] = useState<string>(String(initialPreset));
  const [customSecInput, setCustomSecInput] = useState<string>("0");

  // Wall-clock refs so screen lock / background tabs stay 100% accurate
  const endTimestampRef = useRef<number | null>(null);
  const remainingMsRef = useRef<number>(initialPreset * 60 * 1000);
  const chimePlayedRef = useRef<boolean>(false);

  // Reset when focus target changes
  useEffect(() => {
    const initialSec = initialPreset * 60;
    setTotalDurationSec(initialSec);
    setSecondsLeft(initialSec);
    setIsRunning(false);
    setTimerFinished(false);
    setIsCustomMode(false);
    setCustomMinInput(String(initialPreset));
    setCustomSecInput("0");
    endTimestampRef.current = null;
    remainingMsRef.current = initialSec * 1000;
    chimePlayedRef.current = false;
  }, [target.taskId, target.stepId, initialPreset]);

  useEffect(() => {
    onRunningChange?.(isRunning);
    return () => {
      onRunningChange?.(false);
    };
  }, [isRunning, onRunningChange]);

  const syncWithWallClock = useCallback(() => {
    if (endTimestampRef.current === null) return;

    const now = Date.now();
    const remainingMs = Math.max(0, endTimestampRef.current - now);
    remainingMsRef.current = remainingMs;

    const nextSeconds = Math.ceil(remainingMs / 1000);
    setSecondsLeft(nextSeconds);

    if (remainingMs <= 0) {
      endTimestampRef.current = null;
      remainingMsRef.current = 0;
      setSecondsLeft(0);
      setIsRunning(false);
      setTimerFinished(true);
      if (!chimePlayedRef.current) {
        chimePlayedRef.current = true;
        if (soundEnabled) {
          playSoftChime();
        }
      }
    }
  }, [soundEnabled]);

  // Poll at 200ms while running + immediately resync on visibilitychange / focus / pageshow
  useEffect(() => {
    if (!isRunning) return;

    syncWithWallClock();
    const interval = setInterval(syncWithWallClock, 200);

    const handleResumeSync = () => {
      syncWithWallClock();
    };

    document.addEventListener("visibilitychange", handleResumeSync);
    window.addEventListener("focus", handleResumeSync);
    window.addEventListener("pageshow", handleResumeSync);

    return () => {
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleResumeSync);
      window.removeEventListener("focus", handleResumeSync);
      window.removeEventListener("pageshow", handleResumeSync);
    };
  }, [isRunning, syncWithWallClock]);

  const applyDurationSeconds = (seconds: number) => {
    const clamped = Math.max(1, Math.min(180 * 60, seconds));
    endTimestampRef.current = null;
    remainingMsRef.current = clamped * 1000;
    chimePlayedRef.current = false;
    setTotalDurationSec(clamped);
    setSecondsLeft(clamped);
    setIsRunning(false);
    setTimerFinished(false);
  };

  const handleSelectPreset = (minutes: number) => {
    setIsCustomMode(false);
    setCustomMinInput(String(minutes));
    setCustomSecInput("0");
    applyDurationSeconds(minutes * 60);
  };

  const handleOpenCustom = () => {
    setIsCustomMode(true);
    const currentMins = Math.floor(totalDurationSec / 60);
    const currentSecs = totalDurationSec % 60;
    setCustomMinInput(String(currentMins));
    setCustomSecInput(String(currentSecs));
  };

  const handleCustomInputChange = (nextMinRaw: string, nextSecRaw: string) => {
    setCustomMinInput(nextMinRaw);
    setCustomSecInput(nextSecRaw);
    const m = Math.max(0, Math.min(180, parseInt(nextMinRaw || "0", 10) || 0));
    const s = Math.max(0, Math.min(59, parseInt(nextSecRaw || "0", 10) || 0));
    const totalSec = m * 60 + s;
    if (totalSec >= 1) {
      applyDurationSeconds(totalSec);
    }
  };

  const handleApplyCustom = (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const parsedMin = Math.max(0, Math.min(180, parseInt(customMinInput || "0", 10) || 0));
    const parsedSec = Math.max(0, Math.min(59, parseInt(customSecInput || "0", 10) || 0));
    let totalSec = parsedMin * 60 + parsedSec;
    if (totalSec < 1) {
      totalSec = 60;
      setCustomMinInput("1");
      setCustomSecInput("0");
    } else {
      setCustomMinInput(String(parsedMin));
      setCustomSecInput(String(parsedSec));
    }
    applyDurationSeconds(totalSec);
  };

  const handleAdjustCustomMinutes = (delta: number) => {
    const current = parseInt(customMinInput || "0", 10) || 0;
    const next = Math.max(0, Math.min(180, current + delta));
    const secs = Math.max(0, Math.min(59, parseInt(customSecInput || "0", 10) || 0));
    const totalSec = Math.max(10, next * 60 + secs);
    const finalMin = Math.floor(totalSec / 60);
    const finalSec = totalSec % 60;
    setCustomMinInput(String(finalMin));
    setCustomSecInput(String(finalSec));
    applyDurationSeconds(totalSec);
  };

  const handleStart = () => {
    if (isRunning) return;
    unlockAudio();

    if (remainingMsRef.current <= 0 || secondsLeft <= 0) {
      remainingMsRef.current = totalDurationSec * 1000;
      setSecondsLeft(totalDurationSec);
      setTimerFinished(false);
      chimePlayedRef.current = false;
    }

    endTimestampRef.current = Date.now() + remainingMsRef.current;
    setIsRunning(true);
  };

  const handlePause = () => {
    if (!isRunning) return;
    syncWithWallClock();
    endTimestampRef.current = null;
    setIsRunning(false);
  };

  const handleReset = () => {
    endTimestampRef.current = null;
    remainingMsRef.current = totalDurationSec * 1000;
    chimePlayedRef.current = false;
    setSecondsLeft(totalDurationSec);
    setIsRunning(false);
    setTimerFinished(false);
  };

  const handleMarkDone = () => {
    unlockAudio();
    const currentRemainingSec =
      isRunning && endTimestampRef.current !== null
        ? Math.ceil(Math.max(0, endTimestampRef.current - Date.now()) / 1000)
        : secondsLeft;
    const spentSeconds = Math.max(60, totalDurationSec - currentRemainingSec);
    const spentMinutes = Math.max(1, Math.round(spentSeconds / 60));
    onComplete(target, spentMinutes);
  };

  const hours = Math.floor(secondsLeft / 3600);
  const mins = Math.floor((secondsLeft % 3600) / 60);
  const secs = secondsLeft % 60;
  const formattedTime =
    hours > 0
      ? `${hours}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`
      : `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;

  const progressRatio =
    totalDurationSec > 0 ? Math.min(1, Math.max(0, (totalDurationSec - secondsLeft) / totalDurationSec)) : 0;
  const ringRadius = 108;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const strokeDashoffset = ringCircumference * (1 - progressRatio);

  const isPresetSelected =
    !isCustomMode &&
    PRESET_MINUTES.some((m) => m * 60 === totalDurationSec);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col overflow-y-auto bg-[#F4F5F2] text-[#1D2421] dark:bg-[#11151B] dark:text-[#EDF1F5]"
      role="region"
      aria-label="Csak EGY dolog fókusz mód"
    >
      {/* Minimal Top Escape */}
      <header className="flex shrink-0 items-center justify-between px-4 py-3 sm:px-8 sm:py-5">
        <button
          type="button"
          onClick={onExit}
          className="flex min-h-[44px] items-center gap-2 rounded-2xl px-3 py-2 text-sm font-semibold text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] active:scale-[0.98] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
        >
          <ArrowLeft className="h-5 w-5 shrink-0" />
          <span className="whitespace-nowrap">Vissza a listához</span>
        </button>

        <span className="text-xs font-medium tracking-wide text-[#5A6660] dark:text-[#9AA6B5]">
          {target.kind === "meal" ? "Csak EGY mentőétel" : "Csak EGY dolog"}
        </span>
      </header>

      {/* Main Single-Task Sanctuary */}
      <main className="flex flex-1 flex-col items-center justify-center px-4 pb-8 pb-safe text-center sm:px-6">
        <div className="w-full max-w-xl">
          {target.totalSteps && target.totalSteps > 1 && target.stepNumber && (
            <div className="mb-3 flex flex-col items-center gap-2">
              <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#2D7A5E] dark:text-[#7FD4B0]">
                {target.source === "photo_chaos" && (
                  <Camera className="h-3.5 w-3.5 shrink-0" />
                )}
                {target.source === "fridge_recipe" && (
                  <UtensilsCrossed className="h-3.5 w-3.5 shrink-0" />
                )}
                <span className="font-mono-tabular">
                  {target.stepNumber} / {target.totalSteps}. lépés
                </span>
              </div>
              <div
                className="flex items-center justify-center gap-1.5"
                aria-hidden="true"
              >
                {Array.from({ length: target.totalSteps }, (_, idx) => {
                  const stepPos = idx + 1;
                  const isCurrent = stepPos === target.stepNumber;
                  const isDone = stepPos < target.stepNumber!;
                  return (
                    <span
                      key={stepPos}
                      className={`h-1.5 rounded-full transition-all ${
                        isCurrent
                          ? "w-6 bg-[#2D7A5E] dark:bg-[#7FD4B0]"
                          : isDone
                            ? "w-2 bg-[#2D7A5E]/50 dark:bg-[#7FD4B0]/50"
                            : "w-2 bg-black/15 dark:bg-white/15"
                      }`}
                    />
                  );
                })}
              </div>
            </div>
          )}

          {target.stepId && (
            <p className="mb-1.5 text-sm font-medium text-[#5A6660] dark:text-[#9AA6B5]">
              {target.taskTitle}
            </p>
          )}

          <h1
            className="mx-auto max-w-lg font-display text-2xl font-bold leading-snug text-[#1D2421] sm:text-4xl dark:text-[#EDF1F5]"
            style={{ textWrap: "balance" }}
          >
            {target.stepTitle}
          </h1>

          {/* Calm Circular Timer */}
          <div className="relative mx-auto my-6 flex h-60 w-60 items-center justify-center sm:my-8 sm:h-68 sm:w-68">
            <svg
              className="absolute inset-0 h-full w-full -rotate-90"
              viewBox="0 0 256 256"
              aria-hidden="true"
            >
              <circle
                cx="128"
                cy="128"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                className="stroke-black/8 dark:stroke-white/8"
              />
              <circle
                cx="128"
                cy="128"
                r={ringRadius}
                fill="none"
                strokeWidth="8"
                strokeLinecap="round"
                strokeDasharray={ringCircumference}
                strokeDashoffset={strokeDashoffset}
                className={`transition-[stroke-dashoffset] duration-300 ease-out ${
                  timerFinished
                    ? "stroke-[#C86D3B] dark:stroke-[#F5B983]"
                    : "stroke-[#2D7A5E] dark:stroke-[#7FD4B0]"
                }`}
              />
            </svg>

            <div className="relative flex flex-col items-center">
              <span
                className={`font-mono-tabular font-bold tracking-tight text-[#1D2421] dark:text-[#EDF1F5] ${
                  hours > 0 ? "text-4xl sm:text-5xl" : "text-5xl sm:text-6xl"
                }`}
                aria-live="polite"
              >
                {formattedTime}
              </span>
              <span className="mt-2 text-sm font-medium text-[#5A6660] dark:text-[#9AA6B5]">
                {timerFinished
                  ? "Lejárt az idő!"
                  : isRunning
                    ? "Csak ez az egy lépés számít"
                    : secondsLeft < totalDurationSec
                      ? "Szüneteltetve"
                      : "Készen állsz?"}
              </span>
            </div>
          </div>

          {/* 5 / 10 / 15 min + Egyéni selector */}
          <div className="mx-auto flex flex-col items-center gap-3">
            <div
              className="inline-flex flex-wrap items-center justify-center gap-1 rounded-2xl border border-black/8 bg-[#FFFFFF] p-1.5 dark:border-white/8 dark:bg-[#1A2029]"
              role="group"
              aria-label="Időzítő hosszának kiválasztása"
            >
              {PRESET_MINUTES.map((minutes) => {
                const active = isPresetSelected && totalDurationSec === minutes * 60;
                return (
                  <button
                    key={minutes}
                    type="button"
                    onClick={() => handleSelectPreset(minutes)}
                    className={`min-h-[44px] rounded-xl px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors sm:px-4 ${
                      active
                        ? "bg-[#2D7A5E] text-white dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                        : "text-[#5A6660] hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                    }`}
                  >
                    {minutes} perc
                  </button>
                );
              })}

              <button
                type="button"
                onClick={handleOpenCustom}
                className={`flex min-h-[44px] items-center gap-1.5 rounded-xl px-3.5 py-2 text-sm font-semibold whitespace-nowrap transition-colors sm:px-4 ${
                  isCustomMode || !isPresetSelected
                    ? "bg-[#2D7A5E] text-white dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                    : "text-[#5A6660] hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                }`}
              >
                <SlidersHorizontal className="h-4 w-4 shrink-0" />
                <span>Egyéni</span>
              </button>
            </div>

            {/* Manual Custom Time Picker */}
            {isCustomMode && (
              <form
                onSubmit={handleApplyCustom}
                className="w-full max-w-md rounded-2xl border border-black/8 bg-[#FFFFFF] p-3.5 dark:border-white/8 dark:bg-[#1A2029]"
              >
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleAdjustCustomMinutes(-1)}
                    aria-label="1 perc csökkentése"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F4F5F2] text-[#1D2421] transition-colors hover:bg-black/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                  >
                    <Minus className="h-4 w-4" />
                  </button>

                  <div className="flex items-center gap-1.5">
                    <label htmlFor="custom-minutes" className="sr-only">
                      Perc
                    </label>
                    <input
                      id="custom-minutes"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={180}
                      value={customMinInput}
                      onChange={(e) =>
                        handleCustomInputChange(e.target.value, customSecInput)
                      }
                      className="font-mono-tabular min-h-[44px] w-16 rounded-xl border border-black/10 bg-[#F4F5F2] px-2 text-center text-base font-bold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
                    />
                    <span className="text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                      p
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <label htmlFor="custom-seconds" className="sr-only">
                      Másodperc
                    </label>
                    <input
                      id="custom-seconds"
                      type="number"
                      inputMode="numeric"
                      min={0}
                      max={59}
                      value={customSecInput}
                      onChange={(e) =>
                        handleCustomInputChange(customMinInput, e.target.value)
                      }
                      className="font-mono-tabular min-h-[44px] w-16 rounded-xl border border-black/10 bg-[#F4F5F2] px-2 text-center text-base font-bold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
                    />
                    <span className="text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                      mp
                    </span>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleAdjustCustomMinutes(1)}
                    aria-label="1 perc növelése"
                    className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl bg-[#F4F5F2] text-[#1D2421] transition-colors hover:bg-black/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                  >
                    <Plus className="h-4 w-4" />
                  </button>

                  <button
                    type="submit"
                    className="min-h-[44px] rounded-xl bg-[#2D7A5E] px-4 py-2 text-sm font-semibold text-white whitespace-nowrap transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                  >
                    Beállítás
                  </button>
                </div>
              </form>
            )}
          </div>

          {/* Explicit Indítás / Szünet / Újrakezdés Controls */}
          <div className="mt-6 flex flex-col gap-3 sm:mx-auto sm:max-w-md">
            <div className="grid grid-cols-3 gap-2">
              <button
                type="button"
                disabled={isRunning}
                onClick={handleStart}
                className="flex min-h-[54px] items-center justify-center gap-1.5 rounded-2xl border border-black/10 bg-[#FFFFFF] px-2.5 py-3 text-sm font-semibold text-[#1D2421] transition-all hover:bg-black/5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/5"
              >
                <Play className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                <span className="whitespace-nowrap">Indítás</span>
              </button>

              <button
                type="button"
                disabled={!isRunning}
                onClick={handlePause}
                className="flex min-h-[54px] items-center justify-center gap-1.5 rounded-2xl border border-black/10 bg-[#FFFFFF] px-2.5 py-3 text-sm font-semibold text-[#1D2421] transition-all hover:bg-black/5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/5"
              >
                <Pause className="h-4 w-4 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                <span className="whitespace-nowrap">Szünet</span>
              </button>

              <button
                type="button"
                onClick={handleReset}
                className="flex min-h-[54px] items-center justify-center gap-1.5 rounded-2xl border border-black/10 bg-[#FFFFFF] px-2.5 py-3 text-sm font-semibold text-[#1D2421] transition-all hover:bg-black/5 active:scale-[0.98] dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/5"
              >
                <RotateCcw className="h-4 w-4 shrink-0 text-[#5A6660] dark:text-[#9AA6B5]" />
                <span className="whitespace-nowrap">Újrakezdés</span>
              </button>
            </div>

            {advancingNotice ? (
              <div
                role="status"
                aria-live="polite"
                className="flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#2D7A5E]/15 px-6 py-4 text-base font-bold text-[#2D7A5E] dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0]"
              >
                <Sparkles className="h-5 w-5 shrink-0 animate-pulse" />
                <span>{advancingNotice}</span>
              </div>
            ) : (
              <button
                type="button"
                onClick={handleMarkDone}
                className="flex min-h-[60px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#2D7A5E] px-6 py-4 text-lg font-bold text-white shadow-lg shadow-[#2D7A5E]/15 transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17] dark:shadow-none"
              >
                <CheckCircle2 className="h-6 w-6 shrink-0" />
                <span className="whitespace-nowrap">
                  {timerFinished ? "Lejárt az idő – Kész vagyok!" : "Kész vagyok!"}
                </span>
              </button>
            )}
          </div>
        </div>
      </main>
    </div>
  );
}
