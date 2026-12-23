/** All sound is made here from oscillators and noise; there are no audio files. */
let ctx: AudioContext | null = null;
let out: GainNode | null = null;
let muted = false;

/** Browsers only allow sound after the first key or touch. */
export function wake(): void {
  if (!ctx) {
    ctx = new AudioContext({ latencyHint: 'interactive' });
    out = ctx.createGain();
    out.gain.value = muted ? 0 : 0.5;
    out.connect(ctx.destination);
  }
  // Not only 'suspended': Safari says 'interrupted' after the page was hidden.
  if (ctx.state !== 'running') void ctx.resume();
}
export function toggleMute(): boolean {
  muted = !muted;
  if (out) out.gain.value = muted ? 0 : 0.5;
  return muted;
}

function tone(freq: number, seconds: number, level: number, type: OscillatorType = 'sine', slideTo = freq): void {
  if (!ctx || !out) return;
  const t = ctx.currentTime;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(slideTo, t + seconds);
  gain.gain.setValueAtTime(level, t);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + seconds);
  osc.connect(gain).connect(out);
  osc.start(t);
  osc.stop(t + seconds);
}

/** Partials of a cast bell; south is a fifth lower than north. */
export function bell(side: 'north' | 'south'): void {
  const f = side === 'north' ? 587 : 392;
  for (const [ratio, level, seconds] of [[0.5, 0.25, 1.6], [1, 0.4, 1.3], [1.19, 0.22, 0.9], [1.5, 0.16, 0.7], [2, 0.2, 0.5], [2.74, 0.1, 0.3]] as const) tone(f * ratio, seconds, level);
}
export const thock = (clean: boolean, chain: number): void => {
  tone(clean ? 220 : 160, 0.09, 0.6, 'triangle', 70);
  if (clean) tone(523 * 2 ** (Math.min(chain, 10) / 12), 0.12, 0.12);
};
export const slip = (): void => tone(110, 0.14, 0.25, 'sawtooth', 70);
export const wrong = (): void => { tone(233, 0.4, 0.2, 'square', 196); };
export const horn = (): void => { tone(98, 1.1, 0.35, 'sawtooth', 92); tone(147, 1.1, 0.2, 'sawtooth', 139); };
export const tick = (last: boolean): void => tone(last ? 880 : 440, last ? 0.35 : 0.12, 0.25);
