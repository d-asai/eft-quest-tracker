import { expect, test } from "vitest";
import { describeUse, slotSpan } from "./format";

test("items keep their stash size until they get too large for the panel", () => {
  const span = (width: number, height: number) => Object.values(slotSpan({ width, height }));
  expect(Object.values(slotSpan())).toEqual([1, 1]);
  expect(span(2, 1)).toEqual([2, 1]);
  expect(span(1, 2)).toEqual([1, 2]);
  expect(span(6, 2)).toEqual([3, 1]);
  expect(span(4, 4)).toEqual([2, 2]);
  expect(span(1, 4)).toEqual([1, 2]);
  expect(span(8, 2)).toEqual([3, 1]);
});

test("says in words what an item is for", () => {
  const use = { kind: "handIn", item: "Salewa", count: 3, others: 11, foundInRaid: true, optional: false, objectiveIds: [] } as const;
  expect(describeUse({ ...use, objectiveIds: [] })).toBe("Hand in: 3× Salewa, or 11 others, found in raid");
  expect(describeUse({ ...use, kind: "key", item: "Dorm key", count: 1, others: 0, foundInRaid: false, optional: true, objectiveIds: [] })).toBe(
    "Key: Dorm key, optional",
  );
});
