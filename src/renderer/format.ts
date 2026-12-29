import type { Mode, Quest } from "../shared/types";

export const MODE_NAMES: Record<Mode, string> = { regular: "PvP", pve: "PvE", seasonal: "Seasonal" };

export function questName(quest: Quest): string {
  return quest.name ?? `Unlisted quest …${quest.id.slice(-6)}`;
}

/** Counts required objectives only. */
export function progress(quest: Quest): string {
  const required = quest.objectives.filter((objective) => !objective.optional);
  return required.length ? `${required.filter((objective) => objective.done).length}/${required.length}` : "";
}

const MAX_COLUMNS = 3;
const MAX_ROWS = 2;
/** How many stash slots to draw an item over. Large items are scaled down so that they fit the panel. */
export function slotSpan(size: { width: number; height: number } = { width: 1, height: 1 }): { columns: number; rows: number } {
  const scale = Math.min(1, MAX_COLUMNS / size.width, MAX_ROWS / size.height);
  return { columns: Math.max(1, Math.round(size.width * scale)), rows: Math.max(1, Math.round(size.height * scale)) };
}
