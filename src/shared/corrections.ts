import type { ManualStatus, QuestStatus } from "./types";

/** Times are local "YYYY-MM-DD HH:MM:SS.mmm", like the game logs, so they compare as text. */
export interface LogEntry {
  status: "started" | "failed" | "finished";
  time: string;
}
export interface ManualEntry {
  status: ManualStatus;
  time: string;
}
export interface Resolved {
  status: QuestStatus;
  manual: boolean;
  time: string;
}

const FROM_LOG = { started: "active", failed: "failed", finished: "completed" } as const;

export function localTime(date = new Date()): string {
  const pad = (value: number, length = 2) => String(value).padStart(length, "0");
  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ` +
    `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(date.getMilliseconds(), 3)}`
  );
}

/** The newer of the log event and the manual correction wins. Anything before the wipe date is ignored. */
export function resolveQuest(log: LogEntry | undefined, manual: ManualEntry | undefined, wipeDate = ""): Resolved | null {
  const logged = log && log.time >= wipeDate ? log : undefined;
  const corrected = manual && manual.time >= wipeDate ? manual : undefined;
  if (corrected && (!logged || corrected.time >= logged.time)) {
    return { status: corrected.status, manual: true, time: corrected.time };
  }
  return logged ? { status: FROM_LOG[logged.status], manual: false, time: logged.time } : null;
}

/** A tick counts until the quest is started again in the log or the wipe date passes it. */
export function isTicked(tickedAt: string | undefined, log: LogEntry | undefined, wipeDate = ""): boolean {
  if (!tickedAt || tickedAt < wipeDate) return false;
  return log?.status !== "started" || tickedAt >= log.time;
}
