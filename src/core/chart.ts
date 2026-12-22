export type Side = 'north' | 'south';
export interface Point { readonly x: number; readonly y: number }

export type Anchorage = 'n1' | 'n2' | 'mid' | 's1' | 's2';

/** Lit anchorages. Boats are visible inside a light and nowhere else. */
export const ANCHORAGES: Readonly<Record<Anchorage, Point>> = {
  n1: { x: 0.5, y: 0.2 },
  n2: { x: 0.2, y: 0.16 },
  mid: { x: 0.28, y: 0.5 },
  s1: { x: 0.5, y: 0.8 },
  s2: { x: 0.2, y: 0.84 },
};
export const LIGHT_RADIUS = 0.125;

export const ROUTES: Readonly<Record<Anchorage, readonly Anchorage[]>> = {
  n1: ['n2', 'mid'],
  n2: ['n1', 'mid'],
  mid: ['n1', 'n2', 's1', 's2'],
  s1: ['s2', 'mid'],
  s2: ['s1', 'mid'],
};

export const GATE: Readonly<Record<Side, Anchorage>> = { north: 'n1', south: 's1' };
export const CHANNEL: Readonly<Record<Side, Point>> = {
  north: { x: 0.74, y: 0.15 },
  south: { x: 0.74, y: 0.85 },
};
export const PIER: Point = { x: 0.92, y: 0.5 };
export const OPEN_SEA: Point = { x: -0.08, y: 0.5 };

export const dist = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);
export const lerp = (a: Point, b: Point, f: number): Point => ({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f });
export const isLit = (p: Point): boolean =>
  Object.values(ANCHORAGES).some((a) => dist(a, p) <= LIGHT_RADIUS);

/** Fewest hops between two anchorages, both ends included. */
export function route(from: Anchorage, to: Anchorage): Anchorage[] {
  const queue: Anchorage[][] = [[from]];
  const seen = new Set<Anchorage>([from]);
  while (queue.length > 0) {
    const path = queue.shift()!;
    const last = path[path.length - 1]!;
    if (last === to) return path;
    for (const next of ROUTES[last]) {
      if (!seen.has(next)) {
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  throw new Error(`no route ${from} -> ${to}`);
}
