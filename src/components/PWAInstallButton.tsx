import { useState } from "react";
import { Download, Share, Smartphone, WifiOff, X } from "lucide-react";
import { usePWAInstall } from "../hooks/usePWAInstall";
import { useOnlineStatus } from "../hooks/useOnlineStatus";

export function PWAInstallButton() {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showIOSGuide, setShowIOSGuide] = useState(false);

  if (isInstalled) {
    return null;
  }

  if (isInstallable) {
    return (
      <button
        type="button"
        onClick={() => void install()}
        aria-label="Alkalmazás telepítése"
        title="Alkalmazás telepítése"
        className="flex min-h-[44px] items-center gap-1.5 rounded-xl bg-[#2D7A5E] px-3 py-2 text-xs font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] whitespace-nowrap shrink-0 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
      >
        <Download className="h-4 w-4 shrink-0" />
        <span className="hidden sm:inline">Telepítés</span>
      </button>
    );
  }

  if (isIOS) {
    return (
      <>
        <button
          type="button"
          onClick={() => setShowIOSGuide(true)}
          aria-label="Telepítés iPhone-ra vagy iPadre"
          title="Telepítés kezdőképernyőre"
          className="flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#2D7A5E]/30 bg-[#2D7A5E]/10 px-3 py-2 text-xs font-bold text-[#2D7A5E] transition-colors hover:bg-[#2D7A5E]/15 whitespace-nowrap shrink-0 dark:border-[#7FD4B0]/30 dark:bg-[#7FD4B0]/12 dark:text-[#7FD4B0]"
        >
          <Smartphone className="h-4 w-4 shrink-0" />
          <span className="hidden sm:inline">Telepítés</span>
        </button>

        {showIOSGuide && (
          <div
            className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="ios-install-title"
            onClick={(e) => {
              if (e.target === e.currentTarget) setShowIOSGuide(false);
            }}
          >
            <div className="w-full max-w-sm rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-safe shadow-2xl sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-2.5">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#2D7A5E]/15 text-[#2D7A5E] dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0]">
                    <Smartphone className="h-5 w-5" />
                  </div>
                  <h2
                    id="ios-install-title"
                    className="font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]"
                  >
                    Telepítés iPhone-ra / iPadre
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setShowIOSGuide(false)}
                  aria-label="Bezárás"
                  className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] hover:bg-black/5 dark:text-[#9AA6B5] dark:hover:bg-white/5"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              <ol className="mt-4 space-y-2.5 text-sm leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]">
                <li className="flex items-start gap-2">
                  <span className="font-mono-tabular font-bold text-[#2D7A5E] dark:text-[#7FD4B0]">
                    1.
                  </span>
                  <span>
                    Koppints a Safari{" "}
                    <strong className="inline-flex items-center gap-1 text-[#1D2421] dark:text-[#EDF1F5]">
                      <Share className="inline h-3.5 w-3.5" /> Megosztás
                    </strong>{" "}
                    gombjára.
                  </span>
                </li>
                <li className="flex items-start gap-2">
                  <span className="font-mono-tabular font-bold text-[#2D7A5E] dark:text-[#7FD4B0]">
                    2.
                  </span>
                  <span>
                    Görgess le, és válaszd a{" "}
                    <strong className="text-[#1D2421] dark:text-[#EDF1F5]">
                      Főképernyőhöz adás
                    </strong>{" "}
                    opciót.
                  </span>
                </li>
              </ol>

              <button
                type="button"
                onClick={() => setShowIOSGuide(false)}
                className="mt-5 flex min-h-[44px] w-full items-center justify-center rounded-xl bg-[#2D7A5E] px-4 py-2 text-sm font-bold text-white transition-all hover:brightness-105 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
              >
                Értem
              </button>
            </div>
          </div>
        )}
      </>
    );
  }

  return null;
}

export function OfflineIndicator() {
  const isOnline = useOnlineStatus();

  if (isOnline) {
    return null;
  }

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed bottom-20 left-4 z-40 flex items-center gap-2 rounded-xl border border-[#C86D3B]/30 bg-[#FFFFFF]/95 px-3.5 py-2 text-xs font-semibold text-[#1D2421] shadow-lg backdrop-blur-sm lg:bottom-8 lg:left-8 dark:border-[#F5B983]/30 dark:bg-[#1A2029]/95 dark:text-[#EDF1F5]"
    >
      <WifiOff className="h-4 w-4 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
      <span>Offline mód – mentett adatokkal működik</span>
    </div>
  );
}
