/** Keeps the map readable: pins that would overlap are grouped, and names that would cover something are left out. */

export interface Box {
  x: number;
  y: number;
  width: number;
  height: number;
}

/**
 * Groups points that are closer than the given distance on screen. Each group stands at the exact spot of its first
 * point, so put the most important points first.
 */
export function groupNearby<T extends { x: number; y: number }>(points: T[], distance: number): [T, ...T[]][] {
  const groups: [T, ...T[]][] = [];
  for (const point of points) {
    const near = groups.find(([first]) => Math.hypot(first.x - point.x, first.y - point.y) < distance);
    if (near) near.push(point);
    else groups.push([point]);
  }
  return groups;
}

/** Gives each candidate the first of its spots that covers no obstacle or earlier candidate. Leaves out those without one. */
export function withoutOverlaps<T extends { spots: { box: Box }[] }>(candidates: T[], obstacles: Box[]): T["spots"][number][] {
  const taken = [...obstacles];
  return candidates.flatMap(({ spots }) => {
    const free = spots.find(({ box }) => !taken.some((other) => overlaps(box, other)));
    if (!free) return [];
    taken.push(free.box);
    return [free];
  });
}

const overlaps = (a: Box, b: Box) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

/** The space a text takes when centred on a point and turned by some degrees. */
export function textBox(x: number, y: number, textWidth: number, textHeight: number, degrees: number): Box {
  const angle = (degrees * Math.PI) / 180;
  const [cos, sin] = [Math.abs(Math.cos(angle)), Math.abs(Math.sin(angle))];
  const width = textWidth * cos + textHeight * sin;
  const height = textWidth * sin + textHeight * cos;
  return { x: x - width / 2, y: y - height / 2, width, height };
}
