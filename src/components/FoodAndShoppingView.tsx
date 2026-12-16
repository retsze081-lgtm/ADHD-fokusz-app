import { useRef, useState } from "react";
import {
  Camera,
  Check,
  Dices,
  ImagePlus,
  Loader2,
  Play,
  Plus,
  RefreshCw,
  ShoppingBasket,
  Sparkles,
  Trash2,
  UtensilsCrossed,
} from "lucide-react";
import type { RescueMeal, ShoppingItem } from "../types";
import { prepareImageForUpload } from "../utils/imageCompression";

export interface FridgeRecipePayload {
  recipeName: string;
  totalMinutes: number;
  detectedIngredients: string[];
  steps: Array<{ title: string; minutes: number }>;
}

interface FoodAndShoppingViewProps {
  rescueMeals: RescueMeal[];
  shoppingItems: ShoppingItem[];
  onOpenMealSpinner: () => void;
  onAddRescueMeal: (name: string, prepMinutes?: number) => void;
  onDeleteRescueMeal: (id: string) => void;
  onStartMealFocus: (meal: RescueMeal) => void;
  onSaveFridgeRecipe: (
    recipe: FridgeRecipePayload,
    startFocusImmediately: boolean,
  ) => void;
  onAddShoppingItem: (name: string) => void;
  onToggleShoppingItem: (id: string) => void;
  onDeleteShoppingItem: (id: string) => void;
  onClearCheckedShoppingItems: () => void;
}

export function FoodAndShoppingView({
  rescueMeals,
  shoppingItems,
  onOpenMealSpinner,
  onAddRescueMeal,
  onDeleteRescueMeal,
  onStartMealFocus,
  onSaveFridgeRecipe,
  onAddShoppingItem,
  onToggleShoppingItem,
  onDeleteShoppingItem,
  onClearCheckedShoppingItems,
}: FoodAndShoppingViewProps) {
  const [newMealName, setNewMealName] = useState("");
  const [newMealMinutes, setNewMealMinutes] = useState("3");

  const [newShoppingText, setNewShoppingText] = useState("");

  // Fridge photo recipe analyzer state
  const [fridgeNote, setFridgeNote] = useState("");
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [imageBase64, setImageBase64] = useState<string | null>(null);
  const [mimeType, setMimeType] = useState<string>("image/jpeg");
  const [isAnalyzingFridge, setIsAnalyzingFridge] = useState(false);
  const [fridgeError, setFridgeError] = useState<string | null>(null);
  const [fridgeRecipe, setFridgeRecipe] = useState<FridgeRecipePayload | null>(
    null,
  );

  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const galleryInputRef = useRef<HTMLInputElement | null>(null);
  const requestIdRef = useRef(0);

  const uncheckedItems = shoppingItems.filter((item) => !item.checked);
  const checkedItems = shoppingItems.filter((item) => item.checked);

  const handleMealSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newMealName.trim();
    if (!trimmed) return;
    const parsedMin = parseInt(newMealMinutes, 10);
    const prepMinutes =
      Number.isFinite(parsedMin) && parsedMin > 0
        ? Math.min(30, parsedMin)
        : 3;
    onAddRescueMeal(trimmed, prepMinutes);
    setNewMealName("");
    setNewMealMinutes("3");
  };

  const handleShoppingSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newShoppingText.trim();
    if (!trimmed) return;
    onAddShoppingItem(trimmed);
    setNewShoppingText("");
  };

  const analyzeFridgeImage = async (
    base64: string,
    mime: string,
    noteText: string,
  ) => {
    const reqId = ++requestIdRef.current;
    setIsAnalyzingFridge(true);
    setFridgeError(null);
    setFridgeRecipe(null);

    try {
      const response = await fetch("/api/fridge-recipe", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageBase64: base64,
          mimeType: mime,
          note: noteText.trim(),
        }),
      });

      const rawText = await response.text();
      let data: (Partial<FridgeRecipePayload> & { error?: string }) | null =
        null;
      try {
        data = JSON.parse(rawText) as Partial<FridgeRecipePayload> & {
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
        !data.recipeName ||
        !Array.isArray(data.steps) ||
        data.steps.length === 0
      ) {
        throw new Error(
          data.error ??
            "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
        );
      }

      setFridgeRecipe({
        recipeName: data.recipeName,
        totalMinutes:
          typeof data.totalMinutes === "number" ? data.totalMinutes : 8,
        detectedIngredients: Array.isArray(data.detectedIngredients)
          ? data.detectedIngredients
          : [],
        steps: data.steps,
      });
    } catch (err) {
      if (reqId !== requestIdRef.current) return;
      setFridgeError(
        err instanceof Error && err.message
          ? err.message
          : "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
      );
    } finally {
      if (reqId === requestIdRef.current) {
        setIsAnalyzingFridge(false);
      }
    }
  };

  const handleFridgeFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setFridgeError(null);
    setIsAnalyzingFridge(true);
    try {
      const prepared = await prepareImageForUpload(file);
      setPreviewUrl(prepared.previewUrl);
      setImageBase64(prepared.base64);
      setMimeType(prepared.mimeType);
      await analyzeFridgeImage(prepared.base64, prepared.mimeType, fridgeNote);
    } catch (err) {
      setIsAnalyzingFridge(false);
      setFridgeError(
        err instanceof Error
          ? err.message
          : "A kép elemzése nem sikerült, próbáld újra kisebb képpel.",
      );
    }
  };

  const handleResetFridgePhoto = () => {
    if (isAnalyzingFridge) return;
    requestIdRef.current += 1;
    setPreviewUrl(null);
    setImageBase64(null);
    setFridgeRecipe(null);
    setFridgeError(null);
  };

  return (
    <div className="space-y-7">
      <div className="flex flex-col gap-1.5">
        <h1
          className="font-display text-2xl font-extrabold tracking-tight text-[#1D2421] dark:text-[#EDF1F5]"
          style={{ textWrap: "balance" }}
        >
          Étkezés & Bolt
        </h1>
        <p className="text-sm text-[#5A6660] dark:text-[#9AA6B5]">
          Nulla-döntéses mentőételek, hűtőfotós gyors receptek és automatikus bevásárlólista.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
        {/* Left column: Emergency Meal Spinner + Fridge Photo Recipe Helper */}
        <div className="space-y-7 lg:col-span-7">
          {/* 1. "Nincs energiám főzni" Vészhelyzeti pörgettyű */}
          <section
            aria-label="Nincs energiám főzni mentőételek"
            className="rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 sm:p-6 dark:border-white/8 dark:bg-[#1A2029]"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <Dices className="h-5 w-5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                  <h2 className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    Nincs energiám főzni
                  </h2>
                </div>
                <p className="mt-1 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                  Ha lefagysz az éhségtől, pörgess ki 1 biztos mentőételt gondolkodás nélkül.
                </p>
              </div>
              <span className="font-mono-tabular shrink-0 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                {rescueMeals.length} db
              </span>
            </div>

            <button
              type="button"
              disabled={rescueMeals.length === 0}
              onClick={onOpenMealSpinner}
              className="mt-4 flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-[#F5B983] px-5 py-3.5 text-base font-extrabold text-[#2C180A] shadow-sm transition-all hover:brightness-105 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Dices className="h-5 w-5 shrink-0" />
              <span className="whitespace-nowrap">
                Mit egyek most? (Nincs energiám)
              </span>
            </button>

            <form
              onSubmit={handleMealSubmit}
              className="mt-4 flex flex-wrap items-center gap-2"
            >
              <label htmlFor="new-rescue-meal" className="sr-only">
                Új mentőétel neve
              </label>
              <input
                id="new-rescue-meal"
                type="text"
                value={newMealName}
                onChange={(e) => setNewMealName(e.target.value)}
                placeholder="+ Saját mentőétel (pl. Zsemle + májkrém)..."
                className="min-h-[44px] min-w-[200px] flex-1 rounded-xl border border-black/8 bg-[#F4F5F2] px-3.5 text-sm text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none dark:border-white/8 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
              />
              <div className="flex items-center gap-1.5">
                <label htmlFor="new-rescue-minutes" className="sr-only">
                  Elkészítési idő percben
                </label>
                <input
                  id="new-rescue-minutes"
                  type="number"
                  inputMode="numeric"
                  min={1}
                  max={30}
                  value={newMealMinutes}
                  onChange={(e) => setNewMealMinutes(e.target.value)}
                  className="font-mono-tabular min-h-[44px] w-16 rounded-xl border border-black/8 bg-[#F4F5F2] px-2 text-center text-sm font-bold text-[#1D2421] focus:border-[#2D7A5E] focus:outline-none dark:border-white/8 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-[#7FD4B0]"
                />
                <span className="text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
                  perc
                </span>
              </div>
              <button
                type="submit"
                disabled={!newMealName.trim()}
                aria-label="Mentőétel hozzáadása"
                className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-black/10 bg-[#F4F5F2] px-4 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] disabled:opacity-40 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
              >
                <Plus className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Hozzáad</span>
              </button>
            </form>

            {rescueMeals.length === 0 ? (
              <p className="mt-5 rounded-xl bg-[#F4F5F2] px-4 py-4 text-center text-sm text-[#5A6660] dark:bg-[#11151B] dark:text-[#9AA6B5]">
                Még nincs mentőétel a listában. Adj hozzá legalább egyet fent!
              </p>
            ) : (
              <ul className="mt-5 divide-y divide-black/6 border-t border-black/6 dark:divide-white/6 dark:border-white/6">
                {rescueMeals.map((meal) => (
                  <li
                    key={meal.id}
                    className="flex items-center justify-between gap-2 py-3"
                  >
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[#1D2421] sm:text-base dark:text-[#EDF1F5]">
                        {meal.name}
                      </p>
                      {meal.prepMinutes && (
                        <p className="font-mono-tabular text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                          ~{meal.prepMinutes} perc elkészítés
                        </p>
                      )}
                    </div>

                    <div className="flex shrink-0 items-center gap-1">
                      <button
                        type="button"
                        onClick={() => onStartMealFocus(meal)}
                        className="flex min-h-[44px] items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold text-[#2D7A5E] transition-colors hover:bg-[#2D7A5E]/10 dark:text-[#7FD4B0] dark:hover:bg-[#7FD4B0]/10"
                      >
                        <Play className="h-3.5 w-3.5 shrink-0" />
                        <span className="whitespace-nowrap">Fókusz</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRescueMeal(meal.id)}
                        aria-label={`${meal.name} törlése`}
                        className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-red-500/10 hover:text-red-600 dark:text-[#9AA6B5] dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* 2. "Mi van a hűtőben?" Fotós receptsegítő */}
          <section
            aria-label="Mi van a hűtőben fotós receptsegítő"
            className="rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 sm:p-6 dark:border-white/8 dark:bg-[#1A2029]"
          >
            <div className="flex items-start gap-3">
              <UtensilsCrossed className="mt-0.5 h-5 w-5 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
              <div>
                <h2 className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                  Mi van a hűtőben?
                </h2>
                <p className="mt-0.5 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
                  Fotózd le a nyitott hűtőt vagy kamrapolcot – az AI kizárólag 1 max 10 perces ételt és 3–4 apró lépést ad.
                </p>
              </div>
            </div>

            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              onChange={(e) => void handleFridgeFileSelected(e)}
              className="hidden"
            />
            <input
              ref={galleryInputRef}
              type="file"
              accept="image/*"
              onChange={(e) => void handleFridgeFileSelected(e)}
              className="hidden"
            />

            <div className="mt-4 space-y-3.5">
              <div>
                <label
                  htmlFor="fridge-note-input"
                  className="mb-1.5 block text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]"
                >
                  Opcionális kérés (pl. hideg étel, meleg vacsora, vegetáriánus):
                </label>
                <input
                  id="fridge-note-input"
                  type="text"
                  maxLength={200}
                  disabled={isAnalyzingFridge}
                  value={fridgeNote}
                  onChange={(e) => setFridgeNote(e.target.value)}
                  placeholder="Pl. Nem akarok tűzhelyet használni, csak hideg ételt..."
                  className="min-h-[44px] w-full rounded-xl border border-black/10 bg-[#F4F5F2] px-3.5 text-sm text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none disabled:opacity-60 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
                />
              </div>

              {!previewUrl && (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <button
                    type="button"
                    disabled={isAnalyzingFridge}
                    onClick={() => cameraInputRef.current?.click()}
                    className="flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-black/15 bg-[#F4F5F2]/70 px-4 py-4 text-center transition-colors hover:border-[#2D7A5E]/40 hover:bg-[#2D7A5E]/5 active:scale-[0.98] dark:border-white/15 dark:bg-[#11151B]/70 dark:hover:border-[#7FD4B0]/40 dark:hover:bg-[#7FD4B0]/5"
                  >
                    <Camera className="h-6 w-6 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                    <div>
                      <p className="text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                        Hűtő fotózása kamerával
                      </p>
                      <p className="mt-0.5 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                        Automatikus tömörítés küldés előtt
                      </p>
                    </div>
                  </button>

                  <button
                    type="button"
                    disabled={isAnalyzingFridge}
                    onClick={() => galleryInputRef.current?.click()}
                    className="flex min-h-[104px] flex-col items-center justify-center gap-2 rounded-2xl border border-dashed border-black/15 bg-[#F4F5F2]/70 px-4 py-4 text-center transition-colors hover:bg-black/5 active:scale-[0.98] dark:border-white/15 dark:bg-[#11151B]/70 dark:hover:bg-white/5"
                  >
                    <ImagePlus className="h-6 w-6 text-[#C86D3B] dark:text-[#F5B983]" />
                    <div>
                      <p className="text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                        Kép választása galériából
                      </p>
                      <p className="mt-0.5 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                        Hűtő- vagy kamrafotó feltöltése
                      </p>
                    </div>
                  </button>
                </div>
              )}

              {previewUrl && (
                <div className="overflow-hidden rounded-2xl border border-black/10 bg-[#F4F5F2] dark:border-white/10 dark:bg-[#11151B]">
                  <div className="relative flex max-h-56 items-center justify-center bg-black/5 dark:bg-black/30">
                    <img
                      src={previewUrl}
                      alt="Feltöltött hűtőfotó"
                      className="max-h-56 w-full object-contain"
                    />
                    {!isAnalyzingFridge && (
                      <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                        {imageBase64 && (
                          <button
                            type="button"
                            onClick={() =>
                              void analyzeFridgeImage(
                                imageBase64,
                                mimeType,
                                fridgeNote,
                              )
                            }
                            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/90"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            <span>Másik ötlet</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={handleResetFridgePhoto}
                          className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-black/75 px-3 py-1.5 text-xs font-semibold text-white backdrop-blur-sm transition-colors hover:bg-black/90"
                        >
                          <Camera className="h-3.5 w-3.5" />
                          <span>Új fotó</span>
                        </button>
                      </div>
                    )}
                  </div>

                  {isAnalyzingFridge && (
                    <div
                      role="status"
                      aria-live="polite"
                      className="flex items-center gap-3 px-4 py-3.5 text-sm font-semibold text-[#2D7A5E] dark:text-[#7FD4B0]"
                    >
                      <Loader2 className="h-5 w-5 shrink-0 animate-spin" />
                      <span>
                        Az AI megnézi a hűtődet és keres egy max 10 perces, 3–4 lépéses gyors receptet...
                      </span>
                    </div>
                  )}
                </div>
              )}

              {fridgeError && (
                <p
                  role="alert"
                  className="rounded-xl bg-red-500/10 px-3.5 py-2.5 text-sm text-red-700 dark:text-red-300"
                >
                  {fridgeError}
                </p>
              )}

              {fridgeRecipe && !isAnalyzingFridge && (
                <div className="space-y-3.5 pt-1">
                  <div className="rounded-2xl border border-[#2D7A5E]/20 bg-[#2D7A5E]/8 p-4 dark:border-[#7FD4B0]/25 dark:bg-[#7FD4B0]/10">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                        {fridgeRecipe.recipeName}
                      </h3>
                      <span className="font-mono-tabular text-xs font-bold text-[#2D7A5E] dark:text-[#7FD4B0]">
                        ~{fridgeRecipe.totalMinutes} perc
                      </span>
                    </div>

                    {fridgeRecipe.detectedIngredients.length > 0 && (
                      <p className="mt-1.5 flex items-start gap-1.5 text-xs leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]">
                        <Sparkles className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                        <span>
                          Látott alapanyagok:{" "}
                          {fridgeRecipe.detectedIngredients.join(" · ")}
                        </span>
                      </p>
                    )}
                  </div>

                  <div>
                    <p className="mb-2 text-xs font-bold tracking-wide text-[#5A6660] uppercase dark:text-[#9AA6B5]">
                      Mikro-lépések ({fridgeRecipe.steps.length} db)
                    </p>
                    <ol className="divide-y divide-black/6 rounded-2xl border border-black/8 bg-[#F4F5F2] px-3.5 dark:divide-white/6 dark:border-white/8 dark:bg-[#11151B]">
                      {fridgeRecipe.steps.map((step, index) => (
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
                          <span className="font-mono-tabular shrink-0 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                            ~{step.minutes} p
                          </span>
                        </li>
                      ))}
                    </ol>
                  </div>

                  <div className="flex flex-col gap-2.5 sm:flex-row">
                    <button
                      type="button"
                      onClick={() => onSaveFridgeRecipe(fridgeRecipe, true)}
                      className="flex min-h-[52px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-4 py-3 text-sm font-bold text-white shadow-md shadow-[#2D7A5E]/15 transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17] dark:shadow-none"
                    >
                      <Play className="h-5 w-5 shrink-0" />
                      <span className="whitespace-nowrap">
                        Elkészítem Csak EGY dolog módban
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => onSaveFridgeRecipe(fridgeRecipe, false)}
                      className="flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-black/10 bg-transparent px-4 py-3 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] dark:border-white/15 dark:text-[#EDF1F5] dark:hover:bg-white/5"
                    >
                      <Plus className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">
                        Mentés a mai teendők közé
                      </span>
                    </button>
                  </div>
                </div>
              )}
            </div>
          </section>
        </div>

        {/* Right column: Automatic + Manual Shopping List */}
        <section
          aria-label="Bevásárlólista"
          className="h-fit rounded-2xl border border-black/8 bg-[#FFFFFF] p-5 sm:p-6 lg:col-span-5 dark:border-white/8 dark:bg-[#1A2029]"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <ShoppingBasket className="h-5 w-5 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
              <h2 className="font-display text-lg font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                Bevásárlólista
              </h2>
            </div>
            <span className="font-mono-tabular text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
              {uncheckedItems.length} tétel hátravan
            </span>
          </div>

          <p className="mt-1.5 text-xs leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]">
            Ha az Agyleeresztőbe írsz vagy diktálsz ételt/vásárolnivalót (pl. „elfogyott a tej és a sajt”), automatikusan ide kerül!
          </p>

          <form
            onSubmit={handleShoppingSubmit}
            className="mt-4 flex items-center gap-2"
          >
            <label htmlFor="new-shopping-item" className="sr-only">
              Új tétel a bevásárlólistára
            </label>
            <input
              id="new-shopping-item"
              type="text"
              value={newShoppingText}
              onChange={(e) => setNewShoppingText(e.target.value)}
              placeholder="+ Tétel hozzáadása (pl. Zabtej, kenyér)..."
              className="min-h-[44px] flex-1 rounded-xl border border-black/8 bg-[#F4F5F2] px-3.5 text-sm text-[#1D2421] placeholder-[#5A6660]/70 focus:border-[#2D7A5E] focus:outline-none dark:border-white/8 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:placeholder-[#9AA6B5]/60 dark:focus:border-[#7FD4B0]"
            />
            <button
              type="submit"
              disabled={!newShoppingText.trim()}
              aria-label="Tétel hozzáadása a bevásárlólistához"
              className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-black/10 bg-[#F4F5F2] px-3.5 text-sm font-semibold text-[#1D2421] transition-colors hover:bg-black/5 active:scale-[0.98] disabled:opacity-40 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
            >
              <Plus className="h-5 w-5" />
            </button>
          </form>

          {shoppingItems.length === 0 ? (
            <div className="mt-4 rounded-xl bg-[#F4F5F2] px-4 py-8 text-center dark:bg-[#11151B]">
              <ShoppingBasket className="mx-auto h-8 w-8 text-[#5A6660]/60 dark:text-[#9AA6B5]/60" />
              <p className="mt-2 text-sm font-semibold text-[#1D2421] dark:text-[#EDF1F5]">
                Üres a bevásárlólistád
              </p>
              <p className="mt-1 text-xs text-[#5A6660] dark:text-[#9AA6B5]">
                Adj hozzá itt kézzel, vagy mondd be az Agyleeresztőben, ha valami elfogyott.
              </p>
            </div>
          ) : (
            <div className="mt-4 space-y-4">
              {uncheckedItems.length > 0 && (
                <ul className="divide-y divide-black/6 dark:divide-white/6">
                  {uncheckedItems.map((item) => (
                    <li key={item.id} className="flex items-center gap-2 py-1.5">
                      <button
                        type="button"
                        onClick={() => onToggleShoppingItem(item.id)}
                        aria-label={`${item.name} megvéve`}
                        className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                      >
                        <span className="flex h-5 w-5 items-center justify-center rounded-md border-2 border-black/25 dark:border-white/25" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onToggleShoppingItem(item.id)}
                        className="min-w-0 flex-1 py-2 text-left"
                      >
                        <span className="block text-sm font-semibold text-[#1D2421] sm:text-base dark:text-[#EDF1F5]">
                          {item.name}
                        </span>
                        {item.fromBrainDump && (
                          <span className="block text-[11px] font-medium text-[#2D7A5E] dark:text-[#7FD4B0]">
                            Agyleeresztőből átszűrve
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDeleteShoppingItem(item.id)}
                        aria-label={`${item.name} törlése`}
                        className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-red-500/10 hover:text-red-600 dark:text-[#9AA6B5] dark:hover:text-red-400"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              )}

              {checkedItems.length > 0 && (
                <div className="border-t border-black/8 pt-3 dark:border-white/8">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                      Kosárban / kész ({checkedItems.length} db)
                    </span>
                    <button
                      type="button"
                      onClick={onClearCheckedShoppingItems}
                      className="min-h-[36px] rounded-lg px-2.5 text-xs font-semibold text-red-600 transition-colors hover:bg-red-500/10 dark:text-red-400"
                    >
                      Kész tételek törlése
                    </button>
                  </div>

                  <ul className="divide-y divide-black/6 opacity-75 dark:divide-white/6">
                    {checkedItems.map((item) => (
                      <li
                        key={item.id}
                        className="flex items-center gap-2 py-1"
                      >
                        <button
                          type="button"
                          onClick={() => onToggleShoppingItem(item.id)}
                          aria-label={`${item.name} visszavonása`}
                          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-black/5 dark:hover:bg-white/5"
                        >
                          <span className="flex h-5 w-5 items-center justify-center rounded-md border-2 border-[#2D7A5E] bg-[#2D7A5E] text-white dark:border-[#7FD4B0] dark:bg-[#7FD4B0] dark:text-[#0E1C17]">
                            <Check className="h-3.5 w-3.5 stroke-[3]" />
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onToggleShoppingItem(item.id)}
                          className="min-w-0 flex-1 py-2 text-left"
                        >
                          <span className="block text-sm line-through text-[#5A6660] dark:text-[#9AA6B5]">
                            {item.name}
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onDeleteShoppingItem(item.id)}
                          aria-label={`${item.name} törlése`}
                          className="flex min-h-[44px] min-w-[44px] shrink-0 items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-red-500/10 hover:text-red-600 dark:text-[#9AA6B5] dark:hover:text-red-400"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
        </section>
      </div>
    </div>
  );
}
