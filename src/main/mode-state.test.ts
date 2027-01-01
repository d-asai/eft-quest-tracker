import { expect, test } from "vitest";
import { buildModeState } from "./mode-state";

const details = {
  name: "Quest",
  trader: { name: "Prapor", imageLink: "https://assets.tarkov.dev/prapor.webp" },
  taskImageLink: "https://assets.tarkov.dev/quest.webp",
  wikiLink: "https://escapefromtarkov.fandom.com/wiki/Quest",
  objectives: [
    { id: "o1", type: "visit", description: "Go", optional: false, maps: [{ id: "customs", name: "Customs" }] },
    { id: "o2", type: "shoot", description: "Fight", optional: true, count: 5, maps: [{ id: "customs", name: "Customs" }, { id: "woods", name: "Woods" }] },
  ],
};
const started = (taskId: string, time: string, traderId = "") => ({ taskId, traderId, status: "started" as const, mode: "regular" as const, time });

test("combines logged quests, corrections and ticks", () => {
  const state = buildModeState(
    [started("logged", "2026-12-10 10:00"), started("finished-by-hand", "2026-12-10 10:00")],
    {
      wipeDate: "",
      quests: {
        "finished-by-hand": { status: "completed", time: "2026-12-10 11:00" },
        added: { status: "active", time: "2026-12-10 12:00" },
      },
      objectives: { logged: { o1: "2026-12-10 10:30" } },
      packed: {},
    },
    (id) => (id === "added" ? undefined : details),
  );
  expect(state.active.map((quest) => quest.id)).toEqual(["added", "logged"]);
  expect(state.active[0]).toMatchObject({ name: null, manual: true, objectives: [], traderImage: "", image: "" });
  expect(state.active[1]).toMatchObject({ name: "Quest", trader: "Prapor", manual: false, traderImage: "https://assets.tarkov.dev/prapor.webp", image: "https://assets.tarkov.dev/quest.webp" });
  expect(state.active[1]!.maps.map((map) => map.name)).toEqual(["Customs", "Woods"]);
  expect(state.active[1]!.objectives.map((o) => [o.done, o.count])).toEqual([[true, 1], [false, 5]]);
  expect(state.corrected.map((quest) => [quest.id, quest.status])).toEqual([["finished-by-hand", "completed"]]);
});

test("quests completed in the log are not listed as corrections", () => {
  const state = buildModeState(
    [{ taskId: "q", traderId: "", status: "finished", mode: "regular", time: "2026-12-10 12:00" }],
    { wipeDate: "", quests: { q: { status: "removed", time: "2026-12-10 11:00" } }, objectives: {}, packed: {} },
    () => details,
  );
  expect(state).toEqual({ active: [], corrected: [], packed: {}, wipeDate: "" });
});

test("says what it took to get a quest, and leaves out quests tarkov.dev does not name", () => {
  const details: Record<string, any> = {
    a: {
      name: "A",
      trader: { name: "Prapor" },
      objectives: [],
      minPlayerLevel: 5,
      traderRequirements: [
        { trader: { name: "Prapor" }, requirementType: "level", compareMethod: ">=", value: 2 },
        { trader: { name: "Fence" }, requirementType: "reputation", compareMethod: "<=", value: -1 },
      ],
      taskRequirements: [
        { task: "b", status: ["active", "complete"] },
        { task: "gone", status: ["complete"] },
      ],
    },
    b: { name: "B" },
  };
  const saved = { wipeDate: "", quests: { a: { status: "active" as const, time: "2027-01-01" } }, objectives: {}, packed: {} };
  expect(buildModeState([], saved, (id) => details[id]).active[0]!.requirements).toEqual([
    "Player level 5",
    "Prapor loyalty level 2",
    "Fence reputation -1 or less",
    "B accepted or completed",
  ]);
});

test("takes the trader of an unlisted quest from the log", () => {
  const trader = { name: "Skier", imageLink: "https://assets.tarkov.dev/skier.webp" };
  const saved = { wipeDate: "", quests: {}, objectives: {}, packed: {} };
  const logged = [started("new", "2026-12-10 10:00", "skier"), started("unknown", "2026-12-10 09:00", "someone")];
  const { active } = buildModeState(logged, saved, () => undefined, (id) => (id === "skier" ? trader : undefined));
  expect(active.map((quest) => [quest.name, quest.trader, quest.traderImage])).toEqual([
    [null, "Skier", trader.imageLink],
    [null, "", ""],
  ]);
});
