import { useEffect, useRef, useState } from "react";
import {
  Camera,
  ImagePlus,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from "lucide-react";
import type { LifeCategory } from "../types";
import { CategoryTag } from "../utils/categories";
import { prepareImageForUpload } from "../utils/imageCompression";

export interface PhotoChaosBreakdownPayload {
  projectTitle: string;
  category: LifeCategory;
  encouragement: string;
  steps: Array<{ title: string; minutes: number }>;
}

interface PhotoChaosModalProps {
  open: boolean;
  onClose: () => void;
  onSaveProject: (
    payload: PhotoChaosBreakdownPayload,
    startFocusImmediately: boolean,
  ) => void;
}

export function PhotoChaosModal({
  open,
  onClose,
  onSaveProject,
}: PhotoChaosModalProps) {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("image/jpeg");
  const [note, setNote] = useState("");
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<PhotoChaosBreakdownPayload | null>(null);

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const requestIdRef = useRef(0);

  useEffect(() => {
    if (open) {
      requestIdRef.current += 1;
      setPreviewUrl(null);
      setImageBase64(null);
      setMimeType("image/jpeg");
      setNote("");
      setIsAnalyzing(false);
      setError(null);
      setResult(null);
    }
  }, [open]);

  if (!open) return null;

  const analyzeImage = async (
    base64: string,
    mime: string,
    noteText: string,
  ) => {
    const reqId = ++requestIdRef.current;
    setIsAnalyzing(true);
    setError(null);
    setResult(null);

    try {
      const response = await fetch("/api/photo-chaos-breakdown", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: mime,
          note: noteText.trim(),
        }),
      });

      const rawText = await response.text();
      let data: (Partial<PhotoChaosBreakdownPayload> & { error?: string }) | null =
        null;
      try {
        data = JSON.parse(rawText) as Partial<PhotoChaosBreakdownPayload> & {
          error?: string;
        };
      } catch {
        data = null;
      }

      if (reqId !== requestIdRef.current) return;

      if (!data) {
        throw new Error(
          "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
        );
      }

      if (
        !response.ok ||
        !data.projectTitle ||
        !data.category ||
        !Array.isArray(data.steps) ||
        data.steps.length === 0
      ) {
        throw new Error(
          data.error ??
            "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
        );
      }

      setResult({
        projectTitle: data.projectTitle,
        category: data.category,
        encouragement:
          data.encouragement ??
          "Elég csak az első apró lépéssel elindulni – itt van egy tiszta terv!",
        steps: data.steps,
      });
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setError(
        err instanceof Error && err.message
          ? err.message
          : "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
      );
    } finally {
      if (reqId === requestIdRef.current) {
        setIsAnalyzing(false);
      }
    }
  };

  const handleFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError(null);
    setIsAnalyzing(true);
    try {
      const prepared = await prepareImageForUpload(file);
      setPreviewUrl(prepared.previewUrl);
      setImageBase64(prepared.base64);
      setMimeType(prepared.mimeType);
      await analyzeImage(prepared.base64, prepared.mimeType, note);
    } catch (err) {
      setIsAnalyzing(false);
      setError(
        err instanceof Error
          ? err.message
          : "Nem sikerült betölteni a kiválasztott képet.",
      );
    }
  };

  const handleResetPhoto = () => {
    if (isAnalyzing) return;
    requestIdRef.current += 1;
    setPreviewUrl(null);
    setImageBase64(null);
    setResult(null);
    setError(null);
  };

  const handleClose = () => {
    if (isAnalyzing) return;
    requestIdRef.current += 1;
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/60 backdrop-blur-sm sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="photo-chaos-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <div className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-safe shadow-2xl transition-transform sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]">
        <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/15 sm:hidden dark:bg-white/15" />

        <div className="flex items-start justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-[#2D7A5E]/15 text-[#2D7A5E] dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0]">
              <Camera className="h-5 w-5" />
            </div>
            <div>
              <h2
                id="photo-chaos-title"
                className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]"
              >
                Fotós Káosz-bontó
              </h2>
              <p className="text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                Fotózd le a rendetlenséget, papírkupacot vagy félbehagyott dolgot – az AI 4–6 apró vizuális lépést ad.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleClose}
            disabled={isAnalyzing}
            aria-label="Bezárás"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] disabled:opacity-40 dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Hidden file inputs for Camera and Gallery */}
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/*"
          capture="environment"
          onChange={(e) => void handleFileSelected(e)}
          className="hidden"
        />
        <input
          ref={galleryInputRef}
          type="file"
          accept="image/*"
          onChange={(e) => void handleFileSelected(e)}
          className="hidden"
        />

        <div className="mt-4 space-y-4">
          {/* Optional user hint */}
          <div>
            <label
              htmlFor="photo-chaos-note"
              className="mb-1.5 block text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]"
            >
              Opcionális szempont (ha valamire külön fókuszáljunk):
            </label>
            <input
              id="photo-chaos-note"
              type="text"
              maxLength={200}
              disabled={isAnalyzing}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Pl. Csak az íróasztal tetejével kezdjük, vagy csak a számlákra nézz!"
              className="min-h-[44px] w-full rounded-xl border border-black/10 bg-[#F4F5F2] px-3.5 text-sm text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none disabled:opacity-60 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
            />
          </div>

          {/* Step 1: Upload / Camera Picker */}
          {!previewUrl && (
            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => cameraInputRef.current?.click()}
                className="flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-[#2D7A5E]/35 bg-[#2D7A5E]/8 px-4 py-4 text-center transition-all hover:bg-[#2D7A5E]/12 active:scale-[0.98] dark:border-[#7FD4B0]/35 dark:bg-[#7FD4B0]/10 dark:hover:bg-[#7FD4B0]/15"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#2D7A5E] text-white dark:bg-[#7FD4B0] dark:text-[#0E1C17]">
                  <Camera className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    Fotó készítése kamerával
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                    Telefonon azonnal nyitja a kamerát
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={isAnalyzing}
                onClick={() => galleryInputRef.current?.click()}
                className="flex min-h-[112px] flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-black/15 bg-[#F4F5F2] px-4 py-4 text-center transition-all hover:bg-black/5 active:scale-[0.98] dark:border-white/15 dark:bg-[#11151B] dark:hover:bg-white/5"
              >
                <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#F5B983]/25 text-[#7A3B17] dark:bg-[#F5B983]/20 dark:text-[#F5B983]">
                  <ImagePlus className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    Kép választása galériából
                  </p>
                  <p className="mt-0.5 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                    Meglévő fotó feltöltése
                  </p>
                </div>
              </button>
            </div>
          )}

          {/* Photo Preview + Loading / Error */}
          {previewUrl && (
            <div className="overflow-hidden rounded-2xl border border-black/10 bg-[#F4F5F2] dark:border-white/10 dark:bg-[#11151B]">
              <div className="relative flex max-h-56 items-center justify-center bg-black/5 dark:bg-black/30">
                <img
                  src={previewUrl}
                  alt="Elemzésre feltöltött kép"
                  className="max-h-56 w-full object-contain"
                />
                {!isAnalyzing && (
                  <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                    {imageBase64 && (
                      <button
                        type="button"
                        onClick={() =>
                          void analyzeImage(imageBase64, mimeType, note)
                        }
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-black/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/85"
                      >
                        <RefreshCw className="h-3.5 w-3.5" />
                        <span>Újraelemzés</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleResetPhoto}
                      className="inline-flex min-h-[36px] items-center gap-1 rounded-xl bg-black/70 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/85"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      <span>Másik fotó</span>
                    </button>
                  </div>
                )}
              </div>

              {isAnalyzing && (
                <div
                  role="status"
                  aria-live="polite"
                  className="flex items-center gap-3 px-4 py-3.5 text-sm font-semibold text-[#2D7A5E] dark:text-[#7FD4B0]"
                >
                  <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
                  <span>
                    Az AI megnézi a képen látható tárgyakat és apró, 2–3 perces lépésekre bontja...
                  </span>
                </div>
              )}
            </div>
          )}

          {error && (
            <p
              role="alert"
              className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
            >
              {error}
            </p>
          )}

          {/* Step 2: Generated Visual Concrete Steps */}
          {result && !isAnalyzing && (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-[#2D7A5E]/20 bg-[#2D7A5E]/8 p-4 dark:border-[#7FD4B0]/25 dark:bg-[#7FD4B0]/10">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    {result.projectTitle}
                  </h3>
                  <CategoryTag category={result.category} />
                </div>
                <p className="mt-1.5 flex items-start gap-2 text-xs leading-relaxed text-[#5A6660] sm:text-sm dark:text-[#9AA6B5]">
                  <Sparkles className="mt-0.5 h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                  <span>{result.encouragement}</span>
                </p>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold tracking-wide text-[#5A6660] uppercase dark:text-[#9AA6B5]">
                  Kép alapú apró lépések ({result.steps.length} db)
                </p>
                <ol className="divide-y divide-black/6 rounded-2xl border border-black/8 bg-[#F4F5F2] px-3.5 dark:divide-white/6 dark:border-white/8 dark:bg-[#11151B]">
                  {result.steps.map((step, index) => (
                    <li
                      key={`${index}-${step.title}`}
                      className="flex items-start justify-between gap-3 py-3"
                    >
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <span className="font-mono-tabular mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg bg-[#2D7A5E]/15 text-xs font-bold text-[#2D7A5E] dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0]">
                          {index + 1}
                        </span>
                        <span className="text-sm font-medium leading-snug text-[#1D2421] dark:text-[#EDF1F5]">
                          {step.title}
                        </span>
                      </div>
                      <span className="font-mono-tabular shrink-0 rounded-lg bg-black/5 px-2 py-0.5 text-xs font-semibold text-[#5A6660] dark:bg-white/10 dark:text-[#9AA6B5]">
                        ~{step.minutes} p
                      </span>
                    </li>
                  ))}
                </ol>
              </div>

              <div className="flex flex-col gap-2.5 pt-1 sm:flex-row">
                <button
                  type="button"
                  onClick={() => onSaveProject(result, true)}
                  className="flex min-h-[54px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-5 py-3 text-sm font-bold text-white shadow-md shadow-[#2D7A5E]/15 transition-all hover:brightness-105 active:scale-[0.98] sm:text-base dark:bg-[#7FD4B0] dark:text-[#0E1C17] dark:shadow-none"
                >
                  <Play className="h-5 w-5 shrink-0" />
                  <span className="whitespace-nowrap">
                    Indítás a Csak EGY dolog módban
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => onSaveProject(result, false)}
                  className="flex min-h-[50px] items-center justify-center gap-2 rounded-2xl border border-black/10 bg-transparent px-4 py-3 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] dark:border-white/15 dark:text-[#EDF1F5] dark:hover:bg-white/5"
                >
                  <Plus className="h-4 w-4 shrink-0" />
                  <span className="whitespace-nowrap">Mentés a listámba</span>
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
