import { matches } from "../shared/search";
import type { ItemUse } from "../shared/types";

/** An item, and what every quest wants it for. */
export interface IndexedItem {
  name: string;
  shortName: string;
  uses: (ItemUse & { questId: string })[];
}

const KIND_OF_TYPE: Record<string, ItemUse["kind"]> = { giveItem: "handIn", findItem: "find", plantItem: "place", useItem: "use", buildWeapon: "build" };

/** Lists every item in the game with the quests that use it. Items without a quest are kept, so that the search can say so. */
export function indexItems(tasks: Map<string, any>, items: Record<string, any>, itemNames: Record<string, string>): IndexedItem[] {
  const index = new Map<string, IndexedItem>();
  for (const [id, item] of Object.entries(items)) {
    const name = itemNames[item.name];
    if (name) index.set(id, { name, shortName: itemNames[item.shortName] ?? "", uses: [] });
  }

  for (const task of tasks.values()) {
    for (const objective of task.objectives) {
      const add = (kind: ItemUse["kind"], wanted: any[] = [], count = 1, others = wanted.length - 1) => {
        const ids = new Set<string>(wanted.flat(2).map((item) => item.id ?? item));
        for (const id of ids) {
          const item = index.get(id);
          if (!item) continue;
          const use = { kind, item: item.name, others, foundInRaid: Boolean(objective.foundInRaid), optional: Boolean(objective.optional) };
          const known = item.uses.find(
            (other) => other.questId === task.id && other.kind === kind && other.others === use.others && other.foundInRaid === use.foundInRaid,
          );
          if (!known) {
            item.uses.push({ ...use, questId: task.id, count, objectiveIds: [objective.id] });
            continue;
          }
          known.objectiveIds.push(objective.id);
          known.optional &&= use.optional;
          if (["handIn", "find", "place", "use"].includes(kind)) known.count += count;
        }
      };

      if (objective.questItem)
        index.set(objective.questItem.id, index.get(objective.questItem.id) ?? { name: objective.questItem.name, shortName: "", uses: [] });
      add("questItem", objective.questItem && [objective.questItem]);
      for (const keys of objective.requiredKeys) add("key", keys);
      add("place", objective.markerItem && [objective.markerItem], objective.count);
      // "Sell any item" objectives have no kind here, because they list nearly every item in the game.
      const kind = KIND_OF_TYPE[objective.type];
      if (kind) add(kind, objective.items, objective.count);
      add("part", objective.containsAll, 1, 0); // All of them are needed, not just one.
      add("weapon", objective.usingWeapon);
      add("weapon", objective.usingWeaponMods);
      add("wear", objective.wearing);
    }
  }

  // Most "find" objectives come with a "hand in" for the same item, which says enough.
  for (const item of index.values()) {
    item.uses = item.uses.filter((use) => use.kind !== "find" || !item.uses.some((other) => other.questId === use.questId && other.kind === "handIn"));
  }
  return [...index.values()];
}

/** The items that match, grouped by the quest that uses them. */
export function findUses(index: IndexedItem[], search: string): { uses: Map<string, ItemUse[]>; unused: string[] } {
  const uses = new Map<string, ItemUse[]>();
  const unused: string[] = [];
  for (const item of index) {
    if (!matches(search, `${item.name} ${item.shortName}`)) continue;
    if (item.uses.length === 0) unused.push(item.name);
    for (const { questId, ...use } of item.uses) uses.set(questId, [...(uses.get(questId) ?? []), use]);
  }
  return { uses, unused };
}
