import { ANCHORAGES, CHANNEL, GATE, LIGHT_RADIUS, OPEN_SEA, PIER, ROUTES, dist, isLit, lerp, route } from './chart.ts';
import type { Anchorage, Point, Side } from './chart.ts';
import { BOAT, CRATE, RAID, RUN_SECONDS } from './config.ts';
import { makeRng, shuffle } from './rng.ts';
import type { Rng } from './rng.ts';

export const BOATS = ['Magpie', 'Heron', 'Gannet', 'Tern', 'Petrel'] as const;

export interface Threat {
  readonly kind: 'raid' | 'feint';
  readonly side: Side;
  readonly boat: number;
  /** The bow turns to the channel: from here a sharp eye can know. */
  readonly depart: number;
  /** The boat leaves the light. */
  readonly fog: number;
  /** A raid reaches the pier; a feint is back in the light. */
  readonly end: number;
}

interface Waypoint { readonly t: number; readonly p: Point }

/** A whole run, fixed by its seed. Nothing the player does changes where the boats go. */
export interface Plan {
  readonly seed: number;
  readonly crates: readonly number[];
  readonly threats: readonly Threat[];
  readonly tracks: readonly (readonly Waypoint[])[];
}

export interface BoatView { readonly p: Point; readonly heading: number; readonly lit: boolean; readonly away: boolean }

const mix = (a: number, b: number, f: number): number => a + (b - a) * Math.min(1, Math.max(0, f));
const TELL_SECONDS = LIGHT_RADIUS / BOAT.tellSpeed;
const REST = 1.2;

function planCrates(rng: Rng): number[] {
  const out: number[] = [];
  for (let t: number = CRATE.first; t < RUN_SECONDS - 0.3;) {
    out.push(t);
    t += mix(CRATE.gapStart, CRATE.gapEnd, t / RUN_SECONDS) + (rng() * 2 - 1) * CRATE.jitter;
  }
  return out;
}

function planThreats(rng: Rng): Threat[] {
  const count = RAID.raids + RAID.feints;
  // The first threat is always a raid, so nobody's first lesson is "do nothing".
  const kinds: Threat['kind'][] = ['raid', ...shuffle<Threat['kind']>([
    ...Array.from({ length: RAID.raids - 1 }, () => 'raid' as const),
    ...Array.from({ length: RAID.feints }, () => 'feint' as const),
  ], rng)];
  const sides = shuffle<Side>(Array.from({ length: count }, (_, i) => (i % 2 === 0 ? 'north' : 'south')), rng);
  const slot = (RAID.lastAt - RAID.firstAt) / (count - 1);
  const lastUse = BOATS.map(() => -Infinity);
  let free = 0;
  return kinds.map((kind, i) => {
    const wanted = RAID.firstAt + slot * i + (rng() - 0.5) * 0.7;
    const depart = Math.max(wanted, free);
    const fog = depart + TELL_SECONDS;
    const end = fog + (kind === 'raid' ? mix(RAID.fogStart, RAID.fogEnd, depart / RUN_SECONDS) : RAID.feintFog);
    free = end + 0.15;
    // Rested boats only: three candidates out of five keeps it unpredictable.
    const rested = BOATS.map((_, b) => b).sort((a, b) => lastUse[a]! - lastUse[b]!).slice(0, 2);
    const boat = rested[Math.floor(rng() * rested.length)]!;
    lastUse[boat] = end;
    return { kind, side: sides[i]!, boat, depart, fog, end };
  });
}

function planTrack(boat: number, threats: readonly Threat[], rng: Rng): Waypoint[] {
  const names = Object.keys(ANCHORAGES) as Anchorage[];
  let at: Anchorage = names[boat % names.length]!;
  let t = 0;
  const track: Waypoint[] = [{ t, p: ANCHORAGES[at] }];
  const push = (time: number, p: Point): void => { track.push({ t: time, p }); t = time; };
  const wait = (until: number): void => { if (until > t) push(until, ANCHORAGES[at]); };
  const sailTo = (next: Anchorage, speed: number): void => {
    push(t + dist(ANCHORAGES[at], ANCHORAGES[next]) / speed, ANCHORAGES[next]);
    at = next;
  };
  const travel = (from: Anchorage, to: Anchorage): number => {
    const hops = route(from, to);
    return hops.slice(1).reduce((sum, a, i) => sum + dist(ANCHORAGES[hops[i]!], ANCHORAGES[a]) / BOAT.speed, 0);
  };

  for (const threat of [...threats.filter((x) => x.boat === boat), null]) {
    const goal = threat ? GATE[threat.side] : null;
    const deadline = threat ? threat.depart - REST : RUN_SECONDS + 6;
    // Wander while there is time to spare, then head for the gate.
    for (;;) {
      const pause = mix(BOAT.dwellMin, BOAT.dwellMax, rng());
      const options = ROUTES[at].filter((next) => {
        const arrive = t + pause + dist(ANCHORAGES[at], ANCHORAGES[next]) / BOAT.speed;
        return arrive + (goal ? travel(next, goal) : 0) <= deadline;
      });
      if (options.length === 0) break;
      wait(t + pause);
      sailTo(options[Math.floor(rng() * options.length)]!, BOAT.speed);
    }
    if (!threat || !goal) break;
    const hops = route(at, goal);
    const need = travel(at, goal);
    // A boat short of time sails faster rather than breaking the plan.
    const speed = need > 0 ? Math.max(BOAT.speed, (need * BOAT.speed) / Math.max(0.5, threat.depart - 0.3 - t)) : BOAT.speed;
    for (const hop of hops.slice(1)) sailTo(hop, speed);
    wait(threat.depart);
    const gate = ANCHORAGES[goal];
    const channel = CHANNEL[threat.side];
    const edge = lerp(gate, channel, LIGHT_RADIUS / dist(gate, channel));
    push(threat.fog, edge);
    if (threat.kind === 'feint') {
      push(threat.fog + RAID.feintFog / 2, lerp(edge, channel, 0.5));
      push(threat.end, edge);
      push(threat.end + TELL_SECONDS * 0.7, gate);
    } else {
      const total = dist(edge, channel) + dist(channel, PIER);
      push(threat.fog + (threat.end - threat.fog) * (dist(edge, channel) / total), channel);
      push(threat.end, PIER);
      push(threat.end + 0.01, OPEN_SEA);
      push(threat.end + BOAT.awayAfterRaid, OPEN_SEA);
      at = 'mid';
      push(t + dist(OPEN_SEA, ANCHORAGES.mid) / (BOAT.speed * 1.4), ANCHORAGES.mid);
    }
  }
  return track;
}

export function makePlan(seed: number): Plan {
  const rng = makeRng(seed);
  const crates = planCrates(rng);
  const threats = planThreats(rng);
  return { seed, crates, threats, tracks: BOATS.map((_, b) => planTrack(b, threats, rng)) };
}

export function boatAt(plan: Plan, boat: number, t: number): BoatView {
  const track = plan.tracks[boat]!;
  let i = 0;
  while (i < track.length - 2 && track[i + 1]!.t <= t) i++;
  const a = track[i]!;
  const b = track[Math.min(i + 1, track.length - 1)]!;
  const p = b.t > a.t ? lerp(a.p, b.p, Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t)))) : a.p;
  // At anchor every boat swings to face the open sea, so a bow in a channel always means it is sailing there.
  const anchored = dist(a.p, b.p) < 1e-9 || t >= b.t;
  const heading = anchored ? Math.PI : Math.atan2(b.p.y - a.p.y, b.p.x - a.p.x);
  return { p, heading, lit: isLit(p), away: p.x < 0 || dist(p, OPEN_SEA) < 1e-6 };
}
