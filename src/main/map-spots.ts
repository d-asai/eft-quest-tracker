import type { ItemPicture, MapSpots, Named } from "../shared/types";

/** Parts of tarkov.dev's "maps", "maps_en", "items" and "tasks" data. */
export interface MapData {
  maps: Record<string, any>;
  names: Record<string, string>;
  wikiLinks: Record<string, string>;
  pictures: Record<string, ItemPicture>;
}

/** Keeps only what findSpots needs. The full data takes over 100 MB of memory. */
export function keepMapData(maps: Record<string, any>, names: Record<string, string>, items: Record<string, any>): MapData {
  return {
    maps: Object.fromEntries(
      Object.values(maps).map(({ id, name, normalizedName, locks, lootLoose }) => [id, { id, name, normalizedName, locks, lootLoose }]),
    ),
    names,
    wikiLinks: Object.fromEntries(Object.entries(items).flatMap(([id, item]) => (item.wikiLink ? [[id, item.wikiLink]] : []))),
    pictures: Object.fromEntries(
      Object.entries(items).flatMap(([id, { gridImageLink: url, width, height }]) => (url ? [[id, { url, width: width ?? 1, height: height ?? 1 }]] : [])),
    ),
  };
}

/** Maps where any of the given items lies around loose. */
export function findItemMaps({ maps, names }: MapData, itemIds: string[]): Named[] {
  const wanted = new Set(itemIds);
  return Object.values(maps)
    .filter((map) => map.lootLoose.some((spot: any) => spot.items.some((id: string) => wanted.has(id))))
    .map((map) => ({ id: map.id, name: names[map.name] ?? map.normalizedName }));
}

/** Locked doors and loose spawns of the given items. Only what tarkov.dev lists: nothing is guessed. */
export function findSpots({ maps, names, wikiLinks, pictures }: MapData, mapId: string, itemIds: string[]): MapSpots | null {
  const map = maps[mapId];
  if (!map) return null;
  const wanted = new Set(itemIds);

  const elsewhere: Record<string, string[]> = {};
  for (const other of Object.values(maps)) {
    if (other.id === mapId) continue;
    const loose = new Set<string>(other.lootLoose.flatMap((spot: any) => spot.items));
    for (const id of wanted) if (loose.has(id)) (elsewhere[id] ??= []).push(names[other.name] ?? other.normalizedName);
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
    elsewhere,
    wikiLinks: pick(wikiLinks, itemIds),
    pictures: pick(pictures, itemIds),
  };
}

const pick = <T>(source: Record<string, T>, ids: string[]): Record<string, T> =>
  Object.fromEntries(ids.flatMap((id) => (source[id] ? [[id, source[id]]] : [])));
