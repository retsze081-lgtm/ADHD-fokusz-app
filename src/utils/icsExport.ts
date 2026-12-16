import type { TaskItem } from "../types";
import {
  addDaysToDateKey,
  buildRRule,
  getEffectiveDueDate,
} from "./recurrence";
import { getTodayKey } from "./storage";

function escapeIcsText(value: string): string {
  return value
    .replace(/\\/g, "\\\\")
    .replace(/\r?\n/g, "\\n")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,");
}

function formatIcsDate(dateKey: string): string {
  return dateKey.replace(/-/g, "");
}

function formatIcsUtcTimestamp(date: Date): string {
  const y = date.getUTCFullYear();
  const m = String(date.getUTCMonth() + 1).padStart(2, "0");
  const d = String(date.getUTCDate()).padStart(2, "0");
  const hh = String(date.getUTCHours()).padStart(2, "0");
  const mm = String(date.getUTCMinutes()).padStart(2, "0");
  const ss = String(date.getUTCSeconds()).padStart(2, "0");
  return `${y}${m}${d}T${hh}${mm}${ss}Z`;
}

function sanitizeFilename(name: string): string {
  const normalized = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
  return normalized || "feladat";
}

export function generateTaskIcsContent(
  task: TaskItem,
  todayKey: string = getTodayKey(),
): string {
  const startDateKey = getEffectiveDueDate(task, todayKey);
  const endDateKey = addDaysToDateKey(startDateKey, 1);
  const rrule = buildRRule(task, todayKey);

  const descriptionParts: string[] = [];
  if (task.category) {
    descriptionParts.push(`Életterület: ${task.category}`);
  }
  if (task.reminderNote?.trim()) {
    descriptionParts.push(`Emlékeztető: ${task.reminderNote.trim()}`);
  }
  if (task.steps.length > 0) {
    descriptionParts.push(
      "Mikro-lépések:\n" +
        task.steps.map((s, idx) => `${idx + 1}. ${s.title} (${s.minutes} perc)`).join("\n"),
    );
  }
  const description = descriptionParts.join("\n\n");

  const hasTime = Boolean(task.dueTime && /^\d{2}:\d{2}$/.test(task.dueTime));
  const [dueHour, dueMin] = hasTime ? (task.dueTime as string).split(":") : ["00", "00"];
  const startDateTime = `${formatIcsDate(startDateKey)}T${dueHour}${dueMin}00`;
  const endHourNum = (parseInt(dueHour, 10) + 1) % 24;
  const endDateKeyForTime =
    parseInt(dueHour, 10) === 23 ? addDaysToDateKey(startDateKey, 1) : startDateKey;
  const endDateTime = `${formatIcsDate(endDateKeyForTime)}T${String(endHourNum).padStart(2, "0")}${dueMin}00`;

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//CsakEgy//ADHD Fokusz//HU",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${task.id}@csakegy.app`,
    `DTSTAMP:${formatIcsUtcTimestamp(new Date())}`,
    hasTime ? `DTSTART:${startDateTime}` : `DTSTART;VALUE=DATE:${formatIcsDate(startDateKey)}`,
    hasTime ? `DTEND:${endDateTime}` : `DTEND;VALUE=DATE:${formatIcsDate(endDateKey)}`,
    `SUMMARY:${escapeIcsText(task.title)}`,
  ];

  if (description) {
    lines.push(`DESCRIPTION:${escapeIcsText(description)}`);
  }

  if (rrule) {
    lines.push(`RRULE:${rrule}`);
  }

  lines.push("END:VEVENT", "END:VCALENDAR");

  return lines.join("\r\n") + "\r\n";
}

export function downloadTaskIcs(task: TaskItem): void {
  const content = generateTaskIcsContent(task);
  const blob = new Blob([content], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);

  const link = document.createElement("a");
  link.href = url;
  link.download = `${sanitizeFilename(task.title)}.ics`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);

  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 1000);
}
