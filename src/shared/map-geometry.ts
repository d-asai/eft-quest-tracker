import type { Position } from "./types";

type Corner = [x: number, z: number];
export type Bounds = [Corner, Corner];

export interface Floor {
  name: string;
  /** The group in the drawing that shows this floor, or null when it is not drawn. */
  group: string | null;
  /** The address of this floor's picture tiles, or null when there are none. */
  tiles: string | null;
  extents: { height: [number, number]; bounds?: Bounds[] }[];
}

/** One entry of src/data/maps.json, which is cut down from tarkov-dev's file of the same name (MIT). */
export interface MapConfig {
  /** tarkov.dev's normalizedName of every map that uses this drawing. */
  names: string[];
  /** An SVG in src/renderer/maps, and the group in it that shows the main level. */
  drawing: { file: string; group: string; bounds: Bounds; author: string } | null;
  /** A picture of the real map on tarkov.dev, cut into tiles. The size is in pixels. */
  tiles: { url: string; size: number } | null;
  /** Set where the drawing is out of date. */
  preferTiles?: boolean;
  /** What the main level is called, where that is not "Main level". */
  mainFloor?: string;
  /** scaleX, marginX, scaleY, marginY */
  transform: [number, number, number, number];
  rotation: number;
  bounds: Bounds;
  minZoom: number;
  maxZoom: number;
  floors: Floor[];
  labels: { position: number[]; text: string; rotation?: number; size?: number }[];
}

/** Turns a point around the origin. Leaflet's lng is the game's x, and lat is the game's z. */
export function rotate(lat: number, lng: number, degrees: number): { lat: number; lng: number } {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { lat: lng * sin + lat * cos, lng: lng * cos - lat * sin };
}

interface Point {
  x: number;
  y: number;
}
type Projection = Pick<MapConfig, "transform" | "rotation">;

/** Turns a point on the screen around the corner of the map, by quarter turns to the right. */
export function turn({ x, y }: Point, quarters: number): Point {
  const turns = ((quarters % 4) + 4) % 4;
  return turns === 1 ? { x: -y, y: x } : turns === 2 ? { x: -x, y: -y } : turns === 3 ? { x: y, y: -x } : { x, y };
}

/** Where a game position lands on the map, in pixels at zoom 0. */
export function toPixel(position: Pick<Position, "x" | "z">, { transform, rotation }: Projection, quarters = 0): Point {
  const [scaleX, marginX, scaleY, marginY] = transform;
  const { lat, lng } = rotate(position.z, position.x, rotation);
  return turn({ x: lng * scaleX + marginX, y: lat * -scaleY + marginY }, quarters);
}

/** The opposite of toPixel. */
export function fromPixel(point: Point, { transform, rotation }: Projection, quarters = 0): Pick<Position, "x" | "z"> {
  const [scaleX, marginX, scaleY, marginY] = transform;
  const { x, y } = turn(point, -quarters);
  const { lat, lng } = rotate((y - marginY) / -scaleY, (x - marginX) / scaleX, -rotation);
  return { x: lng, z: lat };
}

/** The picture tile that belongs at a place in the grid of a turned map. */
export function turnedTile({ x, y }: Point, quarters: number): Point {
  const middle = turn({ x: x + 0.5, y: y + 0.5 }, -quarters);
  return { x: middle.x - 0.5, y: middle.y - 0.5 };
}

/** The angle of a name on a turned map, never upside down. */
export const turnedAngle = (angle: number, quarters: number) => ((((angle + quarters * 90 + 90) % 180) + 180) % 180) - 90;

/** Leaflet wants [lat, lng], which is [z, x]. */
export const toLatLng = (position: Pick<Position, "x" | "z">): [number, number] => [position.z, position.x];

export const boundsToLatLng = ([a, b]: Bounds): [[number, number], [number, number]] => [
  [a[1], a[0]],
  [b[1], b[0]],
];

export function isInside(position: Pick<Position, "x" | "z">, [a, b]: Bounds): boolean {
  const between = (value: number, one: number, two: number) => value >= Math.min(one, two) && value <= Math.max(one, two);
  return between(position.x, a[0], b[0]) && between(position.z, a[1], b[1]);
}

/** Names of the upper or lower floors a position is on. Empty means the main level. */
export function floorsAt(position: Position, floors: Floor[]): string[] {
  return floors
    .filter(({ extents }) =>
      extents.some(
        ({ height: [bottom, top], bounds }) => position.y >= bottom && position.y < top && (!bounds || bounds.some((area) => isInside(position, area))),
      ),
    )
    .map((floor) => floor.name);
}
