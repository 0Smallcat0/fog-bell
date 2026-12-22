# How AI was used

Fog Bell was written with Claude Code, an AI coding agent, working to a brief set by a human. The agent wrote the rules, tests, drawing and documents in this repository. The part worth sharing is how it was kept honest.

**1. Rules before pixels.** `src/core` has no browser code, so the agent could play thousands of runs in seconds and did not have to guess whether the game was fair.

**2. Simulated players instead of opinions.** An agent will tell you that its own game is well balanced. This one had to show it: nine simulated players, one table, and the habit of looking had to win. In the first version, ringing at random beat hauling every crate. The numbers are in [docs/METHODOLOGY.md](docs/METHODOLOGY.md).

**3. Tests that describe the promise.** "No raid is a guess" is a test over 1,000 seeds. It found raids that ran past the end of the clock.

**4. Looking at the screen.** All tests were green while two boats sat on top of each other. The agent took screenshots of the built page, saw it, and changed both the drawing and the rule about anchored boats.

**5. Numbers that cannot drift.** The table in the README is compared with `docs/lab.json` in the test suite.
