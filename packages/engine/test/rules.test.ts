// The rules through the reducer: a dilemma both ways, stakes and their cap, the ward, the meter
// wards, second wind and the order they come in, steadying items, clamping and both ways a reign
// ends; and which kind of item a climax or an echo gives.

import { describe, expect, it } from 'vitest';
import {
  ITEM_KINDS,
  ITEM_TIERS,
  RARE_ODDS,
  decide,
  endText,
  fill,
  pickItemKind,
  scaled,
  seededRng,
  stakes,
  stakesLabel,
  type Item,
  type ItemKind,
  type Meters,
} from '../src/index.ts';
import { realmWith, stubTheme, visitor } from './helpers.ts';

const theme = stubTheme();
const item = (kind: Item['kind'], name = 'Lamp'): Item => ({ name, about: '', kind, tick: 0 });
const meters = (m: Partial<Meters>): Meters => ({ wealth: 5, people: 5, power: 5, magic: 5, ...m });

describe('a dilemma', () => {
  it('moves the meters its table says, both ways (D09)', () => {
    const s = realmWith(visitor({ slot: 'D09' }));
    const yes = decide(s, true, theme).state.reign;
    const no = decide(s, false, theme).state.reign;
    expect(yes.meters).toEqual(meters({ wealth: 3, people: 6, magic: 6 }));
    expect(yes.last?.effect).toEqual({ wealth: -2, people: 1, magic: 1 });
    expect(no.meters).toEqual(meters({ wealth: 6, people: 4, magic: 4 }));
    expect(no.last?.approved).toBe(false);
  });

  it('news moves nothing and has no choice', () => {
    const r = decide(realmWith(visitor({ kind: 'news', slot: 'D10' })), true, theme).state.reign;
    expect(r.meters).toEqual(meters({}));
    expect(r.last).toMatchObject({ effect: {}, approved: null, outcome: null });
  });
});

describe('stakes', () => {
  it('scale half as much again, away from zero, at most 4', () => {
    expect([scaled(2, 3), scaled(-3, 3), scaled(1, 2), scaled(-2, 3), scaled(1, 3), scaled(3, 2)]).toEqual([3, -4, 1, -3, 2, 3]);
  });

  it('rise on a story\'s parts 3 and 4 and on an echo', () => {
    expect(stakes(visitor({ kind: 'story', part: 2 }))).toBe(2);
    expect(stakes(visitor({ kind: 'story', part: 3 }))).toBe(3);
    expect(stakes(visitor({ kind: 'echo' }))).toBe(3);
    expect([visitor(), visitor({ kind: 'story', part: 3 }), visitor({ kind: 'story', part: 4 }), visitor({ kind: 'echo' })].map(stakesLabel)).toEqual([null, 'high', 'climax', 'high']);
  });

  it('cap a part-3 story at 4: D03 approved, +3 held to +4 and -2 made -3', () => {
    const s = realmWith(visitor({ kind: 'story', part: 3, slot: 'D03', storyId: 'sA' }), (s) => {
      s.world.stories.push({ id: 'sA', title: 'T', premise: 'p', people: [], entries: [], part: 3, touched: 0, resolved: false, ending: null });
    });
    const r = decide(s, true, theme).state;
    expect(r.reign.last?.effect).toEqual({ people: 4, power: -3 });
    expect(r.reign.meters).toEqual(meters({ people: 9, power: 2 }));
    expect(r.world.stories[0]!.part).toBe(4);
  });
});

describe('items', () => {
  it('a steadying item moves its meter a step toward the middle on every sixth day, from either side', () => {
    const at = (wealth: number, tick: number) =>
      decide(realmWith(visitor({ kind: 'news' }), (s) => {
        s.world.tick = tick;
        s.world.items.push(item('steady_wealth'));
        s.reign.meters.wealth = wealth;
      }), true, theme).state.reign;
    expect(at(3, 5).meters.wealth).toBe(4);
    expect(at(3, 5).last?.effect).toEqual({ wealth: 1 });
    expect(at(8, 11).meters.wealth).toBe(7);
    expect(at(3, 6).meters.wealth).toBe(3);
    expect(at(5, 5).last?.effect).toEqual({});
  });

  it('a ward keeps a meter from its edge once a reign; the second fall ends it', () => {
    const s = realmWith(visitor({ id: 'v1', slot: 'D11' }), (s) => {
      s.world.items.push(item('ward', 'Old Ward'));
      s.reign.meters.power = 1;
    });
    const once = decide(s, false, theme).state;
    expect(once.reign.over).toBe(false);
    expect(once.reign.meters.power).toBe(1);
    expect(once.reign.warded).toBe(true);
    expect(once.reign.last?.saved).toEqual({ item: 'Old Ward', meter: 'power' });
    once.reign.current = visitor({ id: 'v2', slot: 'D11' });
    const twice = decide(once, false, theme).state;
    expect(twice.reign.over).toBe(true);
    expect(twice.reign.end).toEqual({ meter: 'power', edge: 'empty' });
  });

  it('a ward catches the full edge too, at 9', () => {
    const r = decide(realmWith(visitor({ slot: 'D10' }), (s) => {
      s.world.items.push(item('ward'));
      s.reign.meters.magic = 9;
    }), true, theme).state.reign;
    expect(r.meters.magic).toBe(9);
    expect(r.over).toBe(false);
  });
});

describe('a meter ward', () => {
  it('keeps its own meter from either edge, once a reign; the second fall ends it', () => {
    const s = realmWith(visitor({ id: 'v1', slot: 'D11' }), (s) => {
      s.world.items.push(item('ward_power', 'Iron Seal'));
      s.reign.meters.power = 1;
    });
    const once = decide(s, false, theme);
    expect(once.state.reign).toMatchObject({ over: false, wardedMeters: ['power'], warded: false, last: { saved: { item: 'Iron Seal', meter: 'power' } } });
    expect(once.state.reign.meters.power).toBe(1);
    expect(once.events.map((e) => e.type)).toEqual(['decided', 'saved']);
    once.state.reign.current = visitor({ id: 'v2', slot: 'D11' });
    expect(decide(once.state, false, theme).state.reign).toMatchObject({ over: true, end: { meter: 'power', edge: 'empty' } });
    const full = decide(realmWith(visitor({ slot: 'D10' }), (s) => {
      s.world.items.push(item('ward_magic'));
      s.reign.meters.magic = 9;
    }), true, theme).state.reign;
    expect(full).toMatchObject({ over: false, meters: { magic: 9 } });
  });

  it('saves only its own meter', () => {
    const r = decide(realmWith(visitor({ slot: 'D11' }), (s) => {
      s.world.items.push(item('ward_wealth'));
      s.reign.meters.power = 1;
    }), false, theme).state.reign;
    expect(r).toMatchObject({ over: true, end: { meter: 'power', edge: 'empty' }, wardedMeters: [] });
  });

  it('has a charge of its own for each meter, and comes before the ward, which is kept for another meter', () => {
    // D09 refused: wealth +1, people -1, magic -1. From people 1 and wealth 9: people at 0, wealth at 10.
    const s = realmWith(visitor({ slot: 'D09' }), (s) => {
      s.world.items.push(item('ward', 'Old Ward'), item('ward_people', 'Bell'), item('ward_wealth', 'Ledger'));
      Object.assign(s.reign.meters, { people: 1, wealth: 9 });
    });
    const d = decide(s, false, theme);
    expect(d.state.reign).toMatchObject({ over: false, warded: false, wardedMeters: ['wealth', 'people'], meters: { wealth: 9, people: 1 } });
    expect(d.events.filter((e) => e.type === 'saved')).toEqual([
      { type: 'saved', item: 'Ledger', meter: 'wealth' },
      { type: 'saved', item: 'Bell', meter: 'people' },
    ]);
    // The first save is the one the last decision shows.
    expect(d.state.reign.last?.saved).toEqual({ item: 'Ledger', meter: 'wealth' });
    const both = decide(realmWith(visitor({ slot: 'D09' }), (s) => {
      s.world.items.push(item('ward', 'Old Ward'), item('ward_people', 'Bell'));
      Object.assign(s.reign.meters, { people: 1, wealth: 9 });
    }), false, theme).state.reign;
    expect(both).toMatchObject({ over: false, warded: true, wardedMeters: ['people'], meters: { wealth: 9, people: 1 } });
  });
});

describe('second wind', () => {
  /** Someone with a story, the reign one choice from its end: wealth 2, and D05 approved costs 2. */
  const brink = (items: Item[]) =>
    realmWith(visitor({ id: 'v1', slot: 'D05', remember: 'The walls were mended.' }), (s) => {
      s.world.items.push(...items);
      s.reign.meters.wealth = 2;
      s.reign.day = 6;
    });

  it('turns back a choice that would end the reign: the meters stay, the outcome stands, the reign goes on', () => {
    const d = decide(brink([item('second_wind', 'Hourglass')]), true, theme);
    const r = d.state.reign;
    expect(r).toMatchObject({ over: false, end: null, reprieved: true, day: 7, meters: { wealth: 2, people: 5, power: 5, magic: 5 } });
    expect(r.last).toMatchObject({ outcome: 'It went well.', approved: true, reprieved: { item: 'Hourglass' }, saved: null });
    expect(d.state.world.facts.map((f) => f.text)).toEqual(['The walls were mended.']);
    expect(d.events.map((e) => e.type)).toEqual(['decided', 'reprieved']);
    expect(d.events[1]).toEqual({ type: 'reprieved', item: 'Hourglass' });
  });

  it('works once a reign: the next such choice ends it', () => {
    const once = decide(brink([item('second_wind')]), true, theme).state;
    once.reign.current = visitor({ id: 'v2', slot: 'D05' });
    expect(decide(once, true, theme).state.reign).toMatchObject({ over: true, end: { meter: 'wealth', edge: 'empty' } });
  });

  it('is kept when a ward has already saved the meter, and comes after it when another meter is still at its edge', () => {
    const warded = decide(brink([item('second_wind'), item('ward')]), true, theme).state.reign;
    expect(warded).toMatchObject({ warded: true, reprieved: false, meters: { wealth: 1 } });
    // D06 approved: wealth -2, people +2. From wealth 1 and people 9 the ward saves wealth; people is still full.
    const d = decide(realmWith(visitor({ slot: 'D06' }), (s) => {
      s.world.items.push(item('ward', 'Old Ward'), item('second_wind', 'Hourglass'));
      Object.assign(s.reign.meters, { wealth: 1, people: 9 });
    }), true, theme);
    expect(d.state.reign).toMatchObject({ over: false, warded: true, reprieved: true, meters: { wealth: 1, people: 9 } });
    expect(d.events.map((e) => e.type)).toEqual(['decided', 'saved', 'reprieved']);
  });

  it('does nothing for a choice the reign survives, or without the item', () => {
    const safe = decide(realmWith(visitor({ slot: 'D01' }), (s) => s.world.items.push(item('second_wind'))), true, theme).state.reign;
    expect(safe).toMatchObject({ reprieved: false, last: { reprieved: null } });
    expect(decide(brink([item('keepsake')]), true, theme).state.reign.over).toBe(true);
  });
});

describe('the kind of item won', () => {
  const draws = (source: 'climax' | 'echo', held: ItemKind[] = [], n = 20000) => {
    const rng = seededRng(17);
    return Array.from({ length: n }, () => pickItemKind(held, source, rng));
  };
  const rareShare = (kinds: ItemKind[]) => kinds.filter((k) => ITEM_TIERS.rare.includes(k)).length / kinds.length;

  it('is rare 15% of the time at a climax and 30% on an echo, else common', () => {
    expect(RARE_ODDS).toEqual({ climax: 0.15, echo: 0.3 });
    // Over 20,000 draws each share is within a point of its odds.
    const climax = draws('climax');
    expect(rareShare(climax)).toBeGreaterThan(0.14);
    expect(rareShare(climax)).toBeLessThan(0.16);
    expect(rareShare(draws('echo'))).toBeGreaterThan(0.29);
    expect(rareShare(draws('echo'))).toBeLessThan(0.31);
    // Every kind turns up, about evenly within its tier.
    for (const kind of ITEM_KINDS) expect(climax, kind).toContain(kind);
    const wards = climax.filter((k) => k === 'ward').length / climax.filter((k) => k === 'second_wind').length;
    expect(wards).toBeGreaterThan(0.8);
    expect(wards).toBeLessThan(1.25);
  });

  it('is never a kind already held', () => {
    const held: ItemKind[] = ['ward', 'steady_wealth', 'ward_people', 'keepsake'];
    for (const source of ['climax', 'echo'] as const) for (const k of draws(source, held, 5000)) expect(held).not.toContain(k);
  });

  it('is of the other tier when every kind of its own is held, and a keepsake when every kind is', () => {
    const rare = draws('echo', ['ward', 'second_wind'], 5000);
    expect(rare.every((k) => ITEM_TIERS.common.includes(k))).toBe(true);
    const common = draws('climax', [...ITEM_TIERS.common], 5000);
    expect(common.every((k) => ITEM_TIERS.rare.includes(k))).toBe(true);
    expect(new Set(draws('climax', [...ITEM_KINDS], 200))).toEqual(new Set(['keepsake']));
  });

  it('is the same for the same seed', () => {
    expect(draws('climax', [], 500)).toEqual(draws('climax', [], 500));
    const other = seededRng(18);
    expect(Array.from({ length: 500 }, () => pickItemKind([], 'climax', other))).not.toEqual(draws('climax', [], 500));
  });
});

describe('the end of a reign', () => {
  it('comes when a meter empties, clamped to 0, with that meter\'s message', () => {
    const r = decide(realmWith(visitor({ slot: 'D01' }), (s) => (s.reign.meters.people = 1)), false, theme).state;
    expect(r.reign.meters.people).toBe(0);
    expect(r.reign.over).toBe(true);
    expect(r.reign.end).toEqual({ meter: 'people', edge: 'empty' });
    expect(endText(theme, r.reign.end!)).toBe(theme.meters.people.empty);
    expect(r.reign.current).toBeNull();
  });

  it('comes when a meter fills, clamped to 10, and is remembered with the best reign', () => {
    const r = decide(realmWith(visitor({ slot: 'D07' }), (s) => {
      s.reign.meters.wealth = 9;
      s.reign.day = 12;
    }), true, theme).state;
    expect(r.reign.meters.wealth).toBe(10);
    expect(r.reign.end).toEqual({ meter: 'wealth', edge: 'full' });
    expect(r.world.best).toBe(12);
    expect(r.world.facts.at(-1)!.text).toBe(fill(theme.lexicon.facts.reigned, { nth: '1st', days: 12, end: theme.meters.wealth.full }));
  });

  it('names the last meter at an edge, and nothing happens after it', () => {
    const r = decide(realmWith(visitor({ slot: 'D07' }), (s) => {
      s.reign.meters.wealth = 9;
      s.reign.meters.magic = 2;
    }), true, theme).state;
    expect(r.reign.end).toEqual({ meter: 'magic', edge: 'empty' });
    r.reign.current = visitor({ id: 'v9' });
    expect(decide(r, true, theme).state).toBe(r);
  });
});
