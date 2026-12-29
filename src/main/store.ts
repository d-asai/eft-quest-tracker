import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from "node:fs";
import path from "node:path";
import type { ManualEntry } from "../shared/corrections";
import type { Mode, Packed } from "../shared/types";

export interface ModeData {
  wipeDate: string;
  quests: Record<string, ManualEntry>;
  /** Quest ID, then objective ID, then the time it was ticked. */
  objectives: Record<string, Record<string, string>>;
  /** Checklist ticks by entry ID. */
  packed: Record<string, Packed>;
}
export interface SavedData {
  logsDir: string;
  modes: Record<Mode, ModeData>;
}

const emptyMode = (): ModeData => ({ wipeDate: "", quests: {}, objectives: {}, packed: {} });

/** Settings and manual corrections, kept in one JSON file on this PC. */
export class Store {
  data: SavedData = { logsDir: "", modes: { regular: emptyMode(), pve: emptyMode(), seasonal: emptyMode() } };
  /** Set when the saved file could not be read and was put aside. */
  damagedCopy: string | null = null;

  constructor(private readonly file: string) {
    if (!existsSync(file)) return;
    try {
      const saved = JSON.parse(readFileSync(file, "utf8")) as Partial<SavedData>;
      this.data.logsDir = saved.logsDir ?? "";
      for (const mode of ["regular", "pve", "seasonal"] as const) {
        this.data.modes[mode] = { ...emptyMode(), ...saved.modes?.[mode] };
      }
    } catch {
      // Keep the unreadable file, so saving again does not destroy someone's corrections.
      this.damagedCopy = `${file}.damaged-${Date.now()}`;
      renameSync(file, this.damagedCopy);
    }
  }

  /** Changes the data and saves it. Written to a temporary name first, so a crash cannot leave half a file. */
  update(change: (data: SavedData) => void): void {
    change(this.data);
    mkdirSync(path.dirname(this.file), { recursive: true });
    const temporary = `${this.file}.tmp`;
    writeFileSync(temporary, JSON.stringify(this.data, null, 2));
    renameSync(temporary, this.file);
  }
}
