import { GATE } from './chart.ts';
import type { Side } from './chart.ts';
import { CHANNEL, ANCHORAGES } from './chart.ts';
import { RUN_SECONDS } from './config.ts';
import { BOATS, boatAt } from './plan.ts';
import { makeRng } from './rng.ts';
import { activeThreat, advance, haul, ring, startRun, summarize } from './run.ts';
import type { Summary } from './run.ts';

/** A simulated player with one pair of eyes: at any moment they are on the pier or on the chart. */
export interface Habit {
  /** Seconds between two looks at the chart. Infinity = never looks. */
  readonly every: number;
  /** Seconds one look takes. */
  readonly look: number;
  /** Rings once a boat last seen heading for a channel has been gone this long. */
  readonly patience: number;
  /** Timing error (standard deviation, seconds) with eyes on the pier. */
  readonly hand: number;
  /** Pulls and rings without looking at anything. */
  readonly blind?: 'mash' | 'ringOften';
  /** Someone in the queue sees the chart without fog and shouts, this many seconds after the boat leaves. */
  readonly shout?: number;
}

export const HABITS = {
  neverLooks: { every: Infinity, look: 0, patience: 0, hand: 0.045 },
  every8s: { every: 8, look: 0.5, patience: 2.1, hand: 0.045 },
  every4s: { every: 4, look: 0.5, patience: 2.1, hand: 0.045 },
  every2s: { every: 2, look: 0.5, patience: 2.1, hand: 0.045 },
  onlyChart: { every: 0.5, look: 0.5, patience: 2.1, hand: 0.045 },
  every2sNervous: { every: 2, look: 0.5, patience: 0, hand: 0.045 },
  masher: { every: Infinity, look: 0, patience: 0, hand: 0.045, blind: 'mash' },
  bellSpammer: { every: Infinity, look: 0, patience: 0, hand: 0.045, blind: 'ringOften' },
  every4sWithCrew: { every: 4, look: 0.5, patience: 2.1, hand: 0.045, shout: 2.4 },
} as const satisfies Record<string, Habit>;

const STEP = 1 / 60;
const REACTION = 0.3;
/** A boat last seen this long ago is old news. */
const STALE = 4.5;

export function playBot(seed: number, habit: Habit): Summary {
  const run = startRun(seed);
  const rng = makeRng(seed ^ 0x9e3779b9);
  const gauss = (): number => Math.sqrt(-2 * Math.log(1 - rng())) * Math.cos(2 * Math.PI * rng());
  const memory = BOATS.map(() => ({ seen: -Infinity, side: null as Side | null }));
  let lookFrom = habit.every === Infinity ? Infinity : habit.every * (0.5 + rng());
  let lookBack = -1;
  let pull = -1;
  let pullFor = -1;
  let shoutedFor = -1;
  let ringAt: { t: number; side: Side } | null = null;

  for (let t = STEP; t <= RUN_SECONDS + STEP; t += STEP) {
    advance(run, t);
    const looking = t >= lookFrom && t < lookFrom + habit.look;
    if (t >= lookFrom + habit.look) {
      lookFrom = Math.min(t + Math.max(0, habit.every - habit.look) * (0.75 + rng() * 0.5), lookBack > t ? lookBack : Infinity);
    }

    if (habit.blind === 'mash') { if (rng() < STEP * 8) haul(run); continue; }

    if (run.nextCrate !== pullFor) {
      pullFor = run.nextCrate;
      pull = (run.plan.crates[run.nextCrate] ?? Infinity) + gauss() * habit.hand;
    }
    // Eyes on the chart: the hand works from rhythm alone and mostly holds still.
    if (t >= pull) { if (!looking || rng() < 0.3) haul(run); pull = Infinity; }

    if (habit.blind === 'ringOften') { if (rng() < STEP / 2.5) ring(run, rng() < 0.5 ? 'north' : 'south'); continue; }

    if (looking) {
      BOATS.forEach((_, b) => {
        const view = boatAt(run.plan, b, t);
        const m = memory[b]!;
        if (!view.lit) return;
        m.seen = t;
        m.side = null;
        for (const side of ['north', 'south'] as const) {
          const gate = ANCHORAGES[GATE[side]];
          const bow = Math.atan2(CHANNEL[side].y - gate.y, CHANNEL[side].x - gate.x);
          if (view.p.x > gate.x + 0.01 && Math.abs(view.heading - bow) < 0.2) m.side = side;
        }
        // A bow in the channel is worth a second look once the boat should be back.
        if (m.side) lookBack = t + Math.max(habit.patience, STEP);
      });
      const gone = memory.find((m) => m.side !== null && t - m.seen >= habit.patience && t - m.seen < STALE);
      const now = habit.patience === 0 ? memory.find((m) => m.side !== null) : gone;
      if (now?.side && !ringAt) { ringAt = { t: t + REACTION, side: now.side }; now.side = null; }
    }
    const threat = activeThreat(run);
    if (habit.shout !== undefined && threat?.kind === 'raid' && shoutedFor !== run.nextThreat && t >= threat.depart + habit.shout) {
      shoutedFor = run.nextThreat;
      if (!run.outcomes.has(threat) && rng() < 0.85) ringAt = { t: t + REACTION, side: threat.side };
    }
    if (ringAt && t >= ringAt.t) { ring(run, ringAt.side); ringAt = null; }
  }
  return summarize(run);
}
