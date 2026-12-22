# Methodology

## The question

What can 75 seconds at a booth teach that a player takes into the next match? We chose the glance at the minimap: a short look away from the thing your hands are doing.

## From the skill to the rules

| In the lane | In Fog Bell |
| --- | --- |
| last-hitting asks for your eyes at a fixed rhythm | crates pass the hook every 1.3 s, later every 0.95 s |
| the enemy shows on the minimap for a moment | a bow turns into a channel for 1.5 s of light |
| then the enemy is missing | the boat is in the fog for about 4.7 s, later about 3.4 s |
| a roam can be a fake | 4 of the 12 turns are feints: the boat is back in the light after 1.9 s |
| calling it early saves the lane | the bell pays 100 points plus up to 200 for the time left |
| calling everything makes the team stop listening | a false bell costs 150 points and shuts the crane for 2 s |

## Balance by simulated players

A game about looking must reward looking. We wrote players who have one pair of eyes and a habit: never look, look every 8, 4 or 2 seconds, stare at the chart, mash the keys, ring at random, or listen to a shouting queue. `npm run lab` plays them and writes [lab.json](lab.json).

The first rules failed that check. Ringing at random beat a player who never looked, 1,325 points to 756, because a false bell cost only 50. Mashing had to be ruled out as well, so a pull at empty water now jams the crane. The false bell went to 150 points, and random ringing fell below never looking.

The simulated players compare rules with each other.

## Fairness by tests

A raid the player could not have seen teaches nothing. `tests/plan.test.ts` walks 1,000 seeds and checks every raid and every feint, moment by moment. It caught a schedule in which the last raids ran past the end of the clock; the run now has 8 raids and 4 feints, and all of them end in time.

Screenshots showed what tests did not. Two boats at one anchorage covered each other, so every boat has its own berth. A boat that had just arrived seemed to point at the channel, so anchored boats swing to face the open sea, and a bow in the channel means one thing.

## The booth

`src/core/booth.ts` is the evening at the booth without the picture: demo, practice, countdown, run, results, leaderboard, reset. The tests play it from start to end, walk away in the middle, and put a hundred players through in a row.
