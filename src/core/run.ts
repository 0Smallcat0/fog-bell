import type { Side } from './chart.ts';
import { CRATE, RAID, RUN_SECONDS } from './config.ts';
import { makePlan } from './plan.ts';
import type { Plan, Threat } from './plan.ts';

export type Outcome = { readonly result: 'read'; readonly at: number; readonly points: number } | { readonly result: 'caught' };

export type GameEvent =
  | { readonly type: 'haul'; readonly clean: boolean; readonly points: number }
  | { readonly type: 'slip' }
  | { readonly type: 'read'; readonly threat: Threat; readonly points: number; readonly spare: number }
  | { readonly type: 'falseAlarm'; readonly why: 'feint' | 'wrongSide' | 'nothing' }
  | { readonly type: 'caught'; readonly threat: Threat }
  | { readonly type: 'over' };

/** One player's run. The plan is fixed; this is what the player made of it. */
export interface Run {
  readonly plan: Plan;
  t: number;
  score: number;
  chain: number;
  bestChain: number;
  hauled: number;
  clean: number;
  falseAlarms: number;
  nextCrate: number;
  nextThreat: number;
  closedUntil: number;
  bellReadyAt: number;
  over: boolean;
  readonly taken: Set<number>;
  readonly outcomes: Map<Threat, Outcome>;
}

export const startRun = (seed: number): Run => ({
  plan: makePlan(seed), t: 0, score: 0, chain: 0, bestChain: 0, hauled: 0, clean: 0, falseAlarms: 0,
  nextCrate: 0, nextThreat: 0, closedUntil: 0, bellReadyAt: 0, over: false, taken: new Set(), outcomes: new Map(),
});

const add = (run: Run, points: number): void => { run.score = Math.max(0, run.score + points); };

/** Move the clock. Stops at the first raid that lands, so the caller can show the replay. */
export function advance(run: Run, to: number): GameEvent[] {
  const events: GameEvent[] = [];
  if (run.over) return events;
  const goal = Math.min(to, RUN_SECONDS);
  const { crates, threats } = run.plan;
  for (;;) {
    const crate = crates[run.nextCrate];
    const threat = threats[run.nextThreat];
    const crateAt = crate === undefined ? Infinity : crate + CRATE.window;
    const threatAt = threat ? threat.end : Infinity;
    const next = Math.min(crateAt, threatAt);
    if (next > goal) break;
    run.t = next;
    if (crateAt <= threatAt) {
      if (!run.taken.has(run.nextCrate) && run.chain > 0) {
        run.chain = 0;
        events.push({ type: 'slip' });
      }
      run.nextCrate++;
    } else {
      run.nextThreat++;
      if (threat!.kind === 'raid' && !run.outcomes.has(threat!)) {
        run.outcomes.set(threat!, { result: 'caught' });
        run.chain = 0;
        add(run, RAID.caught);
        events.push({ type: 'caught', threat: threat! });
        return events;
      }
    }
  }
  run.t = goal;
  if (goal >= RUN_SECONDS) {
    run.over = true;
    events.push({ type: 'over' });
  }
  return events;
}

export function haul(run: Run): GameEvent[] {
  if (run.over || run.t < run.closedUntil) return [];
  const crate = run.plan.crates[run.nextCrate];
  const off = crate === undefined ? Infinity : Math.abs(crate - run.t);
  if (off > CRATE.window || run.taken.has(run.nextCrate)) {
    run.chain = 0;
    run.closedUntil = run.t + CRATE.jam;
    return [{ type: 'slip' }];
  }
  run.taken.add(run.nextCrate);
  const clean = off <= CRATE.clean;
  const points = (clean ? CRATE.cleanPoints : CRATE.points) + Math.min(run.chain, CRATE.chainMax);
  run.chain++;
  run.bestChain = Math.max(run.bestChain, run.chain);
  run.hauled++;
  if (clean) run.clean++;
  add(run, points);
  return [{ type: 'haul', clean, points }];
}

export const activeThreat = (run: Run): Threat | undefined => {
  const threat = run.plan.threats[run.nextThreat];
  return threat && run.t >= threat.depart && run.t < threat.end ? threat : undefined;
};

export function ring(run: Run, side: Side): GameEvent[] {
  if (run.over || run.t < run.bellReadyAt) return [];
  run.bellReadyAt = run.t + RAID.bellCooldown;
  const threat = activeThreat(run);
  // A raid already read is on its way home: a second pull at the same bell costs nothing.
  if (threat && run.outcomes.has(threat) && threat.side === side) return [];
  if (threat && threat.kind === 'raid' && threat.side === side) {
    const spare = threat.end - run.t;
    const points = RAID.pointsMin + 10 * Math.round((RAID.pointsEarly * spare) / (threat.end - threat.depart) / 10);
    run.outcomes.set(threat, { result: 'read', at: run.t, points });
    add(run, points);
    return [{ type: 'read', threat, points, spare }];
  }
  run.falseAlarms++;
  run.chain = 0;
  run.closedUntil = run.t + RAID.closedFor;
  add(run, RAID.falseAlarm);
  const why = !threat || run.outcomes.has(threat) ? 'nothing' : threat.kind === 'feint' && threat.side === side ? 'feint' : 'wrongSide';
  return [{ type: 'falseAlarm', why }];
}

export interface Summary {
  readonly score: number; readonly raids: number; readonly read: number; readonly falseAlarms: number;
  readonly crates: number; readonly hauled: number; readonly clean: number; readonly bestChain: number;
  /** Average seconds left on the clock when the right bell rang. */
  readonly spare: number;
  readonly advice: string;
}

export function summarize(run: Run): Summary {
  const raids = run.plan.threats.filter((x) => x.kind === 'raid');
  const reads = raids.flatMap((x) => {
    const o = run.outcomes.get(x);
    return o?.result === 'read' ? [x.end - o.at] : [];
  });
  const crates = run.plan.crates.length;
  const spare = reads.length > 0 ? reads.reduce((a, b) => a + b, 0) / reads.length : 0;
  const missed = raids.length - reads.length;
  let advice = 'Sharp on both. Next: ring sooner, while the bow is still in the light.';
  if (missed >= 4) advice = 'You watched the pier. Glance at the chart after every second crate.';
  else if (run.falseAlarms >= 3) advice = 'You rang on nerves. Wait until a boat stays gone.';
  else if (run.hauled < crates * 0.55) advice = 'You watched the chart. Trust one look and go back to work.';
  else if (missed >= 1) advice = 'Good eyes. Remember which way the bow pointed before the fog.';
  return {
    score: run.score, raids: raids.length, read: reads.length, falseAlarms: run.falseAlarms,
    crates, hauled: run.hauled, clean: run.clean, bestChain: run.bestChain, spare, advice,
  };
}
