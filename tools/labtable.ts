import type { HABITS } from '../src/core/bots.ts';

const LABELS: Record<keyof typeof HABITS, string> = {
  neverLooks: 'Never looks at the chart',
  every8s: 'Glances every 8 seconds',
  every4s: 'Glances every 4 seconds',
  every2s: 'Glances every 2 seconds',
  onlyChart: 'Stares at the chart',
  every2sNervous: 'Glances every 2 seconds, rings at every bow',
  masher: 'Mashes `Space`',
  bellSpammer: 'Rings at random',
  every4sWithCrew: 'Glances every 4 seconds, queue shouting',
};

export function labTable(json: string): string {
  const { habits } = JSON.parse(json) as { habits: Record<string, { score: number; raidsRead: number; cratesHauled: number }> };
  return Object.entries(LABELS).map(([key, label]) => {
    const h = habits[key]!;
    return `| ${label} | ${h.score.toLocaleString('en-US')} | ${Math.round(h.raidsRead)}% | ${Math.round(h.cratesHauled)}% |`;
  }).join('\n');
}
