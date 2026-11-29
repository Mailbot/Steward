// Major stories: an outline checked, and the theme's own told after two that came to nothing; a
// chapter won by two steps, a setback only a step lost; a chapter story carried over to
// the next chapter; the keystone when no chapter story is under way or one could not be written;
// the finale's two endings, its relic and epithet; the herald's line for a new ruler and the line
// on a reign's end; a version 1 save; and what the model is told.

import { describe, expect, it } from 'vitest';
import {
  LENGTHS,
  SLOTS,
  bookOutline,
  buildRequest,
  chronicleView,
  decide,
  keystoneVisitor,
  legacyOf,
  newRealm,
  outlineRequest,
  parseAnswer,
  parseOutline,
  parseRealm,
  pickNext,
  placeMajor,
  seededRng,
  stakesLabel,
  stateView,
  succeed,
  takeOutline,
  type Draft,
  type RealmState,
  type Story,
} from '../src/index.ts';
import { outline, outlineAnswer, realmWithMajor, stubTheme, visitor } from './helpers.ts';

const theme = stubTheme();
const rng = () => seededRng(2);
const parse = (over: Record<string, unknown> = {}) => parseOutline(JSON.stringify(outlineAnswer(over)), theme, rng());

/** The realm after the ruler answers `v`, from meters at 5 so no answer here ends the reign. */
function answer(s: RealmState, v: Draft | ReturnType<typeof visitor>, approve: boolean) {
  const r = structuredClone(s);
  r.reign.meters = { wealth: 5, people: 5, power: 5, magic: 5 };
  r.reign.current = { id: `v${r.world.tick}x`, ...v };
  return decide(r, approve, theme);
}

/** The chapter's keystone, answered with the choice that serves it (or the other). */
const keystone = (s: RealmState, serve = true) => {
  const k = keystoneVisitor(theme, s.world.major!);
  return answer(s, k, serve === (k.serves === 'approve'));
};

describe('an outline answer', () => {
  it('is taken whole when it fits: every field, a kind as its slot, a look as written', () => {
    const o = parse()!;
    expect(o).toMatchObject({ book: null, title: 'The Long Zorp', premise: 'A zorp az long az the Wubble.', opening: 'The plonks hummo.', epithet: 'the Long Zorpers', relic: { name: 'Zorp Shell', about: 'A shell of the long zorp.' } });
    expect(o.chapters).toHaveLength(5);
    expect(o.chapters[1]).toEqual({ title: 'Zorp 2', brief: 'the zorp grows 2', keystone: { name: 'Keyo 2', look: 'blob', request: 'Zib, plea 2!', slot: 'D03', serves: 'refuse' } });
    expect(o.finale).toEqual({ name: 'Fino', look: 'blub', request: 'Zib, the end?', slot: 'D10', serves: 'refuse', won: 'Clean endo.', costly: 'Costly endo.' });
    // Text around the JSON is no matter.
    expect(parseOutline(`Here: ${JSON.stringify(outlineAnswer())} done`, theme, rng())).toEqual(o);
  });

  it('is clipped to each field\'s length, and a leaked token is written out as what it asks', () => {
    const long = 'word '.repeat(100);
    const o = parse({ title: 'T'.repeat(80), epithet: long, opening: `The flim_flam begins. ${long}`, relic: { name: 'R'.repeat(60), about: long } })!;
    expect(o.title).toHaveLength(LENGTHS.title);
    expect(o.epithet.length).toBeLessThanOrEqual(LENGTHS.epithet);
    expect(o.opening.length).toBeLessThanOrEqual(LENGTHS.opening);
    expect(o.opening.startsWith('The flim the flams begins.')).toBe(true);
    expect(o.relic.name).toHaveLength(LENGTHS.giftName);
    expect(o.relic.about.endsWith('…')).toBe(true);
    const leaked = parse({ chapters: (outlineAnswer().chapters as object[]).map((c) => ({ ...c, brief: 'a fub_fab for all' })) })!;
    expect(leaked.chapters.every((c) => c.brief === 'a fab the fubs for all')).toBe(true);
  });

  it('is no outline without exactly five chapters, a title, a keystone\'s name, an ending or the epithet', () => {
    const chapters = outlineAnswer().chapters as object[];
    expect(parse({ chapters: chapters.slice(0, 4) })).toBeNull();
    expect(parse({ chapters: [...chapters, chapters[0]] })).toBeNull();
    expect(parse({ chapters: 'five' })).toBeNull();
    expect(parse({ title: '' })).toBeNull();
    expect(parse({ epithet: '  ' })).toBeNull();
    expect(parse({ chapters: chapters.map((c, i) => (i === 3 ? { ...c, keystone: { request: 'Zib!' } } : c)) })).toBeNull();
    expect(parse({ finale: { ...(outlineAnswer().finale as object), costly: '' } })).toBeNull();
    expect(parseOutline('no outline here', theme, rng())).toBeNull();
  });

  it('gets the engine\'s pick for a look or kind it does not know, and approving for a choice that serves it does not name', () => {
    const chapters = (outlineAnswer().chapters as Record<string, any>[]).map((c) => ({ ...c, keystone: { ...c.keystone, look: 'dragon', kind: 'bribe', serves: 'maybe' } }));
    const o = parse({ chapters })!;
    for (const c of o.chapters) {
      expect(SLOTS).toContain(c.keystone.slot);
      expect(c.keystone.look).toBe(theme.dilemmas[c.keystone.slot].look);
      expect(c.keystone.serves).toBe('approve');
    }
  });

  it('is refused when it echoes the task', () => {
    expect(parse({ premise: 'One sentence: what is at stake for the Wubble.' })).toBeNull();
    expect(parse({ title: 'a few words' })).toBeNull();
  });
});

describe('an outline that came to nothing', () => {
  it('is asked for again the next day; after two, the theme\'s own is told, announced by the herald', () => {
    const s = newRealm();
    s.world.tick = 3;
    const once = takeOutline(s, null, theme);
    expect(once.world).toMatchObject({ major: null, outlineFails: 1 });
    expect(once.queue.failed.major).toBe(3);
    once.world.tick = 4;
    const twice = takeOutline(once, null, theme);
    expect(twice.world.outlineFails).toBe(0);
    expect(twice.world.major).toMatchObject({ id: 'm4r1', outline: outline(), begun: null, chapter: 0 });
    expect(twice.queue.ahead.herald).toMatchObject({ kind: 'news', name: 'Flumper Bo', look: 'blub', request: 'The plonks hummo lowly. Majoro The Big Zorp startup.', written: false, major: { id: 'm4r1', as: 'begins', chapter: null } });
    // One that is written is taken at once, and is the model's.
    const written = takeOutline(once, parse(), theme);
    expect(written.world.major?.outline.title).toBe('The Long Zorp');
    expect(written.queue.ahead.herald).toMatchObject({ written: true, request: 'The plonks hummo. Majoro The Long Zorp startup.' });
  });

  it('is the first of the theme\'s own not yet told, else each in turn', () => {
    const two = { ...theme, major_book: [outline(), { ...outline(), book: 'other', title: 'The Other' }] };
    const w = newRealm().world;
    expect(bookOutline(two, w).book).toBe('big-zorp');
    w.majors.push({ title: 'The Big Zorp', epithet: 'e', ending: 'won', reign: 1, tick: 9, book: 'big-zorp' });
    expect(bookOutline(two, w).book).toBe('other');
    w.majors.push({ title: 'The Other', epithet: 'e', ending: 'won', reign: 2, tick: 40, book: 'other' }, { title: 'Model', epithet: 'e', ending: 'won', reign: 3, tick: 80, book: null });
    expect(bookOutline(two, w).book).toBe('big-zorp');
    w.majors.push({ title: 'The Big Zorp', epithet: 'e', ending: 'won', reign: 4, tick: 99, book: 'big-zorp' });
    expect(bookOutline(two, w).book).toBe('other');
  });

  it('begins when the herald is heard: under this ruler, and a new story written before it is written again', () => {
    const s = takeOutline(takeOutline(newRealm(), null, theme), null, theme);
    s.queue.ahead.seed = visitor({ id: 'vS', kind: 'seed', title: 'Old', premise: 'p' });
    const herald = s.queue.ahead.herald!;
    const d = answer(pickNext(s, seededRng(1)), herald, true);
    expect(s.reign.current).toBeNull();
    expect(d.events.map((e) => e.type)).toEqual(['decided', 'major-begun']);
    expect(d.state.world.major).toMatchObject({ begun: 1, lastStory: 1, reached: [{ reign: 1, chapter: 1 }] });
    expect(d.state.queue.ahead.seed).toBeUndefined();
    // A news visitor, so no reaction screen: nothing came of it for the meters.
    expect(d.state.reign.last).toMatchObject({ approved: null, major: null });
  });
});

describe('a chapter', () => {
  it('is won by two steps won; who won it is kept and remembered, and the next begins', () => {
    const one = keystone(realmWithMajor());
    expect(one.state.reign.last!.major).toEqual({ kind: 'step', title: 'The Big Zorp', chapter: 'Zorp Ono', numeral: 1, won: 1, needed: 2 });
    const two = keystone(one.state);
    expect(two.state.reign.last!.major).toEqual({ kind: 'won', title: 'The Big Zorp', chapter: 'Zorp Ono', numeral: 1, won: 2, needed: 2 });
    expect(two.events.map((e) => e.type)).toEqual(['decided', 'chapter-won']);
    expect(two.state.world.major).toMatchObject({ chapter: 1, won: 0, setbacks: 0, winners: [1], reached: [{ reign: 1, chapter: 2 }], lastWon: 3 });
    expect(two.state.world.facts.at(-1)!.text).toBe('Zib 1st chappo Zorp Ono ov The Big Zorp.');
    // The second chapter's keystone serves by refusing.
    expect(keystoneVisitor(theme, two.state.world.major!)).toMatchObject({ name: 'Duo Zarra', slot: 'D02', serves: 'refuse' });
  });

  it('counts a setback as a step lost: still two to win the chapter, however many setbacks', () => {
    let s = realmWithMajor();
    const needs: number[] = [];
    for (let i = 0; i < 3; i++) {
      const d = keystone(s, false);
      expect(d.state.reign.last!.major).toMatchObject({ kind: 'setback', chapter: 'Zorp Ono', won: 0 });
      expect(d.events.map((e) => e.type)).toEqual(['decided', 'chapter-setback']);
      needs.push((d.state.reign.last!.major as { needed: number }).needed);
      s = d.state;
    }
    expect(needs).toEqual([2, 2, 2]);
    expect(s.world.major).toMatchObject({ chapter: 0, won: 0, setbacks: 3 });
    const kinds: string[] = [];
    for (let i = 0; i < 2; i++) {
      s = keystone(s).state;
      kinds.push(`${s.reign.last!.major!.kind} ${(s.reign.last!.major as { won: number }).won}`);
    }
    expect(kinds).toEqual(['step 1', 'won 2']);
    expect(s.world.major).toMatchObject({ chapter: 1, won: 0, setbacks: 0 });
  });

  it('is served by a chapter story\'s climax; one whose chapter was won meanwhile serves the next', () => {
    const seed = visitor({ kind: 'seed', title: 'The Snoz', premise: 'A snoz.', about: ['Bo'], major: { id: 'm1', as: 'chapter', chapter: 0 } });
    let s = answer(realmWithMajor(), seed, true).state;
    const story = s.world.stories[0]!;
    expect(story.major).toEqual({ id: 'm1', chapter: 0 });
    expect(s.world.major!.lastStory).toBe(2);
    // The first chapter won by its keystone while the story is open: the story serves the second.
    s = keystone(keystone(s).state).state;
    expect(s.world.stories[0]!.major).toEqual({ id: 'm1', chapter: 1 });
    s.world.stories[0]!.part = 4;
    const climax = (serves: 'approve' | 'refuse', approve: boolean) => answer(s, visitor({ kind: 'story', storyId: story.id, part: 4, serves }), approve);
    expect(climax('refuse', false).state.reign.last!.major).toEqual({ kind: 'step', title: 'The Big Zorp', chapter: 'Zorp Duo', numeral: 2, won: 1, needed: 2 });
    expect(climax('refuse', true).state.reign.last!.major).toMatchObject({ kind: 'setback', chapter: 'Zorp Duo', needed: 2 });
    // No `serves` written: approving serves.
    expect(climax(undefined as never, true).state.reign.last!.major).toMatchObject({ kind: 'step' });
    // An ordinary story's climax does nothing to the major story.
    const plain = answer(s, visitor({ kind: 'story', storyId: 'sX', part: 4 }), true);
    expect(plain.state.reign.last!.major).toBeNull();
  });
});

describe('the keystone', () => {
  const placed = (s: RealmState) => placeMajor(s, theme, seededRng(1)).queue.ahead.keystone;
  const open = (s: RealmState) => s.world.stories.push({ id: 'sC', title: 'C', premise: 'p', people: [], entries: [], part: 2, touched: 1, resolved: false, ending: null, major: { id: 'm1', chapter: 0 } });

  it('comes when no chapter story is open and none has begun for 8 days, at a third part\'s stakes', () => {
    const s = realmWithMajor({ lastStory: 1 }, (s) => (s.world.tick = 8));
    expect(placed(s)).toBeUndefined();
    s.world.tick = 9;
    const k = placed(s)!;
    expect(k).toMatchObject({ kind: 'petition', name: 'Ono Bliv', look: 'blib', request: 'Zib, flim the flams for the zorp!', slot: 'D01', serves: 'approve', major: { id: 'm1', as: 'keystone', chapter: 0 }, ifApproved: 'Ono Bliv bonko yay.' });
    expect(stakesLabel(k)).toBe('high');
    // An ordinary story open is no matter; a chapter story open is.
    s.world.stories.push({ id: 'sO', title: 'O', premise: 'p', people: [], entries: [], part: 2, touched: 1, resolved: false, ending: null });
    expect(placed(s)).toBeDefined();
    open(s);
    s.world.tick = 30;
    expect(placed(s)).toBeUndefined();
  });

  it('comes the day a chapter story could not be written, open story or not', () => {
    const s = realmWithMajor({}, (s) => (s.world.tick = 2));
    expect(placed(s)).toBeUndefined();
    s.queue.failed.seed = 2;
    expect(placed(s)).toBeDefined();
    open(s);
    expect(placed(s)).toBeDefined();
    s.queue.failed.seed = 1;
    expect(placed(s)).toBeUndefined();
  });

  it('comes once: not while one is queued or before the ruler, nor before the herald, nor after the fifth chapter', () => {
    const s = realmWithMajor({}, (s) => (s.world.tick = 20));
    const once = placeMajor(s, theme, seededRng(1));
    expect(placeMajor(once, theme, seededRng(1))).toBe(once);
    const before = structuredClone(once);
    before.reign.current = before.queue.ahead.keystone!;
    delete before.queue.ahead.keystone;
    expect(placeMajor(before, theme, seededRng(1))).toBe(before);
    expect(placed(realmWithMajor({ begun: null }, (s) => (s.world.tick = 20)))).toBeUndefined();
    expect(placed(realmWithMajor({ chapter: 5 }, (s) => (s.world.tick = 20)))).toBeUndefined();
  });

  it('counts as a chapter story of its own: no new story for 3 days after it', () => {
    const d = keystone(realmWithMajor({}, (s) => (s.world.tick = 20)));
    expect(d.state.world.lastSeed).toBe(21);
    expect(d.state.world.major!.lastStory).toBe(21);
  });
});

describe('the finale', () => {
  /** The fifth chapter won on day 10; `held`, the kinds of item held. */
  const atEnd = (tick: number, held: ('ward' | 'second_wind' | 'keepsake')[] = []) =>
    realmWithMajor({ chapter: 5, lastWon: 10, winners: [1, 1, 1, 1, 1], reached: [{ reign: 1, chapter: 6 }] }, (s) => {
      s.world.tick = tick;
      s.world.items = held.map((kind, i) => ({ name: `Thing ${i}`, about: '', kind, tick: 0 }));
    });

  it('comes once 2 days have rested after the fifth chapter, at a climax\'s stakes, its relic rare and never a kind held', () => {
    expect(placeMajor(atEnd(11), theme, seededRng(1)).queue.ahead.finale).toBeUndefined();
    const f = placeMajor(atEnd(12, ['ward']), theme, seededRng(1)).queue.ahead.finale!;
    expect(f).toMatchObject({ kind: 'petition', name: 'Zorpo Grando', slot: 'D10', serves: 'approve', gift: 'none', giftName: 'Zorp Toofo', giftKind: 'second_wind', major: { id: 'm1', as: 'finale', chapter: null } });
    expect(stakesLabel(f)).toBe('climax');
    // Both rare kinds held: a common one, as any item falls back.
    expect(placeMajor(atEnd(12, ['ward', 'second_wind']), theme, seededRng(1)).queue.ahead.finale!.giftKind).not.toMatch(/^(ward|second_wind)$/);
    // It comes before anyone else but the herald.
    const s = placeMajor(atEnd(12), theme, seededRng(1));
    s.queue.petitions.push(visitor({ id: 'vP' }));
    expect(pickNext(s, seededRng(1)).reign.current?.name).toBe('Zorpo Grando');
  });

  it('ends cleanly for the choice that serves and at a cost for the other; either way the relic, the epithet, a fact', () => {
    const s = placeMajor(atEnd(12, ['ward']), theme, seededRng(1));
    const f = s.queue.ahead.finale!;
    delete s.queue.ahead.finale;
    const won = answer(s, f, true);
    expect(won.state.reign.last).toMatchObject({ outcome: 'The zorp nappo, happo.', gift: 'Zorp Toofo', major: { kind: 'complete', title: 'The Big Zorp', epithet: 'the Zorpers', ending: 'won' } });
    expect(won.events.map((e) => e.type)).toEqual(['decided', 'major-complete', 'won']);
    expect(won.state.world.major).toBeNull();
    expect(won.state.world.majors).toEqual([{ title: 'The Big Zorp', epithet: 'the Zorpers', ending: 'won', reign: 1, tick: 13, book: 'big-zorp' }]);
    expect(won.state.world.items.at(-1)).toEqual({ name: 'Zorp Toofo', about: 'A toofo of the big zorp.', kind: 'second_wind', tick: 13 });
    expect(won.state.world.facts.at(-1)!.text).toBe('The Big Zorp donzo. Zibs iz the Zorpers.');
    const costly = answer(s, f, false);
    expect(costly.state.reign.last).toMatchObject({ outcome: 'The zorp nappo, grumpo.', gift: 'Zorp Toofo', major: { ending: 'costly' } });
    expect(costly.state.world.majors[0]!.ending).toBe('costly');
    // The chronicle lists it, newest first, with its ending.
    expect(chronicleView(won.state, theme)).toMatchObject({ major: null, majors: [{ title: 'The Big Zorp', epithet: 'the Zorpers', ending: 'won', reign: 1 }] });
  });
});

describe('across rulers', () => {
  it('the herald tells a new ruler where the last left it, before anyone else', () => {
    const s = realmWithMajor({ chapter: 1, winners: [1], reached: [{ reign: 1, chapter: 2 }] });
    s.queue.petitions.push(visitor({ id: 'vP' }));
    const next = succeed(s, theme);
    expect(next.queue.ahead.herald).toMatchObject({ kind: 'news', name: 'Flumper Bo', request: 'Zib 1st carro The Big Zorp to Zorp Duo. Yuzzo now.', major: { id: 'm1', as: 'inherited' } });
    expect(next.world.major!.reached).toEqual([{ reign: 1, chapter: 2 }, { reign: 2, chapter: 2 }]);
    expect(pickNext(next, seededRng(1)).reign.current?.major?.as).toBe('inherited');
    // At the finale, it is the theme's name for it.
    expect(succeed(realmWithMajor({ chapter: 5 }), theme).queue.ahead.herald!.request).toBe('Zib 1st carro The Big Zorp to the endo. Yuzzo now.');
    // Nothing to say with no major story begun, nor over an announcement still to be heard.
    expect(succeed(newRealm(), theme).queue.ahead.herald).toBeUndefined();
    expect(succeed(realmWithMajor({ begun: null }), theme).queue.ahead.herald).toBeUndefined();
    const heard = takeOutline(takeOutline(newRealm(), null, theme), null, theme);
    expect(succeed(heard, theme).queue.ahead.herald!.major?.as).toBe('begins');
  });

  it('a reign that ends says how it compares: further than any before, behind one who did more, or nothing', () => {
    const reached = [{ reign: 1, chapter: 3 }, { reign: 2, chapter: 3 }, { reign: 3, chapter: 3 }];
    const at = (reign: number, winners: number[]) => {
      const s = realmWithMajor({ chapter: winners.length, winners, reached });
      s.world.reign = reign;
      return legacyOf(s.world);
    };
    // The first ruler to carry it has no one to be compared with.
    expect(at(1, [1, 1])).toBeNull();
    // The 2nd won a chapter, the 1st none.
    expect(at(2, [2])).toEqual({ kind: 'furthest', title: 'The Big Zorp' });
    // The 3rd won none; the 1st won two and left it at the third chapter.
    expect(at(3, [1, 1])).toEqual({ kind: 'behind', reign: 1, chapter: 'Zorp Trio' });
    // Level with the best before: nothing.
    expect(at(3, [1, 3])).toBeNull();
    // The best before took it to the finale.
    const finale = realmWithMajor({ chapter: 5, winners: [1, 1, 1, 1, 1], reached: [{ reign: 1, chapter: 6 }, { reign: 2, chapter: 6 }] });
    finale.world.reign = 2;
    expect(legacyOf(finale.world)).toEqual({ kind: 'behind', reign: 1, chapter: null });
  });

  it('the line is kept with the reign that ended, and the next starts without one', () => {
    const s = realmWithMajor({ chapter: 1, winners: [1], reached: [{ reign: 1, chapter: 2 }, { reign: 2, chapter: 2 }] }, (s) => {
      s.world.reign = 2;
      s.reign.meters.people = 1;
    });
    s.reign.current = visitor({ slot: 'D12' });
    const over = decide(s, false, theme).state;
    expect(over.reign).toMatchObject({ over: true, legacy: { kind: 'behind', reign: 1, chapter: 'Zorp Duo' } });
    expect(stateView(over, theme, { id: 'stub', hash: '' }, 1).legacy).toEqual(over.reign.legacy);
    expect(succeed(over, theme).reign.legacy).toBeNull();
  });
});

describe('a version 1 save', () => {
  it('loads with no major story under way and none completed, and one is then wanted', () => {
    const s = newRealm();
    s.world.tick = 5;
    s.reign.last = { visitor: 'v1', effect: {}, outcome: 'Done.', approved: true, gift: null, saved: null, reprieved: null, major: null };
    const v1 = JSON.parse(JSON.stringify(s)) as Record<string, any>;
    v1.version = 1;
    for (const k of ['major', 'majors', 'outlineFails']) delete v1.world[k];
    delete v1.reign.legacy;
    delete v1.reign.last.major;
    const back = parseRealm(JSON.stringify(v1));
    expect(back).toEqual(s);
    expect(back.version).toBe(2);
    expect(chronicleView(back, theme)).toMatchObject({ major: null, majors: [] });
    expect(() => parseRealm(JSON.stringify({ ...s, world: { ...s.world, major: { id: 'm1', outline: { chapters: [] } } } }))).toThrow(/world\.major/);
  });
});

describe('what the model is told', () => {
  const kept = (s: RealmState) => {
    s.world.majors.push({ title: 'The Old Zorp', epithet: 'e', ending: 'won', reign: 1, tick: 0, book: null });
    s.world.facts.push({ text: 'Bo owes ten zorps.', about: ['Bo'], tick: 1 });
    return s;
  };

  it('for an outline: one of the theme\'s epics, every kind and look as its enums, five chapters exactly, and the major stories already told', () => {
    const s = kept(newRealm());
    const req = outlineRequest(theme, { world: s.world, reign: s.reign }, () => 0.99);
    expect(req.kind).toBe('major');
    expect(req.user).toMatch(/^WRITE: the outline of a major story/);
    expect(req.user).toContain(`Start from this idea: ${theme.prompt.epics.at(-1)}.`);
    for (const epic of theme.prompt.epics.slice(0, -1)) expect(req.user).not.toContain(epic);
    expect(req.user).toContain('MAJOR STORIES ALREADY TOLD (begin a different one): "The Old Zorp".');
    expect(req.user).toContain('- Bo owes ten zorps.');
    expect(req.user).not.toMatch(/\{[a-z_]+\}/i);
    const props = req.schema.properties as Record<string, any>;
    expect(req.schema.required).toEqual(['title', 'premise', 'opening', 'chapters', 'finale', 'epithet', 'relic']);
    expect(props.chapters).toMatchObject({ minItems: 5, maxItems: 5 });
    const k = props.chapters.items.properties.keystone;
    expect(k.properties.look.enum).toEqual(theme.looks);
    expect(k.properties.kind.enum).toEqual(SLOTS.map((slot) => theme.dilemmas[slot].token));
    expect(k.properties.serves.enum).toEqual(['approve', 'refuse']);
    expect(props.finale.required).toEqual(['name', 'look', 'request', 'kind', 'serves', 'won', 'costly']);
  });

  it('a chapter story\'s seed, parts and climax are told the major story and the chapter; news what is under way; a petitioner none of it', () => {
    const s = kept(realmWithMajor({ chapter: 1 }));
    const story: Story = { id: 'sC', title: 'The Snoz', premise: 'A snoz.', people: ['Bo'], entries: [], part: 2, touched: 1, resolved: false, ending: null, major: { id: 'm1', chapter: 1 } };
    s.world.stories.push(story);
    const told = 'THE MAJOR STORY "The Big Zorp": A zorp az big az the Wubble wobbos neary.\nCHAPTER 2 OF 5, "Zorp Duo": the zorp wanto quibs';
    const ask = (kind: 'seed' | 'story' | 'news' | 'petition' | 'echo', part?: number) =>
      buildRequest(theme, kind, { world: s.world, reign: s.reign, story: kind === 'story' || kind === 'echo' ? { ...story, part: part ?? 2 } : undefined, past: kind === 'echo' ? { reign: 1, day: 1, asked: 'Bo asked.', approved: true, outcome: 'Ok.' } : undefined, avoid: [] }, seededRng(1)).user;
    expect(ask('seed')).toContain(told);
    expect(ask('seed')).toContain('This new story belongs to chapter 2 of the major story below');
    for (const part of [2, 3, 4]) {
      expect(ask('story', part), `part ${part}`).toContain(told);
      expect(ask('story', part)).toContain('This story belongs to chapter 2 of the major story below');
    }
    expect(ask('story', 4)).toContain('Set "serves" to the choice that moves chapter 2 on');
    expect(ask('story', 3)).not.toContain('"serves"');
    expect(ask('news')).toContain('MAJOR STORY UNDER WAY: "The Big Zorp", at chapter 2 of 5, "Zorp Duo".');
    for (const kind of ['petition', 'echo'] as const) {
      for (const absent of ['Big Zorp', 'Zorp Duo', 'MAJOR', 'chapter']) expect(ask(kind), `${kind}: ${absent}`).not.toContain(absent);
    }
    // At its finale, news says so; and an ordinary story is told nothing of it.
    s.world.major!.chapter = 5;
    expect(ask('news')).toContain('MAJOR STORY UNDER WAY: "The Big Zorp", at its finale.');
    expect(ask('story')).not.toContain('THE MAJOR STORY');
  });

  it('asks which choice serves only at a chapter story\'s climax, and approving when the answer says neither', () => {
    const s = realmWithMajor();
    const chapter: Story = { id: 'sC', title: 'C', premise: 'p', people: [], entries: [], part: 4, touched: 1, resolved: false, ending: null, major: { id: 'm1', chapter: 0 } };
    const required = (story: Story, kind: 'story' | 'seed' | 'echo' = 'story') =>
      buildRequest(theme, kind, { world: s.world, reign: s.reign, story, past: kind === 'echo' ? { reign: 1, day: 1, asked: 'a', approved: true, outcome: 'o' } : undefined, avoid: [] }, seededRng(1)).schema.required as string[];
    expect(required(chapter)).toEqual(['name', 'look', 'request', 'kind', 'ifApproved', 'ifRefused', 'remember', 'gift', 'giftName', 'giftAbout', 'serves']);
    expect(required({ ...chapter, part: 3 })).not.toContain('serves');
    expect(required({ ...chapter, major: undefined })).not.toContain('serves');
    expect(required(chapter, 'echo')).not.toContain('serves');
    const answerOf = (over: object) => JSON.stringify({ name: 'Meg', look: 'blib', request: 'The end.', kind: 'nim_nom', ifApproved: 'a', ifRefused: 'b', remember: '', gift: 'approve', giftName: 'Cup', giftAbout: 'A cup.', ...over });
    expect(parseAnswer(answerOf({ serves: 'refuse' }), 'story', theme, rng(), chapter)!.serves).toBe('refuse');
    expect(parseAnswer(answerOf({}), 'story', theme, rng(), chapter)!.serves).toBe('approve');
    expect(parseAnswer(answerOf({ serves: 'refuse' }), 'story', theme, rng(), { ...chapter, major: undefined })!.serves).toBeUndefined();
  });
});
