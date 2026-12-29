import { expect, test } from "vitest";
import { findItemMaps, findSpots, keepMapData } from "../main/map-spots";
import { buildChecklist } from "./checklist";
import { buildMarkers, questRef } from "./markers";
import type { Objective, Quest } from "./types";

const at = (x: number) => ({ x, y: 0, z: 0 });
const customs = { id: "customs", name: "Customs" };
const key = { id: "k1", name: "Key 1" };
const salewa = { id: "i1", name: "Salewa" };
const objective = (fields: Partial<Objective>): Objective => ({
  id: "o", type: "visit", description: "", optional: false, count: 1, maps: [customs], items: [], requiredKeys: [],
  markerItem: null, questItem: null, foundInRaid: false, zones: [], locations: [], done: false, ...fields,
});
const quest: Quest = {
  id: "q", name: "Quest", trader: "", traderImage: "", image: "", wikiLink: "", maps: [customs], status: "active", manual: false, since: "2026-12-10",
  objectives: [
    objective({ id: "mark", description: "Mark it", markerItem: { id: "m1", name: "Marker" }, zones: [{ mapId: "customs", position: at(1), outline: [at(0), at(2)] }, { mapId: "woods", position: at(9), outline: [] }] }),
    objective({ id: "find", type: "findQuestItem", questItem: { id: "x1", name: "Folder" }, requiredKeys: [[key]], locations: [{ mapId: "customs", position: at(3) }, { mapId: "customs", position: at(4) }] }),
    objective({ id: "give", type: "giveItem", maps: [], items: [salewa] }),
    objective({ id: "done", zones: [{ mapId: "customs", position: at(5), outline: [] }], done: true }),
  ],
};
const data = keepMapData(
  {
    customs: {
      id: "customs", name: "customs Name", normalizedName: "customs",
      locks: [{ key: "k1", lockType: "door", needsPower: false, position: at(6) }, { key: "other", lockType: "door", position: at(7) }],
      lootLoose: [{ position: at(8), items: ["i1", "k1", "junk"] }],
    },
    woods: { id: "woods", name: "woods Name", normalizedName: "woods", locks: [], lootLoose: [{ position: at(1), items: ["k1"] }] },
  },
  { "woods Name": "Woods" },
  { k1: { wikiLink: "https://escapefromtarkov.fandom.com/wiki/Key_1" }, i1: { wikiLink: null, gridImageLink: "https://assets.tarkov.dev/i1.webp", width: 1, height: 2 } },
);
const spots = findSpots(data, "customs", ["k1", "i1"])!;

test("finds only the doors and spawns of the asked-for items", () => {
  expect(spots.locks.map((lock) => lock.keyId)).toEqual(["k1"]);
  expect(spots.spawns.map((spawn) => spawn.itemId)).toEqual(["i1", "k1"]);
  expect(spots.elsewhere).toEqual({ k1: ["Woods"] });
  expect(spots.wikiLinks).toEqual({ k1: "https://escapefromtarkov.fandom.com/wiki/Key_1" });
  expect(spots.pictures).toEqual({ i1: { url: "https://assets.tarkov.dev/i1.webp", width: 1, height: 2 } });
  expect(findSpots(data, "missing", ["k1"])).toBeNull();
  expect(findItemMaps(data, ["k1"]).map((map) => map.id)).toEqual(["customs", "woods"]);
  expect(findItemMaps(data, ["x"])).toEqual([]);
});

test("places every kind of marker on this map and leaves finished objectives out", () => {
  const markers = buildMarkers(buildChecklist([quest], "customs", {}), spots, "customs");
  expect(markers.map((m) => [m.kind, m.position.x, m.title])).toEqual([
    ["objective", 1, "Quest"],
    ["questItem", 3, "Folder"],
    ["questItem", 4, "Folder"],
    ["door", 6, "Key 1"],
    ["keySpawn", 8, "Key 1"],
    ["itemSpawn", 8, "Salewa"],
  ]);
});

test("a checklist entry leads to its own markers", () => {
  const list = buildChecklist([quest], "customs", {});
  const markers = buildMarkers(list, spots, "customs");
  const kinds = (ref: string) => markers.filter((m) => m.refs.includes(ref)).map((m) => m.kind);
  const entry = (label: string) => [...list.bring, ...list.findHere, ...list.handIn].find((e) => e.label === label)!.id;
  expect(kinds(entry("Marker"))).toEqual(["objective"]);
  expect(kinds(entry("Folder"))).toEqual(["questItem", "questItem"]);
  expect(kinds(entry("Key 1"))).toEqual(["door", "keySpawn"]);
  expect(kinds(entry("Salewa"))).toEqual(["itemSpawn"]);
  expect(kinds(questRef("q"))).toEqual(["objective", "questItem", "questItem", "door", "keySpawn", "itemSpawn"]);
});

test("keys you have keep their door but lose their spawns", () => {
  const id = "key:k1";
  const list = buildChecklist([quest], "customs", { [id]: { count: 1, time: "2026-12-11" } });
  expect(buildMarkers(list, spots, "customs").filter((m) => m.refs.includes(id)).map((m) => m.kind)).toEqual(["door"]);
});

test("spots of another map are not used", () => {
  expect(buildMarkers(buildChecklist([quest], "customs", {}), { ...spots, mapId: "woods" }, "customs").some((m) => m.kind === "door")).toBe(false);
});
