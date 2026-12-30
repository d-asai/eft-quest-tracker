import { ICON_SIZES, MODES, type ManualStatus, type Mode } from "../shared/types";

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

export function asSearch(value: unknown): string {
  if (typeof value !== "string" || !value.trim() || value.length > 200) throw new Error("Invalid search");
  return value.trim();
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

/** One PNG for each icon size, in that order. */
export function asIconPictures(value: unknown): Uint8Array[] {
  if (!Array.isArray(value) || value.length !== ICON_SIZES.length) throw new Error("Invalid icon");
  return value.map((png, index) => {
    if (!(png instanceof Uint8Array) || png.length < 33 || png.length > 500_000) throw new Error("Invalid icon");
    const data = Buffer.from(png.buffer, png.byteOffset, png.length);
    const isPng = data.readUInt32BE(0) === 0x89504e47 && data.readUInt32BE(4) === 0x0d0a1a0a;
    if (!isPng || data.readUInt32BE(16) !== ICON_SIZES[index] || data.readUInt32BE(20) !== ICON_SIZES[index]) throw new Error("Invalid icon");
    return data;
  });
}

const LINKS = [
  "https://escapefromtarkov.fandom.com/wiki/",
  "https://tarkov.dev/",
  "https://github.com/the-hideout/tarkov-dev-svg-maps",
  "https://creativecommons.org/licenses/by-nc-sa/4.0/",
  "https://www.fandom.com/licensing",
  "https://github.com/d-asai/eft-quest-tracker/releases/",
];

/** The only pages the app opens, always in the normal browser. */
export function isAllowedLink(url: string): boolean {
  return LINKS.some((link) => url.startsWith(link));
}
