import { ANCHORAGES, CHANNEL, GATE, LIGHT_RADIUS, PIER, ROUTES, lerp, dist } from '../core/chart.ts';
import type { Anchorage, Point, Side } from '../core/chart.ts';
import { BOATS, boatAt } from '../core/plan.ts';
import type { Plan, Threat } from '../core/plan.ts';

export const INK = '#1d2a36';
export const PAPER = '#e9dfc4';
export const SIGNAL = '#f26b21';
/** Told apart by sail first and color second, so the chart works without color vision. */
const SAILS = ['#1c5d99', '#7b2d5b', '#1b7050', '#6b4d12', '#2d2d35'] as const;

export interface ChartOptions {
  /** Boats in the dark are drawn too: for the crowd and for replays. */
  readonly clear?: boolean;
  /** Draws the path a caught raider took up to this moment. */
  readonly trail?: { readonly threat: Threat; readonly t: number };
  readonly highlight?: number | null;
  /** Draws a dashed line from the highlighted boat to where its bow points. */
  readonly aim?: Point | null;
  readonly stamp?: { readonly p: Point; readonly text: string; readonly age: number } | null;
}

type Ctx = CanvasRenderingContext2D;
const font = (px: number): string => `${px}px Rockwell, "Roboto Slab", "Bookman Old Style", Georgia, serif`;

function polyline(g: Ctx, size: number, points: readonly Point[]): void {
  g.beginPath();
  points.forEach((p, i) => (i === 0 ? g.moveTo(p.x * size, p.y * size) : g.lineTo(p.x * size, p.y * size)));
  g.stroke();
}

function paper(g: Ctx, size: number): void {
  g.fillStyle = '#b9b7a6';
  g.fillRect(0, 0, size, size);
  // Fog is ruled like the engraving on an old chart.
  g.save();
  g.strokeStyle = 'rgba(29,42,54,.17)';
  g.lineWidth = size / 520;
  for (let y = 0; y < size; y += size / 74) {
    g.beginPath();
    for (let x = 0; x <= size; x += size / 26) {
      const wave = Math.sin(x / size * 21 + y / size * 9) * size / 260;
      if (x === 0) g.moveTo(x, y + wave); else g.lineTo(x, y + wave);
    }
    g.stroke();
  }
  g.restore();
}

function furniture(g: Ctx, size: number): void {
  const px = size / 520;
  g.strokeStyle = 'rgba(29,42,54,.35)';
  g.lineWidth = 1.5 * px;
  g.setLineDash([2 * px, 7 * px]);
  for (const [from, tos] of Object.entries(ROUTES) as [Anchorage, readonly Anchorage[]][]) {
    for (const to of tos) if (from < to) polyline(g, size, [ANCHORAGES[from], ANCHORAGES[to]]);
  }
  g.strokeStyle = INK;
  g.lineWidth = 3 * px;
  g.setLineDash([12 * px, 8 * px]);
  for (const side of ['north', 'south'] as const) polyline(g, size, [ANCHORAGES[GATE[side]], CHANNEL[side], PIER]);
  g.setLineDash([]);
  // Coast and pier
  g.fillStyle = '#6d7467';
  g.beginPath();
  g.moveTo(size, 0);
  for (const [x, y] of [[0.93, 0], [0.9, 0.08], [0.955, 0.17], [0.925, 0.3], [0.965, 0.4], [0.965, 0.6], [0.92, 0.7], [0.95, 0.83], [0.9, 0.92], [0.93, 1], [1, 1]] as const) g.lineTo(x * size, y * size);
  g.fill();
  g.fillStyle = INK;
  g.fillRect(PIER.x * size - 6 * px, PIER.y * size - 16 * px, 60 * px, 32 * px);
  g.font = font(20 * px);
  g.textAlign = 'center';
  g.fillText('NORTH', CHANNEL.north.x * size, CHANNEL.north.y * size - 14 * px);
  g.fillText('SOUTH', CHANNEL.south.x * size, CHANNEL.south.y * size + 28 * px);
  g.fillText('YOUR PIER', 0.79 * size, PIER.y * size + 7 * px);
}

function lights(g: Ctx, size: number): void {
  const px = size / 520;
  for (const p of Object.values(ANCHORAGES)) {
    g.beginPath();
    g.arc(p.x * size, p.y * size, LIGHT_RADIUS * size, 0, Math.PI * 2);
    g.fillStyle = '#f7f0da';
    g.fill();
    g.strokeStyle = INK;
    g.lineWidth = 1.5 * px;
    g.stroke();
  }
}

export function drawBoat(g: Ctx, x: number, y: number, heading: number, boat: number, scale: number): void {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  g.save();
  g.rotate(heading);
  g.fillStyle = SAILS[boat]!;
  g.beginPath();
  g.moveTo(27, 0);
  g.quadraticCurveTo(10, -12, -17, -9);
  g.lineTo(-17, 9);
  g.quadraticCurveTo(10, 12, 27, 0);
  g.fill();
  g.restore();
  // Sail mark stays upright so its shape can be learnt.
  g.fillStyle = '#fffaf0';
  g.beginPath();
  if (boat === 0) { g.moveTo(-5, 6); g.lineTo(6, 6); g.lineTo(-5, -8); }
  else if (boat === 1) g.rect(-5.5, -5.5, 11, 11);
  else if (boat === 2) g.arc(0, 0, 6, 0, Math.PI * 2);
  else if (boat === 3) { g.rect(-7, -6, 4, 12); g.rect(3, -6, 4, 12); }
  else { g.moveTo(0, -8); g.lineTo(7, 0); g.lineTo(0, 8); g.lineTo(-7, 0); }
  g.fill();
  g.restore();
}

/** Boats sharing an anchorage lie at their own berths; they join the lane as they leave the light. */
function berth(p: Point, boat: number): Point {
  const near = Math.min(...Object.values(ANCHORAGES).map((a) => dist(a, p))) / LIGHT_RADIUS;
  const pull = 0.066 * Math.max(0, 1 - near);
  const angle = (boat / BOATS.length) * Math.PI * 2 - Math.PI / 2;
  return { x: p.x + Math.cos(angle) * pull, y: p.y + Math.sin(angle) * pull };
}

export function drawChart(g: Ctx, plan: Plan, t: number, size: number, options: ChartOptions = {}): void {
  const px = size / 520;
  g.save();
  g.beginPath();
  g.rect(0, 0, size, size);
  g.clip();
  paper(g, size);
  lights(g, size);
  furniture(g, size);

  const { trail } = options;
  if (trail) {
    const { threat } = trail;
    const points: Point[] = [];
    for (let s = threat.depart; s <= Math.min(trail.t, threat.end - 0.01); s += 0.05) points.push(berth(boatAt(plan, threat.boat, s).p, threat.boat));
    g.strokeStyle = SIGNAL;
    g.lineWidth = 7 * px;
    g.lineCap = 'round';
    if (points.length > 1) polyline(g, size, points);
    const gate = ANCHORAGES[GATE[threat.side]];
    g.lineWidth = 4 * px;
    g.beginPath();
    g.arc(gate.x * size, gate.y * size, (LIGHT_RADIUS + 0.015) * size, 0, Math.PI * 2);
    g.stroke();
    g.fillStyle = INK;
    g.font = font(23 * px);
    g.textAlign = 'center';
    g.fillText('The bow turned here', (gate.x + 0.1) * size, (threat.side === 'north' ? 0.05 : 0.986) * size);
  }

  BOATS.forEach((_, b) => {
    const view = boatAt(plan, b, t);
    const at = berth(view.p, b);
    if (view.away || (!view.lit && !options.clear && trail?.threat.boat !== b)) return;
    if (trail && trail.threat.boat !== b) g.globalAlpha = 0.3;
    drawBoat(g, at.x * size, at.y * size, view.heading, b, px);
    g.globalAlpha = 1;
    if (options.highlight === b) {
      g.strokeStyle = SIGNAL;
      g.lineWidth = 5 * px;
      g.beginPath();
      g.arc(at.x * size, at.y * size, 38 * px, 0, Math.PI * 2);
      g.stroke();
      if (options.aim) {
        g.setLineDash([10 * px, 8 * px]);
        polyline(g, size, [at, options.aim]);
        g.setLineDash([]);
      }
    }
  });

  const { stamp } = options;
  if (stamp) {
    g.save();
    g.globalAlpha = Math.max(0, 1 - Math.max(0, stamp.age - 0.8) / 0.4);
    g.translate(Math.min(0.72, Math.max(0.28, stamp.p.x)) * size, stamp.p.y * size);
    g.rotate(-0.06);
    g.font = font(26 * px);
    g.textAlign = 'center';
    const w = g.measureText(stamp.text).width + 24 * px;
    g.fillStyle = SIGNAL;
    g.fillRect(-w / 2, -20 * px, w, 40 * px);
    g.fillStyle = '#10151a';
    g.fillText(stamp.text, 0, 9 * px);
    g.restore();
  }
  g.restore();
}

/** Where a stamp for this side goes when no boat is there. */
export const channelMiddle = (side: Side): Point => {
  const gate = ANCHORAGES[GATE[side]];
  return lerp(gate, CHANNEL[side], (LIGHT_RADIUS + 0.06) / dist(gate, CHANNEL[side]));
};
