import {
  Archive,
  ArrowRightCircle,
  CheckCircle2,
  MoonStar,
  Sparkles,
  X,
} from "lucide-react";
import type { CompletionLogEntry, DailyProgress } from "../types";
import { CategoryTag } from "../utils/categories";

interface DailyWrapUpModalProps {
  open: boolean;
  todayKey: string;
  progress: DailyProgress;
  todayCompletions: CompletionLogEntry[];
  unfinishedTodayCount: number;
  dayClosedForToday: boolean;
  onClose: () => void;
  onCloseDayAndRollover: () => void;
  onOpenArchive?: () => void;
}

function getEveningSummaryCopy(
  completedItemsCount: number,
  progressCount: number,
  dailyGoal: number,
  focusMinutes: number,
): { title: string; body: string } {
  const totalWins = Math.max(completedItemsCount, progressCount);

  if (totalWins === 0) {
    return {
      title: "Nyugodt lezárás, nulla bűntudat",
      body: "Ma talán pihenésre, feltöltődésre vagy csendesebb tempóra volt szükséged – és ez teljesen rendben van. A holnapi nap egy tiszta, friss lap.",
    };
  }

  if (totalWins === 1) {
    return {
      title: "Már az az 1 apró lépés is győzelem!",
      body: "Az ADHD-s agy számára az elindulás a legnehezebb rész, és te ma megtetted azt az egy lépést. Légy büszke magadra érte!",
    };
  }

  if (progressCount >= dailyGoal) {
    return {
      title: "Fantasztikus napot zársz ma!",
      body: `Teljesítetted a mai célodat (${totalWins} eredmény${
        focusMinutes > 0 ? `, ${focusMinutes} perc mély fókusszal` : ""
      }). Most már jó szívvel engedd el a teendőket és pihenj!`,
    };
  }

  return {
    title: `${totalWins} kipipált lépéssel vagy előrébb!`,
    body: `Minden apró haladás számít${
      focusMinutes > 0 ? `, ráadásul ${focusMinutes} percet fókuszáltál is` : ""
    }. Amit ma nem sikerült befejezni, azt nyugodt szívvel áttesszük holnapra.`,
  };
}

function formatTimeHu(timestamp: number): string {
  return new Intl.DateTimeFormat("hu-HU", {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(timestamp));
}

export function DailyWrapUpModal({
  open,
  progress,
  todayCompletions,
  unfinishedTodayCount,
  dayClosedForToday,
  onClose,
  onCloseDayAndRollover,
  onOpenArchive,
}: DailyWrapUpModalProps) {
  if (!open) return null;

  const progressRatio = Math.min(
    1,
    progress.dailyGoal > 0 ? progress.completedCount / progress.dailyGoal : 0,
  );
  const progressPercent = Math.round(progressRatio * 100);
  const summary = getEveningSummaryCopy(
    todayCompletions.length,
    progress.completedCount,
    progress.dailyGoal,
    progress.focusMinutes,
  );

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="daily-wrapup-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-8 shadow-2xl sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <MoonStar className="h-5 w-5 text-[#2D7A5E] dark:text-[#7FD4B0]" />
            <h2
              id="daily-wrapup-title"
              className="font-display text-lg font-extrabold text-[#1D2421] sm:text-xl dark:text-[#EDF1F5]"
            >
              Napi összegzés / Esti lezárás
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Bezárás"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 dark:text-[#9AA6B5] dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Visual Progress Bar */}
        <div className="rounded-2xl bg-[#F4F5F2] p-4 dark:bg-[#11151B]">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
              Mai előrehaladás
            </span>
            <span className="font-mono-tabular text-sm font-bold text-[#2D7A5E] dark:text-[#7FD4B0]">
              {progress.completedCount} / {progress.dailyGoal} lépés ({progressPercent}%)
            </span>
          </div>

          <div
            className="mt-2.5 h-3.5 w-full overflow-hidden rounded-full bg-black/8 dark:bg-white/10"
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

          {progress.focusMinutes > 0 && (
            <p className="mt-2 text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
              Összes fókuszidő ma:{" "}
              <strong className="font-mono-tabular text-[#1D2421] dark:text-[#EDF1F5]">
                {progress.focusMinutes} perc
              </strong>
            </p>
          )}
        </div>

        {/* Positive Guilt-Free Summary Message */}
        <div className="mt-4 rounded-2xl border border-[#2D7A5E]/20 bg-[#2D7A5E]/8 p-4 dark:border-[#7FD4B0]/25 dark:bg-[#7FD4B0]/10">
          <div className="flex items-start gap-3">
            <Sparkles className="mt-0.5 h-5 w-5 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
            <div>
              <h3 className="font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                {summary.title}
              </h3>
              <p className="mt-1 text-sm leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]">
                {summary.body}
              </p>
            </div>
          </div>
        </div>

        {/* Completed Items Today List */}
        <div className="mt-5">
          <div className="mb-2.5 flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
              Ma teljesített feladatok és lépések ({todayCompletions.length})
            </h3>
            {onOpenArchive && (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenArchive();
                }}
                className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold text-[#2D7A5E] transition-colors hover:bg-[#2D7A5E]/10 dark:text-[#7FD4B0] dark:hover:bg-[#7FD4B0]/10"
              >
                <Archive className="h-3.5 w-3.5 shrink-0" />
                <span className="whitespace-nowrap">Korábbi sikerek / Napló</span>
              </button>
            )}
          </div>

          {todayCompletions.length === 0 ? (
            <p className="rounded-2xl border border-dashed border-black/12 bg-[#F4F5F2]/60 px-4 py-5 text-center text-sm text-[#5A6660] dark:border-white/12 dark:bg-[#11151B]/60 dark:text-[#9AA6B5]">
              Még nincs ma kipipált lépésed – ha csak egyetlen 2 perces dolgot kipipálsz, az is azonnal ide kerül.
            </p>
          ) : (
            <ul className="max-h-56 divide-y divide-black/6 overflow-y-auto rounded-2xl border border-black/8 bg-[#F4F5F2]/50 px-3.5 dark:divide-white/6 dark:border-white/8 dark:bg-[#11151B]/50">
              {todayCompletions.map((entry) => (
                <li key={entry.id} className="flex items-start gap-2.5 py-2.5">
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-[#1D2421] dark:text-[#EDF1F5]">
                      {entry.title}
                    </p>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                      <span className="font-mono-tabular">
                        {formatTimeHu(entry.completedAt)}
                      </span>
                      {entry.parentTaskTitle && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span className="truncate">{entry.parentTaskTitle}</span>
                        </>
                      )}
                      {entry.minutes && (
                        <>
                          <span aria-hidden="true">·</span>
                          <span>{entry.minutes} perc fókusz</span>
                        </>
                      )}
                      {entry.category && <CategoryTag category={entry.category} />}
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Close Day & Rollover Unfinished Tasks to Tomorrow */}
        <div className="mt-6 border-t border-black/8 pt-4 dark:border-white/8">
          {dayClosedForToday && unfinishedTodayCount === 0 ? (
            <div className="rounded-2xl bg-[#F4F5F2] px-4 py-3.5 text-center text-sm font-semibold text-[#2D7A5E] dark:bg-[#11151B] dark:text-[#7FD4B0]">
              A mai napodat lezártad, minden nyitott teendő holnapra került. Jó pihenést!
            </div>
          ) : (
            <button
              type="button"
              onClick={onCloseDayAndRollover}
              className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-5 py-3.5 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] sm:text-base dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
            >
              <ArrowRightCircle className="h-5 w-5 shrink-0" />
              <span>
                {unfinishedTodayCount > 0
                  ? `Nap lezárása és el nem készült teendők átvitele holnapra (${unfinishedTodayCount})`
                  : "Nap lezárása"}
              </span>
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
