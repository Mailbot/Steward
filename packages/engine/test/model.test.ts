// The engine's data: the meters, the dilemma table, the world's limits, a kept realm read back, the
// seeded RNG, and the engine reaching nothing but its ports.

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  DILEMMAS,
  ITEM_KINDS,
  ITEM_TIERS,
  METERS,
  SLOTS,
  addFact,
  addItem,
  clampMeter,
  edgeOf,
  newRealm,
  newReign,
  newWorld,
  parseRealm,
  pickOne,
  relevant,
  seededRng,
  shuffled,
  spent,
  startMeters,
  steadies,
  touches,
  trimEnded,
  wards,
  type Story,
} from '../src/index.ts';

describe('meters', () => {
  it('are four, start at 5 and run 0 to 10', () => {
    expect(METERS).toEqual(['wealth', 'people', 'power', 'magic']);
    expect(startMeters()).toEqual({ wealth: 5, people: 5, power: 5, magic: 5 });
    expect([clampMeter(-3), clampMeter(4), clampMeter(14)]).toEqual([0, 4, 10]);
  });

  it('end a reign at either edge, and only there', () => {
    expect([edgeOf(0), edgeOf(-2), edgeOf(10), edgeOf(12)]).toEqual(['empty', 'empty', 'full', 'full']);
    expect([1, 5, 9].map(edgeOf)).toEqual([null, null, null]);
  });
});

describe('the dilemma table', () => {
  // Slot: approve, then refuse, as [wealth, people, power, magic].
  const table: Record<string, [number[], number[]]> = {
    D01: [[-2, 1, 2, 0], [1, -1, 0, 0]],
    D02: [[3, -1, 0, -1], [-1, 1, 0, 0]],
    D03: [[0, 3, -2, 0], [0, -2, 1, 0]],
    D04: [[-3, 1, 0, 2], [1, 0, 0, -1]],
    D05: [[-2, 0, 2, -1], [0, 0, -2, 1]],
    D06: [[-2, 2, 1, 0], [1, -1, -1, 0]],
    D07: [[1, 1, 0, -2], [0, -1, 0, 1]],
    D08: [[2, -1, -1, 0], [-2, 1, 0, 0]],
    D09: [[-2, 1, 0, 1], [1, -1, 0, -1]],
    D10: [[0, -1, -1, 3], [0, 0, 1, -2]],
    D11: [[1, 0, 2, -2], [0, 0, -1, 1]],
    D12: [[-1, 3, -2, 0], [0, -3, 1, 0]],
  };

  it('has exactly the twelve slots, each choice as designed', () => {
    expect(SLOTS).toEqual(Object.keys(table));
    for (const slot of SLOTS) {
      const [approve, refuse] = table[slot]!;
      expect(METERS.map((m) => DILEMMAS[slot].approve[m] ?? 0), `${slot} approve`).toEqual(approve);
      expect(METERS.map((m) => DILEMMAS[slot].refuse[m] ?? 0), `${slot} refuse`).toEqual(refuse);
    }
  });

  it('shows which meters a choice touches, in meter order', () => {
    expect(touches(DILEMMAS.D09.approve)).toEqual(['wealth', 'people', 'magic']);
    expect(touches(DILEMMAS.D01.refuse)).toEqual(['wealth', 'people']);
    expect(touches(DILEMMAS.D03.refuse)).toEqual(['people', 'power']);
  });
});

describe('the world', () => {
  it('holds four items at most, losing the oldest', () => {
    const w = newWorld();
    for (let i = 0; i < 6; i++) addItem(w, { name: `Item ${i}`, about: '', kind: 'keepsake', tick: i });
    expect(w.items.map((i) => i.name)).toEqual(['Item 2', 'Item 3', 'Item 4', 'Item 5']);
  });

  it('remembers 60 facts, the newest, each once', () => {
    const w = newWorld();
    for (let i = 0; i < 70; i++) addFact(w, `Fact number ${i}.`, []);
    addFact(w, 'Fact number 69.', []);
    addFact(w, '   ', []);
    expect(w.facts).toHaveLength(60);
    expect(w.facts[0]!.text).toBe('Fact number 10.');
    expect(w.facts.at(-1)!.text).toBe('Fact number 69.');
  });

  it('puts the fact about who is asked for before a newer one', () => {
    const w = newWorld();
    addFact(w, 'The miller owes ten sacks.', ['Miller Rowan']);
    w.tick = 5;
    addFact(w, 'A comet was seen.', []);
    expect(relevant(w, ['Miller Rowan'], 1)[0]!.text).toContain('miller');
    expect(relevant(w, ['nobody at all'], 1)[0]!.text).toBe('A comet was seen.');
  });

  it('keeps the newest dozen ended stories, and every open one', () => {
    const w = newWorld();
    const story = (i: number, resolved: boolean): Story => ({
      id: `s${i}`, title: `T${i}`, premise: '', people: [], entries: [], part: 2, touched: i, resolved, ending: null,
    });
    for (let i = 0; i < 15; i++) w.stories.push(story(i, i !== 7));
    trimEnded(w);
    expect(w.stories).toHaveLength(13);
    expect(w.stories.map((s) => s.id)).toContain('s7');
    expect(w.stories.map((s) => s.id)).not.toContain('s0');
  });

  it('knows which meter a steadying item steadies', () => {
    expect([steadies('steady_wealth'), steadies('steady_magic'), steadies('ward'), steadies('keepsake')]).toEqual(['wealth', 'magic', null, null]);
  });

  it('knows which meter a meter ward keeps, and which once-a-ruler charges the reign has spent', () => {
    expect([wards('ward_wealth'), wards('ward_magic'), wards('ward'), wards('steady_power'), wards('second_wind')]).toEqual(['wealth', 'magic', null, null, null]);
    const reign = { ...newReign(), warded: true, wardedMeters: ['people' as const], reprieved: false };
    expect(ITEM_KINDS.filter((k) => spent(k, reign))).toEqual(['ward_people', 'ward']);
    expect(ITEM_KINDS.filter((k) => spent(k, { ...reign, warded: false, wardedMeters: [], reprieved: true }))).toEqual(['second_wind']);
    expect(ITEM_KINDS.filter((k) => spent(k, newReign()))).toEqual([]);
  });

  it('sorts every kind into a tier: common, or rare', () => {
    expect([...ITEM_TIERS.common, ...ITEM_TIERS.rare].sort()).toEqual([...ITEM_KINDS].sort());
    expect(ITEM_TIERS.rare).toEqual(['ward', 'second_wind']);
  });
});

describe('a kept realm', () => {
  it('reads back exactly as it was kept', () => {
    const s = newRealm();
    s.world.tick = 9;
    addFact(s.world, 'Something happened.', ['someone']);
    addItem(s.world, { name: 'A lamp', about: 'It glows.', kind: 'steady_people', tick: 3 });
    s.reign.meters.power = 2;
    s.reign.recent = ['D04', 'D11'];
    const text = JSON.stringify(s);
    expect(parseRealm(text)).toEqual(s);
    expect(JSON.stringify(parseRealm(text))).toBe(text);
  });

  it('loads as kept before the meter wards and second wind: their charges unused, nothing turned back', () => {
    const s = newRealm();
    s.reign.warded = true;
    s.reign.last = { visitor: 'v1', effect: { wealth: -2 }, outcome: 'Done.', approved: true, gift: null, saved: null, reprieved: null, major: null };
    const old = JSON.parse(JSON.stringify(s)) as Record<string, any>;
    // Kept then, it was a version 1 save, from before major stories too.
    old.version = 1;
    for (const k of ['major', 'majors', 'outlineFails']) delete old.world[k];
    delete old.reign.legacy;
    delete old.reign.last.major;
    delete old.reign.wardedMeters;
    delete old.reign.reprieved;
    delete old.reign.last.reprieved;
    const back = parseRealm(JSON.stringify(old));
    expect(back.version).toBe(2);
    expect(back.reign).toMatchObject({ warded: true, wardedMeters: [], reprieved: false, last: { reprieved: null } });
    expect(back).toEqual(s);
    expect(() => parseRealm(JSON.stringify({ ...s, reign: { ...s.reign, wardedMeters: ['luck'] } }))).toThrow(/reign\.wardedMeters/);
    expect(() => parseRealm(JSON.stringify({ ...s, reign: { ...s.reign, reprieved: 'yes' } }))).toThrow(/reign\.reprieved/);
  });

  it('is refused, saying why, when it is not one', () => {
    expect(() => parseRealm('{not json')).toThrow(/not JSON/);
    expect(() => parseRealm(JSON.stringify({ ...newRealm(), version: 7 }))).toThrow(/version/);
    const noMeter = newRealm() as unknown as { reign: { meters: Record<string, unknown> } };
    delete noMeter.reign.meters.magic;
    expect(() => parseRealm(JSON.stringify(noMeter))).toThrow(/reign\.meters\.magic/);
    const badVisitor = newRealm();
    badVisitor.queue.petitions.push({ id: 'v1', kind: 'gossip' } as never);
    expect(() => parseRealm(JSON.stringify(badVisitor))).toThrow(/queue\.petitions\.0/);
  });
});

describe('the seeded RNG', () => {
  it('repeats exactly for the same seed', () => {
    const a = seededRng(42), b = seededRng(42), c = seededRng(43);
    const run = (r: () => number) => Array.from({ length: 20 }, r);
    const first = run(a);
    expect(run(b)).toEqual(first);
    expect(run(c)).not.toEqual(first);
    expect(first.every((x) => x >= 0 && x < 1)).toBe(true);
  });

  it('shuffles into the same order for the same seed, losing nothing', () => {
    const list = ['a', 'b', 'c', 'd', 'e', 'f'];
    const once = shuffled(seededRng(7), list);
    expect(shuffled(seededRng(7), list)).toEqual(once);
    expect([...once].sort()).toEqual(list);
    expect(list).toEqual(['a', 'b', 'c', 'd', 'e', 'f']);
    expect(() => pickOne(seededRng(1), [])).toThrow();
  });
});

describe('the engine', () => {
  const src = join(import.meta.dirname, '..', 'src');
  const files = readdirSync(src).filter((f) => f.endsWith('.ts'));

  it('imports nothing but its own files', () => {
    for (const f of files) {
      const imports = [...readFileSync(join(src, f), 'utf8').matchAll(/from\s+'([^']+)'/g)].map((m) => m[1]);
      for (const i of imports) expect(i, `${f} imports ${i}`).toMatch(/^\.\/[a-z-]+\.ts$/);
    }
  });

  it('reaches time, randomness, storage and the network only through its ports', () => {
    const banned = /\b(setTimeout|setInterval|fetch|process|require|document|window|localStorage|navigator|XMLHttpRequest|console)\b|Date\.now|Math\.random/;
    for (const f of files) {
      const code = readFileSync(join(src, f), 'utf8').replace(/\/\/.*$|\/\*[\s\S]*?\*\//gm, '');
      expect(code.match(banned)?.[0], f).toBeUndefined();
    }
  });
});
