import { expect, test } from "vitest";
import { slotSpan } from "./format";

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
