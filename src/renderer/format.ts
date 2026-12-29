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
