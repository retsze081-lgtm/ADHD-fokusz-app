import { useEffect, useState } from "react";
import { Dices, Play, RotateCw, X } from "lucide-react";
import type { TaskItem } from "../types";

interface DecisionSpinnerModalProps {
  open: boolean;
  tasks: TaskItem[];
  onClose: () => void;
  onStartFocus: (task: TaskItem) => void;
}

const WHEEL_COLORS = [
  "#7FD4B0",
  "#F5B983",
  "#93C5FD",
  "#C4B5FD",
  "#FDA4AF",
  "#FDE68A",
];

export function DecisionSpinnerModal({
  open,
  tasks,
  onClose,
  onStartFocus,
}: DecisionSpinnerModalProps) {
  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [selectedTask, setSelectedTask] = useState<TaskItem | null>(null);
  const [previewTitle, setPreviewTitle] = useState<string>("");

  const activeTasks = tasks.filter((t) => !t.done);

  const runSpin = () => {
    if (activeTasks.length === 0 || isSpinning) return;

    setIsSpinning(true);
    setSelectedTask(null);

    const chosenIndex = Math.floor(Math.random() * activeTasks.length);
    const chosen = activeTasks[chosenIndex];

    // Rotate wheel 4 full turns + random offset for smooth deceleration
    const extraTurns = 1440 + Math.floor(Math.random() * 360);
    setWheelRotation((prev) => prev + extraTurns);

    let tick = 0;
    const totalTicks = 16;
    const cycleInterval = setInterval(() => {
      const idx = tick % activeTasks.length;
      setPreviewTitle(activeTasks[idx].title);
      tick++;
      if (tick >= totalTicks) {
        clearInterval(cycleInterval);
      }
    }, 95);

    setTimeout(() => {
      clearInterval(cycleInterval);
      setPreviewTitle(chosen.title);
      setSelectedTask(chosen);
      setIsSpinning(false);
    }, 1650);
  };

  useEffect(() => {
    if (open) {
      setSelectedTask(null);
      setPreviewTitle("");
      const timer = setTimeout(() => {
        runSpin();
      }, 120);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const sliceCount = Math.max(activeTasks.length, 4);
  const sliceAngle = 360 / sliceCount;

  const gradientStops = Array.from({ length: sliceCount }, (_, i) => {
    const start = i * sliceAngle;
    const end = (i + 1) * sliceAngle;
    const color = WHEEL_COLORS[i % WHEEL_COLORS.length];
    return `${color} ${start}deg ${end}deg`;
  }).join(", ");

  const nextMicroStep = selectedTask?.steps.find((s) => !s.done);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="spinner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-safe shadow-2xl sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden dark:bg-white/15" />

        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <Dices className="h-5 w-5 text-[#C86D3B] dark:text-[#F5B983]" />
            <h2
              id="spinner-modal-title"
              className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]"
            >
              Döntéskönnyítő pörgettyű
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Bezárás"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Visual Spinning Wheel */}
        <div className="my-6 flex flex-col items-center">
          <div className="relative flex h-40 w-40 items-center justify-center">
            {/* Pointer */}
            <div
              aria-hidden="true"
              className="absolute -top-2.5 z-10 h-0 w-0 border-x-[9px] border-t-[14px] border-x-transparent border-t-[#1D2421] dark:border-t-[#EDF1F5]"
            />

            {/* Wheel Disc */}
            <div
              className="h-36 w-36 rounded-full border-4 border-white shadow-md dark:border-[#222A35]"
              style={{
                background: `conic-gradient(${gradientStops})`,
                transform: `rotate(${wheelRotation}deg)`,
                transition: "transform 1650ms cubic-bezier(0.16, 1, 0.3, 1)",
              }}
            />

            {/* Center Cap */}
            <div className="absolute flex h-12 w-12 items-center justify-center rounded-full border border-black/10 bg-[#FFFFFF] shadow-sm dark:border-white/15 dark:bg-[#1A2029]">
              <Dices
                className={`h-5 w-5 text-[#2D7A5E] dark:text-[#7FD4B0] ${
                  isSpinning ? "animate-spin" : ""
                }`}
              />
            </div>
          </div>

          {/* Chosen Result Box */}
          <div className="mt-6 w-full rounded-2xl bg-[#F4F5F2] px-4 py-4 text-center dark:bg-[#11151B]">
            <p className="text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
              {isSpinning ? "Sorsolás folyamatban..." : "A választott feladatod:"}
            </p>
            <p className="mt-1.5 font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
              {previewTitle || "Készül a választás..."}
            </p>
            {!isSpinning && nextMicroStep && (
              <p className="mt-1.5 text-sm text-[#2D7A5E] dark:text-[#7FD4B0]">
                Első mikro-lépés: {nextMicroStep.title} ({nextMicroStep.minutes} perc)
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={isSpinning || !selectedTask}
            onClick={() => {
              if (selectedTask) {
                onStartFocus(selectedTask);
              }
            }}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-5 py-3.5 text-base font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
          >
            <Play className="h-5 w-5 shrink-0" />
            <span className="whitespace-nowrap">Indítás Csak EGY módban</span>
          </button>

          {activeTasks.length > 1 && (
            <button
              type="button"
              disabled={isSpinning}
              onClick={runSpin}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl border border-black/10 bg-transparent px-4 py-3 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] disabled:opacity-45 dark:border-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/5"
            >
              <RotateCw className="h-4 w-4 shrink-0" />
              <span className="whitespace-nowrap">Pörgetek még egyet</span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
