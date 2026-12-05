/**
 * Local daily reading-time & streak tracker (`lemniscate:reading-log:v1`).
 * Automatically cleared on full-device erasure via the `lemniscate:` prefix sweep.
 */

import { queueCloudReadingLog } from "./cloud-sync";

const LOG_KEY = "lemniscate:reading-log:v1";

/** Map of YYYY-MM-DD -> elapsed reading seconds on that day. */
export type ReadingLog = Record<string, number>;

export function dateIso(d: Date = new Date()): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function loadReadingLog(): ReadingLog {
  try {
    const raw = localStorage.getItem(LOG_KEY);
    if (!raw) return {};
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: ReadingLog = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (/^\d{4}-\d{2}-\d{2}$/.test(k) && typeof v === "number" && v > 0) {
        out[k] = v;
      }
    }
    return out;
  } catch {
    return {};
  }
}

export function addReadingSeconds(seconds: number, now = new Date()): ReadingLog {
  if (seconds <= 0) return loadReadingLog();
  const log = loadReadingLog();
  const key = dateIso(now);
  log[key] = Math.round((log[key] ?? 0) + seconds);
  // Keep only the last 120 days so storage stays tiny
  const keys = Object.keys(log).sort();
  if (keys.length > 120) {
    for (const old of keys.slice(0, keys.length - 120)) delete log[old];
  }
  try {
    localStorage.setItem(LOG_KEY, JSON.stringify(log));
  } catch {
    /* storage full */
  }
  queueCloudReadingLog(key, log[key] ?? 0);
  return log;
}

export function readingSummary(
  dailyGoalMinutes: number,
  log: ReadingLog = loadReadingLog(),
  now = new Date(),
): {
  todayMinutes: number;
  goalPct: number;
  streakDays: number;
  weekMinutes: number;
} {
  const todayKey = dateIso(now);
  const todayMinutes = Math.round((log[todayKey] ?? 0) / 60);
  const goalPct =
    dailyGoalMinutes > 0
      ? Math.min(100, Math.round((todayMinutes / dailyGoalMinutes) * 100))
      : 0;

  // Week total (last 7 calendar days)
  let weekSeconds = 0;
  for (let i = 0; i < 7; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    weekSeconds += log[dateIso(d)] ?? 0;
  }

  // Consecutive days with >= 1 minute logged (starting today, or yesterday if today not started yet)
  let streakDays = 0;
  const startOffset = (log[todayKey] ?? 0) >= 60 ? 0 : 1;
  for (let i = startOffset; i < 120; i++) {
    const d = new Date(now);
    d.setDate(now.getDate() - i);
    if ((log[dateIso(d)] ?? 0) >= 60) streakDays++;
    else break;
  }

  return {
    todayMinutes,
    goalPct,
    streakDays,
    weekMinutes: Math.round(weekSeconds / 60),
  };
}
