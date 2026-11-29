// Parity: the meters after decisions worked out by hand from the rules, a step at a time: every
// dilemma both ways, the raised stakes of a story's parts 3 and 4 and of an echo, steadying items,
// the ward, the meter wards, second wind, clamping and how a reign ends. Every expected number is written out here rather than
// read from the engine's tables, so a changed number anywhere in the rules fails this file.
//
// Meters are written [wealth, people, power, magic]. A realm starts at 5 across.

import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { loadTheme } from '../../server/src/themes.ts';
import { SLOTS, decide, formatError, succeed, type ItemKind, type Meters, type RealmState, type SlotId, type Theme, type Visitor } from '../src/index.ts';
import { realmWith, stubTheme, visitor } from './helpers.ts';

type Four = [number, number, number, number];

const stub = stubTheme();
const fantasy = (() => {
  const r = loadTheme(resolve(import.meta.dirname, '..', '..', '..', 'themes', 'fantasy'), { text: true });
  if (!r.theme) throw new Error(r.errors.map(formatError).join('\n'));
  return r.theme;
})();

const four = (m: Meters): Four => [m.wealth, m.people, m.power, m.magic];

interface Setup {
  meters?: Partial<Meters>;
  /** The day count before the decision; the decision is on the next. */
  tick?: number;
  items?: ItemKind[];
}

/** A realm with a visitor made by `over` before the ruler, and the story it belongs to, if any. */
function setUp(over: Partial<Visitor>, setup: Setup = {}): RealmState {
  return realmWith(visitor(over), (s) => {
    Object.assign(s.reign.meters, setup.meters);
    s.world.tick = setup.tick ?? 0;
    s.world.items = (setup.items ?? []).map((kind, i) => ({ name: `Item ${i + 1}`, about: '', kind, tick: 0 }));
    if (over.storyId) {
      s.world.stories.push({ id: over.storyId, title: 'T', premise: 'p', people: [], entries: [], part: over.part ?? 2, touched: 0, resolved: false, ending: null });
    }
  });
}

const after = (s: RealmState, approve: boolean, theme: Theme = stub) => decide(s, approve, theme).state;

/** The next visitor before the ruler of `s`. Changes `s`. */
function next(s: RealmState, slot: SlotId, id: string): RealmState {
  s.reign.current = visitor({ id, slot });
  return s;
}

describe('each dilemma, from 5 across', () => {
  // Approved, then refused.
  const BY_HAND: Record<SlotId, [Four, Four]> = {
    D01: [[3, 6, 7, 5], [6, 4, 5, 5]],
    D02: [[8, 4, 5, 4], [4, 6, 5, 5]],
    D03: [[5, 8, 3, 5], [5, 3, 6, 5]],
    D04: [[2, 6, 5, 7], [6, 5, 5, 4]],
    D05: [[3, 5, 7, 4], [5, 5, 3, 6]],
    D06: [[3, 7, 6, 5], [6, 4, 4, 5]],
    D07: [[6, 6, 5, 3], [5, 4, 5, 6]],
    D08: [[7, 4, 4, 5], [3, 6, 5, 5]],
    D09: [[3, 6, 5, 6], [6, 4, 5, 4]],
    D10: [[5, 4, 4, 8], [5, 5, 6, 3]],
    D11: [[6, 5, 7, 3], [5, 5, 4, 6]],
    D12: [[4, 8, 3, 5], [5, 2, 6, 5]],
  };

  it('covers all twelve', () => {
    expect(Object.keys(BY_HAND)).toEqual([...SLOTS]);
  });

  describe.each([['stub', stub], ['fantasy', fantasy]] as const)('under the %s theme', (_name, theme) => {
    it.each(SLOTS)('%s approved and refused', (slot) => {
      const [yes, no] = BY_HAND[slot];
      expect(four(after(setUp({ slot }), true, theme).reign.meters), 'approved').toEqual(yes);
      expect(four(after(setUp({ slot }), false, theme).reign.meters), 'refused').toEqual(no);
    });
  });
});

describe('the stakes', () => {
  // Half as much again on a story's parts 3 and 4 and on an echo, rounded away from zero, held to 4.
  const CASES: [string, Partial<Visitor>, boolean, Four][] = [
    ["a story's first visitor plays at a petition's stakes (D10 approved: +3, -1, -1)", { kind: 'seed', slot: 'D10', title: 'T' }, true, [5, 4, 4, 8]],
    ["a story's part 2 does too (D12 approved: +3, -2, -1)", { kind: 'story', part: 2, slot: 'D12', storyId: 'sA' }, true, [4, 8, 3, 5]],
    ['part 3, D03 approved: +3 makes 4.5, held to 4, and -2 makes -3', { kind: 'story', part: 3, slot: 'D03', storyId: 'sA' }, true, [5, 9, 2, 5]],
    ['part 3, D12 refused: -3 held to -4, +1 rounds away to +2', { kind: 'story', part: 3, slot: 'D12', storyId: 'sA' }, false, [5, 1, 7, 5]],
    ['part 3, D11 approved: +2 makes +3, -2 makes -3, +1 makes +2', { kind: 'story', part: 3, slot: 'D11', storyId: 'sA' }, true, [7, 5, 8, 2]],
    ['part 4, D04 approved: -3 held to -4, +2 makes +3, +1 makes +2', { kind: 'story', part: 4, slot: 'D04', storyId: 'sA' }, true, [1, 7, 5, 8]],
    ['part 4, D09 refused: +1 makes +2, -1 makes -2, twice', { kind: 'story', part: 4, slot: 'D09', storyId: 'sA' }, false, [7, 3, 5, 3]],
    ['an echo, D10 approved: +3 held to +4, -1 makes -2, twice', { kind: 'echo', slot: 'D10' }, true, [5, 3, 3, 9]],
    ['an echo, D05 refused: -2 makes -3, +1 makes +2', { kind: 'echo', slot: 'D05' }, false, [5, 5, 2, 7]],
  ];

  it.each(CASES)('%s', (_what, over, approve, expected) => {
    expect(four(after(setUp(over), approve).reign.meters)).toEqual(expected);
  });

  it('news moves nothing', () => {
    expect(four(after(setUp({ kind: 'news', slot: 'D03' }), true).reign.meters)).toEqual([5, 5, 5, 5]);
  });
});

describe('steadying items', () => {
  // On a day that is a multiple of 6, each one pulls its meter a step toward 5, after the choice.
  it('pull after the choice: day 6, D06 approved, 3 pulled to 4 and 7 to 6', () => {
    const r = after(setUp({ slot: 'D06' }, { tick: 5, items: ['steady_wealth', 'steady_people'] }), true).reign;
    expect(four(r.meters)).toEqual([4, 6, 6, 5]);
    expect(r.last?.effect).toEqual({ people: 1, wealth: -1, power: 1 });
  });

  it('do nothing on day 3', () => {
    expect(four(after(setUp({ slot: 'D06' }, { tick: 2, items: ['steady_wealth', 'steady_people'] }), true).reign.meters)).toEqual([3, 7, 6, 5]);
  });

  it('leave a meter the choice brought to 5: wealth 7, D06 approved', () => {
    const r = after(setUp({ slot: 'D06' }, { tick: 5, meters: { wealth: 7 }, items: ['steady_wealth'] }), true).reign;
    expect(four(r.meters)).toEqual([5, 7, 6, 5]);
    expect(r.last?.effect).toEqual({ people: 2, wealth: -2, power: 1 });
  });

  it('can cancel the choice out, and the meter is then not shown as moved: wealth 3, D02 refused', () => {
    const r = after(setUp({ slot: 'D02' }, { tick: 5, meters: { wealth: 3 }, items: ['steady_wealth'] }), false).reign;
    expect(four(r.meters)).toEqual([3, 6, 5, 5]);
    expect(r.last?.effect).toEqual({ people: 1 });
  });

  it('pull twice when two steady one meter, each from where the last left it: wealth 2 to 4 on a day of news', () => {
    const r = after(setUp({ kind: 'news' }, { tick: 11, meters: { wealth: 2 }, items: ['steady_wealth', 'steady_wealth'] }), true).reign;
    expect(four(r.meters)).toEqual([4, 5, 5, 5]);
    expect(r.last?.effect).toEqual({ wealth: 2 });
  });

  it('keep a meter off its edge: power 2, D05 refused, 0 pulled to 1', () => {
    expect(after(setUp({ slot: 'D05' }, { tick: 5, meters: { power: 2 } }), false).reign.over).toBe(true);
    const r = after(setUp({ slot: 'D05' }, { tick: 5, meters: { power: 2 }, items: ['steady_power'] }), false).reign;
    expect(r.over).toBe(false);
    expect(four(r.meters)).toEqual([5, 5, 1, 6]);
  });

  it('count the days across reigns, and other items steady nothing', () => {
    // Day 11 of the realm ends with the ruler stepping down; the next ruler's first day is its 12th.
    const s = succeed(setUp({ kind: 'news' }, { tick: 11, items: ['keepsake', 'steady_magic'] }), stub);
    s.reign.meters.magic = 8;
    s.reign.meters.wealth = 3;
    const r = after(next(s, 'D03', 'v2'), false).reign;
    expect(four(r.meters)).toEqual([3, 3, 6, 7]);
  });
});

describe('the ward', () => {
  it('sets a meter that fell to 0 or below back to 1: people 1, D12 refused', () => {
    const r = after(setUp({ slot: 'D12' }, { meters: { people: 1 }, items: ['ward'] }), false).reign;
    expect(four(r.meters)).toEqual([5, 1, 6, 5]);
    expect(r).toMatchObject({ over: false, warded: true, last: { saved: { item: 'Item 1', meter: 'people' } } });
  });

  it('sets a meter that rose to 10 or above back to 9: magic 8, D10 approved', () => {
    const r = after(setUp({ slot: 'D10' }, { meters: { magic: 8 }, items: ['ward'] }), true).reign;
    expect(four(r.meters)).toEqual([5, 4, 4, 9]);
    expect(r.over).toBe(false);
  });

  it('saves one meter, the first in meter order; another at its edge still ends the reign', () => {
    const r = after(setUp({ slot: 'D06' }, { meters: { wealth: 1, people: 9 }, items: ['ward'] }), true).reign;
    expect(four(r.meters)).toEqual([1, 10, 6, 5]);
    expect(r.last?.saved?.meter).toBe('wealth');
    expect(r).toMatchObject({ over: true, end: { meter: 'people', edge: 'full' } });
  });

  it('works once a reign, however many are held', () => {
    const once = after(setUp({ slot: 'D05' }, { meters: { power: 1 }, items: ['ward', 'ward'] }), false);
    expect(four(once.reign.meters)).toEqual([5, 5, 1, 6]);
    const twice = after(next(once, 'D05', 'v2'), false).reign;
    expect(four(twice.meters)).toEqual([5, 5, 0, 7]);
    expect(twice).toMatchObject({ over: true, end: { meter: 'power', edge: 'empty' } });
  });

  it('is there again for the next ruler', () => {
    const once = after(setUp({ slot: 'D05' }, { meters: { power: 1 }, items: ['ward'] }), false);
    const s = succeed(once, stub);
    s.reign.meters.power = 1;
    const r = after(next(s, 'D05', 'v2'), false).reign;
    expect(r).toMatchObject({ over: false, warded: true, meters: { power: 1 } });
  });

  it('is not used when a steadying item has already pulled the meter off its edge', () => {
    const r = after(setUp({ slot: 'D05' }, { tick: 5, meters: { power: 2 }, items: ['steady_power', 'ward'] }), false).reign;
    expect(four(r.meters)).toEqual([5, 5, 1, 6]);
    expect(r).toMatchObject({ warded: false, last: { saved: null } });
  });
});

describe('the meter wards', () => {
  it('set their own meter that fell to 0 or below back to 1: people 1, D12 refused, the people\'s ward', () => {
    const r = after(setUp({ slot: 'D12' }, { meters: { people: 1 }, items: ['ward_people'] }), false).reign;
    expect(four(r.meters)).toEqual([5, 1, 6, 5]);
    expect(r).toMatchObject({ over: false, warded: false, wardedMeters: ['people'], last: { saved: { item: 'Item 1', meter: 'people' } } });
  });

  it('and one that rose to 10 or above back to 9: magic 8, D10 approved, the magic\'s ward', () => {
    expect(four(after(setUp({ slot: 'D10' }, { meters: { magic: 8 }, items: ['ward_magic'] }), true).reign.meters)).toEqual([5, 4, 4, 9]);
  });

  it('leave every other meter alone: power 1, D05 refused, the wealth\'s ward', () => {
    const r = after(setUp({ slot: 'D05' }, { meters: { power: 1 }, items: ['ward_wealth'] }), false).reign;
    expect(four(r.meters)).toEqual([5, 5, 0, 6]);
    expect(r).toMatchObject({ over: true, end: { meter: 'power', edge: 'empty' } });
  });

  it('come before the ward, which saves the next meter: wealth 1 and people 9, D06 approved, the people\'s ward and the ward', () => {
    // Wealth -1 and people 11: the people's ward sets people to 9, then the ward wealth to 1.
    const r = after(setUp({ slot: 'D06' }, { meters: { wealth: 1, people: 9 }, items: ['ward', 'ward_people'] }), true).reign;
    expect(four(r.meters)).toEqual([1, 9, 6, 5]);
    expect(r).toMatchObject({ over: false, warded: true, wardedMeters: ['people'], last: { saved: { item: 'Item 2', meter: 'people' } } });
  });
});

describe('second wind', () => {
  it('turns back a choice that would end the reign, the meters as they were: wealth 2, D05 approved', () => {
    const r = after(setUp({ slot: 'D05' }, { meters: { wealth: 2 }, items: ['second_wind'] }), true).reign;
    expect(four(r.meters)).toEqual([2, 5, 5, 5]);
    expect(r).toMatchObject({ over: false, day: 2, reprieved: true, last: { reprieved: { item: 'Item 1' }, approved: true } });
  });

  it('turns back what steadying did that day too: day 6, wealth 1, D05 approved with wealth steadied', () => {
    // Wealth -2, then +1 for the steadying: 0. Turned back: wealth 1, as before both.
    const r = after(setUp({ slot: 'D05' }, { tick: 5, meters: { wealth: 1 }, items: ['steady_wealth', 'second_wind'] }), true).reign;
    expect(four(r.meters)).toEqual([1, 5, 5, 5]);
    expect(r.reprieved).toBe(true);
  });

  it('comes after the ward, for a meter the ward could not save: wealth 1 and people 9, D06 approved', () => {
    const r = after(setUp({ slot: 'D06' }, { meters: { wealth: 1, people: 9 }, items: ['ward', 'second_wind'] }), true).reign;
    expect(four(r.meters)).toEqual([1, 9, 5, 5]);
    expect(r).toMatchObject({ over: false, warded: true, reprieved: true });
  });

  it('works once a reign: the second such choice ends it', () => {
    const once = after(setUp({ slot: 'D05' }, { meters: { wealth: 2 }, items: ['second_wind'] }), true);
    const r = after(next(once, 'D05', 'v2'), true).reign;
    expect(four(r.meters)).toEqual([0, 5, 7, 4]);
    expect(r).toMatchObject({ over: true, end: { meter: 'wealth', edge: 'empty' } });
  });
});

describe('the end of a reign', () => {
  it('holds a meter past 10 at 10, and ends full: wealth 9, D02 approved', () => {
    const r = after(setUp({ slot: 'D02' }, { meters: { wealth: 9 } }), true).reign;
    expect(four(r.meters)).toEqual([10, 4, 5, 4]);
    expect(r.end).toEqual({ meter: 'wealth', edge: 'full' });
  });

  it('holds a meter below 0 at 0, and ends empty: people 1, D12 refused', () => {
    const r = after(setUp({ slot: 'D12' }, { meters: { people: 1 } }), false).reign;
    expect(four(r.meters)).toEqual([5, 0, 6, 5]);
    expect(r.end).toEqual({ meter: 'people', edge: 'empty' });
  });

  it('comes from further off at raised stakes: people 7, part 4, D03 approved', () => {
    const r = after(setUp({ kind: 'story', part: 4, slot: 'D03', storyId: 'sA' }, { meters: { people: 7 } }), true).reign;
    expect(four(r.meters)).toEqual([5, 10, 2, 5]);
    expect(r.end).toEqual({ meter: 'people', edge: 'full' });
  });

  it('is named by the last meter at its edge when two are: wealth 9 and magic 2, D07 approved', () => {
    const r = after(setUp({ slot: 'D07' }, { meters: { wealth: 9, magic: 2 } }), true).reign;
    expect(four(r.meters)).toEqual([10, 6, 5, 0]);
    expect(r.end).toEqual({ meter: 'magic', edge: 'empty' });
  });

  it('counts its days: three decisions kept, the fourth ends it, and the reign is the best at 4', () => {
    let s = realmWith(null);
    const seen: Four[] = [];
    for (const [i, slot] of (['D02', 'D09', 'D02', 'D02'] as const).entries()) {
      s = after(next(s, slot, `v${i + 1}`), true);
      seen.push(four(s.reign.meters));
    }
    expect(seen).toEqual([[8, 4, 5, 4], [6, 5, 5, 5], [9, 4, 5, 4], [10, 3, 5, 3]]);
    expect(s.reign).toMatchObject({ day: 4, over: true, end: { meter: 'wealth', edge: 'full' } });
    expect(s.world.best).toBe(4);
  });
});
