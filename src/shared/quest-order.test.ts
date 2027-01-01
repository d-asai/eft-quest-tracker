import { expect, test } from "vitest";
import { orderQuests } from "./quest-order";
import type { Quest } from "./types";

const quest = (id: string, trader: string, maps: string[], ticks: string, since: string) =>
  ({
    id,
    trader,
    maps: maps.map((name) => ({ id: name, name })),
    objectives: [...ticks].map((tick) => ({ optional: tick === "o", done: tick === "x" })),
    since,
  }) as Quest;
const quests = [
  quest("new", "Skier", ["Woods", "Customs"], "x--", "2027-01-03"),
  quest("unlisted", "", [], "", "2027-01-02"),
  quest("old", "Prapor", ["Factory"], "x-o", "2027-01-01"),
];
const ids = (...args: [Parameters<typeof orderQuests>[1], string[]?]) => orderQuests(quests, args[0], args[1] ?? []).map(({ id }) => id);

test("orders quests, with unknown traders and maps last and optional objectives not counted", () => {
  expect(ids("recent")).toEqual(["new", "unlisted", "old"]);
  expect(ids("trader")).toEqual(["old", "new", "unlisted"]);
  expect(ids("map")).toEqual(["new", "old", "unlisted"]);
  expect(ids("progress")).toEqual(["old", "new", "unlisted"]);
});

test("pinned quests come first, in every order", () => {
  expect(ids("recent", ["old", "gone"])).toEqual(["old", "new", "unlisted"]);
  expect(ids("trader", ["unlisted"])).toEqual(["unlisted", "old", "new"]);
});
