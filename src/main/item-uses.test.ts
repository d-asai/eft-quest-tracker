import { expect, test } from "vitest";
import { matches } from "../shared/search";
import { findUses, indexItems } from "./item-uses";

const items = Object.fromEntries(
  ["dorm", "salewa", "ifak", "marker", "gun", "sight", "junk"].map((id) => [id, { name: `${id} Name`, shortName: `${id} ShortName` }]),
);
const itemNames = {
  "dorm Name": "Dorm room 114 key",
  "dorm ShortName": "Dorm 114",
  "salewa Name": "Salewa first aid kit",
  "salewa ShortName": "Salewa",
  "ifak Name": "IFAK individual first aid kit",
  "ifak ShortName": "IFAK",
  "marker Name": "MS2000 Marker",
  "marker ShortName": "MS2000",
  "gun Name": "AKM rifle",
  "sight Name": "Reflex sight",
  "junk Name": "Dorm room 999 key",
};
const objective = (id: string, type: string, rest: object) => ({ id, type, count: 1, maps: [], items: [], requiredKeys: [], ...rest });
const quests = [
  {
    id: "supplies",
    objectives: [
      objective("find", "findItem", { items: [{ id: "salewa" }], count: 3, foundInRaid: true }),
      objective("give", "giveItem", { items: [{ id: "salewa" }], count: 3, foundInRaid: true }),
      objective("give-any", "giveItem", { items: [{ id: "salewa" }, { id: "ifak" }], count: 5 }),
      objective("sell", "sellItem", { items: [{ id: "junk" }] }),
    ],
  },
  {
    id: "dorms",
    objectives: [
      objective("open", "visit", { requiredKeys: [[{ id: "dorm" }]] }),
      objective("open-again", "findQuestItem", { requiredKeys: [[{ id: "dorm" }]], questItem: { id: "folder", name: "Secret folder" }, optional: true }),
      objective("mark-1", "mark", { markerItem: { id: "marker" } }),
      objective("mark-2", "mark", { markerItem: { id: "marker" } }),
    ],
  },
  {
    id: "gunsmith",
    objectives: [
      objective("build", "buildWeapon", { items: [{ id: "gun" }], containsAll: ["sight", "marker"] }),
      objective("kill", "shoot", { usingWeapon: ["gun"], count: 20 }),
    ],
  },
];
const index = indexItems(new Map(quests.map((quest) => [quest.id, quest])), items, itemNames);
const search = (text: string) => {
  const { uses, unused } = findUses(index, text);
  return {
    uses: Object.fromEntries([...uses].map(([quest, list]) => [quest, list.map((use) => `${use.kind} ${use.count} ${use.item} +${use.others}`)])),
    unused,
  };
};

test("finds words in any order", () => {
  expect(matches("dorm 114", "Dorm room 114 key")).toBe(true);
  expect(matches("KEY dorm", "Dorm room 114 key")).toBe(true);
  expect(matches("dorm 115", "Dorm room 114 key")).toBe(false);
  expect(matches("", "anything")).toBe(true);
});

test("finds the quests that use an item, once for every purpose", () => {
  expect(search("dorm 114")).toEqual({ uses: { dorms: ["key 1 Dorm room 114 key +0"] }, unused: [] });
  expect(search("ms2000").uses).toEqual({ dorms: ["place 2 MS2000 Marker +0"], gunsmith: ["part 1 MS2000 Marker +0"] });
  expect(search("secret folder").uses).toEqual({ dorms: ["questItem 1 Secret folder +0"] });
  expect(search("salewa").uses).toEqual({ supplies: ["handIn 3 Salewa first aid kit +0", "handIn 5 Salewa first aid kit +1"] });
  expect(search("akm").uses).toEqual({ gunsmith: ["build 1 AKM rifle +0", "weapon 1 AKM rifle +0"] });
  expect(search("reflex").uses).toEqual({ gunsmith: ["part 1 Reflex sight +0"] });
});

test("an optional use that is also required counts as required", () => {
  const [use] = findUses(index, "dorm 114").uses.get("dorms")!;
  expect(use).toMatchObject({ optional: false, objectiveIds: ["open", "open-again"] });
});

test("says which items no quest uses, not counting quests to sell anything", () => {
  expect(search("dorm 999")).toEqual({ uses: {}, unused: ["Dorm room 999 key"] });
  expect(search("no such thing")).toEqual({ uses: {}, unused: [] });
});
