import { BOARD_SIZE, addEntry, isSeed, rankOf } from './board.ts';
import type { Entry } from './board.ts';
import type { Side } from './chart.ts';
import { REPLAY_SECONDS } from './config.ts';
import { makePlan } from './plan.ts';
import type { Threat } from './plan.ts';
import { activeThreat, advance, haul, ring, startRun, summarize } from './run.ts';
import type { GameEvent, Run, Summary } from './run.ts';

export type Screen = 'attract' | 'practice' | 'countdown' | 'play' | 'results' | 'board';
export type Key = 'haul' | Side | 'left' | 'right' | 'enter' | 'again' | { readonly letter: string };
/** What the practice is waiting for. The clock stands still while `frozen`. */
export type Lesson = 'crate' | 'rhythm' | 'bow' | 'feint' | 'look' | 'back';

export const IDLE_SECONDS = 20;
const COUNTDOWN = 3;
const HOLD = { feint: 2.4, back: 3.5 } as const;
const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

/** Practice needs one raid and then one feint; the first seed that has them will do. */
export const PRACTICE_SEED = ((): number => {
  for (let seed = 1; ; seed++) if (makePlan(seed).threats[1]!.kind === 'feint') return seed;
})();

/** The tournament seed in a page address such as `#seed=123`; anything else is no tournament. */
export function parseSeed(hash: string): number | undefined {
  const seed = Number(/^#seed=(\d+)$/.exec(hash)?.[1]);
  return isSeed(seed) ? seed : undefined;
}

export interface BoothOptions {
  readonly seed: () => number;
  /** Tournament seed: every counted run uses it. */
  readonly water?: number | undefined;
  readonly now: () => number;
  readonly board: readonly Entry[];
  readonly save: (board: readonly Entry[]) => void;
}

/** The whole evening at the booth, without a pixel: which screen is up, what a key does there, when it moves on. */
export class Booth {
  screen: Screen = 'attract';
  run: Run;
  /** Seconds since this screen came up. */
  at = 0;
  idle = 0;
  replay: { readonly threat: Threat; at: number } | null = null;
  lesson: Lesson = 'crate';
  frozen = false;
  summary: Summary | null = null;
  rank = 0;
  initials = ['A', 'A', 'A'];
  cursor = 0;
  board: readonly Entry[];
  saved: Entry | null = null;
  /** A crowd window was open at some point in this run. */
  crew = false;
  crowdOpen = false;
  readonly #options: BoothOptions;
  #hold = 0;
  #sinceReplay = Infinity;

  constructor(options: BoothOptions) {
    this.#options = options;
    this.board = options.board;
    this.run = startRun(options.seed());
  }

  get water(): number | undefined { return this.#options.water; }
  get ranked(): boolean { return this.rank > 0 && this.rank <= BOARD_SIZE; }
  get countdown(): number { return Math.ceil(COUNTDOWN - this.at); }
  /** Seconds until the booth resets itself for the next player, on the screens where it does. */
  get resetIn(): number { return Math.max(0, Math.ceil(IDLE_SECONDS - this.idle)); }

  tick(dt: number): GameEvent[] {
    this.at += dt;
    this.idle += dt;
    switch (this.screen) {
      case 'attract': return this.#demo(dt);
      case 'practice':
        if (this.idle >= IDLE_SECONDS) this.#show('attract');
        else return this.#practise(dt);
        return [];
      case 'countdown':
        if (this.at >= COUNTDOWN) this.#show('play');
        return [];
      case 'play': return this.#play(dt);
      case 'results':
      case 'board':
        if (this.idle >= IDLE_SECONDS) this.#show('attract');
        return [];
    }
  }

  press(key: Key): GameEvent[] {
    this.idle = 0;
    switch (this.screen) {
      case 'attract':
        if (key === 'haul' || key === 'enter') this.#show('practice');
        return [];
      case 'practice': return this.#practiceKey(key);
      case 'countdown': return [];
      case 'play':
        if (this.replay) return [];
        if (key === 'haul') return haul(this.run);
        if (key === 'north' || key === 'south') return ring(this.run, key);
        return [];
      case 'results':
        // Whoever hammers SPACE past the last second should still see their result.
        if (this.at > (key === 'haul' ? 3 : 0.8)) this.#resultsKey(key);
        return [];
      case 'board':
        if (this.at <= 0.4) return [];
        if (key === 'haul' || key === 'enter') this.#show('practice');
        else if (key === 'again') this.#show('countdown');
        return [];
    }
  }

  clearBoard(): void {
    this.board = [];
    this.saved = null;
    this.#options.save(this.board);
  }

  #show(screen: Screen): void {
    this.screen = screen;
    this.at = 0;
    this.idle = 0;
    this.replay = null;
    this.frozen = false;
    this.#hold = 0;
    this.#sinceReplay = Infinity;
    if (screen === 'attract') this.run = startRun(this.#options.seed());
    if (screen === 'countdown') {
      this.run = startRun(this.water ?? this.#options.seed());
      this.crew = false;
    }
    if (screen === 'practice') {
      this.run = startRun(PRACTICE_SEED);
      this.lesson = 'crate';
    }
  }

  #demo(dt: number): GameEvent[] {
    const { run } = this;
    const events = advance(run, run.t + dt);
    const crate = run.plan.crates[run.nextCrate];
    if (crate !== undefined && run.t >= crate && !run.taken.has(run.nextCrate)) events.push(...haul(run));
    const threat = activeThreat(run);
    if (threat?.kind === 'raid' && run.t > threat.fog + 0.4 && !run.outcomes.has(threat)) events.push(...ring(run, threat.side));
    if (run.over) this.run = startRun(this.#options.seed());
    return events;
  }

  #practise(dt: number): GameEvent[] {
    const { run } = this;
    const [raid, feint] = run.plan.threats as readonly [Threat, Threat];
    if (this.#hold > 0) {
      this.idle = 0;
      this.#hold -= dt;
      if (this.#hold > 0) return [];
      this.frozen = false;
      if (this.lesson === 'back') { this.#show('countdown'); return []; }
      this.lesson = 'look';
    }
    if (this.frozen) return [];
    const stops: readonly [Lesson, number][] = [['crate', run.plan.crates[0]!], ['bow', raid.depart + 1], ['feint', feint.depart + 1], ['back', feint.end + 0.3]];
    const stop = stops.find(([, at]) => at > run.t);
    const events = advance(run, Math.min(run.t + dt, stop?.[1] ?? Infinity));
    if (stop && run.t >= stop[1]) {
      this.lesson = stop[0];
      this.frozen = true;
      this.idle = 0;
      if (stop[0] === 'crate') {
        // An early pull must not spoil the lesson: no jam, and no waiting for a crate that is already hauled.
        run.closedUntil = 0;
        if (run.taken.has(0)) { this.lesson = 'rhythm'; this.frozen = false; }
      }
      if (stop[0] === 'feint' || stop[0] === 'back') this.#hold = HOLD[stop[0]];
    }
    return events;
  }

  #practiceKey(key: Key): GameEvent[] {
    if (key === 'enter') { this.#show('countdown'); return []; }
    if (key === 'haul') {
      if (this.frozen && this.lesson !== 'crate') return [];
      const events = haul(this.run);
      if (this.frozen) { this.frozen = false; this.lesson = 'rhythm'; }
      return events;
    }
    if (this.frozen && this.lesson === 'bow' && key === this.run.plan.threats[0]!.side) {
      this.frozen = false;
      this.lesson = 'rhythm';
      return ring(this.run, key);
    }
    // Ringing at the feint is the mistake this lesson is about, so it has to sound like one.
    if (this.lesson === 'look' && (key === 'north' || key === 'south')) return ring(this.run, key);
    return [];
  }

  #play(dt: number): GameEvent[] {
    if (this.crowdOpen) this.crew = true;
    if (this.replay) {
      this.replay.at += dt;
      if (this.replay.at >= REPLAY_SECONDS) { this.replay = null; this.#sinceReplay = 0; }
      return [];
    }
    // After a replay the water picks up speed again, so the next crate is not a cheap shot.
    this.#sinceReplay += dt;
    const rate = Math.min(1, 0.35 + this.#sinceReplay * 1.1);
    const events = advance(this.run, this.run.t + dt * rate);
    const caught = events.find((e) => e.type === 'caught');
    if (caught) this.replay = { threat: caught.threat, at: 0 };
    if (this.run.over) {
      this.summary = summarize(this.run);
      this.rank = this.run.score > 0 ? rankOf(this.board, this.run.score, this.crew, this.water) : 0;
      this.initials = ['A', 'A', 'A'];
      this.cursor = 0;
      this.saved = null;
      this.#show('results');
    }
    return events;
  }

  #resultsKey(key: Key): void {
    if (!this.ranked) {
      if (key === 'haul' || key === 'enter') this.#show('board');
      return;
    }
    if (typeof key === 'object') {
      if (!/^[A-Z0-9]$/.test(key.letter)) return;
      this.initials[this.cursor] = key.letter;
      this.cursor = Math.min(2, this.cursor + 1);
    } else if (key === 'left') this.cursor = Math.max(0, this.cursor - 1);
    else if (key === 'right') this.cursor = Math.min(2, this.cursor + 1);
    else if (key === 'north' || key === 'south') {
      const i = LETTERS.indexOf(this.initials[this.cursor]!) + (key === 'north' ? 1 : -1);
      this.initials[this.cursor] = LETTERS[(i + LETTERS.length) % LETTERS.length]!;
    } else if (key === 'enter') {
      this.saved = { name: this.initials.join(''), score: this.run.score, read: this.summary!.read, crew: this.crew, at: this.#options.now(), ...(this.water !== undefined && { seed: this.water }) };
      this.board = addEntry(this.board, this.saved);
      this.#options.save(this.board);
      this.#show('board');
    }
  }
}
