// The scheduler: the queue fills to its target, the book's petitioner comes in after 8 s, a
// request no longer needed is aborted, a story's next part waits 2 days and comes by 6, stories
// are written even for a player quicker than the model, the item a climax may win is the engine's
// pick, a major story's outline, herald, chapter stories and keystone come when they should, and
// the queue survives being saved and read back.

import { describe, expect, it } from 'vitest';
import {
  FALLBACK_MS,
  QUEUE_TARGET,
  Scheduler,
  bookVisitor,
  heldKinds,
  itemText,
  newRealm,
  nextNeed,
  parseRealm,
  pickNext,
  queueWritten,
  seededRng,
  stillNeeded,
  type RealmState,
  type Story,
  type WriteReport,
  type WriteRequest,
  type Writer,
} from '../src/index.ts';
import { ManualClock, ScriptWriter, flush, outlineAnswer, realmWithMajor, stubTheme, visitor } from './helpers.ts';

const theme = stubTheme();
const petition = JSON.stringify({ name: 'Tod', look: 'blib', request: 'Rain, please.', kind: 'nim_nom', ifApproved: 'It rains.', ifRefused: 'It does not.' });
const story = (over: Partial<Story> = {}): Story => ({ id: 'sA', title: 'Old', premise: 'p', people: [], entries: [], part: 2, touched: 0, resolved: false, ending: null, ...over });

function scheduler(state: RealmState, writer: ScriptWriter, more: { target?: number; reports?: WriteReport[] } = {}) {
  const clock = new ManualClock();
  const sch = new Scheduler({ theme, writer, clock, rng: seededRng(3), state, target: more.target, onWrite: (r) => more.reports?.push(r) });
  return { sch, clock };
}

describe('the write-ahead queue', () => {
  it('fills to its target of petitioners, with one before the ruler', async () => {
    const writer = new ScriptWriter((req) => (req.kind === 'petition' ? petition : null));
    const { sch } = scheduler(newRealm(), writer);
    sch.start();
    await sch.idle();
    expect(QUEUE_TARGET).toBe(3);
    expect(sch.state.queue.petitions).toHaveLength(3);
    expect(sch.state.reign.current?.name).toBe('Tod');
    // A new story first (one is due in a fresh realm), then the petitioners, then news.
    expect(writer.kinds()).toEqual(['seed', 'petition', 'petition', 'petition', 'petition', 'news']);
    expect(sch.state.queue.failed).toEqual({ seed: 0, news: 0 });
  });

  it('takes a deeper target, and fills with the book when the model has nothing', async () => {
    const reports: WriteReport[] = [];
    const writer = new ScriptWriter(() => null);
    const { sch } = scheduler(newRealm(), writer, { target: 5, reports });
    sch.start();
    await sch.idle();
    expect(sch.state.queue.petitions).toHaveLength(5);
    expect(sch.state.queue.petitions.every((p) => !p.written)).toBe(true);
    expect(reports.filter((r) => r.kind === 'petition').map((r) => r.result)).toEqual(Array(6).fill('failed'));
  });

  it('reports a model that throws, and plays on with the book', async () => {
    const reports: WriteReport[] = [];
    const writer = new ScriptWriter(() => {
      throw new Error('connection refused');
    });
    const { sch } = scheduler(newRealm(), writer, { reports });
    sch.start();
    await sch.idle();
    expect(sch.state.reign.current?.written).toBe(false);
    expect(reports[0]).toMatchObject({ kind: 'seed', result: 'error', error: 'connection refused' });
    expect(reports.find((r) => r.kind === 'petition')).toMatchObject({ result: 'error', error: 'connection refused' });
  });
});

describe('the book\'s petitioner', () => {
  it('comes in after 8 s when nothing written is ready', () => {
    const writer = new ScriptWriter(() => undefined);
    const { sch, clock } = scheduler(newRealm(), writer);
    sch.start();
    expect(sch.waiting).toBe(true);
    clock.advance(FALLBACK_MS - 1);
    expect(sch.waiting).toBe(true);
    clock.advance(1);
    const v = sch.state.reign.current!;
    expect(v.written).toBe(false);
    expect(theme.dilemmas[v.slot].book.name).toBe(v.name);
    expect(v.look).toBe(theme.dilemmas[v.slot].look);
    expect(writer.asked).toHaveLength(1);
    sch.stop();
    expect(writer.signals[0]!.aborted).toBe(true);
  });

  it('comes in 8 s after the wait began, even when something written meanwhile cannot come in yet', async () => {
    // A quick player: the queued petitioner is answered while the story's next part is being written.
    let release: ((answer: string | null) => void) | null = null;
    const asked: string[] = [];
    const writer = {
      write(req: { kind: string }, signal: AbortSignal): Promise<string | null> {
        asked.push(req.kind);
        return new Promise((resolve) => {
          if (req.kind === 'story') release = resolve;
          signal.addEventListener('abort', () => resolve(null), { once: true });
        });
      },
    };
    const state = newRealm();
    // Two stories open, so no new one is wanted; the second's next part is not due yet.
    state.world.stories.push(story(), story({ id: 'sB', title: 'Other' }));
    state.reign.current = visitor({ id: 'v5', kind: 'story', storyId: 'sA', part: 2 });
    state.queue.petitions = [visitor({ id: 'v2' })];
    // No news is due yet, so nothing else is written or can come in.
    state.world.lastSeed = 0;
    state.world.lastNews = 0;
    const clock = new ManualClock();
    const sch = new Scheduler({ theme, writer, clock, rng: seededRng(3), state, target: 1 });
    sch.start();
    sch.decide(true, 'v5');
    expect(asked).toEqual(['story']);
    sch.decide(true, 'v2');
    expect(sch.waiting).toBe(true);
    clock.advance(5000);
    release!(null);
    await flush();
    expect(sch.waiting).toBe(true);
    clock.advance(FALLBACK_MS - 5000);
    expect(sch.waiting).toBe(false);
    expect(sch.state.reign.current?.written).toBe(false);
    sch.stop();
  });
});

describe('a request no longer needed', () => {
  it('is aborted: a new story that fills the last open place stops the next one being written', async () => {
    const reports: WriteReport[] = [];
    const writer = new ScriptWriter(() => undefined);
    const state = newRealm();
    state.world.stories.push(story());
    state.queue.ahead['story:sA'] = visitor({ id: 'v7', kind: 'story', storyId: 'sA', part: 2 });
    state.queue.petitions = [visitor({ id: 'v2' }), visitor({ id: 'v3' }), visitor({ id: 'v4' })];
    state.queue.next = 10;
    state.reign.current = visitor({ id: 'v5', kind: 'seed', title: 'New', premise: 'p2', about: ['Bo'] });
    const { sch } = scheduler(state, writer, { reports });
    sch.start();
    expect(writer.kinds()).toEqual(['seed']);
    sch.decide(true, 'v5');
    await flush();
    expect(writer.signals[0]!.aborted).toBe(true);
    expect(reports).toEqual([expect.objectContaining({ key: 'seed', result: 'aborted' })]);
    // The new story's next part is what is wanted now.
    expect(writer.kinds()).toEqual(['seed', 'story']);
    expect(writer.asked[1]!.user).toContain('"New" (part 2 of 4)');
    sch.stop();
  });

  it('a story\'s next part is asked for as soon as its last decision is made, and not twice', () => {
    const writer = new ScriptWriter(() => undefined);
    const state = newRealm();
    state.world.stories.push(story({ entries: [] }));
    state.reign.current = visitor({ id: 'v5', kind: 'story', storyId: 'sA', part: 2 });
    state.queue.petitions = [visitor({ id: 'v2' }), visitor({ id: 'v3' }), visitor({ id: 'v4' })];
    state.queue.ahead.seed = visitor({ id: 'v6', kind: 'seed' });
    state.queue.ahead.news = visitor({ id: 'v7', kind: 'news' });
    const { sch } = scheduler(state, writer);
    sch.start();
    expect(writer.asked).toHaveLength(0);
    sch.decide(true);
    expect(writer.kinds()).toEqual(['story']);
    expect(writer.asked[0]!.user).toContain('(part 3 of 4)');
    sch.stop();
  });

  it('a late answer to a visitor already gone changes nothing', () => {
    const { sch } = scheduler(newRealm(), new ScriptWriter(() => undefined));
    const state = sch.state;
    state.reign.current = visitor({ id: 'v1' });
    const d = sch.decide(true, 'v0');
    expect(d.applied).toBe(false);
    expect(d.state.reign.meters).toEqual({ wealth: 5, people: 5, power: 5, magic: 5 });
    expect(sch.decide(true, 'v1').applied).toBe(true);
    sch.stop();
  });
});

describe('who comes next', () => {
  /** A realm `rested` days after story sA last moved, its next part written, a petitioner waiting. */
  const due = (rested: number) => {
    const s = newRealm();
    s.world.tick = 10 + rested;
    s.world.stories.push(story({ touched: 10 }));
    s.queue.ahead['story:sA'] = visitor({ id: 'vS', kind: 'story', storyId: 'sA', part: 2 });
    s.queue.petitions.push(visitor({ id: 'vP' }));
    return s;
  };
  const lucky = () => 0.1;
  const unlucky = () => 0.99;
  const next = (s: RealmState, rng: () => number) => pickNext(s, rng).reign.current?.id;

  it('a story\'s next part rests 2 days at least', () => {
    expect(next(due(1), lucky)).toBe('vP');
    expect(next(due(2), lucky)).toBe('vS');
  });

  it('comes by chance until 6 days, then surely', () => {
    expect(next(due(2), unlucky)).toBe('vP');
    expect(next(due(5), unlucky)).toBe('vP');
    expect(next(due(6), unlucky)).toBe('vS');
  });
});

describe('what is written first', () => {
  it('is an open story\'s next part, even with no petitioner queued', () => {
    const s = newRealm();
    s.world.stories.push(story());
    expect(nextNeed(s, QUEUE_TARGET, seededRng(1))).toMatchObject({ key: 'story:sA', kind: 'story', part: 2 });
  });

  it('is then a new story once one is due, and a petitioner before one that is not', () => {
    const s = newRealm();
    // A major story completed on the first day: no outline is wanted for 6 days (major.test.ts).
    s.world.majors.push({ title: 'Done', epithet: 'the Done', ending: 'won', reign: 1, tick: 0, book: null });
    expect(nextNeed(s, QUEUE_TARGET, seededRng(1))?.kind).toBe('seed');
    s.world.tick = 4;
    s.world.lastSeed = 0;
    expect(nextNeed(s, QUEUE_TARGET, seededRng(1))?.kind).toBe('petition');
    s.world.tick = 5;
    expect(nextNeed(s, QUEUE_TARGET, seededRng(1))?.kind).toBe('seed');
    s.queue.failed.seed = 5;
    expect(nextNeed(s, QUEUE_TARGET, seededRng(1))?.kind).toBe('petition');
  });

  /** A model that tells stories, taking `ms` on the test's clock for every answer. */
  function slowWriter(clock: ManualClock, ms: number): Writer & { asked: string[] } {
    const base = { name: 'Tod', look: 'blib', request: 'Rain, please.', kind: 'nim_nom', ifApproved: 'It rains.', ifRefused: 'It does not.', remember: '' };
    const answer = (req: WriteRequest): object => {
      if (req.kind === 'seed') return { ...base, name: 'Bo', request: 'A bell rings in the lake.', title: 'The Bell', premise: 'A bell rings in the lake.', people: ['Bo'] };
      if (req.kind === 'news') return { name: 'Pip', request: 'It rained.' };
      if (req.kind === 'story' || req.kind === 'echo') return { ...base, name: 'Meg', request: 'The bell again.', gift: 'approve', giftName: 'Cup', giftAbout: 'A cup.' };
      return base;
    };
    const asked: string[] = [];
    return {
      asked,
      write(req, signal) {
        asked.push(req.kind);
        return new Promise((resolve) => {
          const cancel = clock.after(ms, () => resolve(JSON.stringify(answer(req))));
          signal.addEventListener('abort', () => (cancel(), resolve(null)), { once: true });
        });
      },
    };
  }

  // At 7.5 s each answer lands just before the book's petitioner would, as the measured model's
  // did: petitioners first wrote nothing else (61 requests, no story). At 8 s the first answer ties
  // with the book, which comes in first.
  it.each([7500, 8000])('lets stories begin and go on for a player who answers every 5 s, every answer taking the model %i ms', async (ms) => {
    const clock = new ManualClock();
    const writer = slowWriter(clock, ms);
    const sch = new Scheduler({ theme, writer, clock, rng: seededRng(3), state: newRealm() });
    const coin = seededRng(9);
    /** The clock run on by `ms`, half a second at a time, each answer taken in as it comes. */
    const pass = async (ms: number) => {
      for (let t = 0; t < ms; t += 500) {
        clock.advance(500);
        await flush();
      }
    };
    let begun = 0;
    sch.start();
    for (let decisions = 0; decisions < 60; ) {
      await pass(5000);
      while (sch.waiting) await pass(500);
      if (sch.state.reign.over) {
        sch.succeed();
        continue;
      }
      begun += sch.decide(coin() < 0.5).events.filter((e) => e.type === 'story-begun').length;
      decisions++;
    }
    sch.stop();
    const parts = Math.max(0, ...sch.state.world.stories.map((s) => s.entries.length));
    const what = `stories begun: ${begun}; the most parts of one decided: ${parts}; asked: ${writer.asked.join(' ')}`;
    expect(begun, what).toBeGreaterThanOrEqual(1);
    expect(parts, what).toBeGreaterThanOrEqual(2);
  });
});

describe('an item to be won', () => {
  const climax = JSON.stringify({ name: 'Meg', look: 'blib', request: 'The end.', kind: 'nim_nom', ifApproved: 'Won.', ifRefused: 'Lost.', remember: '', gift: 'approve', giftName: 'Cup', giftAbout: 'A cup.', giftKind: 'keepo' });
  /** A story at its climax, four items held and an echo written that may win a fifth kind. */
  const atClimax = (): RealmState => {
    const s = newRealm();
    s.world.stories.push(story({ part: 4 }));
    s.world.items = (['steady_wealth', 'steady_people', 'ward_power', 'keepsake'] as const).map((kind, i) => ({ name: `Thing ${i}`, about: '', kind, tick: 0 }));
    s.queue.ahead.echo = visitor({ id: 'v8', kind: 'echo', gift: 'approve', giftName: 'Bowl', giftKind: 'ward_magic' });
    s.queue.petitions = [visitor({ id: 'v2' }), visitor({ id: 'v3' }), visitor({ id: 'v4' })];
    s.reign.current = visitor({ id: 'v1' });
    return s;
  };

  it('counts the kinds held and those that visitors already written may win', () => {
    expect(heldKinds(atClimax())).toEqual(['steady_wealth', 'steady_people', 'ward_power', 'keepsake', 'ward_magic']);
  });

  it('is the engine\'s pick when the climax is written: told to the model, carried to the visitor, never a kind held or promised', async () => {
    const picked = new Set<string>();
    for (let seed = 1; seed <= 12; seed++) {
      const writer = new ScriptWriter((req) => (req.kind === 'story' ? climax : undefined));
      const state = atClimax();
      const sch = new Scheduler({ theme, writer, clock: new ManualClock(), rng: seededRng(seed), state });
      sch.start();
      await flush();
      const v = sch.state.queue.ahead['story:sA']!;
      expect(v, `seed ${seed}`).toMatchObject({ gift: 'approve', giftName: 'Cup' });
      expect(heldKinds(state)).not.toContain(v.giftKind);
      expect(writer.asked[0]!.user).toContain(`What it does: ${itemText(theme, v.giftKind!)}.`);
      picked.add(v.giftKind!);
      sch.stop();
    }
    // Different seeds, different picks.
    expect(picked.size).toBeGreaterThan(2);
  });
});

describe('a major story, scheduled', () => {
  const need = (s: RealmState) => nextNeed(s, QUEUE_TARGET, seededRng(1));
  const done = (tick: number) => ({ title: 'Done', epithet: 'e', ending: 'won' as const, reign: 1, tick, book: null });

  it('wants an outline from the 3rd day, before a new story; 6 days after one completes; none while one is under way', () => {
    const s = newRealm();
    for (const tick of [0, 1, 2]) {
      s.world.tick = tick;
      expect(need(s)?.kind, `day ${tick}`).not.toBe('major');
    }
    s.world.tick = 3;
    expect(need(s)).toEqual({ key: 'major', kind: 'major' });
    // Not again the day one came to nothing.
    s.queue.failed.major = 3;
    expect(need(s)?.kind).toBe('seed');
    // A story's next part still comes first.
    const parts = newRealm();
    parts.world.tick = 3;
    parts.world.stories.push(story());
    expect(need(parts)?.kind).toBe('story');
    expect(need(realmWithMajor({ begun: null }, (r) => (r.world.tick = 9)))?.kind).not.toBe('major');
    expect(need(realmWithMajor({}, (r) => (r.world.tick = 9)))?.kind).not.toBe('major');
    const after = newRealm();
    after.world.majors.push(done(20));
    after.world.tick = 25;
    expect(need(after)?.kind).not.toBe('major');
    after.world.tick = 26;
    expect(need(after)?.kind).toBe('major');
  });

  it('writes the outline, and the herald comes in with it before anyone', async () => {
    const writer = new ScriptWriter((req) => (req.kind === 'major' ? JSON.stringify(outlineAnswer()) : req.kind === 'petition' ? petition : undefined));
    const state = newRealm();
    state.world.tick = 3;
    state.world.lastSeed = 3;
    const { sch } = scheduler(state, writer);
    sch.start();
    await flush();
    expect(writer.kinds()[0]).toBe('major');
    expect(sch.state.reign.current).toMatchObject({ kind: 'news', request: 'The plonks hummo. Majoro The Long Zorp startup.', major: { as: 'begins' } });
    expect(sch.state.world.major).toMatchObject({ begun: null, outline: { title: 'The Long Zorp' } });
    sch.decide(true);
    expect(sch.state.world.major!.begun).toBe(4);
    sch.stop();
  });

  it('wants a chapter\'s new story 3 days after the last rather than 5, written as the chapter\'s, and lets it in as soon', () => {
    const s = realmWithMajor({}, (r) => {
      r.world.tick = 4;
      r.world.lastSeed = 1;
    });
    const n = need(s)!;
    expect(n).toEqual({ key: 'seed', kind: 'seed', major: { id: 'm1', as: 'chapter', chapter: 0 } });
    // An ordinary new story waits 5 days.
    const plain = newRealm();
    plain.world.majors.push(done(0));
    Object.assign(plain.world, { tick: 4, lastSeed: 1 });
    expect(need(plain)?.kind).toBe('petition');
    const written = queueWritten(s, n, { ...bookVisitor(theme, 'D01'), kind: 'seed', title: 'The Snoz', premise: 'p' }, theme, seededRng(1));
    expect(written.queue.ahead.seed!.major).toEqual({ id: 'm1', as: 'chapter', chapter: 0 });
    written.queue.petitions.push(visitor({ id: 'vP' }));
    expect(pickNext(written, () => 0.1).reign.current?.title).toBe('The Snoz');
    // Written for a chapter since won, or before the major story began, it is not wanted.
    const won = structuredClone(s);
    won.world.major!.chapter = 1;
    expect(stillNeeded(s, n)).toBe(true);
    expect(stillNeeded(won, n)).toBe(false);
    expect(stillNeeded(s, { key: 'seed', kind: 'seed' })).toBe(false);
  });

  it('brings the herald before anyone, even a story\'s part that is overdue, then the finale', () => {
    const s = newRealm();
    s.world.tick = 20;
    s.world.stories.push(story({ touched: 10 }));
    s.queue.ahead['story:sA'] = visitor({ id: 'vS', kind: 'story', storyId: 'sA', part: 2 });
    s.queue.ahead.finale = visitor({ id: 'vF', major: { id: 'm1', as: 'finale', chapter: null } });
    s.queue.ahead.herald = visitor({ id: 'vH', kind: 'news', major: { id: 'm1', as: 'inherited', chapter: null } });
    s.queue.petitions.push(visitor({ id: 'vP' }));
    const first = pickNext(s, () => 0.1);
    expect(first.reign.current?.id).toBe('vH');
    first.reign.current = null;
    expect(pickNext(first, () => 0.1).reign.current?.id).toBe('vF');
  });

  it('brings the chapter\'s keystone the day its new story could not be written, ahead of the petitioners', async () => {
    const writer = new ScriptWriter((req) => (req.kind === 'seed' ? null : undefined));
    const state = realmWithMajor({}, (r) => {
      r.world.tick = 5;
      r.world.lastNews = 5;
      r.queue.petitions = [visitor({ id: 'v2' }), visitor({ id: 'v3' }), visitor({ id: 'v4' })];
    });
    const { sch } = scheduler(state, writer);
    sch.start();
    await flush();
    expect(writer.kinds()[0]).toBe('seed');
    expect(sch.state.queue.ahead.keystone).toMatchObject({ name: 'Ono Bliv', major: { as: 'keystone', chapter: 0 } });
    expect(sch.state.reign.current?.id).toBe('v2');
    sch.decide(true);
    expect(sch.state.reign.current).toMatchObject({ name: 'Ono Bliv', major: { as: 'keystone' } });
    sch.stop();
  });
});

describe('the queue, kept', () => {
  it('reads back the same, and after a restart a written visitor is there at once', async () => {
    const writer = new ScriptWriter((req) => (req.kind === 'petition' ? petition : null));
    const { sch } = scheduler(newRealm(), writer);
    sch.start();
    await sch.idle();
    const kept = sch.state;
    kept.reign.current = null;
    const back = parseRealm(JSON.stringify(kept));
    expect(back).toEqual(kept);
    const again = scheduler(back, new ScriptWriter(() => undefined));
    again.sch.start();
    expect(again.sch.waiting).toBe(false);
    expect(again.sch.state.reign.current?.id).toBe(kept.queue.petitions[0]!.id);
    expect(again.clock.pending).toBe(0);
    again.sch.stop();
  });
});
