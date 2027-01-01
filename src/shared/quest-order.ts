import type { Quest } from "./types";

export type QuestOrder = "recent" | "trader" | "map" | "progress";
export const QUEST_ORDERS: [QuestOrder, string][] = [
  ["recent", "Recently accepted"],
  ["trader", "Trader"],
  ["map", "Map"],
  ["progress", "Progress"],
];

/** Required objectives only. */
export function countDone({ objectives }: Quest): { done: number; total: number } {
  const required = objectives.filter((objective) => !objective.optional);
  return { done: required.filter((objective) => objective.done).length, total: required.length };
}

const share = (quest: Quest) => {
  const { done, total } = countDone(quest);
  return total ? done / total : 0;
};
/** Quests without the wanted name come last. */
const byName = (a: string, b: string) => Number(!a) - Number(!b) || a.localeCompare(b);
const firstMap = (quest: Quest) => quest.maps.map(({ name }) => name).sort()[0] ?? "";

const COMPARE: Record<QuestOrder, (a: Quest, b: Quest) => number> = {
  recent: () => 0,
  trader: (a, b) => byName(a.trader, b.trader),
  map: (a, b) => byName(firstMap(a), firstMap(b)),
  // The quest closest to being finished comes first.
  progress: (a, b) => share(b) - share(a),
};

/** Pinned quests first, then in the chosen order. Equal ones stay as they come, the newest first. */
export function orderQuests(quests: Quest[], order: QuestOrder, pinned: readonly string[]): Quest[] {
  const unpinned = (quest: Quest) => Number(!pinned.includes(quest.id));
  return [...quests].sort((a, b) => unpinned(a) - unpinned(b) || COMPARE[order](a, b) || b.since.localeCompare(a.since));
}
