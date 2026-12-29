import { MODES, type ManualStatus, type Mode } from "../shared/types";

// The window is our own page, but the main process still checks everything it sends.

export function asMode(value: unknown): Mode {
  const mode = MODES.find((name) => name === value);
  if (!mode) throw new Error("Unknown game mode");
  return mode;
}

export function asId(value: unknown): string {
  if (typeof value !== "string" || !/^[0-9a-f]{24}$/.test(value)) throw new Error("Invalid ID");
  return value;
}

export function asIds(value: unknown): string[] {
  if (!Array.isArray(value) || value.length > 5000) throw new Error("Invalid IDs");
  return value.map(asId);
}

export function asManualStatus(value: unknown): ManualStatus | null {
  if (value === null || value === "active" || value === "completed" || value === "removed") return value;
  throw new Error("Invalid quest status");
}

export function asWipeDate(value: unknown): string {
  if (value === "") return "";
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(value) || Number.isNaN(Date.parse(value))) throw new Error("Invalid date");
  return value;
}

/** Checklist entries are named "key:<ids>" or "<map>:marker:<ids>", so they always contain a colon. */
export function asEntries(value: unknown): { id: string; count: number }[] {
  if (!Array.isArray(value) || value.length > 1000) throw new Error("Invalid checklist entries");
  return value.map((entry) => {
    const { id, count } = Object(entry);
    if (typeof id !== "string" || id.length > 10_000 || !/^\w+:[\w:,]+$/.test(id)) throw new Error("Invalid checklist entry");
    if (!Number.isInteger(count) || count < 1) throw new Error("Invalid count");
    return { id, count };
  });
}

const LINKS = [
  "https://escapefromtarkov.fandom.com/wiki/",
  "https://tarkov.dev/",
  "https://github.com/the-hideout/tarkov-dev-svg-maps",
  "https://creativecommons.org/licenses/by-nc-sa/4.0/",
  "https://www.fandom.com/licensing",
];

/** The only pages the app opens, always in the normal browser. */
export function isAllowedLink(url: string): boolean {
  return LINKS.some((link) => url.startsWith(link));
}
