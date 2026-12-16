import { useEffect, useState } from "react";
import { Play, RotateCw, Utensils, X } from "lucide-react";
import type { RescueMeal } from "../types";

interface MealSpinnerModalProps {
  open: boolean;
  meals: RescueMeal[];
  onClose: () => void;
  onStartMealFocus: (meal: RescueMeal) => void;
}

const WHEEL_COLORS = [
  "#7FD4B0",
  "#F5B983",
  "#93C5FD",
  "#C4B5FD",
  "#FDA4AF",
  "#FDE68A",
];

export function MealSpinnerModal({
  open,
  meals,
  onClose,
  onStartMealFocus,
}: MealSpinnerModalProps) {
  const [isSpinning, setIsSpinning] = useState(false);
  const [wheelRotation, setWheelRotation] = useState(0);
  const [selectedMeal, setSelectedMeal] = useState<RescueMeal | null>(null);
  const [previewName, setPreviewName] = useState<string>("");

  const runSpin = () => {
    if (meals.length === 0 || isSpinning) return;

    setIsSpinning(true);
    setSelectedMeal(null);

    const chosenIndex = Math.floor(Math.random() * meals.length);
    const chosen = meals[chosenIndex];

    const extraTurns = 1440 + Math.floor(Math.random() * 360);
    setWheelRotation((prev) => prev + extraTurns);

    let tick = 0;
    const totalTicks = 16;
    const cycleInterval = setInterval(() => {
      const idx = tick % meals.length;
      setPreviewName(meals[idx].name);
      tick++;
      if (tick >= totalTicks) {
        clearInterval(cycleInterval);
      }
    }, 95);

    setTimeout(() => {
      clearInterval(cycleInterval);
      setPreviewName(chosen.name);
      setSelectedMeal(chosen);
      setIsSpinning(false);
    }, 1650);
  };

  useEffect(() => {
    if (open) {
      setSelectedMeal(null);
      setPreviewName("");
      const timer = setTimeout(() => {
        runSpin();
      }, 120);
      return () => clearTimeout(timer);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  if (!open) return null;

  const sliceCount = Math.max(meals.length, 4);
  const sliceAngle = 360 / sliceCount;

  const gradientStops = Array.from({ length: sliceCount }, (_, i) => {
    const start = i * sliceAngle;
    const end = (i + 1) * sliceAngle;
    const color = WHEEL_COLORS[i % WHEEL_COLORS.length];
    return `${color} ${start}deg ${end}deg`;
  }).join(", ");

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="meal-spinner-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-md rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-safe shadow-2xl sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden dark:bg-white/15" />

        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Utensils className="h-5 w-5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
            <h2
              id="meal-spinner-title"
              className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]"
            >
              Vészhelyzeti ételpörgettyű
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

        <div className="my-6 flex flex-col items-center">
          <div className="relative flex h-40 w-40 items-center justify-center">
            <div
              aria-hidden="true"
              className="absolute -top-2.5 z-10 h-0 w-0 border-x-[9px] border-t-[14px] border-x-transparent border-t-[#1D2421] dark:border-t-[#EDF1F5]"
            />

            <div
              className="h-36 w-36 rounded-full border-4 border-white shadow-md dark:border-[#222A35]"
              style={{
                background: `conic-gradient(${gradientStops})`,
                transform: `rotate(${wheelRotation}deg)`,
                transition: "transform 1650ms cubic-bezier(0.16, 1, 0.3, 1)",
              }}
            />

            <div className="absolute flex h-12 w-12 items-center justify-center rounded-full border border-black/10 bg-[#FFFFFF] shadow-sm dark:border-white/15 dark:bg-[#1A2029]">
              <Utensils
                className={`h-5 w-5 text-[#2D7A5E] dark:text-[#7FD4B0] ${
                  isSpinning ? "animate-spin" : ""
                }`}
              />
            </div>
          </div>

          <div className="mt-6 w-full rounded-2xl bg-[#F4F5F2] px-4 py-4 text-center dark:bg-[#11151B]">
            <p className="text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
              {isSpinning ? "Sorsolás folyamatban..." : "A választott mentőételed:"}
            </p>
            <p className="mt-1.5 font-display text-xl font-bold text-[#1D2421] dark:text-[#EDF1F5]">
              {previewName || "Készül a választás..."}
            </p>
            {!isSpinning && selectedMeal?.prepMinutes && (
              <p className="font-mono-tabular mt-1 text-sm font-medium text-[#2D7A5E] dark:text-[#7FD4B0]">
                Elkészítés: ~{selectedMeal.prepMinutes} perc
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col gap-2.5">
          <button
            type="button"
            disabled={isSpinning || !selectedMeal}
            onClick={() => {
              if (selectedMeal) {
                onStartMealFocus(selectedMeal);
              }
            }}
            className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-5 py-3.5 text-base font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
          >
            <Play className="h-5 w-5 shrink-0" />
            <span className="whitespace-nowrap">
              Indítás Csak EGY dolog módban
            </span>
          </button>

          {meals.length > 1 && (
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
