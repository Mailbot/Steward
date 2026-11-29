// steward balance: whole realms played through the scheduler, stories and all. The careful
// player's reigns are longer at easy and shorter at hard; at normal no one meter ends most of them,
// and a major story is completed in a realm's first 250 days; with no model the theme's own is told
// and completed sooner. The same seed repeats, and the command refuses what it does not understand.
//
// The bands were set from the run after the balance pass: 12 realms of
// 250 days, seed 1, the careful player, a model that keeps up.
//
//   difficulty  reign 10/50/90  ends most often   major stories   first major
//   easy          11/36/107     wealth empty 30%      1.00           131 days
//   normal        13/26/73      wealth empty 45%      1.08           133 days
//   hard           9/21/38      wealth empty 51%      1.00           162 days
//
// With no model at all: reigns 11/25/45, 2.58 major stories, the first in 70 days.

import { beforeAll, describe, expect, it } from 'vitest';
import { seededRng, type WriteRequest } from '@steward/engine';
import { balance, balanceCommand, instantWriter, type BalanceResult } from '../src/balance.ts';
import { findTheme } from '../src/play.ts';

const fantasy = findTheme('fantasy');
const RUN = { realms: 12, days: 250, seed: 1, model: 'instant' } as const;
const at: Partial<Record<'easy' | 'normal' | 'hard' | 'none', BalanceResult>> = {};

beforeAll(async () => {
  for (const d of ['easy', 'normal', 'hard'] as const) at[d] = await balance(fantasy, 'careful', d, RUN);
  at.none = await balance(fantasy, 'careful', 'normal', { ...RUN, model: 'none' });
}, 120_000);

const inBand = (v: number, lo: number, hi: number) => v >= lo && v <= hi;

describe('the balance, played whole', () => {
  it('keeps the careful player\'s median reign in its band at each difficulty, longest at easy', () => {
    const median = (d: 'easy' | 'normal' | 'hard') => at[d]!.all[1];
    expect(inBand(median('easy'), 33, 39), `easy ${median('easy')}`).toBe(true);
    expect(inBand(median('normal'), 23, 29), `normal ${median('normal')}`).toBe(true);
    expect(inBand(median('hard'), 18, 24), `hard ${median('hard')}`).toBe(true);
    expect(median('easy')).toBeGreaterThan(median('normal'));
    expect(median('normal')).toBeGreaterThan(median('hard'));
  });

  it('lets no one meter end most reigns at normal or easy', () => {
    for (const d of ['easy', 'normal'] as const) expect(at[d]!.ends[0]![1], `${d}: ${at[d]!.ends[0]![0]}`).toBeLessThan(0.5);
  });

  it('completes a major story in a realm\'s first 250 days, in 110 to 170 days from its herald', () => {
    for (const d of ['easy', 'normal', 'hard'] as const) {
      expect(at[d]!.majors, d).toBeGreaterThanOrEqual(0.9);
      expect(inBand(at[d]!.firstMajor!, 110, 170), `${d}: ${at[d]!.firstMajor}`).toBe(true);
    }
  });

  it('with no model, tells the theme\'s own major story and completes it sooner, by its keystones', () => {
    expect(at.none!.majors).toBeGreaterThan(2);
    expect(at.none!.firstMajor!).toBeLessThan(at.normal!.firstMajor!);
  });

  it('repeats exactly for the same seed', async () => {
    const small = { ...RUN, realms: 2, days: 60 };
    expect(await balance(fantasy, 'random', 'hard', small)).toEqual(await balance(fantasy, 'random', 'hard', small));
  });
});

describe('the stand-in model', () => {
  it('asks for one of the kinds it is offered', async () => {
    const writer = instantWriter(seededRng(1));
    const req = (user: string): WriteRequest => ({ kind: 'petition', system: '', user, schema: {} });
    for (let i = 0; i < 20; i++) {
      const raw = await writer.write(req('"kind" is what the request asks for, one of: mend_bridge (mend the bridge); salt_charter (sell the salt trade).'), new AbortController().signal);
      expect(['mend_bridge', 'salt_charter']).toContain(JSON.parse(raw!).kind);
    }
  });
});

describe('the command', () => {
  const run = async (...args: string[]) => {
    const out: string[] = [];
    const err: string[] = [];
    const code = await balanceCommand(args, { log: (l) => out.push(l), error: (l) => err.push(l) });
    return { code, out, err };
  };

  it('plays the realms asked for and prints a table', async () => {
    const r = await run('--realms', '1', '--days', '30', '--difficulty', 'hard', '--seed', '4');
    expect(r.code).toBe(0);
    expect(r.out[0]).toBe('The Crooked Crown (fantasy): 1 realms of 30 days for each way of answering, model instant, seed 4.');
    expect(r.out[2]).toMatch(/^difficulty +policy +reign 10\/50\/90/);
    expect(r.out.filter((l) => l.startsWith('hard '))).toHaveLength(3);
  });

  it('refuses what it does not understand, and a theme it cannot find', async () => {
    for (const args of [['--realms', '0'], ['--days', 'x'], ['--difficulty', 'brutal'], ['--model', 'big'], ['--fast', 'yes']]) {
      const r = await run(...args);
      expect(r.code, args.join(' ')).toBe(2);
      expect(r.err.join('\n')).toMatch(/usage: steward balance/);
    }
    expect((await run('--theme', 'nowhere')).code).toBe(1);
  });
});
