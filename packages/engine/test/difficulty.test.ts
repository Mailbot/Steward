// Difficulty: the trouble the meters are in and what a request's answers do to it; normal plays
// exactly as the game did before there was a difficulty; easy leans toward requests that ease the
// trouble and hard toward those that make it worse, when a petitioner is picked, when the book's is
// drawn, and in the kinds the model is offered; a save without it plays at normal; and it can be
// changed while a realm plays.

import { describe, expect, it } from 'vitest';
import {
  DILEMMAS,
  SLOTS,
  Scheduler,
  buildRequest,
  leanNext,
  leanOffer,
  leanSlot,
  leanWeight,
  newRealm,
  parseRealm,
  pickNext,
  placeBook,
  relief,
  rollSlot,
  seededRng,
  trouble,
  type Meters,
  type RealmState,
  type SlotId,
} from '../src/index.ts';
import { ManualClock, ScriptWriter, stubTheme, visitor } from './helpers.ts';

const theme = stubTheme();
const at = (over: Partial<Meters>): Meters => ({ wealth: 5, people: 5, power: 5, magic: 5, ...over });
/** Wealth 2: selling a charter (D02, +3 wealth) eases it; the school (D04, -3 wealth) makes it worse. */
const POOR = at({ wealth: 2 });

/** A realm with petitioners in `slots` written ahead and no one before the ruler. */
function queued(slots: SlotId[], meters: Meters, edit: (s: RealmState) => void = () => {}): RealmState {
  const s = newRealm();
  s.reign.meters = meters;
  s.queue.petitions = slots.map((slot, i) => visitor({ id: `p${i}`, slot }));
  edit(s);
  return s;
}

/** How often each slot is picked, out of `n` tries. */
function share(n: number, pick: (rng: () => number) => SlotId): Partial<Record<SlotId, number>> {
  const rng = seededRng(5);
  const out: Partial<Record<SlotId, number>> = {};
  for (let i = 0; i < n; i++) {
    const s = pick(rng);
    out[s] = (out[s] ?? 0) + 1 / n;
  }
  return out;
}

describe('trouble and relief', () => {
  it('measures trouble as each meter\'s distance from the middle, squared, and more at an edge', () => {
    expect(trouble(at({}))).toBe(0);
    expect(trouble(at({ wealth: 2, people: 7 }))).toBe(9 + 4);
    expect(trouble(at({ wealth: 0 }))).toBe(25 + 25);
  });

  it('finds no request that eases a realm in no trouble', () => {
    for (const slot of SLOTS) expect(relief(slot, at({})), slot).toBeLessThan(0);
  });

  it('finds the request with an answer out of trouble eases it, and the one that digs deeper does not', () => {
    expect(relief('D02', POOR)).toBeGreaterThan(0);
    expect(relief('D04', POOR)).toBeLessThan(0);
    expect(relief('D02', POOR)).toBeGreaterThan(relief('D04', POOR));
  });
});

describe('the lean', () => {
  it('is no lean at normal', () => {
    for (const slot of SLOTS) expect(leanWeight(slot, POOR, 'normal')).toBe(1);
  });

  it('favours relief at easy and trouble at hard, each within bounds', () => {
    expect(leanWeight('D02', POOR, 'easy')).toBeGreaterThan(1);
    expect(leanWeight('D04', POOR, 'easy')).toBeLessThan(1);
    expect(leanWeight('D02', POOR, 'hard')).toBeLessThan(1);
    expect(leanWeight('D04', POOR, 'hard')).toBeGreaterThan(1);
    // However deep the trouble, no request is more than e^6 likelier than one with no relief.
    const deep = at({ wealth: 1, people: 9, power: 1 });
    for (const slot of SLOTS) for (const d of ['easy', 'hard'] as const) {
      expect(leanWeight(slot, deep, d)).toBeLessThanOrEqual(Math.exp(6) + 1e-9);
      expect(leanWeight(slot, deep, d)).toBeGreaterThanOrEqual(Math.exp(-6) - 1e-9);
    }
  });

  it('draws the book\'s slot at normal exactly as before, the same numbers from the same seed', () => {
    const [a, b] = [seededRng(3), seededRng(3)];
    for (let i = 0; i < 50; i++) expect(leanSlot(a, POOR, 'normal')).toBe(rollSlot(b));
  });

  it('draws the book\'s slot toward relief at easy and toward trouble at hard', () => {
    const relieving = (d: 'easy' | 'normal' | 'hard') => {
      const got = share(3000, (rng) => leanSlot(rng, POOR, d));
      return SLOTS.filter((s) => relief(s, POOR) > 0).reduce((sum, s) => sum + (got[s] ?? 0), 0);
    };
    expect(relieving('easy')).toBeGreaterThan(relieving('normal') + 0.2);
    expect(relieving('hard')).toBeLessThan(relieving('normal') / 4);
  });

  it('takes the first petitioner written at normal, and at easy mostly the one with a way out', () => {
    expect(leanNext(seededRng(1), ['D04', 'D02', 'D05'], POOR, 'normal')).toBe(0);
    expect(leanNext(seededRng(1), ['D04'], POOR, 'easy')).toBe(0);
    const easy = share(1000, (rng) => (['D04', 'D02', 'D05'] as const)[leanNext(rng, ['D04', 'D02', 'D05'], POOR, 'easy')]!);
    expect(easy.D02).toBeGreaterThan(0.6);
    const hard = share(1000, (rng) => (['D04', 'D02', 'D05'] as const)[leanNext(rng, ['D04', 'D02', 'D05'], POOR, 'hard')]!);
    expect(hard.D02 ?? 0).toBeLessThan(0.15);
  });

  it('offers the model four different kinds away from normal, and leaves normal to the caller', () => {
    expect(leanOffer(seededRng(1), SLOTS, 4, POOR, 'normal')).toBeNull();
    const offer = leanOffer(seededRng(1), SLOTS, 4, POOR, 'easy')!;
    expect(new Set(offer).size).toBe(4);
    expect(leanOffer(seededRng(1), ['D01', 'D02'], 4, POOR, 'hard')!.sort()).toEqual(['D01', 'D02']);
  });
});

describe('in play', () => {
  it('brings the petitioners in the order written at normal, as before', () => {
    let s = queued(['D04', 'D02', 'D05'], POOR);
    const order: SlotId[] = [];
    for (let i = 0; i < 3; i++) {
      s = pickNext(s, seededRng(i));
      order.push(s.reign.current!.slot);
      s.reign.current = null;
    }
    expect(order).toEqual(['D04', 'D02', 'D05']);
  });

  it('brings in the petitioner with a way out first, most of the time, at easy', () => {
    let first = 0;
    for (let seed = 0; seed < 200; seed++) if (pickNext(queued(['D04', 'D05', 'D02'], POOR, (s) => (s.world.difficulty = 'easy')), seededRng(seed)).reign.current!.slot === 'D02') first++;
    expect(first).toBeGreaterThan(120);
  });

  it('draws the book\'s petitioner leaning as the realm does', () => {
    let relieving = 0;
    for (let seed = 0; seed < 300; seed++) {
      const s = placeBook(queued([], POOR, (r) => (r.world.difficulty = 'easy')), theme, seededRng(seed));
      if (relief(s.reign.current!.slot, POOR) > 0) relieving++;
    }
    const easy = relieving;
    relieving = 0;
    for (let seed = 0; seed < 300; seed++) {
      const s = placeBook(queued([], POOR), theme, seededRng(seed));
      if (relief(s.reign.current!.slot, POOR) > 0) relieving++;
    }
    expect(easy).toBeGreaterThan(relieving + 60);
  });

  it('offers a story\'s next part four kinds away from normal, and every kind at normal', () => {
    const s = newRealm();
    const story = { id: 'sA', title: 'T', premise: 'p', people: [], entries: [], part: 2, touched: 0, resolved: false, ending: null };
    s.world.stories.push(story);
    const kinds = (difficulty: 'normal' | 'easy') => {
      s.world.difficulty = difficulty;
      const req = buildRequest(theme, 'story', { world: s.world, reign: s.reign, story, avoid: [] }, seededRng(1));
      return /"kind" is what [^:]*, one of: (.*)\.$/m.exec(req.user)![1]!.split('; ').length;
    };
    expect(kinds('normal')).toBe(SLOTS.length);
    expect(kinds('easy')).toBe(4);
  });
});

describe('a realm\'s difficulty', () => {
  it('is normal for a new realm unless asked for, and kept in its save', () => {
    expect(newRealm().world.difficulty).toBe('normal');
    const hard = newRealm('hard');
    expect(parseRealm(JSON.stringify(hard)).world.difficulty).toBe('hard');
  });

  it('is normal for a realm saved before there was one, and an unknown one is refused', () => {
    const old = JSON.parse(JSON.stringify(newRealm()));
    delete old.world.difficulty;
    expect(parseRealm(JSON.stringify(old)).world.difficulty).toBe('normal');
    old.world.difficulty = 'brutal';
    expect(() => parseRealm(JSON.stringify(old))).toThrow(/world.difficulty: unknown difficulty "brutal"/);
  });

  it('can be changed while the realm plays, leaving whoever is before the ruler', async () => {
    const changes: RealmState[] = [];
    const sch = new Scheduler({ theme, writer: new ScriptWriter(() => null), clock: new ManualClock(), rng: seededRng(1), state: newRealm(), onChange: (s) => changes.push(s) });
    sch.start();
    await sch.idle();
    const before = sch.state.reign.current;
    const n = changes.length;
    expect(sch.setDifficulty('easy').world.difficulty).toBe('easy');
    expect(sch.state.reign.current).toEqual(before);
    expect(changes.length).toBe(n + 1);
    // The same again changes nothing.
    sch.setDifficulty('easy');
    expect(changes.length).toBe(n + 1);
    sch.stop();
  });

  it('never changes what an answer does', () => {
    const table = JSON.stringify(DILEMMAS);
    leanSlot(seededRng(1), POOR, 'hard');
    leanNext(seededRng(1), ['D04', 'D02'], POOR, 'easy');
    expect(JSON.stringify(DILEMMAS)).toBe(table);
  });
});
