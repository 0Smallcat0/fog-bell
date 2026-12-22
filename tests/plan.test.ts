import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ANCHORAGES, CHANNEL, GATE, LIGHT_RADIUS, dist } from '../src/core/chart.ts';
import { CRATE, RAID, RUN_SECONDS } from '../src/core/config.ts';
import { BOATS, boatAt, makePlan } from '../src/core/plan.ts';

const plans = Array.from({ length: 1000 }, (_, i) => makePlan(i + 1));

test('the same seed is the same run', () => {
  assert.deepEqual(makePlan(77), makePlan(77));
  assert.notDeepEqual(makePlan(77), makePlan(78));
});

test('every run holds the same raids and feints, one at a time, inside the clock', () => {
  for (const { threats, seed } of plans) {
    assert.equal(threats.filter((x) => x.kind === 'raid').length, RAID.raids, `seed ${seed}`);
    assert.equal(threats.filter((x) => x.kind === 'feint').length, RAID.feints);
    assert.equal(threats[0]!.kind, 'raid');
    threats.forEach((x, i) => {
      assert.ok(x.end < RUN_SECONDS, `seed ${seed}: threat ${i} ends at ${x.end}`);
      if (i > 0) assert.ok(x.depart > threats[i - 1]!.end);
    });
  }
});

test('no raid is a guess: the bow is in the light for over a second and there is time to ring', () => {
  for (const plan of plans) {
    for (const x of plan.threats) {
      const gate = ANCHORAGES[GATE[x.side]];
      const channel = CHANNEL[x.side];
      const bow = Math.atan2(channel.y - gate.y, channel.x - gate.x);
      assert.ok(x.fog - x.depart > 1);
      for (let t = x.depart + 0.01; t < x.fog - 0.01; t += 0.1) {
        const view = boatAt(plan, x.boat, t);
        assert.ok(view.lit, `seed ${plan.seed}: ${BOATS[x.boat]} is dark at ${t}`);
        assert.ok(Math.abs(view.heading - bow) < 0.05, `seed ${plan.seed}: bow of ${BOATS[x.boat]} at ${t}`);
      }
      assert.equal(boatAt(plan, x.boat, x.fog + 0.1).lit, false);
      if (x.kind === 'raid') assert.ok(x.end - x.fog >= RAID.fogEnd);
      else assert.ok(boatAt(plan, x.boat, x.end + 0.05).lit, 'a feint comes back into the light');
    }
  }
});

test('until the fog a feint looks exactly like a raid', () => {
  const seen = { raid: new Set<string>(), feint: new Set<string>() };
  for (const plan of plans.slice(0, 200)) {
    for (const x of plan.threats) {
      const trace = [0.2, 0.6, 1, 1.4].map((dt) => {
        const { p, heading } = boatAt(plan, x.boat, x.depart + dt);
        return [p.x, p.y, heading].map((n) => n.toFixed(6)).join();
      });
      seen[x.kind].add(`${x.side} ${trace.join(' ')}`);
    }
  }
  assert.deepEqual([...seen.raid].sort(), [...seen.feint].sort());
  assert.equal(seen.raid.size, 2);
});

test('the bow points into a channel only when a boat really sails there', () => {
  for (const plan of plans.slice(0, 200)) {
    BOATS.forEach((_, b) => {
      for (let t = 0; t < RUN_SECONDS; t += 0.25) {
        const { p, lit, heading } = boatAt(plan, b, t);
        if (!lit) continue;
        for (const side of ['north', 'south'] as const) {
          const gate = ANCHORAGES[GATE[side]];
          const bow = Math.atan2(CHANNEL[side].y - gate.y, CHANNEL[side].x - gate.x);
          if (dist(p, gate) > LIGHT_RADIUS || Math.abs(heading - bow) > 0.3) continue;
          assert.ok(plan.threats.some((x) => x.boat === b && x.side === side && t >= x.depart && t <= x.end + 0.01), `seed ${plan.seed} ${BOATS[b]} ${t}`);
        }
      }
    });
  }
});

test('boats sail: no jump, no boat faster than twice its speed, clocks in order', () => {
  let fastest = 0;
  for (const plan of plans) {
    for (const track of plan.tracks) {
      for (let i = 1; i < track.length; i++) {
        const a = track[i - 1]!;
        const b = track[i]!;
        assert.ok(b.t >= a.t, `seed ${plan.seed}: clock runs back at ${b.t}`);
        const offChart = b.p.x < 0 || a.p.x < 0;
        if (!offChart && b.t > a.t) fastest = Math.max(fastest, dist(a.p, b.p) / (b.t - a.t));
      }
    }
  }
  assert.ok(fastest < 0.25, `fastest boat ${fastest}`);
});

test('crates never come faster than two hits a second and every run has about as many', () => {
  const counts = plans.map((p) => p.crates.length);
  assert.ok(Math.max(...counts) - Math.min(...counts) <= 8, `${Math.min(...counts)}..${Math.max(...counts)}`);
  for (const { crates } of plans) crates.forEach((t, i) => { if (i > 0) assert.ok(t - crates[i - 1]! > CRATE.window * 2 + 0.3); });
});
