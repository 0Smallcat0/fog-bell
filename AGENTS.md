# Working on Fog Bell

- `npm run check` must pass before a change is done. After a change to `src/core/config.ts`, `plan.ts`, `run.ts` or `bots.ts`, run `npm run lab` too: the README table is tested against `docs/lab.json`.
- `src/core` never touches the browser, the clock or `Math.random`. Time and seeds come in as arguments.
- Node runs the TypeScript directly: erasable syntax only, imports end in `.ts`.
- No runtime dependencies and no asset files. The build stays one HTML file that works offline from `file://`.
- A raid must always be readable. Do not weaken a test in `tests/plan.test.ts` to make a change fit.
- `npm run inspect` must report nothing. If a finding is a false alarm, switch that inspection off in `tools/inspections.xml` and say why there.
- Names, art and sounds are original. Nothing from Riot Games, Cloud9 or JetBrains goes into the game.
