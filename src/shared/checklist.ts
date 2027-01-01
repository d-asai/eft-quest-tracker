import type { Named, Objective, Packed, Quest } from "./types";

export type EntryKind = "key" | "marker" | "plant" | "use" | "questItem" | "handIn";

export interface ChecklistEntry {
  id: string;
  kind: EntryKind;
  label: string;
  /** Any one of these will do. */
  items: Named[];
  count: number;
  foundInRaid: boolean;
  /** True when only optional objectives ask for it. */
  optional: boolean;
  quests: Named[];
  /** The objectives that ask for it. */
  objectiveIds: string[];
  have: boolean;
}

export interface Checklist {
  /** Keys, markers, and items to plant or use on this map. */
  bring: ChecklistEntry[];
  /** Quest items that are picked up on this map. */
  findHere: ChecklistEntry[];
  /** Items to hand in, wherever they come from. */
  handIn: ChecklistEntry[];
  /** Quests with unfinished objectives on this map. */
  quests: Quest[];
  /** Quests with raid objectives that name no map. */
  anyMap: Quest[];
}

/** Longer lists of alternatives are cut to "A or B or C or 5 others". */
const MAX_NAMED = 3;
const RAID_TYPES = ["shoot", "extract", "visit", "experience"];

export const isOnMap = (objective: Objective, mapId: string) => objective.maps.some((map) => map.id === mapId);
export const isAnyMap = (objective: Objective) => objective.maps.length === 0 && RAID_TYPES.includes(objective.type);

/** What the quests need on one map, or on all maps together when the map is null. */
export function buildChecklist(active: Quest[], mapId: string | null, packed: Record<string, Packed>, wipeDate = ""): Checklist {
  const isHere = (objective: Objective) => mapId === null || isOnMap(objective, mapId);
  const bring = new Entries();
  const findHere = new Entries();
  const handIn = new Entries();
  let keys: ChecklistEntry[] = [];

  for (const quest of active) {
    const open = quest.objectives.filter((objective) => !objective.done);

    for (const objective of open.filter(isHere)) {
      for (const group of objective.requiredKeys) keys = addKey(keys, group, quest, objective);
      const add = (kind: EntryKind, items: Named[]) => bring.add(`${mapId ?? objective.maps[0]?.id ?? ""}:${kind}`, kind, items, objective.count, quest, objective);
      if (objective.markerItem) add("marker", [objective.markerItem]);
      if (objective.type === "plantItem") add("plant", objective.items);
      if (objective.type === "useItem") add("use", objective.items);
      if (objective.type === "findQuestItem" && objective.questItem && !handedIn(quest, objective)) {
        findHere.add("quest", "questItem", [objective.questItem], 1, quest, objective);
      }
      // An item that still has to be found cannot be brought along.
      if (objective.type === "plantQuestItem" && objective.questItem && !stillToFind(quest, objective.questItem)) {
        add("plant", [objective.questItem]);
      }
    }

    for (const objective of open) {
      const kind = objective.foundInRaid ? "fir" : "any";
      if (objective.type === "giveItem" || objective.type === "buildWeapon") {
        handIn.add(kind, "handIn", objective.items, objective.count, quest, objective);
      } else if (objective.type === "giveQuestItem" && objective.questItem && !stillToFind(quest, objective.questItem)) {
        handIn.add("quest", "questItem", [objective.questItem], 1, quest, objective);
      }
    }
  }

  // Most "find" objectives have a matching "hand over", which already covers them. The rest only need the
  // item to be obtained, so the ones being handed in count for them too. That is why they come last.
  for (const quest of active) {
    for (const objective of quest.objectives.filter((o) => o.type === "findItem" && !o.done)) {
      if (quest.objectives.some((other) => other.type === "giveItem" && sameItems(other, objective))) continue;
      handIn.add(objective.foundInRaid ? "fir" : "any", "handIn", objective.items, objective.count, quest, objective, Math.max);
    }
  }

  const finish = (entries: ChecklistEntry[]) =>
    entries
      .map((entry) => ({ ...entry, have: isPacked(entry, active, packed[entry.id], wipeDate) }))
      .sort((a, b) => Number(a.optional) - Number(b.optional));
  return {
    bring: finish([...keys, ...bring.list()]),
    findHere: finish(findHere.list()),
    handIn: finish(handIn.list()),
    quests: active.filter((quest) => quest.objectives.some((o) => !o.done && isHere(o))),
    anyMap: active.filter((quest) => quest.objectives.some((o) => !o.done && isAnyMap(o))),
  };
}

const sum = (a: number, b: number) => a + b;

/** Combines what different objectives need of the same items. */
class Entries {
  #entries = new Map<string, ChecklistEntry>();

  add(prefix: string, kind: EntryKind, items: Named[], count: number, quest: Quest, objective: Objective, combine = sum): void {
    const entry = newEntry(prefix, kind, items, count, quest, objective);
    const known = this.#entries.get(entry.id);
    if (!known) {
      this.#entries.set(entry.id, entry);
      return;
    }
    known.count = combine(known.count, count);
    credit(known, entry);
  }

  list(): ChecklistEntry[] {
    return [...this.#entries.values()];
  }
}

/** A key is not used up, so one is enough for every quest that accepts it. */
function addKey(keys: ChecklistEntry[], group: Named[], quest: Quest, objective: Objective): ChecklistEntry[] {
  const added = newEntry("key", "key", group, 1, quest, objective);
  // Needing "A" also covers "A or B", but an optional key cannot stand in for a required one.
  const covers = (a: ChecklistEntry, b: ChecklistEntry) =>
    a.items.every((key) => b.items.some((other) => other.id === key.id)) && (a.id === b.id || !a.optional || b.optional);

  const covering = keys.find((entry) => covers(entry, added));
  if (covering) {
    credit(covering, added);
    return keys;
  }
  const covered = keys.filter((entry) => covers(added, entry));
  for (const entry of covered) credit(added, entry);
  return [...keys.filter((entry) => !covered.includes(entry)), added];
}

function newEntry(prefix: string, kind: EntryKind, items: Named[], count: number, quest: Quest, objective: Objective): ChecklistEntry {
  const ids = items.map((item) => item.id).sort();
  const names = items.slice(0, MAX_NAMED).map((item) => item.name);
  if (items.length > MAX_NAMED) names.push(items.length === MAX_NAMED + 1 ? "1 other" : `${items.length - MAX_NAMED} others`);
  return {
    id: `${prefix}:${ids.join(",")}`,
    kind,
    label: names.join(" or "),
    items,
    count,
    foundInRaid: objective.foundInRaid,
    optional: objective.optional,
    quests: [{ id: quest.id, name: quest.name ?? quest.id }],
    objectiveIds: [objective.id],
    have: false,
  };
}

/** Records that `entry` also serves the quests of `other`. */
function credit(entry: ChecklistEntry, other: ChecklistEntry): void {
  entry.optional &&= other.optional;
  entry.objectiveIds.push(...other.objectiveIds);
  for (const quest of other.quests) if (!entry.quests.some(({ id }) => id === quest.id)) entry.quests.push(quest);
}

/** Keys stay ticked. Anything that gets used up or handed in must be ticked again for a newer quest or a higher count. */
function isPacked(entry: ChecklistEntry, active: Quest[], packed: Packed | undefined, wipeDate: string): boolean {
  if (!packed || packed.time < wipeDate || packed.count < entry.count) return false;
  if (entry.kind === "key") return true;
  return active.every((quest) => !entry.quests.some(({ id }) => id === quest.id) || packed.time >= quest.since);
}

const sameItems = (a: Objective, b: Objective) => itemIds(a) === itemIds(b);
const itemIds = (objective: Objective) => objective.items.map((item) => item.id).sort().join();

const stillToFind = (quest: Quest, item: Named) =>
  quest.objectives.some((o) => o.type === "findQuestItem" && !o.done && o.questItem?.id === item.id && !handedIn(quest, o));

const handedIn = (quest: Quest, find: Objective) =>
  quest.objectives.some((o) => o.type === "giveQuestItem" && o.done && o.questItem?.id === find.questItem?.id);
