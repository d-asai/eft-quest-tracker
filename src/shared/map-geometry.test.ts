import { expect, test } from "vitest";
import maps from "../data/maps.json";
import { floorsAt, isInside, toPixel, type MapConfig } from "./map-geometry";

const config = (name: string) => (maps as unknown as MapConfig[]).find((map) => map.names.includes(name))!;

/** How far across and down the drawing a position is, from 0 to 1. */
function onDrawing(name: string, position: { x: number; z: number }) {
  const map = config(name);
  const [a, b] = map.drawing!.bounds.map(([x, z]) => toPixel({ x, z }, map)) as [{ x: number; y: number }, { x: number; y: number }];
  const point = toPixel(position, map);
  return { across: (point.x - Math.min(a.x, b.x)) / Math.abs(a.x - b.x), down: (point.y - Math.min(a.y, b.y)) / Math.abs(a.y - b.y) };
}

test("the axes are swapped and scaled the way tarkov.dev does it", () => {
  const plain = { transform: [2, 10, 3, 20] as [number, number, number, number], rotation: 0 };
  expect(toPixel({ x: 5, z: 7 }, plain)).toEqual({ x: 20, y: -1 });
  const turned = toPixel({ x: 5, z: 7 }, { ...plain, rotation: 180 });
  expect(turned.x).toBeCloseTo(0);
  expect(turned.y).toBeCloseTo(41);
  const quarter = toPixel({ x: 5, z: 7 }, { ...plain, rotation: 90 });
  expect(quarter.x).toBeCloseTo(-4);
  expect(quarter.y).toBeCloseTo(5);
});

test("known Customs doors land where they are on the drawing", () => {
  // Measured on Customs.svg: the two dorm blocks are at the bottom centre, Tarcone's office at the far right.
  const dorm114 = onDrawing("customs", { x: 233.55, z: 159.7 });
  expect(dorm114.across).toBeCloseTo(0.434, 2);
  expect(dorm114.down).toBeCloseTo(0.858, 2);
  const tarcone = onDrawing("customs", { x: -205.52, z: -110 });
  expect(tarcone.across).toBeCloseTo(0.844, 2);
  expect(tarcone.down).toBeCloseTo(0.362, 2);
});

test("dorm rooms are on the floor their number says", () => {
  const { floors } = config("customs");
  expect(floorsAt({ x: 233.55, y: 0.9, z: 159.7 }, floors)).toEqual([]); // 114
  expect(floorsAt({ x: 230.64, y: 3.87, z: 138.67 }, floors)).toEqual(["2nd Floor"]); // 206
  expect(floorsAt({ x: 180.67, y: 6.85, z: 183.72 }, floors)).toEqual(["3rd Floor"]); // 314
  expect(floorsAt({ x: 0, y: 3.87, z: 0 }, floors)).toEqual([]); // the same height outside any building
});

test("every map is complete and variants share a drawing", () => {
  expect(maps).toHaveLength(13);
  for (const map of maps as unknown as MapConfig[]) {
    expect(map.drawing?.file ?? map.tiles?.url, map.names[0]).toBeTruthy();
    // The page's security policy allows pictures from these two addresses only.
    for (const url of [map.tiles?.url, ...map.floors.map((floor) => floor.tiles)]) {
      if (url) expect(url).toMatch(/^https:\/\/(assets|maps)\.tarkov\.dev\/.*\{z\}\/\{x\}\/\{y\}\.png$/);
    }
    expect(map.transform).toHaveLength(4);
  }
  expect(config("night-factory")).toBe(config("factory"));
  expect(config("the-lab-dark")).toBe(config("the-lab"));
  expect(config("ground-zero-21")).toBe(config("ground-zero"));
  expect(isInside({ x: 0, z: 0 }, [[10, -5], [-10, 5]])).toBe(true);
});
