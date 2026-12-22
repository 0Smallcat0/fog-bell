/** Every number that shapes a run. Times are seconds, distances are fractions of the chart's width. */
export const RUN_SECONDS = 75;

export const CRATE = {
  first: 1.5,
  /** Gap between crates at the start and at the end of a run. */
  gapStart: 1.3,
  gapEnd: 0.95,
  jitter: 0.12,
  /** A pull this close to the hook counts, and this close is clean. */
  window: 0.12,
  clean: 0.05,
  points: 20,
  cleanPoints: 30,
  chainMax: 10,
  /** Pulling at empty water jams the crane, so mashing never pays. */
  jam: 0.45,
} as const;

export const RAID = {
  /** Every run has the same number of raids and feints; the seed only moves them around. */
  raids: 8,
  feints: 4,
  firstAt: 6,
  lastAt: 67,
  /** From entering the fog to reaching the pier, at the start and at the end of a run. */
  fogStart: 4.8,
  fogEnd: 3.2,
  /** A feint shows its bow to the channel exactly like a raid, then comes back out of the fog. */
  feintFog: 1.9,
  pointsMin: 100,
  pointsEarly: 200,
  caught: -150,
  falseAlarm: -150,
  /** After a false alarm the crane stands still. */
  closedFor: 2,
  bellCooldown: 0.6,
} as const;

export const BOAT = {
  speed: 0.1,
  /** Speed on the visible stretch out of an anchorage: gives the tell its length. */
  tellSpeed: 0.085,
  dwellMin: 0.8,
  dwellMax: 2.4,
  awayAfterRaid: 2.5,
} as const;

export const REPLAY_SECONDS = 2.8;
