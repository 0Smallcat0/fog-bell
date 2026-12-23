# Fog Bell

A 75-second booth game that trains one habit: **look at the map while your hands are busy.**

![A raid got through: the clock has stopped and the chart shows the path the raider took](docs/play.png)

## Why

In a MOBA lane, players miss the roaming enemy because their eyes are on the next minion. The enemy was visible on the minimap a moment earlier, pointed at them. "Look at the map" is easy to say and hard to feel, and a booth game about aim or reflexes does not touch it.

Fog Bell splits your eyes the same way:

- **Left, your hands.** Crates drift past the hook. Press `Space` on each one. The rhythm pays, so you want to keep watching it.
- **Right, your map.** Five boats sail between lit anchorages and vanish in the fog. Before a raid, one bow turns into the north or south channel for 1.5 seconds of light. Ring `↑` or `↓` before it lands. The earlier you ring, the more you score.
- **Feints.** Some boats show the same bow and come back. Ring on nerves and your crane shuts.
- **Caught?** The clock stops for 2.8 seconds and the chart shows, without fog, where the bow turned while you were looking elsewhere.

You get a score, a strip with the seconds you had to spare on every raid, and one line about what to do differently.

## Play

Needs [Node.js](https://nodejs.org) 22.18 or newer.

```sh
npm ci
npm start        # builds and serves http://127.0.0.1:4173
```

`dist/index.html` is the whole game in one file (36 kB, no network). It also runs from a USB stick with a double click.

| Key | |
| --- | --- |
| `Space` | haul, start |
| `↑` `↓` or `W` `S` | ring north, ring south |
| `Enter` | skip the practice, save initials |
| `C` | open the crowd chart |
| `F` / `M` | full screen / mute |
| `Ctrl`+`Shift`+`X` | clear the leaderboard |

The whole game also works by touch. On a phone held upright it turns on its side.

## Made for a queue

- **The queue plays too.** Press `C`, and drag the second window to a second screen. The player's keys work in both windows. It shows the chart without fog, so the people waiting shout "North!" while the player cannot see why. Runs with the crowd chart open have their own leaderboard.
- **Under three minutes per person.** Practice, run and results end on their own. A player who is caught by every raid still gets the full run and is never thrown out.
- **No staff needed.** A demo plays while nobody is there, the practice waits for the right key, and the booth resets 20 seconds after someone walks away.
- **Tournament.** Open the page with `#seed=123` (any whole number from 1 to 2147483647) and every counted run meets the same boats and crates. Each seed has its own leaderboard. The demo and the practice stay as they are. Reload the page after changing the seed.
- **Offline.** The leaderboard stays on the booth's own machine and stores three initials, never a name or an address.

## Does the score measure looking?

`npm run lab` plays 1,000 runs for each of nine simulated players who differ in where their eyes are. They have one pair of eyes: on the pier or on the chart.

<!-- lab:start -->
| Simulated player | Average score | Raids read | Crates hauled |
| --- | ---: | ---: | ---: |
| Never looks at the chart | 830 | 0% | 99% |
| Glances every 8 seconds | 1,232 | 25% | 92% |
| Glances every 4 seconds | 1,765 | 53% | 87% |
| Glances every 2 seconds | 2,294 | 89% | 75% |
| Stares at the chart | 1,846 | 100% | 32% |
| Glances every 2 seconds, rings at every bow | 2,186 | 90% | 67% |
| Mashes `Space` | 57 | 0% | 40% |
| Rings at random | 332 | 63% | 60% |
| Glances every 4 seconds, queue shouting | 3,026 | 93% | 87% |
<!-- lab:end -->

Looking more often pays, up to a point: whoever stares at the chart loses the cargo. Mashing and random ringing end below the player who never looks.

## How it is built

- **A run is a function of its seed.** `src/core` holds the rules, with no browser code. The crowd window receives only the seed and the clock and works out the same chart by itself.
- **Fairness is tested over hundreds of seeds,** the visibility of every raid over 1,000. Every raid shows its bow in the light for more than a second. A feint cannot be told from a raid until the fog. Every run has the same number of raids. No bow points into a channel unless the boat sails there.
- **A key counts when it was pressed,** not at the next frame.
- **No runtime dependencies.** The picture is drawn on a canvas and the sound is made with Web Audio. There are no image, font or audio files.

```sh
npm run check    # types, tests, build
npm run lab      # the simulated players, about 15 seconds
npm run inspect  # IntelliJ IDEA's inspections, needs IDEA_HOME (Linux)
```

| | |
| --- | --- |
| `src/core/plan.ts` | where every boat is at every moment of a run |
| `src/core/run.ts` | scoring |
| `src/core/booth.ts` | demo, practice, run, results, leaderboard, reset |
| `src/core/bots.ts` | the simulated players |
| `src/ui/` | drawing, sound, input, crowd window |

The IntelliJ IDEA inspections also run on every push, without opening the IDE ([tools/inspect.ts](tools/inspect.ts)).

How it was designed: [docs/METHODOLOGY.md](docs/METHODOLOGY.md). How AI was used: [AI_SHOWCASE.md](AI_SHOWCASE.md).

## License

[MIT](LICENSE). All names, art and sounds are original.
