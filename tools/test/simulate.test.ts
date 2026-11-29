// steward simulate: each policy's median reign lands in its recorded band, the spread and order of
// the policies hold, the same seed repeats, the theme changes no number, and the command refuses
// what it does not understand.
//
// The bands were set from the run after the balance pass, `steward
// simulate` (10,000 reigns, seed 1):
//
//   policy   10th  median  90th
//   approve     2       3     7
//   refuse      3       6    10
//   random      3       5    11
//   greedy     13      25    46
//
// Each band is that run's number, give or take a day. To stay fast this file plays 2,000 reigns
// (and 1,000 under a second seed): over seeds 1 to 10 at 1,000 and 2,000 reigns the medians never
// left these bands.

import { join, resolve } from 'node:path';
import { bookVisitor, decide, newRealm, type RealmState, type Theme } from '@steward/engine';
import { beforeAll, describe, expect, it } from 'vitest';
import { findTheme } from '../src/play.ts';
import { POLICIES, answer, distance, formatResults, percentile, simulate, simulateCommand, type Policy, type PolicyResult } from '../src/simulate.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');
const STUB = join(ROOT, 'packages', 'engine', 'test', 'fixtures', 'stub');

/** [lowest, highest] for each policy, in days. */
const MEDIAN: Record<Policy, [number, number]> = { approve: [3, 5], refuse: [6, 8], random: [5, 7], greedy: [38, 41] };
const P10: Record<Policy, [number, number]> = { approve: [1, 3], refuse: [3, 5], random: [2, 4], greedy: [20, 22] };
const P90: Record<Policy, [number, number]> = { approve: [6, 8], refuse: [11, 13], random: [11, 13], greedy: [74, 76] };

const fantasy = findTheme('fantasy');
const byPolicy = (results: readonly PolicyResult[]) => Object.fromEntries(results.map((r) => [r.policy, r])) as Record<Policy, PolicyResult>;
const inBand = (value: number, [lo, hi]: [number, number]) => value >= lo && value <= hi;

let main: Record<Policy, PolicyResult>;
beforeAll(() => {
  main = byPolicy(simulate(fantasy, 2000, 1));
}, 30_000);

describe('the balance', () => {
  it('puts each policy\'s median reign in its band', () => {
    for (const p of POLICIES) expect(inBand(main[p].median, MEDIAN[p]), `${p}: median ${main[p].median}, band ${MEDIAN[p].join(' to ')}`).toBe(true);
  });

  it('keeps the spread: the 10th and 90th percentiles in their bands, and every reign ending by itself', () => {
    for (const p of POLICIES) {
      expect(inBand(main[p].p10, P10[p]), `${p}: 10th ${main[p].p10}`).toBe(true);
      expect(inBand(main[p].p90, P90[p]), `${p}: 90th ${main[p].p90}`).toBe(true);
      expect(main[p].stopped, p).toBe(0);
    }
  });

  it('keeps the order: always approving is shortest, then at random, then always refusing; greedy outlasts them all by far', () => {
    const { approve, refuse, random, greedy } = main;
    expect(approve.median).toBeLessThan(random.median);
    expect(random.median).toBeLessThan(refuse.median);
    expect(greedy.median).toBeGreaterThan(2 * refuse.median);
  });

  it('holds its bands under another seed', () => {
    const other = byPolicy(simulate(fantasy, 1000, 2));
    for (const p of POLICIES) expect(inBand(other[p].median, MEDIAN[p]), `${p}: median ${other[p].median}`).toBe(true);
  });

  it('repeats exactly for the same seed, and plays the same numbers under any theme', () => {
    const stub = findTheme(STUB);
    const once = simulate(fantasy, 200, 7);
    expect(simulate(fantasy, 200, 7)).toEqual(once);
    expect(simulate(stub, 200, 7)).toEqual(once);
    expect(simulate(fantasy, 200, 8)).not.toEqual(once);
  });
});

describe('the policies', () => {
  /** A realm at `meters` with the book's petitioner for `slot` before the ruler. */
  function before(theme: Theme, slot: 'D03' | 'D07' | 'D12', meters: Partial<RealmState['reign']['meters']>): RealmState {
    const s = newRealm();
    Object.assign(s.reign.meters, meters);
    s.reign.current = { id: 'v1', ...bookVisitor(theme, slot) };
    return s;
  }
  const never = () => {
    throw new Error('no coin is tossed');
  };

  it('greedy keeps the meters nearest the middle, never ends a reign it can keep, and approves on a tie', () => {
    // From 5 across, a pardon approved leaves 8 and 3 (13 from the middle), refused 3 and 6 (5): refused.
    expect(answer(before(fantasy, 'D03', {}), fantasy, 'greedy', never).reign.meters).toEqual({ wealth: 5, people: 3, power: 6, magic: 5 });
    // People at 2: refusing the winter stores ends the reign, so it approves, whatever it costs.
    expect(answer(before(fantasy, 'D12', { people: 2 }), fantasy, 'greedy', never).reign.over).toBe(false);
    // People 4, the rest 5: either way leaves 5 from the middle, so it approves.
    expect(answer(before(fantasy, 'D07', { people: 4 }), fantasy, 'greedy', never).reign.last?.approved).toBe(true);
  });

  it('measures distance as the sum of squared distances from 5, an ended reign furthest', () => {
    const s = newRealm();
    expect(distance(s)).toBe(0);
    s.reign.meters = { wealth: 2, people: 8, power: 5, magic: 6 };
    expect(distance(s)).toBe(19);
    const over = decide(before(fantasy, 'D12', { people: 2 }), false, fantasy).state;
    expect(distance(over)).toBe(Infinity);
  });
});

describe('percentiles', () => {
  it('are by nearest rank', () => {
    const ten = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10];
    expect([10, 50, 90, 100].map((p) => percentile(ten, p))).toEqual([1, 5, 9, 10]);
    expect(percentile([4, 9], 50)).toBe(4);
    expect(percentile([7], 10)).toBe(7);
  });

  it('refuse no values, or a percentile out of range', () => {
    expect(() => percentile([], 50)).toThrow(/no values/);
    expect(() => percentile([1, 2], 0)).toThrow(/not above 0/);
    expect(() => percentile([1, 2], 101)).toThrow(/not above 0/);
    expect(() => simulate(fantasy, 0, 1)).toThrow(/not a whole number/);
  });
});

describe('steward simulate', () => {
  function run(...args: string[]) {
    const out: string[] = [];
    const err: string[] = [];
    const code = simulateCommand(args, { log: (l) => out.push(l), error: (l) => err.push(l) });
    return { code, out, err };
  }

  it('prints a line for each policy', () => {
    const r = run('--reigns', '50', '--seed', '3');
    expect(r.code).toBe(0);
    expect(r.err).toEqual([]);
    expect(r.out[0]).toBe("The Crooked Crown (fantasy): 50 reigns under each policy, seed 3, the book's petitioners only. Days a reign lasts:");
    expect(r.out.slice(1, 6)).toEqual(formatResults(simulate(fantasy, 50, 3)));
    expect(r.out[1]).toMatch(/^policy\s+10th\s+median\s+90th\s+longest$/);
    expect(r.out.slice(2, 6).map((l) => l.split(/\s+/)[0])).toEqual([...POLICIES]);
  });

  it('exits 2 on what it does not understand', () => {
    for (const args of [['--reigns', '0'], ['--reigns', 'many'], ['--reigns'], ['--seed', '1.5'], ['--fast', 'yes']]) {
      const r = run(...args);
      expect(r.code, args.join(' ')).toBe(2);
      expect(r.err.join('\n'), args.join(' ')).toContain('usage: steward simulate');
    }
  });

  it('exits 1 on a theme that does not load', () => {
    const r = run('--theme', 'no-such-theme', '--reigns', '5');
    expect(r.code).toBe(1);
    expect(r.err[0]).toMatch(/does not load/);
  });
});
