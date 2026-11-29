// steward simulate: plays many reigns with the book's petitioners alone (no model) under four fixed
// ways of answering, and reports how long a reign lasts under each, in days: the 10th percentile,
// the median and the 90th. The same seed gives the same numbers. Every theme plays the same
// numbers, so the theme only words the petitioners.
//
//   approve  approves everyone
//   refuse   refuses everyone
//   random   approves or refuses at even odds, from its own seeded stream
//   greedy   looks one day ahead: tries both answers and keeps the one that leaves the meters
//            closest to 5, by the smaller sum of squared distances from 5. An answer that ends
//            the reign counts as furthest of all; a tie goes to approve.
//
// Each reign starts from a fresh realm. With the book alone there are no stories, echoes or items
// won, so nothing passes from one ruler to the next that could change a number. Items can be held
// from the first day instead, to measure what each is worth (tools/test/items.test.ts). Every
// policy meets the same petitioners in the same order: the game's stream is seeded the same for
// each.

import { METERS, METER_START, decide, newRealm, placeBook, seededRng, type ItemKind, type RealmState, type Rng, type Theme } from '@steward/engine';
import type { Output } from './check.ts';
import { findTheme } from './play.ts';

export const SIMULATE_USAGE = 'steward simulate [--reigns <n>] [--seed <n>] [--theme <id or dir>]';

export const POLICIES = ['approve', 'refuse', 'random', 'greedy'] as const;
export type Policy = (typeof POLICIES)[number];

export const DEFAULT_REIGNS = 10000;
export const DEFAULT_SEED = 1;
/** No reign is played past this day; one that gets there is counted as lasting this long. */
export const DAY_LIMIT = 10000;

export interface PolicyResult {
  policy: Policy;
  /** Reign lengths in days, by nearest rank. */
  p10: number;
  median: number;
  p90: number;
  longest: number;
  /** Reigns stopped at DAY_LIMIT. */
  stopped: number;
}

/** How far the meters are from the middle: the sum of squared distances from 5. A reign that is
 * over is furthest of all. */
export function distance(s: RealmState): number {
  if (s.reign.over) return Infinity;
  return METERS.reduce((sum, m) => sum + (s.reign.meters[m] - METER_START) ** 2, 0);
}

/** The realm after `policy` answers the visitor before the ruler. */
export function answer(s: RealmState, theme: Theme, policy: Policy, coin: Rng): RealmState {
  switch (policy) {
    case 'approve':
      return decide(s, true, theme).state;
    case 'refuse':
      return decide(s, false, theme).state;
    case 'random':
      return decide(s, coin() < 0.5, theme).state;
    case 'greedy': {
      const yes = decide(s, true, theme).state;
      const no = decide(s, false, theme).state;
      return distance(no) < distance(yes) ? no : yes;
    }
  }
}

/** One reign from a fresh realm, `items` held from its first day: a book petitioner each day until
 * a meter reaches an edge. Its length in days, as the game counts them (the day the reign ended on). */
export function playReign(theme: Theme, policy: Policy, game: Rng, coin: Rng, items: readonly ItemKind[] = []): { days: number; stopped: boolean } {
  let s = newRealm();
  s.world.items = items.map((kind, i) => ({ name: `Item ${i + 1}`, about: '', kind, tick: 0 }));
  while (!s.reign.over && s.reign.day < DAY_LIMIT) {
    s = answer(placeBook(s, theme, game), theme, policy, coin);
  }
  return { days: s.reign.day, stopped: !s.reign.over };
}

/** The p-th percentile of `sorted` (ascending), by nearest rank: the smallest value with at least
 * p% of the values at or below it. */
export function percentile(sorted: readonly number[], p: number): number {
  if (!sorted.length) throw new Error('percentile: no values');
  if (!(p > 0 && p <= 100)) throw new Error(`percentile: ${p} is not above 0 and at most 100`);
  return sorted[Math.ceil((p / 100) * sorted.length) - 1]!;
}

export interface SimulateOptions {
  /** Held in every reign from its first day. */
  items?: readonly ItemKind[];
  /** The policies to play (all of them when unset). */
  policies?: readonly Policy[];
}

/** `reigns` reigns under each policy. */
export function simulate(theme: Theme, reigns: number, seed: number, opts: SimulateOptions = {}): PolicyResult[] {
  if (!Number.isInteger(reigns) || reigns < 1) throw new Error(`reigns: ${reigns} is not a whole number above 0`);
  return (opts.policies ?? POLICIES).map((policy) => {
    const game = seededRng(seed);
    const coin = seededRng(seed + 1);
    const days: number[] = [];
    let stopped = 0;
    for (let i = 0; i < reigns; i++) {
      const r = playReign(theme, policy, game, coin, opts.items);
      days.push(r.days);
      if (r.stopped) stopped++;
    }
    days.sort((a, b) => a - b);
    return { policy, p10: percentile(days, 10), median: percentile(days, 50), p90: percentile(days, 90), longest: days.at(-1)!, stopped };
  });
}

/** The results as a small table. */
export function formatResults(results: readonly PolicyResult[]): string[] {
  const head = ['policy', '10th', 'median', '90th', 'longest'];
  const rows = results.map((r) => [r.policy, String(r.p10), String(r.median), String(r.p90), String(r.longest)]);
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((row) => row[i]!.length)));
  const line = (cells: string[]) => cells.map((c, i) => (i === 0 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join('  ');
  const out = [line(head), ...rows.map(line)];
  for (const r of results) if (r.stopped) out.push(`${r.policy}: ${r.stopped} reigns stopped at day ${DAY_LIMIT}`);
  return out;
}

/** Runs the simulation; the exit code: 0 done, 1 the theme does not load, 2 the command was wrong. */
export function simulateCommand(args: readonly string[], out: Output): number {
  let reigns = DEFAULT_REIGNS;
  let seed = DEFAULT_SEED;
  let theme = 'fantasy';
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = [args[i], args[i + 1]];
    const n = Number(value);
    if (flag === '--theme' && value) theme = value;
    else if (flag === '--reigns' && value && Number.isInteger(n) && n > 0) reigns = n;
    else if (flag === '--seed' && value && Number.isInteger(n)) seed = n;
    else {
      out.error(`${flag === undefined ? '' : `${flag}${value === undefined ? '' : ` ${value}`}: not understood\n`}usage: ${SIMULATE_USAGE}`);
      return 2;
    }
  }
  let loaded: Theme;
  try {
    loaded = findTheme(theme);
  } catch (e) {
    out.error((e as Error).message);
    return 1;
  }
  const started = performance.now();
  const results = simulate(loaded, reigns, seed);
  const secs = ((performance.now() - started) / 1000).toFixed(1);
  out.log(`${loaded.name} (${loaded.id}): ${reigns} reigns under each policy, seed ${seed}, the book's petitioners only. Days a reign lasts:`);
  for (const line of formatResults(results)) out.log(line);
  out.log(`(${secs} s)`);
  return 0;
}
