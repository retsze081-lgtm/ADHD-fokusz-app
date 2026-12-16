import type { AppBackupData } from "../types";
import { clearAccessToken, getAccessToken } from "./googleAuth";
import { getTodayKey, parseBackupJson } from "./storage";

export interface DriveBackupFile {
  id: string;
  name: string;
  modifiedTime?: string;
  size?: string;
}

export class DriveAuthExpiredError extends Error {
  constructor() {
    super("A Google Drive munkamenet lejárt. Kérlek, jelentkezz be újra.");
    this.name = "DriveAuthExpiredError";
  }
}

function requireToken(): string {
  const token = getAccessToken();
  if (!token) {
    throw new DriveAuthExpiredError();
  }
  return token;
}

async function driveFetch(url: string, init?: RequestInit): Promise<Response> {
  const token = requireToken();
  const res = await fetch(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      ...(init?.headers ?? {}),
    },
  });

  if (res.status === 401) {
    clearAccessToken();
    throw new DriveAuthExpiredError();
  }

  return res;
}

export async function listDriveBackupFiles(): Promise<DriveBackupFile[]> {
  const query = encodeURIComponent(
    "mimeType='application/json' and trashed=false and (name contains 'adhd-seged-mentes' or name contains 'csakegy-mentes')",
  );
  const fields = encodeURIComponent("files(id,name,modifiedTime,size)");
  const url = `https://www.googleapis.com/drive/v3/files?q=${query}&orderBy=modifiedTime%20desc&pageSize=20&fields=${fields}`;

  const res = await driveFetch(url);
  if (!res.ok) {
    throw new Error("Nem sikerült lekérdezni a Google Drive mentéseket.");
  }
  const data = (await res.json()) as { files?: DriveBackupFile[] };
  return Array.isArray(data.files) ? data.files : [];
}

function buildDatedDriveFilename(): string {
  const now = new Date();
  const hh = String(now.getHours()).padStart(2, "0");
  const mm = String(now.getMinutes()).padStart(2, "0");
  return `adhd-seged-mentes-${getTodayKey()}-${hh}${mm}.json`;
}

export async function uploadBackupToDrive(
  payload: Omit<AppBackupData, "version" | "exportedAt">,
): Promise<DriveBackupFile> {
  const filename = buildDatedDriveFilename();
  const fullData: AppBackupData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  const jsonContent = JSON.stringify(fullData, null, 2);

  const metadata = {
    name: filename,
    mimeType: "application/json",
    description: "CsakEgy ADHD-támogató biztonsági mentés",
  };

  const boundary = `csakegy_drive_${Date.now()}`;
  const multipartBody =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${jsonContent}\r\n` +
    `--${boundary}--`;

  const res = await driveFetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,name,modifiedTime,size",
    {
      method: "POST",
      headers: {
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: multipartBody,
    },
  );

  if (!res.ok) {
    throw new Error("Nem sikerült feltölteni a mentést a Google Drive-ba.");
  }

  return (await res.json()) as DriveBackupFile;
}

export async function overwriteDriveBackupFile(
  fileId: string,
  payload: Omit<AppBackupData, "version" | "exportedAt">,
): Promise<DriveBackupFile> {
  const fullData: AppBackupData = {
    version: 1,
    exportedAt: new Date().toISOString(),
    ...payload,
  };
  const jsonContent = JSON.stringify(fullData, null, 2);

  const res = await driveFetch(
    `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(fileId)}?uploadType=media&fields=id,name,modifiedTime,size`,
    {
      method: "PATCH",
      headers: {
        "Content-Type": "application/json; charset=UTF-8",
      },
      body: jsonContent,
    },
  );

  if (!res.ok) {
    throw new Error("Nem sikerült frissíteni a Google Drive fájlt.");
  }

  return (await res.json()) as DriveBackupFile;
}

export async function downloadDriveBackupFile(fileId: string): Promise<AppBackupData> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`,
  );
  if (!res.ok) {
    throw new Error("Nem sikerült letölteni a mentést a Google Drive-ból.");
  }
  const rawText = await res.text();
  return parseBackupJson(rawText);
}

export async function deleteDriveBackupFile(fileId: string): Promise<void> {
  const res = await driveFetch(
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}`,
    {
      method: "DELETE",
    },
  );
  if (!res.ok) {
    throw new Error("Nem sikerült törölni a fájlt a Google Drive-ból.");
  }
}
