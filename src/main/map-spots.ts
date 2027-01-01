import { hasLooseLoot } from "../../tarkov-api.mjs";
import type { Boss, Extract, ItemInfo, ItemPicture, MapSpots, Named, Position } from "../shared/types";

/** Parts of tarkov.dev's "maps", "maps_en", "items" and "tasks" data. */
export interface MapData {
  maps: Record<string, any>;
  names: Record<string, string>;
  wikiLinks: Record<string, string>;
  pictures: Record<string, ItemPicture>;
  goons: MapSpots["goons"];
  /** False when tarkov.dev lists no loose spawns at all, which says nothing about where items are. */
  spawnsKnown: boolean;
  /** When the loose spawns come from an older copy: when that was saved. */
  spawnsFrom?: number;
}

/** In metres. Named places such as Stronghold fit in this. "Any scav spawn" on a large map does not, and gets no marker. */
const MAX_PLACE_RADIUS = 250;
/** tarkov.dev uses this time for enemies that something in the raid sets off. */
const NO_FIXED_TIME = 9999;
const SIDES = ["pmc", "scav", "shared"] as const;

/** Keeps only what findSpots needs. The full data takes over 100 MB of memory. */
export function keepMapData(
  { maps, mobs = {}, goonReports = [], looseLootFrom }: Record<string, any>,
  names: Record<string, string>,
  items: Record<string, any>,
  itemNames: Record<string, string> = {},
): MapData {
  const [latest] = [...goonReports].sort((a: any, b: any) => b.timestamp - a.timestamp);
  return {
    maps: Object.fromEntries(
      Object.values<any>(maps).map(({ id, name, normalizedName, scenePath, locks, lootLoose = [], extracts = [], bosses = [] }) => [
        id,
        {
          id,
          name,
          normalizedName,
          scenePath,
          locks,
          lootLoose,
          extracts: extracts.map(({ name: key, faction, transferItem, position }: any): Extract => {
            const cost = transferItem && (itemNames[items[transferItem.item]?.name] ?? "an item");
            return {
              name: names[key] ?? key,
              side: SIDES.find((side) => side === faction) ?? "",
              cost: transferItem?.count > 1 ? `${transferItem.count.toLocaleString("en")}× ${cost}` : (cost ?? ""),
              position,
            };
          }),
          bosses: findBosses(bosses, mobs, names),
        },
      ]),
    ),
    names,
    wikiLinks: Object.fromEntries(Object.entries(items).flatMap(([id, item]) => (item.wikiLink ? [[id, item.wikiLink]] : []))),
    pictures: Object.fromEntries(
      Object.entries(items).flatMap(([id, { gridImageLink: url, width, height }]) => (url ? [[id, { url, width: width ?? 1, height: height ?? 1 }]] : [])),
    ),
    goons: latest && maps[latest.map] ? { map: names[maps[latest.map].name] ?? maps[latest.map].normalizedName, time: Number(latest.timestamp) } : null,
    spawnsKnown: hasLooseLoot({ maps }),
    spawnsFrom: looseLootFrom,
  };
}

/** Bosses and cultists, most likely first. Leaves out raiders, patrols and other groups. */
function findBosses(spawns: any[], mobs: Record<string, any>, names: Record<string, string>): Boss[] {
  const bosses = new Map<string, Boss>();
  for (const { mob: id, spawnChance, spawnTime, spawnLocations } of spawns) {
    if (!/^(boss|sectantPriest)/.test(id)) continue;
    const { name = id, imagePortraitLink: portrait = "" } = mobs[id] ?? {};
    const boss: Boss = bosses.get(id) ?? { id, name: (names[name] ?? name).replace(/\s+/g, " "), portrait, chance: 0, after: 0, places: [] };
    bosses.set(id, boss);
    boss.chance = Math.max(boss.chance, spawnChance);
    if (spawnTime > 0 && spawnTime < NO_FIXED_TIME) boss.after = spawnTime;
    for (const place of spawnLocations) {
      const placeName = names[place.name] ?? place.name;
      if (!boss.places.some((known) => known.name === placeName))
        boss.places.push({ name: placeName, chance: place.chance, position: middle(place.positions ?? []) });
    }
  }
  return [...bosses.values()].sort((a, b) => b.chance - a.chance);
}

/** The most central of the real spawn points, or null when they are spread over the map. */
function middle(points: Position[]): Position | null {
  const distance = (a: Position, b: Position) => Math.hypot(a.x - b.x, a.z - b.z);
  const total = (from: Position) => points.reduce((sum, point) => sum + distance(from, point), 0);
  const [centre] = [...points].sort((a, b) => total(a) - total(b));
  return centre && points.every((point) => distance(point, centre) <= MAX_PLACE_RADIUS) ? centre : null;
}

const mapName = ({ names }: MapData, map: any): Named => ({ id: map.id, name: names[map.name] ?? map.normalizedName });

/** The map that belongs to a scene file from the game log. */
export function findMapByScene(data: MapData, scene: string): Named | null {
  const map = Object.values(data.maps).find(({ scenePath }) => scenePath?.toLowerCase() === scene.toLowerCase());
  return map ? mapName(data, map) : null;
}

/** Maps where any of the given items lies around loose. Null when that is not known. */
export function findItemMaps(data: MapData, itemIds: string[]): Named[] | null {
  if (!data.spawnsKnown) return null;
  const wanted = new Set(itemIds);
  return Object.values(data.maps)
    .filter((map) => map.lootLoose.some((spot: any) => spot.items.some((id: string) => wanted.has(id))))
    .map((map) => mapName(data, map));
}

/** Everything to show on one map, with the doors and loose spawns of the given items. Only what tarkov.dev lists: nothing is guessed. */
export function findSpots(data: MapData, mapId: string, itemIds: string[]): MapSpots | null {
  const { maps, goons, spawnsKnown } = data;
  const map = maps[mapId];
  if (!map) return null;
  const wanted = new Set(itemIds);

  const elsewhere: Record<string, string[]> = {};
  for (const other of Object.values(maps)) {
    if (other.id === mapId) continue;
    const loose = new Set<string>(other.lootLoose.flatMap((spot: any) => spot.items));
    for (const id of wanted) if (loose.has(id)) (elsewhere[id] ??= []).push(mapName(data, other).name);
  }

  return {
    mapId,
    mapName: map.normalizedName,
    locks: map.locks
      .filter((lock: any) => wanted.has(lock.key))
      .map((lock: any) => ({ keyId: lock.key, type: lock.lockType, needsPower: Boolean(lock.needsPower), position: lock.position })),
    spawns: map.lootLoose.flatMap((spot: any) =>
      spot.items.filter((id: string) => wanted.has(id)).map((itemId: string) => ({ itemId, position: spot.position })),
    ),
    spawnsKnown,
    elsewhere,
    ...findItemInfo(data, itemIds),
    extracts: map.extracts,
    bosses: map.bosses,
    goons,
  };
}

export const findItemInfo = ({ pictures, wikiLinks }: MapData, itemIds: string[]): ItemInfo => ({
  pictures: pick(pictures, itemIds),
  wikiLinks: pick(wikiLinks, itemIds),
});

const pick = <T>(source: Record<string, T>, ids: string[]): Record<string, T> =>
  Object.fromEntries(ids.flatMap((id) => (source[id] ? [[id, source[id]]] : [])));
