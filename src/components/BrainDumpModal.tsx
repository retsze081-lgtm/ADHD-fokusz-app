import { useCallback, useEffect, useRef, useState } from "react";
import { Lightbulb, Loader2, Mic, Plus, Sparkles, Square, X } from "lucide-react";

interface ScreenWakeLock {
  release: () => Promise<void>;
  addEventListener?: (type: string, listener: () => void) => void;
}

interface BrainDumpModalProps {
  open: boolean;
  onClose: () => void;
  onSaveIdea: (text: string) => Promise<void>;
  onSaveAsTask: (text: string) => Promise<void>;
}

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}

interface SpeechRecognitionResultLike {
  isFinal: boolean;
  length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}

interface SpeechRecognitionEventLike extends Event {
  resultIndex: number;
  results: {
    length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}

interface SpeechRecognitionErrorEventLike extends Event {
  error: string;
}

interface SpeechRecognitionLike extends EventTarget {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

function getSpeechRecognitionCtor(): SpeechRecognitionConstructor | null {
  if (typeof window === "undefined") return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function BrainDumpModal({
  open,
  onClose,
  onSaveIdea,
  onSaveAsTask,
}: BrainDumpModalProps) {
  const [text, setText] = useState("");
  const [isListening, setIsListening] = useState(false);
  const [interimText, setInterimText] = useState("");
  const [speechError, setSpeechError] = useState<string | null>(null);
  const [submittingAction, setSubmittingAction] = useState<"idea" | "task" | null>(
    null,
  );
  const [parseError, setParseError] = useState<string | null>(null);
  const [isScreenWakeLocked, setIsScreenWakeLocked] = useState(false);

  const inputRef = useRef<HTMLTextAreaElement | null>(null);
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const baseTextRef = useRef<string>("");
  const wakeLockSentinelRef = useRef<ScreenWakeLock | null>(null);

  const releaseRecordingWakeLock = useCallback(() => {
    const sentinel = wakeLockSentinelRef.current;
    wakeLockSentinelRef.current = null;
    if (sentinel) {
      void sentinel.release().catch(() => {});
    }
    setIsScreenWakeLocked(false);
  }, []);

  const requestRecordingWakeLock = useCallback(async () => {
    if (
      typeof navigator === "undefined" ||
      !("wakeLock" in navigator) ||
      document.visibilityState !== "visible" ||
      wakeLockSentinelRef.current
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
      setIsScreenWakeLocked(true);
      sentinel.addEventListener?.("release", () => {
        if (wakeLockSentinelRef.current === sentinel) {
          wakeLockSentinelRef.current = null;
          setIsScreenWakeLocked(false);
        }
      });
    } catch {
      setIsScreenWakeLocked(false);
    }
  }, []);

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // Ignore if already stopped
      }
      recognitionRef.current = null;
    }
    setIsListening(false);
    setInterimText("");
  };

  useEffect(() => {
    if (open) {
      setText("");
      setInterimText("");
      setSpeechError(null);
      setParseError(null);
      setSubmittingAction(null);
      setIsListening(false);
      baseTextRef.current = "";
      const timer = setTimeout(() => {
        inputRef.current?.focus();
      }, 60);
      return () => clearTimeout(timer);
    } else {
      stopListening();
    }
  }, [open]);

  useEffect(() => {
    if (!open || !isListening) {
      releaseRecordingWakeLock();
      return;
    }

    void requestRecordingWakeLock();

    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && open && isListening) {
        void requestRecordingWakeLock();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibilityChange);
      releaseRecordingWakeLock();
    };
  }, [open, isListening, requestRecordingWakeLock, releaseRecordingWakeLock]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // Ignore
        }
        recognitionRef.current = null;
      }
      releaseRecordingWakeLock();
    };
  }, [releaseRecordingWakeLock]);

  if (!open) return null;

  const isBusy = submittingAction !== null;

  const displayValue = interimText
    ? `${text}${text && !text.endsWith(" ") ? " " : ""}${interimText}`
    : text;

  const trimmed = displayValue.trim();

  const handleToggleDictation = () => {
    if (isBusy) return;
    setSpeechError(null);

    if (isListening) {
      stopListening();
      return;
    }

    const SpeechCtor = getSpeechRecognitionCtor();
    if (!SpeechCtor) {
      setSpeechError(
        "A böngésződ nem támogatja a hangalapú diktálást. Használd a gépelést vagy Chrome / Safari böngészőt.",
      );
      return;
    }

    try {
      const recognition = new SpeechCtor();
      recognition.lang = "hu-HU";
      recognition.continuous = true;
      recognition.interimResults = true;

      baseTextRef.current = text.trim();
      let finalTranscript = "";

      recognition.onresult = (event: SpeechRecognitionEventLike) => {
        let interim = "";
        let finalizedChunk = "";

        for (let i = event.resultIndex; i < event.results.length; i++) {
          const result = event.results[i];
          const transcript = result[0]?.transcript ?? "";
          if (result.isFinal) {
            finalizedChunk += transcript;
          } else {
            interim += transcript;
          }
        }

        if (finalizedChunk) {
          finalTranscript = `${finalTranscript} ${finalizedChunk}`.trim();
          const combined = [baseTextRef.current, finalTranscript]
            .filter(Boolean)
            .join(" ");
          setText(combined);
        }

        setInterimText(interim.trim());
      };

      recognition.onerror = (event: SpeechRecognitionErrorEventLike) => {
        if (event.error === "aborted") return;
        if (event.error === "not-allowed" || event.error === "service-not-allowed") {
          setSpeechError(
            "Nincs mikrofon-engedély. Engedélyezd a mikrofont a böngészőben a diktáláshoz.",
          );
        } else if (event.error === "no-speech") {
          setSpeechError("Nem hallottam beszédet. Nyomd meg újra a mikrofont, és beszélj bátran.");
        } else if (event.error === "network") {
          setSpeechError("Hálózati hiba történt a beszédfelismerés közben.");
        } else {
          setSpeechError("Nem sikerült elindítani a beszédfelismerést.");
        }
        setIsListening(false);
        setInterimText("");
        recognitionRef.current = null;
      };

      recognition.onend = () => {
        setIsListening(false);
        setInterimText("");
        recognitionRef.current = null;
      };

      recognitionRef.current = recognition;
      recognition.start();
      setIsListening(true);
    } catch {
      setSpeechError("Nem sikerült elindítani a mikrofont.");
      setIsListening(false);
    }
  };

  const handleClose = () => {
    if (isBusy) return;
    stopListening();
    onClose();
  };

  const handleSaveIdea = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!trimmed || isBusy) return;
    stopListening();
    setParseError(null);
    setSubmittingAction("idea");
    try {
      await onSaveIdea(trimmed);
      setText("");
      onClose();
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Nem sikerült feldolgozni a gondolataidat. Próbáld meg újra.",
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  const handleSaveTask = async () => {
    if (!trimmed || isBusy) return;
    stopListening();
    setParseError(null);
    setSubmittingAction("task");
    try {
      await onSaveAsTask(trimmed);
      setText("");
      onClose();
    } catch (err) {
      setParseError(
        err instanceof Error
          ? err.message
          : "Nem sikerült feldolgozni a feladatokat. Próbáld meg újra.",
      );
    } finally {
      setSubmittingAction(null);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="brain-dump-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="w-full max-w-lg rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-safe shadow-2xl transition-transform sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden dark:bg-white/15" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#F5B983]/20 text-[#C86D3B] dark:bg-[#F5B983]/15 dark:text-[#F5B983]">
              <Lightbulb className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="brain-dump-title"
                className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]"
              >
                Agyleeresztő
              </h2>
              <p className="text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                Írj vagy diktálj akár több teendőt, dátumot vagy bevásárolnivalót egyszerre – az AI szétválogatja.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={handleClose}
            disabled={isBusy}
            aria-label="Bezárás"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] focus-visible:outline-2 focus-visible:outline-[#2D7A5E] disabled:opacity-40 dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <form onSubmit={(e) => void handleSaveIdea(e)} className="mt-4 space-y-4">
          <div className="flex items-stretch gap-2.5">
            <div className="min-w-0 flex-1">
              <label htmlFor="brain-dump-textarea" className="sr-only">
                Hirtelen gondolat vagy teendő
              </label>
              <textarea
                ref={inputRef}
                id="brain-dump-textarea"
                rows={4}
                disabled={isBusy}
                value={displayValue}
                onChange={(e) => {
                  if (isListening) {
                    stopListening();
                  }
                  setParseError(null);
                  setText(e.target.value);
                }}
                placeholder="Pl. venni kell kenyeret, felhívni anyát és holnap 15 órakor elindítani a mosást..."
                className="h-full w-full resize-none rounded-2xl border border-black/10 bg-[#F4F5F2] px-4 py-3.5 text-base text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none disabled:opacity-60 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
              />
            </div>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleToggleDictation}
              aria-pressed={isListening}
              aria-label={isListening ? "Diktálás leállítása" : "Diktálás mikrofonnal"}
              className={`flex min-w-[78px] shrink-0 flex-col items-center justify-center gap-1.5 rounded-2xl border px-3 py-3 text-xs font-bold transition-all active:scale-[0.97] disabled:opacity-40 sm:min-w-[88px] ${
                isListening
                  ? "border-[#C86D3B] bg-[#C86D3B] text-white dark:border-[#F5B983] dark:bg-[#F5B983] dark:text-[#2C180A]"
                  : "border-black/10 bg-[#F4F5F2] text-[#1D2421] hover:bg-black/5 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
              }`}
            >
              {isListening ? (
                <>
                  <Square className="h-5 w-5 fill-current" />
                  <span className="whitespace-nowrap">Leállítás</span>
                </>
              ) : (
                <>
                  <Mic className="h-6 w-6 text-[#C86D3B] dark:text-[#F5B983]" />
                  <span className="whitespace-nowrap">Diktálás</span>
                </>
              )}
            </button>
          </div>

          {isListening && (
            <p
              role="status"
              aria-live="polite"
              className="text-sm font-semibold text-[#C86D3B] dark:text-[#F5B983]"
            >
              Hallgatlak (magyar beszédfelismerés aktív) – beszélj nyugodtan...
              {isScreenWakeLocked ? " A képernyő ébren marad." : ""}
            </p>
          )}

          {isBusy && (
            <div
              role="status"
              aria-live="polite"
              className="flex items-center gap-2.5 rounded-xl bg-[#2D7A5E]/10 px-3.5 py-2.5 text-sm font-medium text-[#2D7A5E] dark:bg-[#7FD4B0]/12 dark:text-[#7FD4B0]"
            >
              <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              <span>
                AI elemzi, szétválogatja és besorolja a gondolataidat...
              </span>
            </div>
          )}

          {!isBusy && !isListening && (
            <p className="flex items-center gap-1.5 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
              <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
              <span>
                Több feladatnál külön kártyákra bontjuk, a dátumokat beállítjuk, az élelmiszereket pedig az Étkezés & Bolt listára tesszük.
              </span>
            </p>
          )}

          {speechError && (
            <p
              role="alert"
              className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
            >
              {speechError}
            </p>
          )}

          {parseError && (
            <p
              role="alert"
              className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
            >
              {parseError}
            </p>
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row">
            <button
              type="button"
              disabled={!trimmed || isBusy}
              onClick={() => void handleSaveTask()}
              className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-5 py-3 text-base font-semibold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
            >
              {submittingAction === "task" ? (
                <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
              ) : (
                <Plus className="h-5 w-5 shrink-0" />
              )}
              <span className="whitespace-nowrap">
                {submittingAction === "task"
                  ? "Feldolgozás..."
                  : "Mentés feladatként"}
              </span>
            </button>
            <button
              type="submit"
              disabled={!trimmed || isBusy}
              className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-black/10 bg-transparent px-4 py-3 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 dark:border-white/15 dark:text-[#EDF1F5] dark:hover:bg-white/5"
            >
              {submittingAction === "idea" ? (
                <Loader2 className="h-4 w-4 shrink-0 animate-spin" />
              ) : (
                <Lightbulb className="h-4 w-4 shrink-0" />
              )}
              <span className="whitespace-nowrap">
                {submittingAction === "idea"
                  ? "Feldolgozás..."
                  : "Későbbi ötletek közé"}
              </span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
