import { isOnMap, type Checklist, type ChecklistEntry } from "./checklist";
import type { MapSpots, Position } from "./types";

export type MarkerKind = "objective" | "questItem" | "door" | "keySpawn" | "itemSpawn" | "extract" | "scavExtract" | "boss";

export interface MapMarker {
  id: string;
  kind: MarkerKind;
  position: Position;
  outline: Position[];
  title: string;
  details: string[];
  /** Checklist entry IDs, questRef() and objectiveRef() of what it belongs to, or extractRef() or bossRef(). Selecting one of these highlights the marker. */
  refs: string[];
}

export const questRef = (questId: string) => `task:${questId}`;
export const objectiveRef = (objectiveId: string) => `objective:${objectiveId}`;

export const extractRef = (index: number) => `extract:${index}`;
export const bossRef = (bossId: string) => `boss:${bossId}`;
export const percent = (chance: number) => `${Math.round(chance * 100)}%`;
export const EXTRACT_SIDES = { pmc: "PMC", scav: "Scav", shared: "PMC and Scav", "": "PMC or Scav not known" };

/** Items that could have loose spawns. Quest items have their own locations. */
export const lootEntries = (list: Checklist): ChecklistEntry[] => [...list.bring, ...list.handIn].filter((entry) => entry.kind !== "questItem");

export function buildMarkers(list: Checklist, spots: MapSpots | null, mapId: string): MapMarker[] {
  const markers = new Map<string, MapMarker>();
  const place = (kind: MarkerKind, position: Position, title: string, details: string[], refs: string[], outline: Position[] = []) => {
    const id = `${kind} ${position.x} ${position.y} ${position.z} ${kind === "objective" ? details.join() : ""}`;
    const known = markers.get(id);
    if (!known) {
      markers.set(id, { id, kind, position, outline, title, details, refs });
      return;
    }
    // Several needed items can spawn at the same spot.
    if (!known.title.split(", ").includes(title)) known.title += `, ${title}`;
    known.details.push(...details.filter((detail) => !known.details.includes(detail)));
    known.refs.push(...refs);
  };

  const entries = [...list.bring, ...list.findHere];
  for (const quest of list.quests) {
    for (const objective of quest.objectives.filter((o) => !o.done && isOnMap(o, mapId))) {
      const users = entries.filter((entry) => entry.kind !== "key" && entry.objectiveIds.includes(objective.id));
      const refs = [questRef(quest.id), objectiveRef(objective.id), ...users.map((entry) => entry.id)];
      for (const zone of objective.zones.filter((z) => z.mapId === mapId)) {
        place("objective", zone.position, quest.name ?? quest.id, [objective.description], refs, zone.outline);
      }
      for (const { position } of objective.locations.filter((l) => l.mapId === mapId)) {
        place("questItem", position, objective.questItem?.name ?? "Quest item", [`Possible location for ${quest.name ?? quest.id}`], refs);
      }
    }
  }

  if (spots?.mapId !== mapId) return [...markers.values()];
  const refsOf = (entry: ChecklistEntry) => [entry.id, ...entry.quests.map((quest) => questRef(quest.id)), ...entry.objectiveIds.map(objectiveRef)];
  const forQuests = (entry: ChecklistEntry) => `For ${entry.quests.map((quest) => quest.name).join(", ")}`;

  for (const entry of list.bring.filter(({ kind }) => kind === "key")) {
    for (const key of entry.items) {
      for (const lock of spots.locks.filter(({ keyId }) => keyId === key.id)) {
        const what = lock.type === "trunk" ? "Locked car boot" : "Locked door";
        place("door", lock.position, key.name, [lock.needsPower ? `${what}, needs power` : what, forQuests(entry)], refsOf(entry));
      }
    }
  }
  for (const entry of lootEntries(list).filter(({ have }) => !have)) {
    const names = new Map(entry.items.map((item) => [item.id, item.name]));
    for (const { itemId, position } of spots.spawns) {
      const name = names.get(itemId);
      if (name) place(entry.kind === "key" ? "keySpawn" : "itemSpawn", position, name, ["May spawn here", forQuests(entry)], refsOf(entry));
    }
  }
  spots.extracts.forEach(({ name, side, cost, position }, index) => {
    place(side === "scav" ? "scavExtract" : "extract", position, name, [EXTRACT_SIDES[side], ...(cost ? [`Costs ${cost}`] : [])], [extractRef(index)]);
  });
  for (const boss of spots.bosses) {
    for (const { name, chance, position } of boss.places) {
      if (position)
        place("boss", position, boss.name, [`${boss.name}: in ${percent(boss.chance)} of raids, then ${percent(chance)} around ${name}`], [bossRef(boss.id)]);
    }
  }
  return [...markers.values()];
}
