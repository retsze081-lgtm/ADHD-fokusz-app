import type { TaskItem } from "../types";

export type NotificationStatus = NotificationPermission | "unsupported";

export function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function getNotificationPermission(): NotificationStatus {
  if (!isNotificationSupported()) return "unsupported";
  return Notification.permission;
}

export async function requestNotificationPermission(): Promise<NotificationStatus> {
  if (!isNotificationSupported()) return "unsupported";
  if (Notification.permission === "granted" || Notification.permission === "denied") {
    return Notification.permission;
  }
  try {
    const result = await Notification.requestPermission();
    return result;
  } catch {
    return Notification.permission;
  }
}

export function sendDueTaskNotification(task: TaskItem): void {
  if (!isNotificationSupported()) return;
  if (Notification.permission !== "granted") return;

  try {
    const title = `⏰ Esedékes feladat: ${task.title}`;
    const bodyParts: string[] = [];
    if (task.dueTime) {
      bodyParts.push(`Időpont: ${task.dueTime}`);
    }
    if (task.reminderNote) {
      bodyParts.push(task.reminderNote);
    }
    bodyParts.push("Kattints a kipipáláshoz vagy 10 perces halasztáshoz!");

    const options: NotificationOptions & { renotify?: boolean } = {
      body: bodyParts.join(" · "),
      tag: `csakegy-due-${task.id}`,
      requireInteraction: true,
      renotify: true,
    };

    const notification = new Notification(title, options);
    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Ignore focus errors inside restricted contexts
      }
      notification.close();
    };
  } catch {
    // Some mobile browsers require ServiceWorkerRegistration.showNotification
  }
}
