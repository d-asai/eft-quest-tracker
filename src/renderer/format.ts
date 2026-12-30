import type { ItemUse, Mode, Quest } from "../shared/types";

export const MODE_NAMES: Record<Mode, string> = { regular: "PvP", pve: "PvE", seasonal: "Seasonal" };

/** Where a version is described and can be downloaded. */
export const releaseUrl = (version: string) => `https://github.com/d-asai/eft-quest-tracker/releases/tag/v${version}`;

export function questName(quest: Quest): string {
  return quest.name ?? `Unlisted quest …${quest.id.slice(-6)}`;
}

/** Counts required objectives only. */
export function progress(quest: Quest): string {
  const required = quest.objectives.filter((objective) => !objective.optional);
  return required.length ? `${required.filter((objective) => objective.done).length}/${required.length}` : "";
}

const USES: Record<ItemUse["kind"], string> = {
  key: "Key",
  handIn: "Hand in",
  find: "Find",
  questItem: "Quest item",
  place: "Place",
  use: "Use",
  build: "Build",
  part: "Build with",
  weapon: "Kill with",
  wear: "Wear",
};

/** Such as "Hand in: 3× Salewa first aid kit, or 11 others, found in raid". */
export function describeUse({ kind, item, count, others, foundInRaid, optional }: ItemUse): string {
  const either = others === 0 ? "" : others === 1 ? "or 1 other" : `or ${others} others`;
  return `${USES[kind]}: ${[`${count > 1 ? `${count.toLocaleString("en")}× ` : ""}${item}`, either, foundInRaid && "found in raid", optional && "optional"].filter(Boolean).join(", ")}`;
}

const MAX_COLUMNS = 3;
const MAX_ROWS = 2;
/** How many stash slots to draw an item over. Large items are scaled down so that they fit the panel. */
export function slotSpan(size: { width: number; height: number } = { width: 1, height: 1 }): { columns: number; rows: number } {
  const scale = Math.min(1, MAX_COLUMNS / size.width, MAX_ROWS / size.height);
  return { columns: Math.max(1, Math.round(size.width * scale)), rows: Math.max(1, Math.round(size.height * scale)) };
}
