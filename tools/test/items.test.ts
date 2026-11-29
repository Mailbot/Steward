// What each item is worth: the median reign, in days, with it held from the first day, under the
// random and greedy policies of steward simulate (the book's petitioners, the real rules through
// decide). Each is pinned in a band, so a change that makes an item much stronger or weaker shows up
// in review. The bands are this file's run after the balance pass, give or
// take a day. To stay fast it plays 400 reigns for each, at seed 1 (the CLI plays 10,000); at 400
// reigns the medians move by about a day from seed to seed, the full hand's greedy one by more.
//
//   held                      random  greedy
//   nothing                        6      24
//   steady wealth                  6      38
//   ward                           8      32
//   wealth ward                    7      33
//   people ward                    6      29
//   power ward                     6      28
//   magic ward                     6      26
//   second wind                    9      28
//   ward and three steadies        9     143
//
// The order that matters is held too: for a player who answers at random, the ward is worth more
// than the wealth ward, and second wind more than nothing. (Greedy sees the exact amounts, so for it
// the two wards are worth about the same.)

import type { ItemKind } from '@steward/engine';
import { beforeAll, describe, expect, it } from 'vitest';
import { findTheme } from '../src/play.ts';
import { simulate } from '../src/simulate.ts';

const REIGNS = 400;
const SEED = 1;

const HANDS = {
  nothing: [],
  'steady wealth': ['steady_wealth'],
  ward: ['ward'],
  'wealth ward': ['ward_wealth'],
  'people ward': ['ward_people'],
  'power ward': ['ward_power'],
  'magic ward': ['ward_magic'],
  'second wind': ['second_wind'],
  'ward and three steadies': ['ward', 'steady_wealth', 'steady_people', 'steady_power'],
} as const satisfies Record<string, readonly ItemKind[]>;
type Hand = keyof typeof HANDS;

/** The recorded medians, in days: [random, greedy]. */
const FIRST: Record<Hand, [number, number]> = {
  nothing: [6, 37],
  'steady wealth': [6, 62],
  ward: [8, 46],
  'wealth ward': [7, 48],
  'people ward': [6, 44],
  'power ward': [6, 44],
  'magic ward': [6, 44],
  'second wind': [9, 43],
  'ward and three steadies': [9, 484],
};

const fantasy = findTheme('fantasy');
const median: Partial<Record<Hand, { random: number; greedy: number }>> = {};

beforeAll(() => {
  for (const hand of Object.keys(HANDS) as Hand[]) {
    const [random, greedy] = simulate(fantasy, REIGNS, SEED, { items: HANDS[hand], policies: ['random', 'greedy'] });
    median[hand] = { random: random!.median, greedy: greedy!.median };
  }
}, 60_000);

const of = (hand: Hand) => median[hand]!;

describe('what each item is worth', () => {
  it.each(Object.keys(HANDS) as Hand[])('%s: the median reign is in its band under both policies', (hand) => {
    const [random, greedy] = FIRST[hand];
    const got = of(hand);
    expect(got.random, `${hand}, random: ${got.random} days, band ${random - 1} to ${random + 1}`).toBeGreaterThanOrEqual(random - 1);
    expect(got.random, `${hand}, random: ${got.random} days, band ${random - 1} to ${random + 1}`).toBeLessThanOrEqual(random + 1);
    expect(got.greedy, `${hand}, greedy: ${got.greedy} days, band ${greedy - 1} to ${greedy + 1}`).toBeGreaterThanOrEqual(greedy - 1);
    expect(got.greedy, `${hand}, greedy: ${got.greedy} days, band ${greedy - 1} to ${greedy + 1}`).toBeLessThanOrEqual(greedy + 1);
  });

  it('keeps the order that matters for a player who answers at random', () => {
    expect(of('ward').random).toBeGreaterThan(of('wealth ward').random);
    expect(of('second wind').random).toBeGreaterThan(of('nothing').random);
  });

  it('makes every item worth something to the greedy player, and none worth less than nothing to either', () => {
    for (const hand of Object.keys(HANDS) as Hand[]) {
      if (hand === 'nothing') continue;
      expect(of(hand).greedy, hand).toBeGreaterThan(of('nothing').greedy);
      expect(of(hand).random, hand).toBeGreaterThanOrEqual(of('nothing').random);
    }
  });
});
