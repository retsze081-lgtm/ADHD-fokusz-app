import { useRef, useState } from "react";
import {
  AlertTriangle,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Cloud,
  Download,
  LogOut,
  Moon,
  Music,
  RefreshCw,
  RotateCcw,
  Share2,
  ShieldCheck,
  Trash2,
  Upload,
  UploadCloud,
  Volume2,
  X,
} from "lucide-react";
import type {
  AlarmSoundStyle,
  NagIntervalMinutes,
  NagScope,
  NagSettings,
} from "../types";
import { ALARM_SOUND_OPTIONS } from "../utils/celebration";
import type { DriveBackupFile } from "../utils/googleDrive";
import {
  getNotificationPermission,
  requestNotificationPermission,
} from "../utils/notifications";
import type { NotificationStatus } from "../utils/notifications";
import { GoogleSignInButton } from "./GoogleSignInButton";

interface SettingsModalProps {
  open: boolean;
  nagSettings: NagSettings;
  activeTasksCount: number;
  isQuietHoursActive: boolean;
  wakeLockSupported: boolean;
  wakeLockActive: boolean;
  lastBackupAt?: number;
  driveUserEmail: string | null;
  needsDriveAuth: boolean;
  isDriveSigningIn: boolean;
  isDriveBusy: boolean;
  driveStatus: { type: "success" | "error"; text: string } | null;
  driveFiles: DriveBackupFile[];
  onClose: () => void;
  onGoogleSignIn: () => Promise<void>;
  onGoogleLogout: () => Promise<void>;
  onRefreshDriveFiles: () => Promise<void>;
  onUploadToDrive: () => Promise<void>;
  onOverwriteDriveFile: (file: DriveBackupFile) => Promise<void>;
  onRestoreFromDrive: (file: DriveBackupFile) => Promise<void>;
  onDeleteDriveFile: (file: DriveBackupFile) => Promise<void>;
  onShareBackup: () => Promise<void>;
  onExportJson: () => void;
  onImportJsonFile: (file: File) => Promise<void>;
  onToggleNagEnabled: () => void;
  onChangeNagInterval: (minutes: NagIntervalMinutes) => void;
  onChangeNagScope: (scope: NagScope) => void;
  onChangeSoundStyle: (style: AlarmSoundStyle) => void;
  onChangeVolume: (volume: number) => void;
  onPreviewSoundStyle: (style: AlarmSoundStyle) => void;
  onToggleQuietHours: () => void;
  onChangeQuietHoursTime: (field: "startTime" | "endTime", value: string) => void;
  onTriggerTestAlarm: () => void;
}

type PendingDriveAction =
  | { type: "restore"; file: DriveBackupFile }
  | { type: "overwrite"; file: DriveBackupFile }
  | { type: "delete"; file: DriveBackupFile };

const NAG_INTERVALS: NagIntervalMinutes[] = [15, 30, 60];

function formatDriveTimestamp(iso?: string): string {
  if (!iso) return "";
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "";
  return new Intl.DateTimeFormat("hu-HU", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

function formatDriveFileSize(sizeStr?: string): string {
  if (!sizeStr) return "";
  const bytes = Number(sizeStr);
  if (!Number.isFinite(bytes) || bytes <= 0) return "";
  if (bytes < 1024) return `${bytes} B`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function SettingsModal({
  open,
  nagSettings,
  activeTasksCount,
  isQuietHoursActive,
  wakeLockSupported,
  wakeLockActive,
  lastBackupAt,
  driveUserEmail,
  needsDriveAuth,
  isDriveSigningIn,
  isDriveBusy,
  driveStatus,
  driveFiles,
  onClose,
  onGoogleSignIn,
  onGoogleLogout,
  onRefreshDriveFiles,
  onUploadToDrive,
  onOverwriteDriveFile,
  onRestoreFromDrive,
  onDeleteDriveFile,
  onShareBackup,
  onExportJson,
  onImportJsonFile,
  onToggleNagEnabled,
  onChangeNagInterval,
  onChangeNagScope,
  onChangeSoundStyle,
  onChangeVolume,
  onPreviewSoundStyle,
  onToggleQuietHours,
  onChangeQuietHoursTime,
  onTriggerTestAlarm,
}: SettingsModalProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [importStatus, setImportStatus] = useState<{
    type: "success" | "error";
    text: string;
  } | null>(null);
  const [pendingDriveAction, setPendingDriveAction] =
    useState<PendingDriveAction | null>(null);
  const [notifStatus, setNotifStatus] = useState<NotificationStatus>(() =>
    getNotificationPermission(),
  );

  if (!open) return null;

  const handleRequestNotifications = async () => {
    const result = await requestNotificationPermission();
    setNotifStatus(result);
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    try {
      await onImportJsonFile(file);
      setImportStatus({
        type: "success",
        text: "Sikeres visszaállítás! Minden feladatod, szabályod és előzményed betöltve.",
      });
    } catch (err) {
      setImportStatus({
        type: "error",
        text:
          err instanceof Error
            ? err.message
            : "Nem sikerült beolvasni a kiválasztott mentést.",
      });
    }
  };

  const handleConfirmPendingDriveAction = async () => {
    if (!pendingDriveAction || isDriveBusy) return;
    const action = pendingDriveAction;
    try {
      if (action.type === "restore") {
        await onRestoreFromDrive(action.file);
      } else if (action.type === "overwrite") {
        await onOverwriteDriveFile(action.file);
      } else {
        await onDeleteDriveFile(action.file);
      }
    } finally {
      setPendingDriveAction(null);
    }
  };

  const isDriveConnected = Boolean(driveUserEmail && !needsDriveAuth);

  return (
    <div
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/55 backdrop-blur-xs sm:items-center sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="settings-modal-title"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-lg overflow-y-auto rounded-t-3xl border border-black/10 bg-[#FFFFFF] p-5 pb-8 shadow-2xl sm:rounded-3xl sm:p-6 dark:border-white/10 dark:bg-[#1A2029]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2
            id="settings-modal-title"
            className="font-display text-lg font-extrabold text-[#1D2421] sm:text-xl dark:text-[#EDF1F5]"
          >
            Beállítások és Adatmentés
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Bezárás"
            className="flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#5A6660] transition-colors hover:bg-black/5 dark:text-[#9AA6B5] dark:hover:bg-white/10"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="space-y-6">
          {/* Backup Export / Cloud Share / Import Section */}
          <section aria-label="Adatmentés és visszaállítás">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-5 w-5 text-[#2D7A5E] dark:text-[#7FD4B0]" />
              <h3 className="font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                Adatmentés és visszaállítás (JSON)
              </h3>
            </div>
            <p className="mt-1 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
              Telefonon egy érintéssel megoszthatod, számítógépen pedig közvetlenül letölti a dátumozott mentést — vagy ments közvetlenül a Google Drive-odba.
            </p>

            {lastBackupAt && (
              <p className="mt-1.5 text-xs font-medium text-[#2D7A5E] dark:text-[#7FD4B0]">
                Utolsó mentés:{" "}
                {new Intl.DateTimeFormat("hu-HU", {
                  month: "short",
                  day: "numeric",
                  hour: "2-digit",
                  minute: "2-digit",
                }).format(new Date(lastBackupAt))}
              </p>
            )}

            <div className="mt-3 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() => void onShareBackup()}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#2D7A5E] px-4 py-2.5 text-sm font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
              >
                <Share2 className="h-4 w-4 shrink-0" />
                <span className="whitespace-nowrap">Gyors mentés felhőbe / Megosztás</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  setImportStatus(null);
                  fileInputRef.current?.click();
                }}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl border border-black/10 bg-[#F4F5F2] px-4 py-2.5 text-sm font-bold text-[#1D2421] transition-all hover:bg-black/5 active:scale-[0.98] dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
              >
                <Upload className="h-4 w-4 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                <span className="whitespace-nowrap">Mentés visszatöltése</span>
              </button>

              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleFileChange}
                className="sr-only"
                aria-label="JSON mentés kiválasztása"
              />
            </div>

            <div className="mt-2.5 flex justify-start">
              <button
                type="button"
                onClick={onExportJson}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] dark:text-[#9AA6B5] dark:hover:bg-white/5 dark:hover:text-[#EDF1F5]"
              >
                <Download className="h-3.5 w-3.5 shrink-0" />
                <span>Hagyományos fájlletöltés (.json)</span>
              </button>
            </div>

            {importStatus && (
              <p
                role="status"
                className={`mt-3 rounded-xl px-3.5 py-2.5 text-xs font-semibold ${
                  importStatus.type === "success"
                    ? "bg-[#2D7A5E]/12 text-[#2D7A5E] dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0]"
                    : "bg-red-500/12 text-red-700 dark:text-red-300"
                }`}
              >
                {importStatus.text}
              </p>
            )}

            {/* Direct Google Drive Integration Card */}
            <div className="mt-4 rounded-2xl border border-black/10 bg-[#F4F5F2] p-4 dark:border-white/10 dark:bg-[#11151B]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Cloud className="h-4 w-4 shrink-0 text-[#2D7A5E] dark:text-[#7FD4B0]" />
                  <h4 className="text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                    Google Drive felhőmentés
                  </h4>
                </div>
                {isDriveConnected && driveUserEmail && (
                  <button
                    type="button"
                    onClick={() => void onGoogleLogout()}
                    disabled={isDriveBusy}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-xl px-2.5 py-1 text-xs font-semibold text-[#5A6660] transition-colors hover:bg-black/5 hover:text-[#1D2421] disabled:opacity-50 dark:text-[#9AA6B5] dark:hover:bg-white/10 dark:hover:text-[#EDF1F5]"
                  >
                    <LogOut className="h-3.5 w-3.5 shrink-0" />
                    <span className="whitespace-nowrap">Kijelentkezés</span>
                  </button>
                )}
              </div>

              {!isDriveConnected ? (
                <div className="mt-2.5 space-y-3">
                  <p className="text-xs leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]">
                    Jelentkezz be Google-fiókoddal, hogy egy kattintással feltölthesd, listázhasd és visszatölthesd a biztonsági mentéseidet közvetlenül a Google Drive-odból.
                  </p>
                  <GoogleSignInButton
                    onClick={() => void onGoogleSignIn()}
                    disabled={isDriveSigningIn}
                  />
                </div>
              ) : (
                <div className="mt-2.5 space-y-3">
                  <p className="text-xs font-medium text-[#5A6660] dark:text-[#9AA6B5]">
                    Csatlakoztatva:{" "}
                    <span className="font-semibold text-[#1D2421] dark:text-[#EDF1F5]">
                      {driveUserEmail}
                    </span>
                  </p>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void onUploadToDrive()}
                      disabled={isDriveBusy}
                      className="flex min-h-[44px] flex-1 items-center justify-center gap-2 rounded-xl bg-[#2D7A5E] px-3.5 py-2 text-xs font-bold text-white transition-all hover:brightness-105 active:scale-[0.98] disabled:opacity-60 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                    >
                      <UploadCloud className="h-4 w-4 shrink-0" />
                      <span className="whitespace-nowrap">
                        {isDriveBusy ? "Folyamatban..." : "Új mentés Google Drive-ba"}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => void onRefreshDriveFiles()}
                      disabled={isDriveBusy}
                      aria-label="Google Drive mentések frissítése"
                      className="flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs font-semibold text-[#1D2421] transition-colors hover:bg-black/5 disabled:opacity-60 dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                    >
                      <RefreshCw
                        className={`h-3.5 w-3.5 shrink-0 ${isDriveBusy ? "animate-spin" : ""}`}
                      />
                      <span className="whitespace-nowrap">Frissítés</span>
                    </button>
                  </div>

                  {driveFiles.length === 0 ? (
                    <p className="rounded-xl bg-[#FFFFFF]/70 px-3 py-2.5 text-xs text-[#5A6660] dark:bg-[#1A2029]/70 dark:text-[#9AA6B5]">
                      Még nincs CsakEgy / ADHD-segéd mentés a Google Drive-odon. Kattints a „Új mentés Google Drive-ba” gombra az első feltöltéshez.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {driveFiles.map((file) => {
                        const modified = formatDriveTimestamp(file.modifiedTime);
                        const sizeText = formatDriveFileSize(file.size);
                        return (
                          <li
                            key={file.id}
                            className="rounded-xl border border-black/8 bg-[#FFFFFF] p-3 dark:border-white/8 dark:bg-[#1A2029]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-xs font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                                {file.name}
                              </p>
                              {(modified || sizeText) && (
                                <p className="mt-0.5 text-[11px] text-[#5A6660] dark:text-[#9AA6B5]">
                                  {[modified, sizeText].filter(Boolean).join(" • ")}
                                </p>
                              )}
                            </div>

                            <div className="mt-2.5 flex flex-wrap gap-1.5">
                              <button
                                type="button"
                                disabled={isDriveBusy}
                                onClick={() =>
                                  setPendingDriveAction({ type: "restore", file })
                                }
                                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl bg-[#2D7A5E]/12 px-2.5 py-1.5 text-xs font-bold text-[#2D7A5E] transition-colors hover:bg-[#2D7A5E]/20 disabled:opacity-50 dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0] dark:hover:bg-[#7FD4B0]/25"
                              >
                                <RotateCcw className="h-3.5 w-3.5 shrink-0" />
                                <span className="whitespace-nowrap">Visszatöltés</span>
                              </button>

                              <button
                                type="button"
                                disabled={isDriveBusy}
                                onClick={() =>
                                  setPendingDriveAction({ type: "overwrite", file })
                                }
                                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl border border-black/10 bg-[#F4F5F2] px-2.5 py-1.5 text-xs font-semibold text-[#1D2421] transition-colors hover:bg-black/5 disabled:opacity-50 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                              >
                                <UploadCloud className="h-3.5 w-3.5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                                <span className="whitespace-nowrap">Felülírás</span>
                              </button>

                              <button
                                type="button"
                                disabled={isDriveBusy}
                                onClick={() =>
                                  setPendingDriveAction({ type: "delete", file })
                                }
                                className="inline-flex min-h-[40px] items-center gap-1 rounded-xl px-2.5 py-1.5 text-xs font-semibold text-red-700 transition-colors hover:bg-red-500/10 disabled:opacity-50 dark:text-red-300 dark:hover:bg-red-500/15"
                              >
                                <Trash2 className="h-3.5 w-3.5 shrink-0" />
                                <span className="whitespace-nowrap">Törlés</span>
                              </button>
                            </div>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              )}

              {driveStatus && (
                <p
                  role="status"
                  className={`mt-3 rounded-xl px-3 py-2 text-xs font-semibold ${
                    driveStatus.type === "success"
                      ? "bg-[#2D7A5E]/12 text-[#2D7A5E] dark:bg-[#7FD4B0]/15 dark:text-[#7FD4B0]"
                      : "bg-red-500/12 text-red-700 dark:text-red-300"
                  }`}
                >
                  {driveStatus.text}
                </p>
              )}
            </div>
          </section>

          {/* Nagging / Alarm Mode Settings */}
          <section
            aria-label="Nyaggató riasztórendszer beállításai"
            className="border-t border-black/8 pt-5 dark:border-white/8"
          >
            <div className="flex items-center gap-2">
              <BellRing className="h-5 w-5 text-[#C86D3B] dark:text-[#F5B983]" />
              <h3 className="font-display text-base font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                Visszatérő riasztórendszer (Nyaggató mód)
              </h3>
            </div>
            <p className="mt-1 text-sm text-[#5A6660] dark:text-[#9AA6B5]">
              Kizárólag akkor jelez, ha van ténylegesen elvégzendő feladatod (és nem fut a fókusz időzítő). Ha minden mai dolgod kész, automatikusan készenlétbe áll.
            </p>

            <div className="mt-3 space-y-3.5">
              <button
                type="button"
                onClick={onToggleNagEnabled}
                className={`flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl px-4 py-3 text-sm font-extrabold transition-all active:scale-[0.98] ${
                  nagSettings.enabled
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "bg-[#F5B983] text-[#2C180A] hover:brightness-105"
                }`}
              >
                <BellRing className="h-5 w-5 shrink-0" />
                <span className="whitespace-nowrap">
                  {nagSettings.enabled
                    ? "Riasztó mód AKTÍV (Kikapcsolás)"
                    : "Riasztó mód BEKAPCSOLÁSA"}
                </span>
              </button>

              {nagSettings.enabled && activeTasksCount === 0 && (
                <div className="flex items-center gap-2 rounded-2xl bg-[#2D7A5E]/10 px-3.5 py-2.5 text-xs font-semibold text-[#2D7A5E] dark:bg-[#7FD4B0]/12 dark:text-[#7FD4B0]">
                  <CheckCircle2 className="h-4 w-4 shrink-0" />
                  <span>Minden mai dolgod kész, most szabadon pihenhetsz!</span>
                </div>
              )}

              {/* Alarm Scope Toggle: All Active vs Only Timed Deadlines */}
              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                  Mikor nyaggasson a rendszer?
                </p>
                <div className="grid grid-cols-1 gap-2">
                  <button
                    type="button"
                    onClick={() => onChangeNagScope("all_active")}
                    aria-pressed={nagSettings.scope === "all_active"}
                    className={`flex min-h-[48px] items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                      nagSettings.scope === "all_active"
                        ? "border-[#2D7A5E] bg-[#2D7A5E]/12 text-[#1D2421] dark:border-[#7FD4B0] dark:bg-[#7FD4B0]/14 dark:text-[#EDF1F5]"
                        : "border-black/10 bg-[#F4F5F2] text-[#5A6660] hover:text-[#1D2421] dark:border-white/10 dark:bg-[#11151B] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                    }`}
                  >
                    <BellRing
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        nagSettings.scope === "all_active"
                          ? "text-[#2D7A5E] dark:text-[#7FD4B0]"
                          : ""
                      }`}
                    />
                    <div>
                      <span className="block text-xs font-bold">
                        Minden mai feladatra nyaggasson
                      </span>
                      <span className="mt-0.5 block text-[11px] opacity-80">
                        Akkor is szól, ha csak általános, időpont nélküli mai teendő van a listán.
                      </span>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onChangeNagScope("due_only")}
                    aria-pressed={nagSettings.scope === "due_only"}
                    className={`flex min-h-[48px] items-start gap-2.5 rounded-2xl border px-3.5 py-2.5 text-left transition-colors ${
                      nagSettings.scope === "due_only"
                        ? "border-[#2D7A5E] bg-[#2D7A5E]/12 text-[#1D2421] dark:border-[#7FD4B0] dark:bg-[#7FD4B0]/14 dark:text-[#EDF1F5]"
                        : "border-black/10 bg-[#F4F5F2] text-[#5A6660] hover:text-[#1D2421] dark:border-white/10 dark:bg-[#11151B] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                    }`}
                  >
                    <Clock
                      className={`mt-0.5 h-4 w-4 shrink-0 ${
                        nagSettings.scope === "due_only"
                          ? "text-[#2D7A5E] dark:text-[#7FD4B0]"
                          : ""
                      }`}
                    />
                    <div>
                      <span className="block text-xs font-bold">
                        Csak elérkezett vagy lejárt időpontos feladatnál
                      </span>
                      <span className="mt-0.5 block text-[11px] opacity-80">
                        Ha egy teendőt pl. 16:00-ra állítottál be, 16:00 előtt nem zaklat feleslegesen.
                      </span>
                    </div>
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-1.5 text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                  Általános nyaggató időköz:
                </p>
                <div className="grid grid-cols-3 gap-2">
                  {NAG_INTERVALS.map((minutes) => {
                    const active = nagSettings.intervalMinutes === minutes;
                    return (
                      <button
                        key={minutes}
                        type="button"
                        onClick={() => onChangeNagInterval(minutes)}
                        className={`min-h-[44px] rounded-xl border text-xs font-bold transition-colors ${
                          active
                            ? "border-[#2D7A5E] bg-[#2D7A5E] text-white dark:border-[#7FD4B0] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                            : "border-black/10 bg-[#F4F5F2] text-[#5A6660] hover:text-[#1D2421] dark:border-white/10 dark:bg-[#11151B] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                        }`}
                      >
                        {minutes} percenként
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Sound Style Picker + Volume + Per-Style Preview ("Hangpróba (Teszt)") */}
              <div className="border-t border-black/8 pt-4 dark:border-white/8">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Music className="h-4 w-4 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                    <p className="text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                      Riasztás hangstílusa és hangerő
                    </p>
                  </div>
                  <span className="font-mono-tabular text-xs font-bold text-[#2D7A5E] dark:text-[#7FD4B0]">
                    {Math.round(nagSettings.volume * 100)}%
                  </span>
                </div>

                {/* Volume Slider */}
                <label className="mt-2.5 flex min-h-[44px] items-center gap-3 rounded-xl bg-[#F4F5F2] px-3.5 py-2 dark:bg-[#11151B]">
                  <Volume2 className="h-4 w-4 shrink-0 text-[#5A6660] dark:text-[#9AA6B5]" />
                  <span className="text-xs font-semibold text-[#5A6660] whitespace-nowrap dark:text-[#9AA6B5]">
                    Hangerő
                  </span>
                  <input
                    type="range"
                    min={10}
                    max={100}
                    step={5}
                    value={Math.round(nagSettings.volume * 100)}
                    onChange={(e) => onChangeVolume(Number(e.target.value) / 100)}
                    aria-label="Riasztás hangereje"
                    className="h-2 w-full cursor-pointer accent-[#2D7A5E] dark:accent-[#7FD4B0]"
                  />
                </label>

                <div className="mt-3 space-y-2">
                  {ALARM_SOUND_OPTIONS.map((option) => {
                    const selected = nagSettings.soundStyle === option.id;
                    return (
                      <div
                        key={option.id}
                        className={`flex items-center justify-between gap-2 rounded-2xl border p-2 transition-colors ${
                          selected
                            ? "border-[#2D7A5E] bg-[#2D7A5E]/10 dark:border-[#7FD4B0] dark:bg-[#7FD4B0]/12"
                            : "border-black/10 bg-[#F4F5F2] dark:border-white/10 dark:bg-[#11151B]"
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => onChangeSoundStyle(option.id)}
                          aria-pressed={selected}
                          className="flex min-h-[44px] min-w-0 flex-1 items-start gap-2.5 rounded-xl px-2 py-1.5 text-left"
                        >
                          <span
                            className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${
                              selected
                                ? "border-[#2D7A5E] bg-[#2D7A5E] text-white dark:border-[#7FD4B0] dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                                : "border-black/20 dark:border-white/20"
                            }`}
                          >
                            {selected && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <span className="min-w-0">
                            <span className="block text-xs font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                              {option.label}
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-[#5A6660] dark:text-[#9AA6B5]">
                              {option.description}
                            </span>
                          </span>
                        </button>

                        <button
                          type="button"
                          onClick={() => onPreviewSoundStyle(option.id)}
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-xl border border-black/10 bg-[#FFFFFF] px-3 py-2 text-xs font-bold text-[#1D2421] whitespace-nowrap transition-colors hover:bg-black/5 active:scale-[0.97] dark:border-white/10 dark:bg-[#1A2029] dark:text-[#EDF1F5] dark:hover:bg-white/10"
                        >
                          <Volume2 className="h-3.5 w-3.5 shrink-0 text-[#C86D3B] dark:text-[#F5B983]" />
                          <span>Hangpróba (Teszt)</span>
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Quiet Hours ("Csendes órák") Settings */}
              <div className="border-t border-black/8 pt-4 dark:border-white/8">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Moon className="h-4 w-4 shrink-0 text-indigo-600 dark:text-indigo-300" />
                    <div>
                      <p className="text-sm font-bold text-[#1D2421] dark:text-[#EDF1F5]">
                        Csendes órák (Ne zavarj időszak)
                      </p>
                      <p className="text-[11px] text-[#5A6660] dark:text-[#9AA6B5]">
                        Csak az általános nyaggatást némítja el — a pontos óra:percre beállított feladatok ekkor is jeleznek.
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    role="switch"
                    aria-checked={nagSettings.quietHours.enabled}
                    onClick={onToggleQuietHours}
                    className={`flex min-h-[44px] shrink-0 items-center gap-2 rounded-xl px-3.5 text-xs font-bold whitespace-nowrap transition-colors ${
                      nagSettings.quietHours.enabled
                        ? "bg-indigo-600 text-white dark:bg-indigo-400 dark:text-[#0F1424]"
                        : "border border-black/10 bg-[#F4F5F2] text-[#5A6660] hover:text-[#1D2421] dark:border-white/10 dark:bg-[#11151B] dark:text-[#9AA6B5] dark:hover:text-[#EDF1F5]"
                    }`}
                  >
                    <span>
                      {nagSettings.quietHours.enabled ? "Bekapcsolva" : "Kikapcsolva"}
                    </span>
                  </button>
                </div>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                      Kezdő időpont
                    </span>
                    <input
                      type="time"
                      value={nagSettings.quietHours.startTime}
                      onChange={(e) =>
                        onChangeQuietHoursTime("startTime", e.target.value)
                      }
                      className="font-mono-tabular min-h-[44px] w-full rounded-xl border border-black/10 bg-[#F4F5F2] px-3 text-sm font-semibold text-[#1D2421] focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-indigo-400"
                    />
                  </label>

                  <label className="block">
                    <span className="mb-1 block text-xs font-semibold text-[#5A6660] dark:text-[#9AA6B5]">
                      Záró időpont
                    </span>
                    <input
                      type="time"
                      value={nagSettings.quietHours.endTime}
                      onChange={(e) =>
                        onChangeQuietHoursTime("endTime", e.target.value)
                      }
                      className="font-mono-tabular min-h-[44px] w-full rounded-xl border border-black/10 bg-[#F4F5F2] px-3 text-sm font-semibold text-[#1D2421] focus:border-indigo-500 focus:outline-none dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:focus:border-indigo-400"
                    />
                  </label>
                </div>

                {isQuietHoursActive && (
                  <div className="mt-2.5 flex items-center gap-2 rounded-xl bg-indigo-500/12 px-3 py-2 text-xs font-semibold text-indigo-700 dark:bg-indigo-400/15 dark:text-indigo-200">
                    <Moon className="h-4 w-4 shrink-0" />
                    <span>
                      Most épp Csendes óra van ({nagSettings.quietHours.endTime}-kor aktiválódik újra a riasztás).
                    </span>
                  </div>
                )}
              </div>

              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4F5F2] px-3.5 py-2.5 text-xs text-[#5A6660] dark:bg-[#11151B] dark:text-[#9AA6B5]">
                  <span>
                    {notifStatus === "granted"
                      ? "Böngésző-értesítések: Engedélyezve (esedékességkor azonnal jelez)"
                      : notifStatus === "denied"
                        ? "Böngésző-értesítések letiltva a böngészőben (engedélyezd a címsorban)"
                        : notifStatus === "unsupported"
                          ? "A böngésző-értesítések itt nem támogatottak, az alkalmazáson belüli riasztás működik."
                          : "Böngésző-értesítések: még nincs engedélyezve"}
                  </span>

                  {notifStatus === "default" && (
                    <button
                      type="button"
                      onClick={() => void handleRequestNotifications()}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#2D7A5E] px-3 py-1.5 text-xs font-bold text-white transition-all hover:brightness-105 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                    >
                      <BellRing className="h-3.5 w-3.5" />
                      <span className="whitespace-nowrap">Értesítések engedélyezése</span>
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#F4F5F2] px-3.5 py-2.5 text-xs text-[#5A6660] dark:bg-[#11151B] dark:text-[#9AA6B5]">
                  <span>
                    {!nagSettings.enabled
                      ? "Képernyő ébren tartás: kikapcsolva"
                      : isQuietHoursActive
                        ? "Csendes óra alatt a képernyő pihenhet"
                        : wakeLockActive
                          ? "Képernyő ébren tartva (Wake Lock aktív)"
                          : wakeLockSupported
                            ? "Wake Lock várakozik (tartsd nyitva az ablakot)"
                            : "A Wake Lock API ebben a böngészőben nem támogatott, a hangjelzés ettől függetlenül működik."}
                  </span>

                  <button
                    type="button"
                    onClick={() => {
                      onTriggerTestAlarm();
                      onClose();
                    }}
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-black/5 px-3 py-1.5 text-xs font-bold text-[#1D2421] transition-colors hover:bg-black/10 dark:bg-white/10 dark:text-[#EDF1F5] dark:hover:bg-white/15"
                  >
                    <Volume2 className="h-3.5 w-3.5" />
                    <span className="whitespace-nowrap">Teszt riasztás</span>
                  </button>
                </div>
              </div>
            </div>
          </section>
        </div>
      </div>

      {pendingDriveAction && (
        <div
          className="fixed inset-0 z-[60] flex items-center justify-center bg-black/65 p-4 backdrop-blur-xs"
          role="alertdialog"
          aria-modal="true"
          aria-labelledby="drive-confirm-title"
          aria-describedby="drive-confirm-desc"
          onClick={(e) => {
            e.stopPropagation();
            if (!isDriveBusy) {
              setPendingDriveAction(null);
            }
          }}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-black/10 bg-[#FFFFFF] p-5 shadow-2xl dark:border-white/10 dark:bg-[#1A2029]"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-3">
              <div
                className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl ${
                  pendingDriveAction.type === "delete"
                    ? "bg-red-500/15 text-red-600 dark:text-red-300"
                    : "bg-[#F5B983]/25 text-[#C86D3B] dark:text-[#F5B983]"
                }`}
              >
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h3
                  id="drive-confirm-title"
                  className="font-display text-base font-extrabold text-[#1D2421] dark:text-[#EDF1F5]"
                >
                  {pendingDriveAction.type === "restore"
                    ? "Mentés visszatöltése Google Drive-ból?"
                    : pendingDriveAction.type === "overwrite"
                      ? "Meglévő Drive mentés felülírása?"
                      : "Google Drive mentés törlése?"}
                </h3>
                <p
                  id="drive-confirm-desc"
                  className="mt-1.5 text-xs leading-relaxed text-[#5A6660] dark:text-[#9AA6B5]"
                >
                  {pendingDriveAction.type === "restore" ? (
                    <>
                      A(z){" "}
                      <strong className="font-semibold text-[#1D2421] dark:text-[#EDF1F5]">
                        {pendingDriveAction.file.name}
                      </strong>{" "}
                      fájl tartalma felülírja a jelenlegi helyi feladataidat, ötleteidet és beállításaidat.
                    </>
                  ) : pendingDriveAction.type === "overwrite" ? (
                    <>
                      A(z){" "}
                      <strong className="font-semibold text-[#1D2421] dark:text-[#EDF1F5]">
                        {pendingDriveAction.file.name}
                      </strong>{" "}
                      Google Drive fájl tartalmát frissítjük a jelenlegi helyi adataiddal. A korábbi verzió a Drive-on felülíródik.
                    </>
                  ) : (
                    <>
                      Biztosan törölni szeretnéd a(z){" "}
                      <strong className="font-semibold text-[#1D2421] dark:text-[#EDF1F5]">
                        {pendingDriveAction.file.name}
                      </strong>{" "}
                      fájlt a Google Drive-odból? Ez a művelet az alkalmazásból nem vonható vissza.
                    </>
                  )}
                </p>
              </div>
            </div>

            <div className="mt-5 flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={isDriveBusy}
                onClick={() => setPendingDriveAction(null)}
                className="min-h-[44px] rounded-xl border border-black/10 bg-[#F4F5F2] px-4 py-2 text-xs font-bold text-[#1D2421] transition-colors hover:bg-black/5 disabled:opacity-50 dark:border-white/10 dark:bg-[#11151B] dark:text-[#EDF1F5] dark:hover:bg-white/10"
              >
                Mégse
              </button>
              <button
                type="button"
                disabled={isDriveBusy}
                onClick={() => void handleConfirmPendingDriveAction()}
                className={`min-h-[44px] rounded-xl px-4 py-2 text-xs font-bold transition-all active:scale-[0.98] disabled:opacity-60 ${
                  pendingDriveAction.type === "delete"
                    ? "bg-red-600 text-white hover:bg-red-700"
                    : "bg-[#2D7A5E] text-white hover:brightness-105 dark:bg-[#7FD4B0] dark:text-[#0E1C17]"
                }`}
              >
                {isDriveBusy
                  ? "Folyamatban..."
                  : pendingDriveAction.type === "restore"
                    ? "Visszatöltés"
                    : pendingDriveAction.type === "overwrite"
                      ? "Fájl felülírása"
                      : "Végleges törlés"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
