# How AI was used

Fog Bell was written with Claude Code to a brief set by a human, then extended and checked with two JetBrains tools: Junie built a feature and found eight defects, and IntelliJ IDEA inspects every push. The part worth sharing is how the agents were kept honest.

**1. JetBrains Junie, first as builder, then as second reader.** Junie CLI got two tasks, each in one message, and did not commit anything itself. The code was read and the checks were run again before each commit.

- *Builder (Claude Sonnet 5.6 in Junie, 9 minutes).* Task: a tournament mode, so that all players of one event meet the same boats and crates. Junie wrote the tests first, gave each seed its own leaderboard, and took screenshots of the page. The first screenshots showed the seed line pushing the button onto the crane, so it moved the line above the title.
- *Second reader (Claude Opus 5.6 in Junie, 17 minutes).* Task: "The game stands on an exhibition booth for eight hours a day. Look for real defects that a visitor or the booth staff would meet. Drop every suspect you cannot reproduce." It listed 16 suspects, reproduced eight and fixed those.

All 32 tests were green before the second task. These are three of the eight defects it still found:

| What a visitor would have seen | Why the tests missed it |
| --- | --- |
| The page freezes for good if you tap your second initial within 0.8 seconds of the result | A loop in the page waited for a cursor that the booth was still holding |
| After someone skips the practice during a pause, the next player's practice starts with still water | No test skipped at that moment |
| A normal tab and a tournament tab erase each other's scores | Every test used one tab |

Three of the eight fixes came with a test that failed before. The other five need a browser and were checked with a throwaway script on the old and the new build. The order that worked: ask for proof before a fix, and ask for the list of suspects that turned out to be fine.

**2. A second reader that is not a language model.** IntelliJ IDEA 2026.3.2 inspected the project without its window. Its first run listed 22 findings. Nine were changed: a font without a fallback, two templates that built HTML attributes out of string pieces, a README sentence of 53 words, and wording. The rest were false alarms, most of them CSS classes that the game sets while it runs. The two inspections behind them are switched off in [tools/inspections.xml](tools/inspections.xml) with the reason next to them. `npm run inspect` repeats the check, and CI runs it on every push.

**3. Rules before pixels.** `src/core` has no browser code, so the agent could play thousands of runs in seconds and did not have to guess whether the game was fair.

**4. Simulated players instead of opinions.** An agent will tell you that its own game is fair. This one had to show it: nine simulated players, one table, and the habit of looking had to win. In the first version, ringing at random beat hauling every crate. The numbers are in [docs/METHODOLOGY.md](docs/METHODOLOGY.md).

**5. Tests that describe the promise.** "No raid is a guess" is a test over 1,000 seeds. It found raids that ran past the end of the clock.

**6. Looking at the screen.** All tests were green while two boats sat on top of each other. The agent took screenshots of the built page, saw it, and changed both the drawing and the rule about anchored boats.

**7. Numbers that cannot drift.** The table in the README is compared with `docs/lab.json` in the test suite.
