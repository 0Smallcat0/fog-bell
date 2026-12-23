import { makePlan } from '../core/plan.ts';
import type { Plan } from '../core/plan.ts';
import { drawChart } from './chartview.ts';

/** All the crowd window needs: a run is fixed by its seed, so the seed and the clock are the whole picture. */
export interface CrowdFrame { readonly app: 'fog-bell'; readonly seed: number; readonly t: number; readonly live: boolean }

const isFrame = (d: unknown): d is CrowdFrame => typeof d === 'object' && d !== null
  && (d as CrowdFrame).app === 'fog-bell' && Number.isSafeInteger((d as CrowdFrame).seed) && Number.isFinite((d as CrowdFrame).t);

export function startCrowd(draw: (paint: (g: CanvasRenderingContext2D) => void) => void, note: HTMLElement): void {
  document.body.classList.add('crowd');
  document.title = 'Fog Bell: crowd chart';
  let plan: Plan | null = null;
  note.textContent = 'Waiting for the player…';
  // This window takes the keyboard when it opens; the player's keys go back to the game.
  addEventListener('keydown', (e) => {
    if (e.repeat || e.altKey || e.metaKey || e.ctrlKey || e.code === 'KeyC' || e.code === 'KeyF') return;
    e.preventDefault();
    (window.opener as Window | null)?.postMessage({ crowdKey: e.code, key: e.key }, '*');
  });
  const report = (): void => {
    const opener = window.opener as Window | null;
    opener?.postMessage('fog-bell-crowd', '*');
    opener?.postMessage({ focus: document.hasFocus() }, '*');
  };
  for (const change of ['focus', 'blur']) addEventListener(change, report);
  setInterval(report, 1000);
  report();
  addEventListener('message', (e) => {
    if (e.source !== window.opener || !isFrame(e.data)) return;
    const frame = e.data;
    if (plan?.seed !== frame.seed) plan = makePlan(frame.seed);
    const current = plan;
    note.textContent = frame.live
      ? 'You see through the fog. The player does not. Boat heading for the pier? Shout NORTH or SOUTH!'
      : 'Next player: step up. Everyone else: this is your chart.';
    draw((g) => {
      g.fillStyle = '#0d1926';
      g.fillRect(0, 0, 1600, 900);
      g.translate(700, 30);
      drawChart(g, current, frame.t, 840, { clear: true });
    });
  });
}
