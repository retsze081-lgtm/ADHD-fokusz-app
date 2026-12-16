import {
  BarChart3,
  CalendarClock,
  Camera,
  HelpCircle,
  Lightbulb,
  Play,
  UtensilsCrossed,
  X,
} from "lucide-react";

interface HelpGuideModalProps {
  open: boolean;
  onClose: () => void;
}

const GUIDE_ITEMS = [
  {
    icon: Play,
    title: "1. Mai nézet & Csak EGY dolog mód",
    description:
      "Itt csak az aznapi teendőid látszanak. Ha nem tudod, mivel kezdj, a Sorsolj egyet! választ helyetted, a Csak EGY dolog mód pedig elrejt minden mást, hogy nyugodtan haladj egyetlen apró lépéssel.",
  },
  {
    icon: Camera,
    title: "2. Darabolás & Fotós Káosz-bontó",
    description:
      "A túl nagy feladatokat a Darabolás gomb 2–3 perces mikro-lépésekre bontja. Ha rendetlenség vagy kupac van előtted, fotózd le a Fotós segítővel, és végigvezetünk rajta.",
  },
  {
    icon: Lightbulb,
    title: "3. Agyleeresztő (akár diktálva is)",
    description:
      "Ha sok minden kavarog a fejedben, írd be vagy mondd fel egyben. Az AI külön feladatokra szedi, beállítja a dátumokat, a megemlített élelmiszereket pedig rögtön a Bevásárlólistára teszi.",
  },
  {
    icon: CalendarClock,
    title: "4. Ütemezett feladatok & Ötletek",
    description:
      "A későbbre tett vagy ismétlődő teendők az Ütemezett fülön várakoznak a napjukig. A még nem aktuális gondolatok az Ötletek fülön pihennek, hogy ne terheljék a mai napodat.",
  },
  {
    icon: UtensilsCrossed,
    title: "5. Étkezés & Bolt · Haladás · Beállítások",
    description:
      "Az Étkezés & Bolt fülön 1 gombos mentőétel-pörgettyűt, hűtőfotós gyors receptet és bevásárlólistát találsz. A Haladás fülön van az esti lezárás és a napló, a fogaskerékben pedig a riasztó és a mentés.",
  },
] as const;

export function HelpGuideModal({ open, onClose }: HelpGuideModalProps) {
  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="help-guide-title"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-6 pb-8 shadow-2xl sm:rounded-3xl sm:p-7 dark:border-white/10 dark:bg-[#1A2029]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden dark:bg-white/15" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2D7A5E]/12 text-[#2D7A5E] dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0]">
              <HelpCircle className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="help-guide-title"
                className="font-display text-lg font-extrabold text-[#1D2421] sm:text-xl dark:text-[#EDF1F5]"
              >
                1 perces gyorsútmutató
              </h2>
              <p className="text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                Melyik rész mire való a CsakEgy-ben?
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Bezárás"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/10 dark:hover:text-[#EDF1F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <ol className="mt-5 divide-y divide-black/6 dark:divide-white/6">
          {GUIDE_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <li key={item.title} className="flex items-start gap-3.5 py-4 first:pt-1 last:pb-1">
                <div className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#F4F5F2] text-[#2D7A5E] dark:bg-[#11151B] dark:text-[#7FD4B0]">
                  <Icon className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <h3 className="font-display text-sm font-bold text-[#1D2421] sm:text-base dark:text-[#EDF1F5]">
                    {item.title}
                  </h3>
                  <p className="mt-1 text-sm leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]">
                    {item.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ol>

        <div className="mt-6 flex items-center justify-between gap-3 border-t border-black/8 pt-4 dark:border-white/8">
          <span className="inline-flex items-center gap-1.5 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
            <BarChart3 className="h-3.5 w-3.5 shrink-0" />
            <span>Bármikor megnyitható a ? gombbal</span>
          </span>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] rounded-xl bg-[#2D7A5E] px-5 py-2.5 text-sm font-bold text-white whitespace-nowrap transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
          >
            Értem, kezdhetjük!
          </button>
        </div>
      </div>
    </div>
  );
}
