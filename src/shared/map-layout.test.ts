import { expect, test } from "vitest";
import { groupNearby, textBox, withoutOverlaps } from "./map-layout";

test("groups close pins at the exact spot of the first one", () => {
  const points = [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 10, y: 10 }, { x: 25, y: 0 }];
  const groups = groupNearby(points, 24);
  expect(groups.map((group) => group.map((point) => points.indexOf(point)))).toEqual([[0, 2], [1], [3]]);
  expect(groups.flat()).toHaveLength(points.length);
});

test("names never cover a pin or a more important name", () => {
  const box = (x: number) => ({ x, y: 0, width: 50, height: 10 });
  const spot = (name: string, x: number) => ({ name, box: box(x) });
  const names = [
    { spots: [spot("on a pin", 0)] },
    { spots: [spot("first", 100)] },
    { spots: [spot("covers first", 130)] },
    { spots: [spot("also covers first", 130), spot("other side", 200)] },
  ];
  expect(withoutOverlaps(names, [{ x: 40, y: 5, width: 20, height: 20 }]).map(({ name }) => name)).toEqual(["first", "other side"]);
});

test("a turned name takes up its turned shape", () => {
  const upright = textBox(100, 100, 60, 10, 90);
  expect(upright.width).toBeCloseTo(10);
  expect(upright.height).toBeCloseTo(60);
  expect(upright.x).toBeCloseTo(95);
});
