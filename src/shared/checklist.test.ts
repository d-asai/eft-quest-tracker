import { expect, test } from "vitest";
import { buildChecklist, type ChecklistEntry } from "./checklist";
import type { Named, Objective, Quest } from "./types";

const named = (name: string): Named => ({ id: name.toLowerCase().replaceAll(" ", "_"), name });
const CUSTOMS = named("Customs");
const WOODS = named("Woods");
const MARKER = named("Marker");

const objective = (type: string, fields: Partial<Objective> = {}): Objective => ({
  id: `${type}-${Math.random()}`,
  type,
  description: `${type} text`,
  optional: false,
  count: 1,
  maps: [],
  items: [],
  requiredKeys: [],
  markerItem: null,
  questItem: null,
  foundInRaid: false,
  zones: [],
  locations: [],
  done: false,
  ...fields,
});
const quest = (name: string, ...objectives: Objective[]): Quest => ({
  id: name,
  name,
  trader: "Prapor",
  traderImage: "",
  image: "",
  wikiLink: "",
  maps: [],
  requirements: [],
  objectives,
  status: "active",
  manual: false,
  since: "2026-12-10 10:00",
});
const visit = (keys: string[][], fields: Partial<Objective> = {}) =>
  objective("visit", { maps: [CUSTOMS], requiredKeys: keys.map((group) => group.map(named)), ...fields });
const mark = (fields: Partial<Objective> = {}) => objective("mark", { maps: [CUSTOMS], markerItem: MARKER, ...fields });

const customs = (...quests: Quest[]) => buildChecklist(quests, CUSTOMS.id, {});
const brief = (entries: ChecklistEntry[]) => entries.map((e) => `${e.count}x ${e.label} (${e.quests.map((q) => q.name).join(", ")})`);

test("one key serves every quest, while markers add up", () => {
  const { bring } = customs(quest("A", visit([["Key 1"]]), mark(), mark()), quest("B", visit([["Key 1"]]), mark()));
  expect(brief(bring)).toEqual(["1x Key 1 (A, B)", "3x Marker (A, B)"]);
});

test("a needed key also covers a choice that includes it, in either order", () => {
  const choice = quest("Choice", visit([["Key 1", "Key 2"]]));
  const single = quest("Single", visit([["Key 2"]]));
  expect(brief(customs(choice, single).bring)).toEqual(["1x Key 2 (Single, Choice)"]);
  expect(brief(customs(single, choice).bring)).toEqual(["1x Key 2 (Single, Choice)"]);
});

test("separate key lists are all needed, and different choices stay apart", () => {
  const { bring } = customs(quest("A", visit([["Outer"], ["Inner"]])), quest("B", visit([["Inner", "Side"], ["Side", "Back"]])));
  expect(brief(bring)).toEqual(["1x Outer (A)", "1x Inner (A, B)", "1x Side or Back (B)"]);
});

test("an optional key does not replace a required choice", () => {
  const { bring } = customs(quest("A", visit([["Key 1"]], { optional: true })), quest("B", visit([["Key 1", "Key 2"]])));
  expect(bring.map((e) => [e.label, e.optional])).toEqual([["Key 1 or Key 2", false], ["Key 1", true]]);
});

test("ignores other maps and objectives that are already ticked", () => {
  const list = customs(quest("A", mark({ maps: [WOODS] }), mark({ done: true }), visit([["Key 1"]], { done: true })));
  expect(list.bring).toEqual([]);
  expect(list.quests).toEqual([]);
});

test("adds up items to plant, and lists items to use", () => {
  const plant = (count: number, ...items: string[]) => objective("plantItem", { maps: [CUSTOMS], count, items: items.map(named) });
  const flare = objective("useItem", { maps: [CUSTOMS], items: [named("Red flare"), named("Red cartridge")] });
  const { bring } = customs(quest("A", plant(1, "Hose"), plant(2, "Scope", "Tan scope")), quest("B", plant(2, "Hose"), plant(1, "Tan scope", "Scope"), flare));
  expect(brief(bring)).toEqual(["3x Hose (A, B)", "3x Scope or Tan scope (A, B)", "1x Red flare or Red cartridge (B)"]);
});

test("keeps items to hand in apart, without counting find and hand over twice", () => {
  const salewa = { items: [named("Salewa")], count: 3, foundInRaid: true };
  const list = customs(
    quest("Shortage", objective("findItem", salewa), objective("giveItem", salewa)),
    quest("Other", objective("giveItem", { ...salewa, count: 2 }), objective("giveItem", { ...salewa, count: 1, foundInRaid: false })),
  );
  expect(list.bring).toEqual([]);
  expect(list.handIn.map((e) => [e.count, e.foundInRaid])).toEqual([[5, true], [1, false]]);
});

test("an item that only has to be obtained does not add to the ones handed in, in either order", () => {
  const key = { items: [named("ZB-014 key")] };
  const obtain = quest("Obtain", objective("findItem", { ...key, optional: true }));
  const handOver = quest("Hand over", objective("findItem", key), objective("giveItem", key));
  for (const quests of [[obtain, handOver], [handOver, obtain]]) {
    expect(customs(...quests).handIn).toMatchObject([{ count: 1, optional: false, quests: [{ name: "Hand over" }, { name: "Obtain" }] }]);
  }
});

test("long lists of alternatives are cut short but keep every item", () => {
  const { handIn } = customs(quest("A", objective("giveItem", { items: ["A", "B", "C", "D", "E"].map(named) })));
  expect(handIn[0]!.label).toBe("A or B or C or 2 others");
  expect(handIn[0]!.items).toHaveLength(5);
});

test("quest items move from the map where they are found to the hand-in list", () => {
  const folder = { questItem: named("Folder") };
  const steps = (found: boolean, maps = [CUSTOMS]) => quest("A", objective("findQuestItem", { ...folder, maps, done: found }), objective("giveQuestItem", folder));
  const lists = (q: Quest) => [customs(q).findHere, customs(q).handIn].map((entries) => entries.map((e) => e.label));
  expect(lists(steps(false))).toEqual([["Folder"], []]);
  expect(lists(steps(true))).toEqual([[], ["Folder"]]);
  expect(lists(steps(false, [WOODS]))).toEqual([[], []]);
});

test("a quest item to plant is only brought once it has been found", () => {
  const device = { questItem: named("Device"), maps: [CUSTOMS] };
  const steps = (found: boolean) => customs(quest("A", objective("findQuestItem", { ...device, done: found }), objective("plantQuestItem", device)));
  expect(steps(false).bring).toEqual([]);
  expect(steps(true).bring).toMatchObject([{ label: "Device", kind: "plant" }]);
});

test("lists quests that can be done on any map separately", () => {
  const list = customs(quest("Here", mark()), quest("Anywhere", objective("shoot")), quest("Trader", objective("traderLevel")));
  expect(list.quests.map((q) => q.name)).toEqual(["Here"]);
  expect(list.anyMap.map((q) => q.name)).toEqual(["Anywhere"]);
});

test("ticks expire when more is needed, a newer quest asks, or after a wipe, but keys stay ticked", () => {
  const have = (quests: Quest[], count: number, time: string, wipeDate = "") => {
    const ids = buildChecklist(quests, CUSTOMS.id, {}).bring.map((e) => e.id);
    return buildChecklist(quests, CUSTOMS.id, Object.fromEntries(ids.map((id) => [id, { count, time }])), wipeDate).bring.map((e) => e.have);
  };
  const quests = [quest("A", visit([["Key 1"]]), mark(), mark())];
  expect(have(quests, 2, "2026-12-10 11:00")).toEqual([true, true]);
  expect(have(quests, 1, "2026-12-10 11:00")).toEqual([true, false]);
  expect(have(quests, 2, "2026-12-10 09:00")).toEqual([true, false]);
  expect(have(quests, 2, "2026-12-10 11:00", "2026-12-11")).toEqual([false, false]);
});

test("without a map, lists what a quest needs on all of them, with the same IDs as on each map", () => {
  const quests = [quest("A", visit([["Key 1"]]), mark(), mark({ maps: [WOODS] }), mark({ maps: [] }))];
  const all = buildChecklist(quests, null, {}).bring.map(({ id, count }) => [id, count]);
  const on = (map: Named) => buildChecklist(quests, map.id, {}).bring.map(({ id, count }) => [id, count]);
  expect(all).toEqual([...on(CUSTOMS), ...on(WOODS), [":marker:marker", 1]]);
});
