import { CRATE } from '../core/config.ts';
import type { Run } from '../core/run.ts';
import { PAPER, SIGNAL } from './chartview.ts';

const HOOK_X = 430;
const WATER_Y = 690;
const DECK_Y = 640;
const CURRENT = 265;
const HORIZON = 420;
const LIGHT = { x: 905, y: 274 };
type Ctx = CanvasRenderingContext2D;

export interface Pull { readonly at: number; readonly x: number | null; readonly clean: boolean }

/** Still parts, painted once per size. */
export function paintBackdrop(g: Ctx): void {
  const sky = g.createLinearGradient(0, 0, 0, HORIZON);
  sky.addColorStop(0, '#0d1926');
  sky.addColorStop(1, '#27455a');
  g.fillStyle = sky;
  g.fillRect(0, 0, 1600, HORIZON);
  g.fillStyle = '#e9dfc4';
  for (let i = 0; i < 90; i++) {
    const x = (i * 379) % 1600;
    const y = (i * 211) % 330;
    g.globalAlpha = 0.25 + ((i * 37) % 50) / 100;
    g.fillRect(x, y, i % 7 === 0 ? 3 : 2, i % 7 === 0 ? 3 : 2);
  }
  g.globalAlpha = 1;
  // Moon coming up out of the sea
  g.beginPath(); g.arc(760, HORIZON, 62, Math.PI, 0); g.fill();
  const sea = g.createLinearGradient(0, HORIZON, 0, 900);
  sea.addColorStop(0, '#1d3a4c');
  sea.addColorStop(1, '#0a1722');
  g.fillStyle = sea;
  g.fillRect(0, HORIZON, 1600, 480);
  g.fillStyle = 'rgba(233,223,196,.28)';
  for (let i = 0; i < 9; i++) g.fillRect(760 - 54 + i * 5, HORIZON + 8 + i * 14, 108 - i * 10, 4);
  // Headland and lighthouse
  g.save();
  g.translate(LIGHT.x, 0);
  g.scale(-1, 1);
  g.translate(-120, 0);
  g.fillStyle = '#101f2c';
  g.beginPath(); g.moveTo(0, 372); g.lineTo(70, 366); g.lineTo(150, 384); g.lineTo(214, 408); g.lineTo(330, HORIZON + 2); g.lineTo(0, HORIZON + 2); g.fill();
  g.fillStyle = PAPER;
  g.beginPath(); g.moveTo(98, 372); g.lineTo(106, 286); g.lineTo(134, 286); g.lineTo(142, 378); g.fill();
  g.fillStyle = '#9c3f1b';
  g.beginPath(); g.moveTo(102, 330); g.lineTo(104, 308); g.lineTo(136, 308); g.lineTo(138, 330); g.fill();
  g.fillStyle = '#101f2c';
  g.fillRect(100, 280, 40, 7); g.fillRect(106, 262, 28, 5);
  g.beginPath(); g.moveTo(104, 262); g.lineTo(120, 246); g.lineTo(136, 262); g.fill();
  g.restore();
}

function crate(g: Ctx, x: number, y: number, size: number, rot = 0): void {
  g.save();
  g.translate(x, y);
  g.rotate(rot);
  const h = size / 2;
  g.fillStyle = '#a9793f'; g.fillRect(-h, -h, size, size);
  g.fillStyle = '#c99a58'; g.fillRect(-h, -h, size, size * 0.16); g.fillRect(-h, h - size * 0.16, size, size * 0.16);
  g.strokeStyle = '#5b3c18'; g.lineWidth = size * 0.05;
  g.strokeRect(-h, -h, size, size);
  g.beginPath(); g.moveTo(-h, h * 0.68); g.lineTo(h, -h * 0.68); g.stroke();
  g.restore();
}

export function drawHarbour(g: Ctx, backdrop: CanvasImageSource, run: Run, now: number, pulls: readonly Pull[]): void {
  g.drawImage(backdrop, 0, 0, 1600, 900);
  const { t, plan } = run;

  // The beam turns once in nine seconds.
  const turn = (now / 9) * Math.PI * 2;
  const reach = Math.cos(turn);
  g.save();
  g.globalCompositeOperation = 'lighter';
  const beam = g.createLinearGradient(LIGHT.x, 0, LIGHT.x + reach * 900, 0);
  beam.addColorStop(0, 'rgba(255,236,180,.26)');
  beam.addColorStop(1, 'rgba(255,236,180,0)');
  g.fillStyle = beam;
  g.beginPath(); g.moveTo(LIGHT.x, LIGHT.y); g.lineTo(LIGHT.x + reach * 900, LIGHT.y - 64); g.lineTo(LIGHT.x + reach * 900, LIGHT.y + 76); g.fill();
  g.restore();
  g.fillStyle = '#ffecb4';
  g.beginPath(); g.arc(LIGHT.x, LIGHT.y, 8 + 4 * Math.max(0, Math.sin(turn)), 0, Math.PI * 2); g.fill();

  g.strokeStyle = 'rgba(233,223,196,.2)';
  g.lineWidth = 3;
  for (let i = 0; i < 46; i++) {
    const depth = (i * 47) % 460;
    const speed = 12 + depth * 0.12;
    const x = ((i * 263 + now * speed) % 1700) - 60;
    const w = 14 + depth * 0.12;
    g.beginPath(); g.moveTo(x, HORIZON + 14 + depth); g.lineTo(x + w, HORIZON + 14 + depth); g.stroke();
  }

  const shut = t < run.closedUntil;
  const next = plan.crates[run.nextCrate];
  const near = next !== undefined && !run.taken.has(run.nextCrate) && Math.abs(next - t) <= CRATE.window;
  // The mark under the hook: a crate between the posts counts.
  g.strokeStyle = shut ? '#5f7180' : near ? SIGNAL : PAPER;
  g.lineWidth = near ? 8 : 5;
  g.beginPath(); g.ellipse(HOOK_X, WATER_Y + 32, 78, 17, 0, 0, Math.PI * 2); g.stroke();

  for (let i = Math.max(0, run.nextCrate - 2); i < plan.crates.length; i++) {
    const at = plan.crates[i]!;
    const x = HOOK_X + (t - at) * CURRENT;
    if (x < -60) break;
    if (run.taken.has(i)) continue;
    const gone = Math.max(0, x - HOOK_X - 40) / 130;
    if (gone >= 1) continue;
    g.globalAlpha = 1 - gone;
    crate(g, x, WATER_Y + Math.sin(now * 2.2 + i) * 4 + gone * 26, 62, Math.sin(now * 1.7 + i * 2) * 0.05);
    g.globalAlpha = 1;
    g.fillStyle = 'rgba(16,33,46,.75)';
    g.beginPath(); g.ellipse(x, WATER_Y + 34, 46, 9, 0, 0, Math.PI * 2); g.fill();
  }

  // Pier: the pile is the score.
  g.fillStyle = '#2b2219';
  for (const x of [590, 700, 810, 920]) g.fillRect(x, DECK_Y, 20, 130);
  g.fillStyle = '#4a3a28'; g.fillRect(560, DECK_Y, 410, 26);
  g.fillStyle = '#6a553b'; g.fillRect(560, DECK_Y, 410, 7);
  const pile = Math.min(100, Math.floor(run.score / 40));
  for (let i = 0; i < pile; i++) crate(g, 676 + (i % 10) * 30, DECK_Y - 15 - Math.floor(i / 10) * 30, 28);

  // Crane
  g.strokeStyle = '#0b141d'; g.lineCap = 'round';
  g.lineWidth = 18; g.beginPath(); g.moveTo(600, DECK_Y); g.lineTo(600, 420); g.stroke();
  g.lineWidth = 13; g.beginPath(); g.moveTo(640, 436); g.lineTo(HOOK_X, 372); g.stroke();
  g.lineWidth = 5; g.beginPath(); g.moveTo(600, 400); g.lineTo(HOOK_X + 40, 380); g.stroke();
  const pull = pulls.at(-1);
  const age = pull ? now - pull.at : 9;
  const dip = age < 0.08 ? age / 0.08 : Math.max(0, 1 - (age - 0.08) / 0.3);
  const hookY = 540 + dip * 112;
  g.strokeStyle = PAPER; g.lineWidth = 3;
  g.beginPath(); g.moveTo(HOOK_X, 374); g.lineTo(HOOK_X, hookY); g.stroke();
  g.strokeStyle = shut ? '#5f7180' : SIGNAL; g.lineWidth = 8;
  g.beginPath(); g.arc(HOOK_X, hookY + 15, 14, -Math.PI / 2, Math.PI * 0.85); g.stroke();
  if (shut) {
    g.fillStyle = '#ff9a63'; g.font = '24px Rockwell, "Roboto Slab", Georgia, serif'; g.textAlign = 'center';
    g.fillText(run.closedUntil - t > 0.46 ? 'CRANE SHUT' : 'JAMMED', HOOK_X, 352);
  }

  for (const p of pulls) {
    const a = now - p.at;
    if (p.x === null || a > 0.55) continue;
    const f = Math.min(1, a / 0.5);
    crate(g, p.x + (690 - p.x) * f, WATER_Y - Math.sin(f * Math.PI * 0.62) * 250 + f * 80, 62 - 30 * f, f * 0.5);
    if (p.clean) {
      g.strokeStyle = SIGNAL; g.globalAlpha = 1 - f; g.lineWidth = 6;
      g.beginPath(); g.ellipse(HOOK_X, WATER_Y + 32, 78 + 70 * f, 17 + 15 * f, 0, 0, Math.PI * 2); g.stroke(); g.globalAlpha = 1;
    }
  }
}
export const crateX = (off: number): number => HOOK_X + off * CURRENT;
