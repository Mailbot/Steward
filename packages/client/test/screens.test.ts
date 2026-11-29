// The screens: within the glasses' limits in every state and in every theme, laid out as before,
// and every word from the theme's lexicon. Your sessions, what a session asks of you, the bubble
// from the open court's session and its report, and the chronicle's pages, as the design has them:
// each word as bright as it should be, the borders where they go, a Steward's face and crest as
// they came, an item's icon as the theme draws it, a cursor that moves only words and brightness,
// and no box of words too long for the glasses to take.

import { ITEM_KINDS, LENGTHS, SCENE_IDS, type Chronicle, type ClientPack, type ItemKind, type ItemView, type MajorStep, type MajorView, type ReportView, type State, type StoryView, type VisitorView } from '@steward/engine';
import { portraitOf } from '@steward/art';
import { describe, expect, it } from 'vitest';
import {
  announcementScreen,
  type Asked,
  arrivalScreen,
  BARS_X,
  confirmAt,
  type Hearing,
  LEVEL_MARKS,
  levelMarks,
  responseCount,
  SPEAK_MOST_S,
  bubbleOf,
  bubbleSteps,
  bubbleWords,
  choicesText,
  type ChronicleAt,
  chroniclePlaces,
  chronicleScreen,
  CONTENTS,
  contentsRows,
  hasReaction,
  mainScreen,
  type MainView,
  moves,
  PAD,
  PANEL_H,
  PANEL_W,
  type Reaction,
  reactionScreen,
  REPLY_DIVIDER,
  reportParts,
  reportScreen,
  responseWhole,
  roomIn,
  sameLayout,
  sceneFor,
  sectionPages,
  type Screen,
  SCREEN_H,
  SCREEN_W,
  sessionDoing,
  sessionLines,
  sessionsScreen,
  statusText,
  type TextBox,
} from '../src/screens.ts';
import { LINE, lineCount, width } from '../src/text.ts';
import { ASHEN, CRAWL, CREST, FACE, FANTASY, LONG, PACKS, STARSHIP, STUB, announcement, chronicle, item, last, report, session, state, visitor } from './helpers.ts';

/** An item's name as long as the model may make it. */
const LONG_NAME = 'Chalice of the Seven Moonlit River Kings';
/** As long as the model may make them: a title (a story's, or a major story's or its chapter's), and an epithet. */
const LONG_TITLE = 'The Drowned Capital of the Seven Moonlit';
const LONG_EPITHET = 'the Raisers of the Seven Drowned Bellfry';

type AnyBox = Screen['texts'][number] | Screen['images'][number];

/** Whether `b` lies wholly inside frame `f`'s border. */
const framed = (f: AnyBox, b: AnyBox): boolean => {
  if (!('frame' in f) || !f.frame || !f.border) return false;
  const e = f.border.width;
  return b.x >= f.x + e && b.y >= f.y + e && b.x + b.w <= f.x + f.w - e && b.y + b.h <= f.y + f.h - e;
};

/** What the glasses take: on the screen, within their limits (12 boxes, 8 of them text and 4
 * pictures, and no box's words 999 bytes or more), one box taking input, every line fitting inside
 * its box's border with no box scrolling but the one taking input that says it does, brightness as
 * the glasses have it, and no box over another but inside a frame. */
function checkLimits(s: Screen): void {
  const all: AnyBox[] = [...s.texts, ...s.images];
  expect(all.length).toBeGreaterThanOrEqual(1);
  expect(all.length).toBeLessThanOrEqual(12);
  expect(s.texts.length).toBeLessThanOrEqual(8);
  expect(s.images.length).toBeLessThanOrEqual(4);
  expect(s.texts.filter((t) => t.capture)).toHaveLength(1);
  expect(new Set(all.map((b) => b.id)).size).toBe(all.length);
  for (const b of all) {
    expect(b.x).toBeGreaterThanOrEqual(0);
    expect(b.y).toBeGreaterThanOrEqual(0);
    expect(b.x + b.w).toBeLessThanOrEqual(SCREEN_W);
    expect(b.y + b.h).toBeLessThanOrEqual(SCREEN_H);
  }
  for (const i of s.images) {
    expect(i.w).toBeGreaterThanOrEqual(20);
    expect(i.w).toBeLessThanOrEqual(288);
    expect(i.h).toBeGreaterThanOrEqual(20);
    expect(i.h).toBeLessThanOrEqual(144);
  }
  for (const t of s.texts) {
    const [w, h] = roomIn(t);
    expect(new TextEncoder().encode(t.content).length).toBeLessThan(999);
    if (t.scroll) expect(t.capture, `${t.name} scrolls, so takes the swipes`).toBe(true);
    else expect(lineCount(t.content, w) * LINE, `${t.name}: ${t.content}`).toBeLessThanOrEqual(h);
    // Sent already broken into lines, each fitting: the glasses never break one themselves.
    for (const line of t.content.split('\n')) expect(width(line), `${t.name}: ${line}`).toBeLessThanOrEqual(w);
    for (const level of [t.level ?? 4, t.border?.level ?? 4]) expect([0, 1, 2, 3, 4]).toContain(level);
    // A frame holds no words, takes no gestures, and is only its border.
    if (t.frame) expect([t.content, t.capture ?? false, (t.border?.width ?? 0) > 0]).toEqual(['', false, true]);
  }
  // Boxes do not overlap, but for those a frame holds.
  for (const a of all) {
    for (const b of all) {
      if (a === b || framed(a, b) || framed(b, a)) continue;
      const apart = a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y;
      expect(apart, `${a.name} and ${b.name} overlap`).toBe(true);
    }
  }
}

const view = (over: Partial<MainView> = {}, t: ClientPack = FANTASY): MainView => ({ state: state({}, t), error: null, ...over });
const NEWS = visitor({ kind: 'news', look: 'herald', approve: [], refuse: [] });
const text = (s: Screen, name: string) => s.texts.find((t) => t.name === name)?.content ?? '';
const box = (s: Screen, name: string): TextBox => s.texts.find((t) => t.name === name)!;
/** A box's words, its lines run together. */
const words = (s: Screen, name: string) => text(s, name).replace(/\n/g, ' ');
const geometry = (s: Screen) => [...s.texts, ...s.images].map((b) => [b.name, b.id, b.x, b.y, b.w, b.h]);

describe('the main screen', () => {
  it('fits the glasses in every state, in every theme, and before any theme is known', () => {
    for (const t of PACKS) {
      const look = t.looks[0]!;
      const views: MainView[] = [
        view({}, t),
        view({ state: state({ visitor: visitor({ look, name: 'Lady Seraphina Valentina of the Seven Moonlit Rivers', request: LONG, approve: ['wealth', 'people', 'power', 'magic'], refuse: ['wealth', 'people', 'power', 'magic'] }) }, t) }, t),
        view({ state: state({ visitor: visitor({ look, kind: 'seed', story: { title: 'The Drowned Bell Beneath the Silent Lake', part: 1, of: 4 } }) }, t) }, t),
        view({ state: state({ visitor: visitor({ kind: 'news', look: t.news_look, approve: [], refuse: [] }) }, t) }, t),
        view({ state: state({ over: true, visitor: null, end: { meter: 'wealth', edge: 'empty' } }, t) }, t),
        view({ state: state({ waiting: true, visitor: null }, t) }, t),
        view({ state: null }, t),
        view({ state: null, error: 'no connection (Failed to fetch)' }, t),
        view({ error: LONG }, t),
        view({ state: state({ items: [], best: 0, last: null }, t) }, t),
        view({ state: state({ last: last({ outcome: LONG }) }, t) }, t),
        view({ state: state({ items: [item('second_wind', { name: LONG_NAME }, t)] }, t) }, t),
      ];
      for (const v of views) checkLimits(mainScreen(v, t));
    }
    checkLimits(mainScreen({ state: null, error: null }, null));
    checkLimits(mainScreen({ state: null, error: LONG }, null));
  });

  it('keeps one layout while playing, so the glasses update it in place', () => {
    const playing = mainScreen(view(), FANTASY);
    const others = [
      mainScreen(view({ state: state({ visitor: NEWS }) }), FANTASY),
      mainScreen(view({ state: null }), FANTASY),
      mainScreen(view({ error: 'gone' }), FANTASY),
      mainScreen(view({ state: state({ over: true, visitor: null }) }), FANTASY),
      mainScreen(view({ state: state({ waiting: true, visitor: null }) }), FANTASY),
      mainScreen(view({}, STUB), STUB),
      mainScreen({ state: null, error: null }, null),
    ];
    for (const s of others) expect(sameLayout(playing, s)).toBe(true);
    expect(sameLayout(playing, chronicleScreen({ chronicle: chronicle(), error: null, ...CONTENTS }, FANTASY))).toBe(false);
  });

  it('is laid out as before: the portrait and the meters in the old panel\'s pixels, then who, plea and choices', () => {
    expect(geometry(mainScreen(view(), FANTASY))).toEqual([
      ['head', 1, 0, 0, 576, 32],
      ['who', 3, 296, 36, 280, 104],
      ['plea', 4, 0, 144, 576, 113],
      ['choices', 5, 0, 259, 576, 29],
      ['portrait', 2, 0, 36, 104, 104],
      ['bars', 7, 114, 36, 168, 104],
    ]);
    // The meters sit where the panel of 288 drew them, from 116 (with 2 before for an icon lit behind).
    expect(BARS_X + 2).toBe(116);
    expect(BARS_X + 168).toBeLessThanOrEqual(PANEL_W);
  });

  it('shows the reign, the visitor and their plea', () => {
    const s = mainScreen(view(), FANTASY);
    expect(text(s, 'head')).toBe('CROOKED CROWN · Ruler III · Day 12 · Best 30 · ◆ 1 treasure');
    expect(text(s, 'who')).toBe('Baroness Aria Moonwhisper');
    expect(text(s, 'plea')).toContain('“Majesty, let the alchemists');
    expect(s.images.map((i) => i.picture)).toEqual([
      { kind: 'portrait', look: 'wizard', empty: false, fallen: false, heavy: false },
      { kind: 'bars', meters: { wealth: 2, people: 6, power: 5, magic: 9 }, max: 10, last: { wealth: -1, magic: 2 } },
    ]);
    expect(s.art).toEqual({ hash: FANTASY.hash, art: FANTASY.art });
    const two = mainScreen(view({ state: state({ items: [...state().items, item('steady_magic', { name: 'Moonwell Chalice', about: '' })] }) }), FANTASY);
    expect(text(two, 'head')).toBe('CROOKED CROWN · Ruler III · Day 12 · Best 30 · ◆ 2 treasures');
  });

  it('ends the head with how many items are held, in the theme\'s words; short of room, they make way, never cut', () => {
    const head = (over: Partial<State>, t: ClientPack = FANTASY) => text(mainScreen(view({ state: state(over, t) }, t), t), 'head');
    const three = (t: ClientPack = FANTASY) => [item('ward', {}, t), item('keepsake', { name: LONG_NAME }, t), item('steady_magic', {}, t)];
    expect(head({ items: three() })).toBe('CROOKED CROWN · Ruler III · Day 12 · Best 30 · ◆ 3 treasures');
    expect(head({ items: three(STARSHIP) }, STARSHIP)).toBe('TINY BRIDGE · Captain III · Cycle 12 · Best 30 · ◆ 3 salvage');
    expect(head({ items: [] })).toBe('CROOKED CROWN · Ruler III · Day 12 · Best 30');
    // No item's name, however long.
    expect(head({ items: [item('keepsake', { name: LONG_NAME })] })).toBe('CROOKED CROWN · Ruler III · Day 12 · Best 30 · ◆ 1 treasure');
    // Short of room, the items make way, as they do for a tap's report.
    expect(head({ reign: 38, day: 1234, best: 1234, items: three() })).toBe('CROOKED CROWN · Ruler XXXVIII · Day 1234 · Best 1234');
    for (const t of PACKS) {
      const h = head({ reign: 3999, day: 9999, best: 9999, items: three(t) }, t);
      expect(h).not.toMatch(/◆ \d+ \S*…$/);
      expect(width(h)).toBeLessThanOrEqual(SCREEN_W - 2 * PAD);
    }
  });

  it('shows the same screens in another theme\'s words', () => {
    const s = mainScreen(view({ state: state({ visitor: visitor({ look: 'blib' }) }, STUB) }, STUB), STUB);
    expect(text(s, 'head')).toBe('BLORP QUAZZ · Zib 3 · Snorb 12 · Flarn 30 · ◆ 1 glimmet');
    expect(text(s, 'choices')).toBe('▲ Yarp · fizz, plim     ▼ Narp · wub');
    const over = mainScreen(view({ state: state({ over: true, visitor: null, day: 14, end: { meter: 'power', edge: 'full' } }, STUB) }, STUB), STUB);
    expect(text(over, 'who')).toBe('ZIBDOM\nKAPUT');
    expect(words(over, 'plea')).toBe('Graxo growo. Zib 3rd, 14 snorbs. Wubble grebbits.');
  });

  it('shows the starship in its own words, on every screen', () => {
    const crew = visitor({ look: 'engineer', name: 'Engineer Tamsin Roe', request: 'Captain, let us show the crew what the new drives can do.' });
    const s = mainScreen(view({ state: state({ visitor: crew }, STARSHIP) }, STARSHIP), STARSHIP);
    expect(text(s, 'head')).toBe('TINY BRIDGE · Captain III · Cycle 12 · Best 30 · ◆ 1 salvage');
    expect(text(s, 'choices')).toBe('▲ Approve · credits, technology     ▼ Refuse · crew');
    expect(s.images[0]!.picture).toMatchObject({ kind: 'portrait', look: 'engineer' });
    const news = mainScreen(view({ state: state({ visitor: visitor({ kind: 'news', look: 'cadet', approve: [], refuse: [] }) }, STARSHIP) }, STARSHIP), STARSHIP);
    expect(text(news, 'who').split('\n')[0]).toBe('FLEET DISPATCH');
    expect(text(news, 'choices')).toBe('Tap: As you were     Hold: Officers');
    const over = mainScreen(view({ state: state({ over: true, visitor: null, day: 14, end: { meter: 'magic', edge: 'full' } }, STARSHIP) }, STARSHIP), STARSHIP);
    expect(text(over, 'who')).toBe('YOUR COMMAND\nIS OVER');
    expect(words(over, 'plea')).toBe("The ship's mind decided it no longer needed a captain. The 3rd captain held command for 14 cycles. The log goes on.");
    expect(text(over, 'choices')).toBe('Tap: The next captain     Hold: Officers');
    const saved = reactionScreen({ visitor: crew, state: state({ last: last({ approved: false, saved: { item: 'Old Ward', meter: 'power' } }) }, STARSHIP) }, STARSHIP);
    expect(text(saved, 'outcome').split('\n').slice(0, 2)).toEqual(['DENIED · Engineer Tamsin Roe', '◆ Old Ward pulled your fleet back from the edge.']);
    expect(contentsRows(chronicle({}, STARSHIP), STARSHIP).map((r) => r.what)).toEqual(['○ The Drowned Bell', '■ Stories told', '◆ SALVAGE IN THE HOLD', '• ON THE RECORD']);
    expect(text(chronicleScreen({ chronicle: chronicle({}, STARSHIP), error: null, ...CONTENTS }, STARSHIP), 'banner')).toMatch(/^◆ SHIP'S LOG +Captain III · Best 30$/);
    expect(text(chronicleScreen({ chronicle: chronicle({}, STARSHIP), error: null, row: 1, section: 'ended', page: 0 }, STARSHIP), 'banner')).toMatch(/^◆ THE GLASS ORCHARD +CLOSED  ■■■■$/);
    const won = reactionScreen({ visitor: crew, state: state({ last: last({ gift: 'Black Box' }), items: [item('second_wind', { name: 'Black Box' }, STARSHIP)] }, STARSHIP) }, STARSHIP);
    expect(text(won, 'outcome').split('\n').slice(1, 3)).toEqual(['◆ Salvaged for the command: Black Box', "Once a command, files one fatal mistake under 'did not happen'."]);
    const reprieved = reactionScreen({ visitor: crew, state: state({ last: last({ reprieved: { item: 'Black Box' } }) }, STARSHIP) }, STARSHIP);
    expect(text(reprieved, 'outcome').split('\n')[1]).toBe('◆ Black Box rolled that back. The log has been quietly tidied.');
  });

  it('before any theme is known, shows no words but the app\'s name, and blank pictures', () => {
    const s = mainScreen({ state: null, error: null }, null);
    expect(s.texts.map((t) => t.content)).toEqual(['STEWARD', '', '…', '']);
    expect(s.art).toBeNull();
    const lost = mainScreen({ state: null, error: 'no connection (Failed to fetch)' }, null);
    expect(text(lost, 'plea')).toBe('no connection (Failed to fetch)');
    expect(text(lost, 'choices')).toBe('Tap: retry');
  });

  it('breaks the lines itself, a closing quote kept with its word', () => {
    const s = mainScreen(view({ state: state({ visitor: visitor({ request: 'I implore Your Majesty to reconsider the tax on magical artifacts.' }) }) }), FANTASY);
    expect(text(s, 'plea')).toBe('“I implore Your Majesty to reconsider the tax on magical\nartifacts.”');
  });

  it('gives the plea four lines, and the answers the bottom line to themselves', () => {
    const s = mainScreen(view({ state: state({ visitor: visitor({ request: 'word '.repeat(80) }) }) }), FANTASY);
    expect(text(s, 'plea').split('\n')).toHaveLength(4);
    expect(text(s, 'choices').split('\n')).toHaveLength(1);
  });

  it('marks a story and its stakes', () => {
    const climax = mainScreen(view({ state: state({ visitor: visitor({ kind: 'story', story: { title: 'The Drowned Bell', part: 4, of: 4 }, stakes: 'climax' }) }) }), FANTASY);
    expect(text(climax, 'who')).toBe('THE DROWNED BELL · CLIMAX\nBaroness Aria Moonwhisper');
    expect(climax.images[0]!.picture).toMatchObject({ heavy: true });
    // The tag: every line but the last, which is the name.
    const tagOf = (s: Screen) => text(s, 'who').split('\n').slice(0, -1).join(' ');
    const at = (v: Partial<Parameters<typeof visitor>[0]>) => mainScreen(view({ state: state({ visitor: visitor(v) }) }), FANTASY);
    expect(tagOf(at({ kind: 'story', story: { title: 'The Drowned Bell', part: 2, of: 4 } }))).toBe('THE DROWNED BELL · 2 OF 4');
    expect(tagOf(at({ kind: 'seed', story: { title: 'The Drowned Bell', part: 1, of: 4 } }))).toBe('A NEW STORY: THE DROWNED BELL');
    expect(tagOf(at({ kind: 'echo', story: { title: 'The Drowned Bell', part: null, of: 4 } }))).toBe('THE DROWNED BELL · BACK ABOUT IT');
    expect(tagOf(at({ kind: 'news', look: 'herald', approve: [], refuse: [] }))).toBe('NEWS FROM THE REALM');
  });

  it('says what each gesture does: up approves, down refuses, each with the meters it touches', () => {
    expect(moves(view())).toEqual({ up: 'approve', down: 'refuse' });
    expect(moves(view({ state: state({ visitor: NEWS }) }))).toEqual({ up: 'carry', down: 'carry', tap: 'carry' });
    expect(moves(view({ state: state({ over: true, visitor: null }) }))).toEqual({ tap: 'next' });
    expect(moves(view({ state: state({ waiting: true, visitor: null }) }))).toEqual({});
    expect(moves(view({ error: 'gone' }))).toEqual({ tap: 'retry' });
    expect(moves(view({ state: null }))).toEqual({});

    expect(choicesText(view(), FANTASY)).toBe('▲ Approve · gold, magic     ▼ Refuse · people');
    expect(choicesText(view({ state: state({ visitor: NEWS }) }), FANTASY)).toBe('Tap: Carry on     Hold: Stewards');
    expect(choicesText(view({ state: state({ waiting: true, visitor: null }) }), FANTASY)).toBe('Hold: Stewards');
    expect(choicesText(view({ error: 'gone' }), FANTASY)).toBe('Tap: Try again');
    expect(choicesText(view({ state: null }), FANTASY)).toBe('');
  });

  it('brings a visitor\'s answers closer together, rather than lose the meters they touch', () => {
    const three = ['wealth', 'people', 'magic'] as const;
    expect(choicesText(view({ state: state({ visitor: visitor({ approve: [...three], refuse: [...three] }) }) }), FANTASY))
      .toBe('▲ Approve · gold, people, magic   ▼ Refuse · gold, people, magic');
  });

  it('tells how a reign ended, in the meter\'s own words', () => {
    const s = mainScreen(view({ state: state({ over: true, visitor: null, day: 14, end: { meter: 'wealth', edge: 'empty' } }) }), FANTASY);
    expect(text(s, 'who')).toBe('YOUR REIGN\nIS OVER');
    expect(words(s, 'plea')).toBe('The money ran out. Your creditors took the crown first, then the castle, then you. The 3rd ruler reigned 14 days. The realm remembers.');
    expect(s.images[0]!.picture).toMatchObject({ fallen: true });
    expect(text(s, 'choices')).toBe('Tap: The next ruler     Hold: Stewards');
  });

  it('says when the server is out of reach, and is opening', () => {
    const lost = mainScreen(view({ error: 'no connection (Failed to fetch)' }), FANTASY);
    expect(text(lost, 'who')).toBe('The throne room\nis out of reach');
    expect(text(lost, 'plea')).toBe("Couldn't reach the throne room: no connection (Failed to fetch)");
    expect(text(mainScreen(view({ state: null }), FANTASY), 'plea')).toBe('Opening the throne room…');
    expect(text(mainScreen(view({ state: state({ waiting: true, visitor: null }) }), FANTASY), 'plea')).toBe('Someone is climbing the stairs…');
  });

  it('cuts what is too long at a word, marked', () => {
    const s = mainScreen(view({ state: state({ visitor: visitor({ request: LONG }) }) }), FANTASY);
    expect(text(s, 'plea').endsWith('…')).toBe(true);
    expect(text(s, 'plea')).not.toMatch(/\s…$/);
  });
});

describe('what came of an answer', () => {
  const reaction = (v = {}, s = {}): Reaction => ({ visitor: visitor(v), state: state(s) });

  it('has a screen of its own when there is something to tell', () => {
    /** The state after the server took an answer to v7. */
    const answered = (over = {}) => state({ last: last({ visitor: 'v7', ...over }) });
    expect(hasReaction(visitor(), answered())).toBe(true);
    expect(hasReaction(visitor({ written: false }), answered())).toBe(false);
    expect(hasReaction(visitor({ written: false }), answered({ gift: 'Moonwell Chalice' }))).toBe(true);
    expect(hasReaction(visitor({ written: false }), answered({ saved: { item: 'Old Ward', meter: 'power' } }))).toBe(true);
    expect(hasReaction(visitor({ written: false }), answered({ reprieved: { item: 'Hourglass' } }))).toBe(true);
    expect(hasReaction(visitor(), answered({ outcome: null }))).toBe(false);
    expect(hasReaction(NEWS, answered())).toBe(false);
    expect(hasReaction(visitor(), state({ over: true, visitor: null, last: last({ visitor: 'v7' }) }))).toBe(false);
    expect(hasReaction(visitor(), state({ last: null }))).toBe(false);
    // An answer the server did not take: what it last did was for someone else.
    expect(hasReaction(visitor(), state())).toBe(false);
  });

  it('shows a scene for an item won, a meter saved, a story begun, or what moved most', () => {
    const v = visitor();
    const moved = (effect: object, over = {}) => sceneFor(v, state({ last: last({ effect, ...over }) }));
    expect(moved({ wealth: -1, magic: 2 })).toBe('magic-up');
    expect(moved({ people: 3, wealth: -3 })).toBe('people-up');
    expect(moved({ people: -2, wealth: 1 })).toBe('people-down');
    expect(moved({ power: 2 }, { gift: 'Moonwell Chalice' })).toBe('treasure');
    expect(moved({ power: -3 }, { saved: { item: 'Old Ward', meter: 'power' } })).toBe('saved');
    expect(moved({ power: -3 }, { reprieved: { item: 'Hourglass' } })).toBe('saved');
    expect(sceneFor(visitor({ kind: 'seed', story: { title: 'The Drowned Bell', part: 1, of: 4 } }), state())).toBe('story');
    expect(sceneFor(v, state({ last: null }))).toBe('people-up');
    for (const effect of [{ wealth: 1 }, { wealth: -1 }, { people: -1 }, { power: 1 }, { power: -1 }, { magic: -1 }]) expect(SCENE_IDS).toContain(moved(effect));
  });

  it('keeps the main screen\'s layout: the scene where the panel was, the meters beside it, the outcome where the plea was', () => {
    const main = mainScreen(view(), FANTASY);
    const r = reactionScreen(reaction(), FANTASY);
    const box = (s: Screen, name: string) => [...s.texts, ...s.images].find((b) => b.name === name)!;
    const at = (s: Screen, name: string) => [box(s, name).x, box(s, name).y, box(s, name).w, box(s, name).h];
    for (const [mine, theirs] of [['head', 'head'], ['outcome', 'plea'], ['choices', 'choices']] as const) expect(at(r, mine), mine).toEqual(at(main, theirs));
    expect(at(r, 'scene')).toEqual([0, box(main, 'portrait').y, PANEL_W, PANEL_H]);
    expect(box(r, 'bars').x).toBe(box(main, 'who').x);
    expect(text(r, 'head')).toBe(text(main, 'head'));
    expect(r.images.map((i) => i.picture)).toEqual([
      // Its line picked by the reign and day (ruler III, day 12).
      { kind: 'scene', scene: 'magic-up', variant: 15 },
      { kind: 'bars', meters: { wealth: 2, people: 6, power: 5, magic: 9 }, max: 10, last: { wealth: -1, magic: 2 } },
    ]);
    // The way on as news and a Steward's report say it: the theme's word as it writes it.
    expect(text(r, 'choices')).toBe('Tap: Carry on     Hold: Stewards');
    expect(text(r, 'choices')).toBe(choicesText(view({ state: state({ visitor: NEWS }) }), FANTASY));
    expect(text(reactionScreen(reaction({ look: 'engineer' }, {}), STARSHIP), 'choices')).toBe('Tap: As you were     Hold: Officers');
    expect(sameLayout(main, r)).toBe(false);
  });

  it('gives the verdict, who asked and their story, then the whole outcome', () => {
    expect(text(reactionScreen(reaction(), FANTASY), 'outcome')).toBe('APPROVED · Baroness Aria Moonwhisper\nThe granaries swell and the people cheer.');
    // A verdict too long for a line takes a second, when the outcome leaves one.
    const climax = reactionScreen(reaction({ kind: 'story', story: { title: 'The Drowned Bell', part: 4, of: 4 }, stakes: 'climax' }, { last: last({ approved: false, outcome: 'the bell rings on.' }) }), FANTASY);
    expect(words(climax, 'outcome')).toBe('REFUSED · Baroness Aria Moonwhisper · THE DROWNED BELL ENDS The bell rings on.');
    const seed = reactionScreen(reaction({ kind: 'seed', story: { title: 'The Drowned Bell', part: 1, of: 4 } }), FANTASY);
    expect(words(seed, 'outcome')).toBe('APPROVED · Baroness Aria Moonwhisper · A NEW STORY: THE DROWNED BELL The granaries swell and the people cheer.');
  });

  it('names an item won, and under it what it does; a meter an item saved; and a choice turned back', () => {
    const won = reactionScreen(reaction({}, { last: last({ gift: 'Amulet of the Deep' }) }), FANTASY);
    expect(text(won, 'outcome').split('\n')).toEqual([
      'APPROVED · Baroness Aria Moonwhisper',
      '◆ Won for the crown: Amulet of the Deep',
      'Once a reign, keeps a bar from its edge.',
      'The granaries swell and the people cheer.',
    ]);
    expect(won.images[0]!.picture).toMatchObject({ kind: 'scene', scene: 'treasure' });
    const wealth = reactionScreen(reaction({}, { last: last({ gift: 'Silver Ledger' }), items: [item('ward_wealth', { name: 'Silver Ledger' })] }), FANTASY);
    expect(text(wealth, 'outcome').split('\n')[2]).toBe('Once a reign, rescues the treasury from the brink.');
    const saved = reactionScreen(reaction({}, { last: last({ saved: { item: 'Old Ward', meter: 'power' } }) }), FANTASY);
    expect(text(saved, 'outcome').split('\n')[1]).toBe('◆ Old Ward kept your army from ruin.');
    const reprieved = reactionScreen(reaction({}, { last: last({ reprieved: { item: 'Hourglass' } }) }), FANTASY);
    expect(text(reprieved, 'outcome').split('\n')[1]).toBe('◆ Hourglass undid that blunder. The throne is still yours.');
    expect(reprieved.images[0]!.picture).toMatchObject({ kind: 'scene', scene: 'saved' });
    // The meters did not move, so the bars show no change.
    expect(reprieved.images[1]!.picture).toMatchObject({ kind: 'bars', last: null });
    // No room to spare: what the item does gives way, so the outcome keeps a line after the rest.
    const full = reactionScreen(reaction({}, { last: last({ gift: 'Amulet of the Deep', saved: { item: 'Old Ward', meter: 'power' }, outcome: LONG }) }), FANTASY);
    const lines = text(full, 'outcome').split('\n');
    expect(lines).toHaveLength(4);
    expect(lines.slice(1, 3)).toEqual(['◆ Won for the crown: Amulet of the Deep', '◆ Old Ward kept your army from ruin.']);
    expect(lines[3]).toMatch(/^Majesty, /);
  });

  it('fits the glasses, cutting only the end of an outcome too long for them', () => {
    const cases = [
      reaction(),
      reaction({ name: 'Lady Seraphina Valentina of the Seven Moonlit Rivers', kind: 'story', story: { title: 'The Drowned Bell Beneath the Silent Lake', part: 4, of: 4 }, stakes: 'climax' }, { last: last({ outcome: LONG, gift: 'Amulet of the Deep', saved: { item: 'Old Ward', meter: 'power' } }) }),
      reaction({}, { last: last({ outcome: LONG }) }),
      reaction({}, { last: last({ effect: {} }), items: [] }),
    ];
    for (const t of PACKS) for (const r of cases) checkLimits(reactionScreen(r, t));
    // Every kind of item won, under a name as long as the model may write, in every theme's words.
    expect(LONG_NAME).toHaveLength(LENGTHS.giftName);
    for (const t of PACKS) {
      for (const kind of ITEM_KINDS) {
        const items = [item(kind, { name: LONG_NAME }, t)];
        for (const over of [{ outcome: LONG }, { outcome: LONG, saved: { item: LONG_NAME, meter: 'magic' as const } }, { reprieved: { item: LONG_NAME } }]) {
          checkLimits(reactionScreen({ visitor: visitor(), state: state({ last: last({ gift: LONG_NAME, ...over }), items }, t) }, t));
        }
      }
      checkLimits(reactionScreen({ visitor: visitor(), state: state({ last: last({ outcome: LONG, saved: { item: LONG_NAME, meter: 'power' }, reprieved: { item: LONG_NAME } }) }, t) }, t));
    }
    const long = text(reactionScreen(reaction({}, { last: last({ outcome: LONG }) }), FANTASY), 'outcome');
    expect(long.split('\n')).toHaveLength(4);
    expect(long.endsWith('…')).toBe(true);
  });
});

describe('the chronicle', () => {
  const at = (c: Chronicle | null, place: Partial<ChronicleAt> = {}, t: ClientPack = FANTASY, error: string | null = null) => chronicleScreen({ chronicle: c, error, ...CONTENTS, ...place }, t);
  /** A line with its two sides run together, the gap between them marked. */
  const spaced = (line: string) => line.replace(/(?<=\S) {3,}(?=\S)/g, ' … ');
  const rowsOf = (s: Screen) => s.texts.filter((b) => b.name.startsWith('row'));
  /** The major story under way: its first two chapters won, two of the third's three stories in. */
  const capital = (over: Partial<MajorView> = {}): MajorView => ({
    title: 'The Drowned Capital',
    premise: 'The old capital lies under the lake, and its bells still ring at night.',
    chapters: ['Tide-Maps', "The River's Price", 'Other Claimants', 'Raising the Bells', 'A Crown Under Water'].map((title, i) => ({ title, by: i < 2 ? i + 1 : null })),
    chapter: 2,
    won: 2,
    needed: 3,
    best: { reign: 2, won: 1 },
    ...over,
  });
  const done: Chronicle['majors'] = [{ title: "The Dragon's Old Loan", epithet: 'the Debt-Payers', ending: 'costly', reign: 1 }];
  /** Three items held: one steady, a meter's ward spent this reign, and second wind. */
  const hand = (t: ClientPack = FANTASY) => [
    item('steady_wealth', { name: 'Amulet of the Tides' }, t),
    item('ward_people', { name: 'Ember Ward', used: true }, t),
    item('second_wind', { name: 'The Second Bell', about: 'Cast from the last bell. It rang once, and the doors held.' }, t),
  ];
  /** Something in every part of it. */
  const realm = (over: Partial<Chronicle> = {}, t: ClientPack = FANTASY) => chronicle({ major: capital(), majors: done, items: hand(t), ...over }, t);
  const [bell, orchard] = chronicle().stories as [StoryView, StoryView];

  it('opens on its contents: a row for each part of it, where that stands at the right, and none for a part with nothing in it', () => {
    const s = at(realm());
    expect(text(s, 'banner')).toMatch(/^◆ CHRONICLE of the realm +Ruler III · Best 30$/);
    expect(rowsOf(s).map((b) => spaced(b.content))).toEqual([
      '▶ ◆ THE DROWNED CAPITAL … chapter 3 of 5',
      '     ○ The Drowned Bell … part 2 of 4',
      '     ■ Stories told … 1',
      "     ◆ THE CROWN'S TREASURES … 3 of 4",
      '     • THE REALM REMEMBERS … 3',
    ]);
    expect(text(s, 'foot')).toMatch(/^▲▼ choose +Tap: open +Hold: back$/);
    expect(box(s, 'foot')).toMatchObject({ capture: true, level: 1 });
    expect(contentsRows(realm(), FANTASY).map((r) => [r.section, r.page])).toEqual([['major', 0], ['stories', 0], ['ended', 0], ['items', 0], ['facts', 0]]);
    // Each story under way has a row; the major story's finale; those completed, with none under way.
    const two = contentsRows(chronicle({ stories: [bell, { ...bell, title: 'The Kite', part: 1 }, orchard] }), FANTASY);
    expect(two.map((r) => [r.what, r.stands, r.section, r.page])).toEqual([
      ['○ The Drowned Bell', 'part 2 of 4', 'stories', 0],
      ['○ The Kite', 'part 1 of 4', 'stories', 1],
      ['■ Stories told', '1', 'ended', 0],
      ["◆ THE CROWN'S TREASURES", '1 of 4', 'items', 0],
      ['• THE REALM REMEMBERS', '3', 'facts', 0],
    ]);
    expect(contentsRows(realm({ major: capital({ chapter: 5 }) }), FANTASY)[0]!.stands).toBe('finale');
    expect(contentsRows(realm({ major: null }), FANTASY)[0]).toMatchObject({ what: '◇ TALES THE REALM HAS FINISHED', stands: '1', section: 'major' });
    expect(contentsRows(chronicle({ stories: [], facts: [] }), FANTASY).map((r) => r.section)).toEqual(['items']);
    // No best yet: the reign alone.
    expect(text(at(realm({ best: 0 })), 'banner')).toMatch(/^◆ CHRONICLE of the realm +Ruler III$/);
  });

  it('says so when there is nothing in it yet, while it is being read, and when it cannot be', () => {
    const said = (s: Screen) => [text(s, 'said'), rowsOf(s).length, text(s, 'foot')];
    expect(said(at(chronicle({ stories: [], items: [], facts: [] })))).toEqual(['No stories yet. Some visitors begin one; later visitors carry it on.', 0, 'Hold: back']);
    expect(said(at(null))).toEqual(['Opening the chronicle…', 0, 'Hold: back']);
    expect(said(at(null, {}, FANTASY, 'gone'))).toEqual(["Couldn't read the chronicle: gone", 0, 'Hold: back']);
    // Wherever the screen was in it.
    expect(text(at(realm(), { section: 'items', page: 1 }, FANTASY, 'gone'), 'said')).toBe("Couldn't read the chronicle: gone");
    expect(text(at(chronicle({}, STARSHIP), {}, STARSHIP, 'gone'), 'said')).toBe("Couldn't open the log: gone");
  });

  it('marks the cursor\'s row and makes it brightest, the others dimmer; a move changes only words and brightness', () => {
    const screens = [0, 1, 2, 3, 4].map((row) => at(realm(), { row }));
    expect(screens.map((s) => rowsOf(s).map((b) => b.level))).toEqual([
      [4, 3, 2, 3, 2],
      [3, 4, 2, 3, 2],
      [3, 3, 4, 3, 2],
      [3, 3, 2, 4, 2],
      [3, 3, 2, 3, 4],
    ]);
    expect(rowsOf(screens[3]!).map((b) => b.content.slice(0, 2))).toEqual(['  ', '  ', '  ', '▶ ', '  ']);
    for (const s of screens) expect(sameLayout(screens[0]!, s)).toBe(true);
    const changed = screens[0]!.texts.filter((b, i) => b.content !== screens[1]!.texts[i]!.content || b.level !== screens[1]!.texts[i]!.level).map((b) => b.name);
    expect(changed).toEqual(['row1', 'row2']);
    expect(at(realm(), { row: 99 })).toEqual(screens[4]);
    expect(at(realm(), { row: -3 })).toEqual(screens[0]);
    // More rows than the page shows (a server that keeps more stories under way): they follow the cursor.
    const many = chronicle({ major: capital(), stories: Array.from({ length: 6 }, (_, i) => ({ ...bell, title: `Story ${i + 1}` })) });
    expect(contentsRows(many, FANTASY)).toHaveLength(9);
    const end = at(many, { row: 8 });
    expect(rowsOf(end).map((b) => b.content.trim().split('   ')[0])).toEqual(['○ Story 3', '○ Story 4', '○ Story 5', '○ Story 6', "◆ THE CROWN'S TREASURES", '▶ • THE REALM REMEMBERS']);
    expect(sameLayout(at(many), end)).toBe(true);
  });

  it('opens the major story beside the realm\'s emblem: its premise, each chapter won and by whom, the one under way and how far it has got, then those ahead and its finale', () => {
    const s = at(realm(), { section: 'major', page: 0 });
    expect(text(s, 'banner')).toMatch(/^◆ THE DROWNED CAPITAL +chapter 3 of 5$/);
    expect(text(s, 'premise')).toBe('The old capital lies under the lake, and its bells still ring\nat night.');
    expect(text(s, 'won').split('\n').map(spaced)).toEqual(['■ I · Tide-Maps … Ruler I', "■ II · The River's Price … Ruler II"]);
    expect(spaced(text(s, 'now'))).toBe('▶ III · Other Claimants … ●●○ 2 of 3');
    expect(text(s, 'ahead').split('\n')).toEqual(['□ IV · Raising the Bells', '□ V · A Crown Under Water', '□ The very last of it']);
    expect(['premise', 'won', 'now', 'ahead'].map((n) => box(s, n).level)).toEqual([2, 3, 4, 2]);
    expect(s.images).toEqual([{ id: 9, name: 'emblem', x: 4, y: 44, w: 80, h: 80, picture: { kind: 'sprite', sprite: FANTASY.art.chrome.emblem, size: 'emblem' } }]);
    // Its pages: the one under way, then those completed.
    expect(text(s, 'foot')).toMatch(/^▲▼ pages +Tap: contents +Hold: back$/);
    expect(sectionPages(realm(), 'major')).toBe(2);
    // Every chapter won: the finale is under way.
    const finale = at(realm({ major: capital({ chapter: 5, chapters: capital().chapters.map((ch) => ({ ...ch, by: 3 })) }) }), { section: 'major', page: 0 });
    expect(text(finale, 'banner')).toMatch(/^◆ THE DROWNED CAPITAL +finale$/);
    expect(text(finale, 'won').split('\n').map(spaced)).toHaveLength(5);
    expect(text(finale, 'now')).toBe('▶ The very last of it');
    expect(finale.texts.map((b) => b.name)).not.toContain('ahead');
    // In another theme's words and numbers.
    const crawl = at(realm({}, CRAWL), { section: 'major', page: 0 }, CRAWL);
    expect(text(crawl, 'won').split('\n').map(spaced)[0]).toBe('■ 1 · Tide-Maps … Party Leader 1');
    expect(text(crawl, 'ahead').split('\n').at(-1)).toBe('□ The season finale');
  });

  it('gives the major stories completed a page of their own: each with what the line was called and how it ended', () => {
    const after = at(realm(), { section: 'major', page: 1 });
    expect(text(after, 'banner')).toMatch(/^◆ TALES THE REALM HAS FINISHED +1$/);
    expect(text(after, 'done')).toBe("• The Dragon's Old Loan: the Debt-Payers, at a price");
    expect(box(after, 'done')).toMatchObject({ capture: true, scroll: true });
    expect(text(after, 'foot')).toMatch(/^▲▼ pages +Tap: contents +Hold: back$/);
    // With none under way, they are the section's only page.
    const only = at(realm({ major: null }), { section: 'major', page: 0 });
    expect(text(only, 'banner')).toMatch(/^◆ TALES THE REALM HAS FINISHED +1$/);
    expect(text(only, 'foot')).toMatch(/^Tap: contents +Hold: back$/);
    const ship = at(realm({ majors: [...done, { ...done[0]!, ending: 'won' }] }, STARSHIP), { section: 'major', page: 1 }, STARSHIP);
    expect(text(ship, 'banner')).toMatch(/^◆ LONG HAULS ON RECORD +2$/);
    expect(text(ship, 'done').split('\n')).toEqual(["• The Dragon's Old Loan: the Debt-Payers, with damage", "• The Dragon's Old Loan: the Debt-Payers, clean"]);
  });

  it('tells a story on a page of its own: how far it has got, its premise framed, the latest decision and what came of it, and who is in it', () => {
    const s = at(realm(), { section: 'stories', page: 0 });
    expect(text(s, 'banner')).toMatch(/^◆ THE DROWNED BELL +part 2 of 4  ■■□□$/);
    expect(text(s, 'premise')).toBe('“A bell rings beneath the lake at night, and the fishermen will not\nsail.”');
    expect(box(s, 'premise').border).toEqual({ width: 1, level: 2, radius: 10, pad: 2 });
    expect(text(s, 'entry')).toBe('▼ Refused · Ruler III, day 2');
    expect(text(s, 'outcome')).toBe('Meg went down anyway, with half the rope.');
    expect(text(s, 'people')).toBe('With Brother Ansel and the lake');
    expect(['premise', 'entry', 'outcome', 'people'].map((n) => box(s, n).level)).toEqual([3, 2, 4, 2]);
    // What came of it is set in under the decision's words; who is in it sits along the bottom.
    expect(box(s, 'outcome').x).toBe(width('▼ '));
    expect(box(s, 'people').y + box(s, 'people').h).toBe(box(s, 'foot').y - 4);
    // One story under way: no pages to turn.
    expect(text(s, 'foot')).toMatch(/^Tap: contents +Hold: back$/);
    // Two: a swipe turns from one to the other.
    const two = chronicle({ stories: [bell, { ...bell, title: 'The Kite', part: 1, people: ['Old Meg', 'the miller', 'Ansel'], entries: [{ ...bell.entries[0]!, approved: true }] }] });
    const kite = at(two, { section: 'stories', page: 1 });
    expect(text(kite, 'banner')).toMatch(/^◆ THE KITE +part 1 of 4  ■□□□$/);
    expect(text(kite, 'entry')).toBe('▲ Approved · Ruler II, day 4');
    expect(text(kite, 'people')).toBe('With Old Meg, the miller and Ansel');
    expect(text(kite, 'foot')).toMatch(/^▲▼ pages +Tap: contents +Hold: back$/);
    // In another theme's words and numbers.
    expect(text(at(two, { section: 'stories', page: 1 }, CRAWL), 'entry')).toBe('▲ Accepted · Party Leader 2, floor 4');
  });

  it('tells a story that has ended with the theme\'s word for it, the last decision on it, and its ending once, framed bright', () => {
    const s = at(realm(), { section: 'ended', page: 0 });
    expect(text(s, 'banner')).toMatch(/^◆ THE GLASS ORCHARD +ENDED  ■■■■$/);
    expect(text(s, 'entry')).toBe('▼ Refused · Ruler I, day 9');
    expect(text(s, 'outcome')).toBe('The orchard was sold to the glaziers.');
    expect(text(s, 'ending')).toBe('■ The orchard was sold to the glaziers, and the road reopened.');
    expect(box(s, 'ending')).toMatchObject({ level: 4, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    expect(geometry(s)).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['premise', 2, 0, 40, 576, 33],
      ['entry', 3, 0, 77, 576, 27],
      ['outcome', 4, 25, 104, 551, 27],
      ['ending', 5, 0, 135, 576, 37],
      ['people', 6, 0, 228, 576, 28],
      ['foot', 8, 0, 260, 576, 28],
    ]);
    expect(PACKS.map((t) => text(at(realm({}, t), { section: 'ended', page: 0 }, t), 'banner').split(/ {3,}/)[1])).toEqual(['ENDED  ■■■■', 'CLOSED  ■■■■', 'ENDED  ■■■■', 'CLEARED  ■■■■', 'SETTLED  ■■■■', 'FINNO  ■■■■']);
    // What came of the last decision says what the ending says (but for case, the spaces round it
    // and a full stop): it is told once, in the frame, just under the decision.
    const same = at(chronicle({ stories: [{ ...orchard, ending: 'The orchard was sold to the glaziers', entries: [{ ...orchard.entries[0]!, outcome: '  the orchard was sold to the glaziers. ' }] }] }), { section: 'ended', page: 0 });
    expect(same.texts.map((b) => b.name)).toEqual(['banner', 'premise', 'entry', 'ending', 'people', 'foot']);
    expect(text(same, 'ending')).toBe('■ The orchard was sold to the glaziers');
    expect(box(same, 'ending').y).toBe(box(same, 'entry').y + LINE + 4);
    checkLimits(same);
    // Saying more than the ending, it stays.
    const more = at(chronicle({ stories: [{ ...orchard, ending: 'The orchard was sold.', entries: [{ ...orchard.entries[0]!, outcome: 'The orchard was sold, at a loss.' }] }] }), { section: 'ended', page: 0 });
    expect([text(more, 'outcome'), text(more, 'ending')]).toEqual(['The orchard was sold, at a loss.', '■ The orchard was sold.']);
    // The ending keeps its lines, and what came of the decision at least one.
    const long = at(chronicle({ stories: [{ ...orchard, premise: LONG, people: ['Old Meg'], ending: LONG, entries: [{ ...orchard.entries[0]!, outcome: LONG.slice(9) }] }] }), { section: 'ended', page: 0 });
    expect(['premise', 'entry', 'outcome', 'ending'].map((n) => text(long, n).split('\n').length)).toEqual([2, 1, 1, 2]);
    checkLimits(long);
    // A story under way has no ending, and keeps what came of its last decision.
    expect(at(realm(), { section: 'stories', page: 0 }).texts.map((b) => b.name)).toEqual(['banner', 'premise', 'entry', 'outcome', 'people', 'foot']);
  });

  it('lists the items held, oldest first: a row each with its icon and name, the cursor\'s brightest, the empty places dim, and beside them what the cursor\'s does', () => {
    const s = at(realm(), { section: 'items', page: 0 });
    expect(text(s, 'banner')).toMatch(/^◆ THE CROWN'S TREASURES +3 of 4 held$/);
    expect(['item1', 'item2', 'item3'].map((n) => text(s, n))).toEqual(['▶ Amulet of the Tides', '     Ember Ward', '     The Second Bell']);
    expect(text(s, 'place4')).toMatch(/^ +□ +room for one more$/);
    expect(['item1', 'item2', 'item3', 'place4'].map((n) => box(s, n).level)).toEqual([4, 3, 3, 1]);
    // A meter's icon for one that looks after a meter; the theme's mark for an item, else.
    expect(s.images.map((i) => i.picture)).toEqual([FANTASY.art.meters.wealth, FANTASY.art.meters.people, FANTASY.art.chrome.item].map((sprite) => ({ kind: 'sprite', sprite, size: 'icon' })));
    // Each icon beside its name, and an empty place's mark where an icon would be.
    s.images.forEach((i, k) => expect(i.y + i.h / 2).toBe(box(s, `item${k + 1}`).y + box(s, `item${k + 1}`).h / 2));
    const mark = text(s, 'place4').indexOf('□');
    expect(Math.abs(PAD + width(text(s, 'place4').slice(0, mark)) + width('□') / 2 - (s.images[0]!.x + s.images[0]!.w / 2))).toBeLessThanOrEqual(3);
    expect(text(s, 'detail').split('\n')).toEqual(['Amulet of the Tides', 'Steadies the treasury: every 6th', 'day, it moves its bar a step back', 'toward the middle.', '◆ always at work']);
    expect(box(s, 'detail').border).toEqual({ width: 1, level: 2, radius: 10, pad: 4 });
    expect(text(s, 'foot')).toMatch(/^▲▼ choose +Tap: open +Hold: contents$/);
    expect(s.texts.map((b) => b.name)).not.toContain('note');
    // One held: nothing to choose between, and three empty places.
    const one = at(chronicle(), { section: 'items', page: 0 });
    expect(one.texts.filter((b) => b.name.startsWith('place')).map((b) => b.name)).toEqual(['place2', 'place3', 'place4']);
    expect(text(one, 'foot')).toMatch(/^Tap: open +Hold: contents$/);
  });

  it('moves the cursor on the items by words and brightness alone, so no icon is sent again', () => {
    const screens = [0, 1, 2].map((page) => at(realm(), { section: 'items', page }));
    for (const s of screens) {
      expect(sameLayout(screens[0]!, s)).toBe(true);
      expect(s.images).toEqual(screens[0]!.images);
    }
    const changed = screens[0]!.texts.filter((b, i) => b.content !== screens[1]!.texts[i]!.content || b.level !== screens[1]!.texts[i]!.level).map((b) => b.name);
    expect(changed).toEqual(['item1', 'item2', 'detail']);
    expect(at(realm(), { section: 'items', page: 99 })).toEqual(screens[2]);
  });

  it('says, with every place taken, that the next one won takes the place of the oldest, by name', () => {
    const four = [...hand(), item('keepsake', { name: 'Old Boot' })];
    const s = at(chronicle({ items: four }), { section: 'items', page: 3 });
    expect(text(s, 'banner')).toMatch(/ 4 of 4 held$/);
    expect(s.texts.filter((b) => b.name.startsWith('place'))).toEqual([]);
    expect(text(s, 'note')).toBe('The next treasure won takes the place of Amulet of the Tides.');
    expect(box(s, 'note').level).toBe(2);
    // The note has the line above the foot; the detail ends above it.
    expect(box(s, 'detail').y + box(s, 'detail').h).toBeLessThanOrEqual(box(s, 'note').y);
    expect(text(at(chronicle({ items: hand(STARSHIP).concat(item('keepsake', {}, STARSHIP)) }, STARSHIP), { section: 'items', page: 0 }, STARSHIP), 'note')).toBe('The next salvage won takes the place of Amulet of the Tides.');
    expect([s.texts.length, s.images.length]).toEqual([8, 4]);
  });

  it('says what each kind of item does in the theme\'s words, then plainly, and where it stands: always at work, ready or spent, or part of the story', () => {
    const detail = (i: ItemView, t: ClientPack = FANTASY) => text(at(chronicle({ items: [i] }, t), { section: 'items', page: 0 }, t), 'detail').split('\n');
    const full = (i: ItemView, t: ClientPack = FANTASY) => text(at(chronicle({ items: [i] }, t), { section: 'items', page: 0, full: true }, t), 'about').split('\n');
    expect(detail(item('steady_power')).at(-1)).toBe('◆ always at work');
    expect(detail(item('ward_magic')).at(-1)).toBe('● ready');
    expect(detail(item('ward_magic', { used: true })).at(-1)).toBe('○ spent this reign');
    expect(detail(item('ward')).at(-1)).toBe('● ready');
    expect(detail(item('second_wind', { used: true })).at(-1)).toBe('○ spent this reign');
    expect(detail(item('keepsake')).at(-1)).toBe('part of the story');
    expect(detail(item('ward', { used: true }, STARSHIP), STARSHIP).at(-1)).toBe('○ used up this command');
    // What it does, as a sentence: the theme's words, then how.
    const does = (i: ItemView, t: ClientPack = FANTASY) => {
      const lines = full(i, t);
      return lines.slice(0, lines.findIndex((l) => l.endsWith('.')) + 1).join(' ');
    };
    expect(does(item('steady_power'))).toBe('Steadies the army: every 6th day, it moves its bar a step back toward the middle.');
    expect(does(item('ward_people'))).toBe('Once a reign, rescues the people from the brink: when its bar reaches either end, it sets it back a step.');
    expect(does(item('ward'))).toBe('Once a reign, keeps a bar from its edge: the first bar to reach either end is set back a step.');
    expect(does(item('second_wind'))).toBe('Once a reign, undoes a blunder that would lose you the throne: a choice that would leave a bar at its end is undone.');
    expect(does(item('keepsake'))).toBe('Part of the tale: it does nothing more.');
    expect(does(item('steady_magic', {}, CRAWL), CRAWL)).toBe('Keeps the ratings steady: every 6th floor, it moves its bar a step back toward the middle.');
  });

  it('shows one in full: its name, rare if it is; its icon large, and where it stands under it; and in a scroll, what it does, where it stands, and its story', () => {
    const s = at(realm(), { section: 'items', page: 2, full: true });
    expect(text(s, 'banner')).toMatch(/^◆ THE SECOND BELL +rare$/);
    expect(s.images).toEqual([{ id: 2, name: 'icon', x: 20, y: 40, w: 104, h: 104, picture: { kind: 'sprite', sprite: FANTASY.art.chrome.item, size: 'badge' } }]);
    expect(text(s, 'state').trim()).toBe('● ready');
    expect(text(s, 'about').split('\n')).toEqual([
      'Once a reign, undoes a blunder that would lose',
      'you the throne: a choice that would leave a bar',
      'at its end is undone.',
      'Ready. Once used, it is ready again for the next',
      'ruler.',
      '“Cast from the last bell. It rang once, and the',
      'doors held.”',
    ]);
    expect(box(s, 'about')).toMatchObject({ capture: true, scroll: true, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    expect(text(s, 'foot')).toMatch(/^Tap: the treasures +Hold: back$/);
    // Spent: said under its icon on two lines, and in full; the meter's icon for a meter's ward.
    const spent = at(realm(), { section: 'items', page: 1, full: true });
    expect(text(spent, 'banner')).toMatch(/^◆ EMBER WARD$/);
    expect(text(spent, 'state').split('\n').map((l) => l.trim())).toEqual(['○ spent this', 'reign']);
    expect(text(spent, 'about')).toContain('Spent this reign. It is ready again for the next\nruler.');
    expect(spent.images[0]!.picture).toEqual({ kind: 'sprite', sprite: FANTASY.art.meters.people, size: 'badge' });
    // Steady, a keepsake, and the ward (rare as well).
    const one = (i: ItemView, t: ClientPack = FANTASY) => at(chronicle({ items: [i] }, t), { section: 'items', page: 0, full: true }, t);
    expect(words(one(item('steady_wealth')), 'about')).toContain('It is always at work. “Raised from');
    expect(words(one(item('keepsake', { about: '' })), 'about')).toBe('Part of the tale: it does nothing more. It is part of the story.');
    expect(text(one(item('ward')), 'banner')).toMatch(/ rare$/);
    expect(words(one(item('second_wind', { used: true }, CRAWL), CRAWL), 'about')).toContain('Used up this run. It is ready again for the next party leader.');
    expect(text(one(item('steady_wealth', {}, STARSHIP), STARSHIP), 'foot')).toMatch(/^Tap: the salvage +Hold: back$/);
    // More than its scroll shows: the glasses scroll it.
    expect(text(one(item('second_wind', { about: LONG.slice(0, 120), name: LONG_NAME })), 'foot')).toMatch(/^▲▼ scroll +Tap: the treasures +Hold: back$/);
  });

  it('keeps what the realm remembers, the newest first, in a scroll the glasses move, cut to what they take', () => {
    const s = at(realm(), { section: 'facts', page: 0 });
    expect(text(s, 'banner')).toMatch(/^◆ THE REALM REMEMBERS +3, newest first$/);
    const lines = text(s, 'facts').split('\n');
    expect(lines.slice(0, 3)).toEqual(['• The lake bell rang.', '• The 2nd ruler stepped down after 14 days.', expect.stringMatching(/^• Majesty, the river spirits/)]);
    // A long one goes on under its words.
    expect(lines[3]).toMatch(/^ {2}\S/);
    expect(box(s, 'facts')).toMatchObject({ capture: true, scroll: true, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    expect(text(s, 'foot')).toMatch(/^▲▼ scroll +Tap: contents +Hold: back$/);
    // More than a box takes: cut at a word and marked, still set in under its bullet.
    expect(new TextEncoder().encode(text(s, 'facts')).length).toBeLessThan(999);
    expect(lines.at(-1)).toMatch(/^ {2}\S.*…$/);
    const many = text(at(chronicle({ facts: Array.from({ length: 12 }, (_, i) => `${i + 1}. ${LONG.slice(0, 140)}`) }), { section: 'facts', page: 0 }), 'facts');
    expect(new TextEncoder().encode(many).length).toBeLessThan(999);
    expect(many.endsWith('…')).toBe(true);
    // A few: nothing to scroll.
    expect(text(at(chronicle({ facts: ['The lake bell rang.'] }), { section: 'facts', page: 0 }), 'foot')).toMatch(/^Tap: contents +Hold: back$/);
  });

  it('is laid out as the design has it', () => {
    const geometryAt = (place: Partial<ChronicleAt>, c = realm({ items: [...hand(), item('keepsake')] })) => geometry(at(c, place));
    expect(geometryAt({})).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['row1', 2, 0, 40, 576, 28],
      ['row2', 3, 0, 68, 576, 28],
      ['row3', 4, 0, 96, 576, 28],
      ['row4', 5, 0, 124, 576, 28],
      ['row5', 6, 0, 152, 576, 28],
      ['foot', 8, 0, 260, 576, 28],
    ]);
    expect(geometryAt({ section: 'major', page: 0 })).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['premise', 2, 92, 40, 484, 54],
      ['won', 3, 92, 94, 484, 54],
      ['now', 4, 92, 148, 484, 27],
      ['ahead', 5, 92, 175, 484, 81],
      ['foot', 8, 0, 260, 576, 28],
      ['emblem', 9, 4, 44, 80, 80],
    ]);
    expect(geometryAt({ section: 'stories', page: 0 })).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['premise', 2, 0, 40, 576, 60],
      ['entry', 3, 0, 104, 576, 27],
      ['outcome', 4, 25, 131, 551, 27],
      ['people', 6, 0, 228, 576, 28],
      ['foot', 8, 0, 260, 576, 28],
    ]);
    expect(geometryAt({ section: 'items', page: 0 })).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['item1', 2, 48, 48, 216, 28],
      ['item2', 3, 48, 94, 216, 28],
      ['item3', 4, 48, 140, 216, 28],
      ['item4', 5, 48, 186, 216, 28],
      ['detail', 6, 268, 40, 308, 184],
      ['note', 7, 0, 228, 576, 28],
      ['foot', 8, 0, 260, 576, 28],
      ['icon1', 9, 4, 42, 40, 40],
      ['icon2', 10, 4, 88, 40, 40],
      ['icon3', 11, 4, 134, 40, 40],
      ['icon4', 12, 4, 180, 40, 40],
    ]);
    expect(geometryAt({ section: 'items', page: 0 }, realm()).find(([name]) => name === 'detail')).toEqual(['detail', 6, 268, 40, 308, 216]);
    expect(geometryAt({ section: 'items', page: 0, full: true })).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['state', 3, 0, 146, 144, 110],
      ['about', 5, 148, 40, 428, 216],
      ['foot', 8, 0, 260, 576, 28],
      ['icon', 2, 20, 40, 104, 104],
    ]);
    expect(geometryAt({ section: 'facts', page: 0 })).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['facts', 2, 0, 40, 576, 216],
      ['foot', 8, 0, 260, 576, 28],
    ]);
  });

  it('fits the glasses at every place in it, in every theme, at its longest: eight boxes of words and four pictures at most, each box within its bytes', () => {
    const most = new Map<string, [number, number]>();
    for (const t of PACKS) {
      const long = LONG.slice(0, 200);
      const story = (over: Partial<StoryView>): StoryView => ({ ...bell, title: LONG_TITLE, premise: long, people: [LONG_NAME, LONG_NAME, LONG_NAME, LONG_NAME], entries: [{ reign: 3999, day: 999, asked: '', approved: false, outcome: LONG.slice(0, 150) }], ...over });
      const going = capital({ title: LONG_TITLE, premise: long, chapters: Array.from({ length: 5 }, (_, i) => ({ title: LONG_TITLE, by: i < 2 ? 3999 : null })), won: 3, needed: 4 });
      // Each hand with a major story in another state. The last hand is more than are ever held (from
      // a server that keeps more): its rows follow the cursor.
      const cases: [ItemKind[], MajorView | null][] = [
        [[], going],
        [['ward', 'second_wind', 'ward_people', 'steady_wealth'], capital({ title: LONG_TITLE, chapter: 5 })],
        [['keepsake', 'ward_magic', 'steady_power'], null],
        [ITEM_KINDS.slice(4, 10), going],
      ];
      for (const [kinds, major] of cases) {
        const c = chronicle({
          reign: 3999,
          best: 99999,
          major,
          majors: Array.from({ length: 12 }, (_, i) => ({ title: LONG_TITLE, epithet: LONG_EPITHET, ending: i % 2 ? ('won' as const) : ('costly' as const), reign: i + 1 })),
          // Ended: the first's ending says what came of its last decision; the others' say more.
          stories: [story({}), story({ part: 3 }), ...Array.from({ length: 3 }, (_, i) => story({ resolved: true, part: 4, ending: i ? LONG.slice(9, 160) : LONG.slice(0, 150) }))],
          items: kinds.map((kind, i) => item(kind, { name: LONG_NAME, about: LONG.slice(0, 120), used: i % 2 === 0 }, t)),
          facts: Array.from({ length: 12 }, () => LONG.slice(0, 140)),
        }, t);
        for (const place of chroniclePlaces(c, t)) {
          const s = chronicleScreen({ chronicle: c, error: null, ...place }, t);
          checkLimits(s);
          const kind = place.section === null ? 'contents' : place.full ? 'item' : place.section === 'major' && (!c.major || place.page > 0) ? 'done' : place.section;
          const [texts, images] = most.get(kind) ?? [0, 0];
          most.set(kind, [Math.max(texts, s.texts.length), Math.max(images, s.images.length)]);
        }
      }
      for (const c of [null, chronicle({ stories: [], items: [], facts: [] }, t)]) for (const error of [null, LONG]) checkLimits(at(c, {}, t, error));
    }
    // The most boxes of words and pictures each page has.
    expect(Object.fromEntries(most)).toEqual({ contents: [8, 0], major: [6, 1], done: [3, 0], stories: [6, 0], ended: [7, 0], items: [8, 4], item: [4, 1], facts: [3, 0] });
  });
});

describe('the major story on the glasses', () => {
  const capital = { title: 'The Drowned Capital', chapter: { numeral: 2, title: "The River's Price" } };
  const tagOf = (s: Screen) => text(s, 'who').split('\n').slice(0, -1).join(' ');
  const at = (v: Partial<Parameters<typeof visitor>[0]>, t: ClientPack = FANTASY) => mainScreen(view({ state: state({ visitor: visitor({ look: t.looks[0]!, ...v }) }, t) }, t), t);
  const step = (kind: 'step' | 'won' | 'setback', title = 'The Drowned Capital', chapter = "The River's Price"): MajorStep => ({ kind, title, chapter, numeral: 2, won: kind === 'setback' ? 1 : 2, needed: kind === 'setback' ? 3 : 2 });
  const complete = (title = 'The Drowned Capital', epithet = 'the Bell-Raisers'): MajorStep => ({ kind: 'complete', title, epithet, ending: 'won' });
  const major = (over: Partial<MajorView> = {}): MajorView => ({
    title: 'The Drowned Capital',
    premise: 'The old capital lies under the lake.',
    chapters: ['Tide-Maps', "The River's Price", 'Other Claimants', 'Raising the Bells', 'A Crown Under Water'].map((title, i) => ({ title, by: i === 0 ? 2 : null })),
    chapter: 1,
    won: 1,
    needed: 3,
    best: { reign: 2, won: 1 },
    ...over,
  });

  it('tags a chapter\'s visitor with its chapter where a story\'s part shows, and the finale as the last of it', () => {
    expect(tagOf(at({ kind: 'story', story: { title: 'The Bog', part: 2, of: 4 }, major: capital }))).toBe("THE DROWNED CAPITAL, II: THE RIVER'S PRICE");
    expect(tagOf(at({ kind: 'seed', story: { title: 'The Bog', part: 1, of: 4 }, major: capital }))).toBe("THE DROWNED CAPITAL, II: THE RIVER'S PRICE");
    const keystone = at({ name: 'The Ferrywoman', stakes: 'high', major: capital });
    expect(text(keystone, 'who')).toMatch(/\nThe Ferrywoman$/);
    expect(keystone.images[0]!.picture).toMatchObject({ heavy: true });
    expect(tagOf(at({ name: 'The Drowned King', stakes: 'climax', major: { title: 'The Drowned Capital', chapter: null } }))).toBe('THE DROWNED CAPITAL: THE LAST OF IT');
    const ship = { title: 'The Long Way Home', chapter: { numeral: 1, title: 'Where, Exactly' } };
    expect(tagOf(at({ kind: 'story', story: { title: 'The Leak', part: 3, of: 4 }, major: ship }, STARSHIP))).toBe('THE LONG WAY HOME, LEG I: WHERE, EXACTLY');
    expect(tagOf(at({ major: { title: 'The Long Way Home', chapter: null } }, STARSHIP))).toBe('THE LONG WAY HOME: FINAL APPROACH');
    // The herald's news is news.
    expect(tagOf(at({ kind: 'news', look: 'herald', approve: [], refuse: [] }))).toBe('NEWS FROM THE REALM');
  });

  it('shows a chapter won with its scene and line, a setback\'s line, and a step toward the chapter', () => {
    const climax = visitor({ kind: 'story', story: { title: 'The Bog', part: 4, of: 4 }, stakes: 'climax', major: capital });
    const won = reactionScreen({ visitor: climax, state: state({ last: last({ major: step('won') }) }) }, FANTASY);
    expect(won.images[0]!.picture).toMatchObject({ kind: 'scene', scene: 'chapter' });
    expect(text(won, 'outcome').split('\n')).toEqual([
      'APPROVED · Baroness Aria Moonwhisper · THE BOG ENDS',
      "◆ Chapter II of The Drowned Capital is done: The River's Price.",
      'The granaries swell and the people cheer.',
    ]);
    const setback = reactionScreen({ visitor: climax, state: state({ last: last({ approved: false, major: step('setback') }) }) }, FANTASY);
    expect(text(setback, 'outcome').split('\n')[1]).toBe("A setback in The River's Price: that story is lost.");
    expect(setback.images[0]!.picture).toMatchObject({ scene: 'magic-up' });
    expect(text(reactionScreen({ visitor: climax, state: state({ last: last({ major: step('step') }) }) }, FANTASY), 'outcome').split('\n')[1]).toBe("II. The River's Price · 2 of 2 stories won");
    const ship = reactionScreen({ visitor: climax, state: state({ last: last({ major: step('won', 'The Long Way Home', 'The Narrows Toll') }) }, STARSHIP) }, STARSHIP);
    expect(text(ship, 'outcome').split('\n')[1]).toBe('◆ Leg II of The Long Way Home is done: The Narrows Toll.');
    // A keystone from the book has no outcome the model wrote, but a step to tell.
    const keystone = visitor({ written: false, stakes: 'high', major: capital });
    expect(hasReaction(keystone, state({ last: last({ visitor: 'v7', major: step('step') }) }))).toBe(true);
    expect(hasReaction(keystone, state({ last: last({ visitor: 'v7' }) }))).toBe(false);
  });

  it('shows the finale with its scene, the line that completes it, the relic won and the ending', () => {
    const finale = visitor({ name: 'The Drowned King', stakes: 'climax', major: { title: 'The Drowned Capital', chapter: null } });
    const ending = 'The bells ring across the lake for the first time in three hundred years. Fishermen swear the water bowed.';
    const s = state({ last: last({ outcome: ending, gift: 'The Drowned Crown', major: complete() }), items: [item('ward', { name: 'The Drowned Crown' })] });
    const r = reactionScreen({ visitor: finale, state: s }, FANTASY);
    expect(sceneFor(finale, s)).toBe('finale');
    expect(r.images[0]!.picture).toMatchObject({ kind: 'scene', scene: 'finale' });
    const lines = text(r, 'outcome').split('\n');
    expect(lines.slice(0, 2)).toEqual(['◆ The Drowned Capital is finished. Your line: the Bell-Raisers.', '◆ Won for the crown: The Drowned Crown']);
    expect(lines.slice(2).join(' ')).toBe(ending);
    const ship = reactionScreen({ visitor: finale, state: state({ last: last({ gift: 'The Homeward Chart', major: complete('The Long Way Home', 'the Long Way Rounders') }) }, STARSHIP) }, STARSHIP);
    expect(text(ship, 'outcome').split('\n')[0]).toBe('◆ The Long Way Home is done. You are the Long Way Rounders.');
  });

  it('ends a reign with how it compared, after how it ended', () => {
    const over = (legacy: State['legacy'], t: ClientPack = FANTASY) => words(mainScreen(view({ state: state({ over: true, visitor: null, day: 14, end: { meter: 'wealth', edge: 'empty' }, legacy }, t) }, t), t), 'plea');
    expect(over({ kind: 'behind', reign: 2, chapter: 'Other Claimants' })).toBe('The money ran out. Your creditors took the crown first, then the castle, then you. The 3rd ruler reigned 14 days. The realm remembers. The 2nd ruler got further. They reached Other Claimants.');
    expect(over({ kind: 'behind', reign: 1, chapter: null })).toMatch(/They reached the very last of it\.$/);
    expect(over({ kind: 'furthest', title: 'The Drowned Capital' })).toMatch(/You took The Drowned Capital further than any ruler before you\.$/);
    expect(over({ kind: 'furthest', title: 'The Long Way Home' }, STARSHIP)).toMatch(/Nobody got The Long Way Home further than you\. Noted\.$/);
    expect(over(null)).toMatch(/The realm remembers\.$/);
  });

  it('gives the chronicle the major story under way, in each theme\'s words: its rulers, its numbers and its finale', () => {
    const c = (t: ClientPack) => chronicle({ major: major() }, t);
    const page = (t: ClientPack) => chronicleScreen({ chronicle: c(t), error: null, row: 0, section: 'major', page: 0 }, t);
    const lines = (t: ClientPack) => ['won', 'now', 'ahead'].flatMap((n) => text(page(t), n).split('\n')).map((l) => l.replace(/(?<=\S) {3,}(?=\S)/g, ' … '));
    expect(contentsRows(c(FANTASY), FANTASY)[0]).toMatchObject({ what: '◆ THE DROWNED CAPITAL', stands: 'chapter 2 of 5' });
    expect(lines(FANTASY)).toEqual([
      '■ I · Tide-Maps … Ruler II',
      "▶ II · The River's Price … ●○○ 1 of 3",
      '□ III · Other Claimants',
      '□ IV · Raising the Bells',
      '□ V · A Crown Under Water',
      '□ The very last of it',
    ]);
    expect(lines(STARSHIP)[0]).toBe('■ I · Tide-Maps … Captain II');
    expect(lines(STARSHIP).at(-1)).toBe('□ Final approach');
    expect(lines(ASHEN).at(-1)).toBe('□ The last rite');
    expect(text(page(STARSHIP), 'banner')).toMatch(/^◆ THE DROWNED CAPITAL +chapter 2 of 5$/);
  });

  it('fits the glasses in every new state, in every theme, with titles as long as the model may write', () => {
    expect(LONG_TITLE).toHaveLength(LENGTHS.title);
    expect(LONG_EPITHET).toHaveLength(LENGTHS.epithet);
    const long = { title: LONG_TITLE, chapter: { numeral: 4, title: LONG_TITLE } };
    for (const t of PACKS) {
      const look = t.looks[0]!;
      const visitors = [
        visitor({ look, kind: 'seed', name: 'Lady Seraphina Valentina of the Seven Moonlit Rivers', request: LONG, story: { title: LONG_TITLE, part: 1, of: 4 }, major: long }),
        visitor({ look, kind: 'story', story: { title: LONG_TITLE, part: 4, of: 4 }, stakes: 'climax', major: long }),
        visitor({ look, name: 'Lady Seraphina Valentina of the Seven Moonlit Rivers', stakes: 'high', written: false, major: long }),
        visitor({ look, name: 'Lady Seraphina Valentina of the Seven Moonlit Rivers', stakes: 'climax', written: false, major: { title: LONG_TITLE, chapter: null } }),
      ];
      for (const v of visitors) checkLimits(mainScreen(view({ state: state({ visitor: v }, t) }, t), t));
      const steps: MajorStep[] = [step('step', LONG_TITLE, LONG_TITLE), step('won', LONG_TITLE, LONG_TITLE), step('setback', LONG_TITLE, LONG_TITLE), complete(LONG_TITLE, LONG_EPITHET)];
      for (const v of visitors) {
        for (const s of steps) {
          const items = [item('second_wind', { name: LONG_NAME }, t)];
          for (const more of [{}, { gift: LONG_NAME, outcome: LONG }, { gift: LONG_NAME, outcome: LONG, saved: { item: LONG_NAME, meter: 'power' as const }, reprieved: { item: LONG_NAME } }]) {
            const r = reactionScreen({ visitor: v, state: state({ last: last({ major: s, ...more }), items }, t) }, t);
            checkLimits(r);
            // The outcome always keeps a line.
            if ('outcome' in more) expect(text(r, 'outcome')).toMatch(/\nMajesty,/);
          }
        }
      }
      for (const legacy of [{ kind: 'furthest' as const, title: LONG_TITLE }, { kind: 'behind' as const, reign: 12, chapter: LONG_TITLE }, { kind: 'behind' as const, reign: 3, chapter: null }]) {
        for (const meter of ['wealth', 'power'] as const) checkLimits(mainScreen(view({ state: state({ over: true, visitor: null, end: { meter, edge: 'full' }, legacy }, t) }, t), t));
      }
      const longMajor = major({ title: LONG_TITLE, chapters: Array.from({ length: 5 }, (_, i) => ({ title: LONG_TITLE, by: i < 2 ? 12 : null })), chapter: 2, won: 3, needed: 4, best: { reign: 12, won: 2 } });
      const done = Array.from({ length: 12 }, (_, i) => ({ title: LONG_TITLE, epithet: LONG_EPITHET, ending: i % 2 ? ('won' as const) : ('costly' as const), reign: i + 1 }));
      for (const m of [longMajor, major({ ...longMajor, chapter: 5, best: { reign: 12, won: 5 } }), null]) {
        const c = chronicle({ major: m, majors: done }, t);
        for (const place of chroniclePlaces(c, t)) checkLimits(chronicleScreen({ chronicle: c, error: null, ...place }, t));
      }
    }
  });
});

describe('your sessions on the glasses', () => {
  const many = Array.from({ length: 12 }, (_, i) => session({ id: `s${i}`, project: `project-${i}`, at: i }));
  /** Four sessions: one at work whose court is open, one waiting on you in another realm, one closed, and one whose Steward moved on. */
  const four = () => ({
    sessions: [
      session({ realm: 'The Crooked Crown' }),
      session({ id: 's2', project: 'billing', realm: 'Tiny Bridge', office: 'First Officer', steward: 'Vance', status: 'waiting', activity: '', at: 2000 }),
      session({ id: 's3', project: 'old-site', status: 'ended', activity: 'finished', steward: 'Wynn', at: 10 }),
      session({ id: 's4', project: 'spoons', retired: true, status: 'ended', steward: 'Osric', face: CREST, at: 5 }),
    ],
    court: 's1',
    announcement: null,
  });
  const ROWS = ['session1', 'session2', 'session3', 'session4'];
  const levels = (s: Screen, names: string[]) => names.map((n) => box(s, n).level ?? 4);

  it('list each session, the most recently active first: its project and realm, then its Steward and what it is doing, beside their face', () => {
    const s = sessionsScreen({ work: four(), cursor: 1 }, FANTASY);
    expect(text(s, 'head')).toBe('◆ YOUR STEWARDS');
    expect(text(s, 'hint')).toBe('▲▼ choose   Tap: open');
    expect(ROWS.map((n) => text(s, n))).toEqual([
      'billing · Tiny Bridge\nFirst Officer Vance · ● waiting on you',
      '★ notes-app · The Crooked Crown\nSteward Aldric · ○ running the tests',
      'old-site\nSteward Wynn · closed',
      'spoons\nSteward Osric · moved on',
    ]);
    expect(text(s, 'chronicle')).toBe('CHRONICLE of the realm');
    // Each face as it came, framed small beside its row.
    expect(s.images.map((i) => i.picture)).toEqual([FACE, FACE, FACE, CREST].map((sprite) => ({ kind: 'sprite', sprite, size: 'small' })));
    ROWS.forEach((n, i) => expect(s.images[i]!.y).toBe(box(s, n).y + 1));
    expect(text(sessionsScreen({ work: four(), cursor: 1 }, STARSHIP), 'head')).toBe('◆ YOUR OFFICERS');
  });

  it('say what a session is doing in plain words, marked when it needs you or is at work', () => {
    const doing = (over: Parameters<typeof session>[0]) => sessionLines(session(over), false)[1];
    expect(doing({})).toBe('Steward Aldric · ○ running the tests');
    expect(doing({ activity: '' })).toBe('Steward Aldric · ○ working');
    expect(doing({ status: 'asking', activity: 'asking about the schema' })).toBe('Steward Aldric · ● asking you');
    expect(doing({ status: 'waiting' })).toBe('Steward Aldric · ● waiting on you');
    expect(doing({ status: 'ended' })).toBe('Steward Aldric · closed');
    expect(doing({ retired: true })).toBe('Steward Aldric · moved on');
    expect(doing({ office: 'First Officer', steward: 'Vance', status: 'asking' })).toBe('First Officer Vance · ● asking you');
    // The phone says it the same, unmarked.
    expect(sessionDoing(session())).toBe('running the tests');
    expect(sessionDoing(session({ status: 'asking' }))).toBe('asking you');
    expect(sessionDoing(session({ status: 'ended', retired: true }))).toBe('moved on');
    expect((['working', 'asking', 'waiting', 'ended'] as const).map(statusText)).toEqual(['working', 'asking you', 'waiting on you', 'closed']);
    // Its project and realm; the open court's marked.
    expect(sessionLines(session({ realm: 'Tiny Bridge' }), true)[0]).toBe('★ notes-app · Tiny Bridge');
    expect(sessionLines(session(), false)[0]).toBe('notes-app');
  });

  it('mark the cursor\'s row beside its first line, brightest; the rest dimmer by what they are doing, those done with dimmest', () => {
    const s = sessionsScreen({ work: four(), cursor: 1 }, FANTASY);
    expect(text(s, 'cursor').split('\n')).toEqual(['', '', '▶', '', '', '', '', '', '']);
    // Waiting on you, the cursor's, closed, moved on; then the chronicle.
    expect(levels(s, [...ROWS, 'chronicle'])).toEqual([3, 4, 1, 1, 2]);
    // The cursor's mark is on its row's first line: the column's lines and the rows' line up.
    expect(box(s, 'cursor').y).toBe(box(s, 'session1').y);
    expect(box(s, 'session2').y - box(s, 'session1').y).toBe(2 * LINE);
    const onChronicle = sessionsScreen({ work: four(), cursor: 4 }, FANTASY);
    expect(text(onChronicle, 'cursor').split('\n').at(-1)).toBe('▶');
    expect(box(onChronicle, 'chronicle').y).toBe(box(onChronicle, 'cursor').y + 8 * LINE);
    expect(levels(onChronicle, [...ROWS, 'chronicle'])).toEqual([3, 2, 1, 1, 4]);
  });

  it('move the cursor by words and brightness alone, so the glasses update them in place and send no face again', () => {
    const screens = [0, 1, 2, 3, 4].map((cursor) => sessionsScreen({ work: four(), cursor }, FANTASY));
    for (const s of screens) {
      expect(sameLayout(screens[0]!, s)).toBe(true);
      expect(s.images).toEqual(screens[0]!.images);
    }
    // From one row to the next, only the two rows and the mark change.
    const changed = screens[0]!.texts.filter((t, i) => t.content !== screens[1]!.texts[i]!.content || t.level !== screens[1]!.texts[i]!.level).map((t) => t.name);
    expect(changed).toEqual(['cursor', 'session1', 'session2']);
  });

  it('say so when there is none, above the chronicle\'s row', () => {
    const s = sessionsScreen({ work: { sessions: [], court: null, announcement: null }, cursor: 5 }, FANTASY);
    expect(text(s, 'quiet')).toBe('No Steward is at work. The court sits all the same.');
    expect(text(s, 'cursor').split('\n')).toEqual(['', '', '▶']);
    expect(box(s, 'chronicle').level).toBe(4);
    expect(s.images).toEqual([]);
  });

  it('keep the cursor\'s row on the screen, four at a time, however many there are', () => {
    const work = { sessions: many, court: null, announcement: null };
    const firstLines = (s: Screen) => ROWS.map((n) => text(s, n).split('\n')[0]);
    const marked = (s: Screen) => text(s, 'cursor').split('\n').indexOf('▶');
    const top = sessionsScreen({ work, cursor: 0 }, FANTASY);
    expect(firstLines(top)).toEqual(['project-11', 'project-10', 'project-9', 'project-8']);
    expect(marked(top)).toBe(0);
    const sixth = sessionsScreen({ work, cursor: 5 }, FANTASY);
    expect(firstLines(sixth)).toEqual(['project-9', 'project-8', 'project-7', 'project-6']);
    expect(marked(sixth)).toBe(6);
    const end = sessionsScreen({ work, cursor: 12 }, FANTASY);
    expect(firstLines(end)).toEqual(['project-3', 'project-2', 'project-1', 'project-0']);
    expect(marked(end)).toBe(8);
    expect(sessionsScreen({ work, cursor: 99 }, FANTASY)).toEqual(end);
  });

  it('say how many sessions are above and below the rows when they do not all fit, and on the last row how many come before the chronicle, until the rows reach it', () => {
    const work = { sessions: many, court: null, announcement: null };
    const at = (cursor: number, t: ClientPack = FANTASY) => sessionsScreen({ work, cursor }, t);
    const words = (s: Screen) => [text(s, 'hint'), text(s, 'chronicle'), box(s, 'chronicle').level];
    // At the top, in the middle, at the end, and on the chronicle.
    expect(words(at(0))).toEqual(['▼ 8 more', '▼ 8 more, then the CHRONICLE of the realm', 1]);
    expect(words(at(5))).toEqual(['▲ 2 more   ▼ 6 more', '▼ 6 more, then the CHRONICLE of the realm', 1]);
    expect(words(at(11))).toEqual(['▲ 8 more', 'CHRONICLE of the realm', 2]);
    expect(words(at(12))).toEqual(['▲ 8 more', 'CHRONICLE of the realm', 4]);
    expect(box(at(0), 'hint').level).toBe(3);
    // A chronicle named with its own "the".
    expect(text(at(0, ASHEN), 'chronicle')).toBe('▼ 8 more, then THE BLACK ANNALS');
    expect(text(at(0, STARSHIP), 'chronicle')).toBe("▼ 8 more, then the SHIP'S LOG");
    // The cursor as before, and the window with it, by words and brightness alone.
    expect(text(at(5), 'cursor').split('\n').indexOf('▶')).toBe(6);
    for (const cursor of [0, 3, 5, 9, 12]) expect(sameLayout(at(0), at(cursor))).toBe(true);
    // All of them shown: what the ring does, as before.
    expect([text(sessionsScreen({ work: four(), cursor: 0 }, FANTASY), 'hint'), box(sessionsScreen({ work: four(), cursor: 0 }, FANTASY), 'hint').level]).toEqual(['▲▼ choose   Tap: open', 1]);
    expect(text(sessionsScreen({ work: { sessions: many.slice(0, 5), court: null, announcement: null }, cursor: 0 }, FANTASY), 'hint')).toBe('▼ 1 more');
  });

  it('fit the glasses in every theme: a head, a column for the mark, four rows each with its face, and the chronicle\'s', () => {
    const long = session({ project: 'a-project-folder-with-a-very-long-name-indeed', realm: 'The Realm of the Seven Moonlit River Kings', office: 'Grand Machine-Scribe of the Ashen Archive', activity: LONG.slice(0, 200) });
    for (const t of PACKS) {
      for (const work of [{ sessions: many, court: 's3', announcement: null }, { sessions: [long], court: 's1', announcement: null }, { sessions: [], court: null, announcement: null }, four()]) {
        for (const cursor of [0, 3, 4, 12]) checkLimits(sessionsScreen({ work, cursor }, t));
      }
    }
    const s = sessionsScreen({ work: four(), cursor: 0 }, FANTASY);
    expect([s.texts.length, s.images.length]).toEqual([8, 4]);
    expect(geometry(s)).toEqual([
      ['head', 1, 0, 0, 351, 32],
      ['hint', 2, 355, 0, 221, 32],
      ['cursor', 3, 0, 34, 28, 244],
      ['session1', 4, 86, 34, 490, 54],
      ['session2', 5, 86, 88, 490, 54],
      ['session3', 6, 86, 142, 490, 54],
      ['session4', 7, 86, 196, 490, 54],
      ['chronicle', 8, 30, 250, 546, 28],
      ['face1', 9, 30, 35, 52, 52],
      ['face2', 10, 30, 89, 52, 52],
      ['face3', 11, 30, 143, 52, 52],
      ['face4', 12, 30, 197, 52, 52],
    ]);
  });

  it('leave the main screen\'s head to the reign: what the open court\'s session is doing has a box of its own', () => {
    const head = (over: Partial<State> = {}, t: ClientPack = FANTASY) =>
      text(mainScreen(view({ state: state({ work: { sessions: [session({ activity: 'running npm test' })], court: 's1', announcement: null }, ...over }, t) }, t), t), 'head');
    expect(head()).toBe('CROOKED CROWN · Ruler III · Day 12 · Best 30 · ◆ 1 treasure');
    expect(head({ best: 0, items: [item('ward', { name: 'Cup' })] })).toBe('CROOKED CROWN · Ruler III · Day 12 · ◆ 1 treasure');
    for (const t of PACKS) expect(head({}, t)).not.toMatch(/★|Aldric|npm/);
  });
});

const MIN = 60_000;

describe('the bubble on the main screen', () => {
  /** The main screen with the court open for a session (changed by `over`), at `now`, in a state
   * changed by `s`, under `t`. */
  const at = (over: Parameters<typeof session>[0] = {}, now = 10 * MIN, s: Partial<State> = {}, t: ClientPack = FANTASY) =>
    mainScreen({ state: state({ work: { sessions: [session({ theme: t.id, ...over })], court: 's1', announcement: null }, ...s }, t), error: null, now }, t);
  /** The bubble: its Steward, and what is said of the work. */
  const lines = (s: Screen) => text(s, 'bubble').trim().split(' │ ');
  /** At work since four minutes before ten. */
  const working = { since: 6 * MIN, activity: 'running npm test' };
  const PLAN = { done: 2, total: 7, step: 'Fix the Steward lines' };
  const finished = { status: 'waiting' as const, activity: '', report: report() };

  it('takes the foot of the screen, framed apart from the game, the choices just above it and the plea a line shorter; the right column as it was', () => {
    const s = at(working);
    expect(geometry(s)).toEqual([
      ['head', 1, 0, 0, 576, 32],
      ['who', 3, 296, 36, 280, 104],
      ['plea', 4, 0, 144, 576, 81],
      ['choices', 5, 0, 227, 576, 29],
      ['bubble', 6, 0, 257, 576, 31],
      ['portrait', 2, 0, 36, 104, 104],
      ['bars', 7, 114, 36, 168, 104],
    ]);
    expect(box(s, 'bubble').border).toEqual({ width: 1, level: 2, radius: 8, pad: 1 });
    // Room inside its frame for its line.
    expect(roomIn(box(s, 'bubble'))[1]).toBe(LINE);
    expect(text(s, 'who')).toBe('Baroness Aria Moonwhisper');
    const wordy = { visitor: visitor({ request: 'word '.repeat(80) }) };
    expect(text(at(working, 10 * MIN, wordy), 'plea').split('\n')).toHaveLength(3);
    expect(text(mainScreen(view({ state: state(wordy) }), FANTASY), 'plea').split('\n')).toHaveLength(4);
  });

  it('says who is at work and for how long, then what they are doing, a little dimmer than the game', () => {
    const s = at(working);
    expect(lines(s)).toEqual(['★ Aldric · 4 min', '○ running npm test']);
    expect(box(s, 'bubble').level).toBe(3);
    // Set in from the frame by a space.
    expect(text(s, 'bubble')).toMatch(/^ ★/);
    expect(lines(at(working, 6 * MIN + 59_000))[0]).toBe('★ Aldric · <1 min');
    expect(lines(at(working, 71 * MIN))[0]).toBe('★ Aldric · 1 h 5 min');
    expect(lines(at(working, 6 * MIN + 26 * 60 * MIN))[0]).toBe('★ Aldric · 1 day');
    // Not yet asked anything, or no clock to tell by: no time said.
    expect(lines(at({ since: 0 }))[0]).toBe('★ Aldric');
    expect(lines(mainScreen({ state: state({ work: { sessions: [session(working)], court: 's1', announcement: null } }), error: null }, FANTASY))[0]).toBe('★ Aldric');
    expect(lines(at({ ...working, activity: '' }))[1]).toBe('○ working');
  });

  it('says how far through its plan the session is while Claude keeps one, in place of how long, and the step it is on', () => {
    expect(lines(at({ ...working, plan: PLAN }))).toEqual(['★ Aldric · 3 of 7', '○ running npm test · Fix the Steward lines']);
    // The step is said while it works, not while it asks or waits.
    expect(lines(at({ ...working, plan: PLAN, status: 'waiting', activity: '' }))).toEqual(['★ Aldric · 3 of 7', '● waiting on you']);
    expect(lines(at({ ...working, plan: { done: 7, total: 7, step: '' } }))[0]).toBe('★ Aldric · 7 of 7');
  });

  it('says when it asks or waits on you, or has closed', () => {
    expect(lines(at({ ...working, status: 'asking', activity: 'asking you' }))).toEqual(['★ Aldric · 4 min', '● asking you']);
    // Its turn over, the time since is not time at work.
    expect(lines(at({ ...working, status: 'waiting', activity: '' }))).toEqual(['★ Aldric', '● waiting on you']);
    expect(lines(at({ ...working, status: 'ended' }))).toEqual(['★ Aldric', 'closed']);
  });

  it('says when the work is done and what was done, bright in a brighter, thicker frame with the same room inside, until the report is seen', () => {
    const done = at({ ...working, ...finished });
    expect(lines(done)[0]).toBe('■ Aldric is done');
    expect(lines(done)[1]).toMatch(/^The sign-up form checks .*…$/);
    // All of it, to move through: the summary, then each point.
    expect(bubbleOf({ state: state({ work: { sessions: [session(finished)], court: 's1', announcement: null } }), error: null }, FANTASY)?.said).toBe('The sign-up form checks email addresses. · Added 4 tests for it; all 58 pass. · Asks you: should a bad address block sign-up?');
    expect(box(done, 'bubble').level).toBe(4);
    expect(box(done, 'bubble').border).toEqual({ width: 2, level: 4, radius: 8, pad: 0 });
    expect(roomIn(box(done, 'bubble'))).toEqual(roomIn(box(at(working), 'bubble')));
    expect(lines(at({ ...working, ...finished, report: report({ seen: true }) }))).toEqual(['★ Aldric', '● waiting on you']);
    // No summary: its first point, else how the work went.
    expect(lines(at({ report: report({ summary: '', points: ['All 58 tests pass.'] }) }))[1]).toBe('All 58 tests pass.');
    expect(lines(at({ report: report({ summary: 'Done.', points: ['All 58 tests pass.'] }) }))[1]).toBe('Done. · All 58 tests pass.');
    expect(lines(at({ report: report({ summary: '', points: [] }) }))[1]).toBe('Done in 6 min, 3 files changed');
    // A long name is cut, not what is said of it.
    expect(lines(at({ steward: 'Bartholomew the Patient of the Seven Moonlit Rivers', report: report() }))[0]).toMatch(/^■ Bartholomew .*… is done$/);
    expect(lines(at({ steward: 'Bartholomew the Patient of the Seven Moonlit Rivers', plan: PLAN }))[0]).toMatch(/^★ Bartholomew .*… · 3 of 7$/);
  });

  it('keeps its place from working to done, its words and brightness changed in place; only its frame, once done, makes a new page', () => {
    const shown = [at(working), at({ ...working, plan: PLAN }, 20 * MIN), at({ ...working, status: 'asking' }), at({ status: 'waiting' }), at({ report: report({ seen: true }) })];
    for (const s of shown) expect(sameLayout(shown[0]!, s)).toBe(true);
    const done = at(finished);
    expect(sameLayout(shown[0]!, done)).toBe(false);
    expect(geometry(done)).toEqual(geometry(shown[0]!));
    // Another visitor, with a tag or without, changes only words.
    const seed = visitor({ kind: 'seed', story: { title: 'The Drowned Bell', part: 1, of: 4 } });
    expect(sameLayout(shown[0]!, at(working, 10 * MIN, { visitor: seed }))).toBe(true);
    expect(sameLayout(shown[0]!, at(working, 10 * MIN, { visitor: null, waiting: true }))).toBe(true);
    expect(sameLayout(shown[0]!, at(working, 10 * MIN, { visitor: null, over: true }))).toBe(true);
  });

  it('leaves the right column to the visitor: a story\'s tag on up to two lines, then the name, as with no session', () => {
    const chapter = { kind: 'story' as const, story: { title: 'The Bog', part: 2, of: 4 }, major: { title: 'The Drowned Capital', chapter: { numeral: 2, title: "The River's Price" } } };
    const visitors = [
      visitor({ kind: 'story', story: { title: 'The Drowned Bell', part: 2, of: 4 } }),
      visitor({ kind: 'news', name: 'The Royal Herald', look: 'herald', approve: [], refuse: [] }),
      visitor(chapter),
      visitor({ name: 'Lady Seraphina Valentina of the Seven Moonlit Rivers' }),
    ];
    for (const v of visitors) expect(text(at(working, 10 * MIN, { visitor: v }), 'who')).toBe(text(mainScreen(view({ state: state({ visitor: v }) }), FANTASY), 'who'));
    expect(text(at(working, 10 * MIN, { visitor: visitors[2] }), 'who').split('\n')).toHaveLength(3);
  });

  it('keeps the Steward\'s name in place while what is said of the work moves through, a word at a time, when it is longer than the bubble', () => {
    const long = { ...working, plan: { done: 2, total: 7, step: 'Move the Steward box to the foot of the screen, under the answers' } };
    const shown = (tick: number) => mainScreen({ state: state({ work: { sessions: [session(long)], court: 's1', announcement: null } }), error: null, now: 10 * MIN, tick }, FANTASY);
    const bubble = bubbleOf({ state: state({ work: { sessions: [session(long)], court: 's1', announcement: null } }), error: null, now: 10 * MIN }, FANTASY)!;
    const steps = bubbleSteps(bubble.said, bubble.room);
    expect(steps).toBeGreaterThan(3);
    // At rest at the start for three ticks, then a word on each, at rest at the end, and round again.
    const said = Array.from({ length: steps + 7 }, (_, tick) => lines(shown(tick))[1]);
    expect(new Set(said.slice(0, 4)).size).toBe(1);
    expect(said[0]).toMatch(/^○ running npm test · Move the .*…$/);
    expect(said[4]).toMatch(/^running npm test · Move/);
    expect(said[steps + 3]).toBe(bubbleWords(bubble.said, bubble.room, steps + 3));
    expect(said[steps + 3]).not.toContain('…');
    expect(said[steps + 6]).toBe(said[0]);
    // Never from a separator.
    for (const words of said) expect(words).not.toMatch(/^·/);
    for (let tick = 0; tick < steps + 6; tick++) {
      expect(lines(shown(tick))[0]).toBe('★ Aldric · 3 of 7');
      expect(sameLayout(shown(0), shown(tick))).toBe(true);
      expect(width(text(shown(tick), 'bubble'))).toBeLessThanOrEqual(roomIn(box(shown(tick), 'bubble'))[0]);
    }
    // Words that fit stay put.
    expect(bubbleSteps('○ running npm test', bubble.room)).toBe(0);
    expect(lines(at(working))[1]).toBe(lines(mainScreen({ state: state({ work: { sessions: [session(working)], court: 's1', announcement: null } }), error: null, now: 10 * MIN, tick: 5 }, FANTASY))[1]);
  });

  it('shows only for the open court\'s session, in the realm played, and not while the server is out of reach', () => {
    const before = geometry(mainScreen(view(), FANTASY));
    const without = (work: State['work'], error: string | null = null) => geometry(mainScreen({ state: state({ work }), error, now: 10 * MIN }, FANTASY));
    expect(without({ sessions: [session(working)], court: null, announcement: null })).toEqual(before);
    expect(without({ sessions: [session({ ...working, theme: 'starship' })], court: 's1', announcement: null })).toEqual(before);
    expect(without({ sessions: [session(working)], court: 's1', announcement: null }, 'no connection')).toEqual(before);
  });

  it('when done, ends the head with what a tap does, at its right, the items and then the best making way; but not where a tap does something else', () => {
    const head = (s: Partial<State> = {}, t: ClientPack = FANTASY) => text(at(finished, 10 * MIN, s, t), 'head');
    expect(head()).toMatch(/^CROOKED CROWN · Ruler III · Day 12 · Best 30 {3,}Tap: the report$/);
    expect(width(head())).toBeGreaterThan(SCREEN_W - 2 * PAD - width(' '));
    // The item goes first, then the best.
    expect(head({ items: [item('ward', { name: 'Cup' })] })).toMatch(/^CROOKED CROWN · Ruler III · Day 12 · Best 30 {3,}Tap: the report$/);
    expect(head({ best: 0, day: 1, items: [item('ward', { name: 'Cup' })] })).toMatch(/^CROOKED CROWN · Ruler III · Day 1 · ◆ 1 treasure {3,}Tap: the report$/);
    expect(head({ best: 0, items: [] })).toMatch(/^CROOKED CROWN · Ruler III · Day 12 {3,}Tap: the report$/);
    expect(head({ reign: 38, day: 1234, best: 1234 })).toMatch(/^CROOKED CROWN · Ruler XXXVIII · Day 1234 {3,}Tap: the report$/);
    expect(head({}, STUB)).toMatch(/^BLORP QUAZZ · Zib 3 · Snorb 12 · Flarn 30 {3,}Tap: the report$/);
    for (const t of PACKS) expect(head({ reign: 3999, day: 9999, best: 9999 }, t)).toMatch(/ {3,}Tap: the report$/);
    // News carries on with a tap; a reign over brings the next ruler with one.
    expect(head({ visitor: NEWS })).toBe('CROOKED CROWN · Ruler III · Day 12 · Best 30 · ◆ 1 treasure');
    expect(head({ over: true, visitor: null })).not.toContain('Tap');
    // Said once: the choices keep to what a hold does.
    expect(text(at(finished, 10 * MIN, { visitor: null, waiting: true }), 'choices')).toBe('Hold: Stewards');
    // What came of an answer is carried on from with a tap.
    expect(text(reactionScreen({ visitor: visitor(), state: state({ work: { sessions: [session(finished)], court: 's1', announcement: null } }) }, FANTASY), 'head')).not.toContain('Tap');
  });

  it('opens the report with a tap while it is unseen, when a tap has nothing else to do', () => {
    const v = (over: Parameters<typeof session>[0], s: Partial<State> = {}): MainView => ({ state: state({ work: { sessions: [session(over)], court: 's1', announcement: null }, ...s }), error: null });
    expect(moves(v(finished))).toEqual({ up: 'approve', down: 'refuse', tap: 'report' });
    expect(moves(v(finished, { waiting: true, visitor: null }))).toEqual({ tap: 'report' });
    expect(moves(v(finished, { visitor: NEWS }))).toEqual({ up: 'carry', down: 'carry', tap: 'carry' });
    expect(moves(v(finished, { over: true, visitor: null }))).toEqual({ tap: 'next' });
    expect(moves({ ...v(finished), error: 'gone' })).toEqual({ tap: 'retry' });
    expect(moves(v({ ...finished, report: report({ seen: true }) }))).toEqual({ up: 'approve', down: 'refuse' });
    expect(moves(v({ ...finished, theme: 'starship' }))).toEqual({ up: 'approve', down: 'refuse' });
    expect(moves(v(finished, { work: { sessions: [session(finished)], court: 's1', announcement: announcement() } }))).toEqual({});
  });

  it('draws only what the glasses\' fonts have', () => {
    expect(lines(at({ activity: 'checking ✓ `app.ts` ► ok' }))[1]).toBe('○ checking • app.ts ▶ ok');
    expect(lines(at({ report: report({ summary: 'All good ✓ ✦', points: [] }) }))[1]).toBe('All good • ◆');
  });

  it('fits the glasses in every state, in every theme: five boxes of words and two pictures', () => {
    const long = { steward: LONG.slice(0, 40), activity: LONG.slice(0, 200), since: 1, plan: { done: 12, total: 30, step: LONG.slice(0, 60) } };
    const sessions = [working, { ...working, plan: PLAN }, { status: 'asking' as const }, { status: 'waiting' as const, activity: '' }, { status: 'ended' as const }, long, finished, { ...long, ...finished, report: report({ summary: LONG.slice(0, 90) }) }];
    for (const t of PACKS) {
      const look = t.looks[0]!;
      const visitors = [
        visitor({ look }),
        visitor({ look, kind: 'seed', name: 'Lady Seraphina Valentina of the Seven Moonlit Rivers', request: LONG, story: { title: 'The Drowned Bell Beneath the Silent Lake', part: 1, of: 4 } }),
        visitor({ kind: 'news', look: t.news_look, approve: [], refuse: [] }),
      ];
      const states: Partial<State>[] = [...visitors.map((v) => ({ visitor: v })), { visitor: null, waiting: true }, { visitor: null, over: true, end: { meter: 'wealth', edge: 'empty' } }];
      for (const over of sessions) {
        for (const s of states) {
          const shown = at(over, 10 * MIN, { ...s, items: [item('second_wind', { name: LONG_NAME }, t)] }, t);
          checkLimits(shown);
          expect([shown.texts.length, shown.images.length]).toEqual([5, 2]);
        }
      }
    }
  });
});

describe('a session\'s report on the glasses', () => {
  /** The report of a session that finished at ten minutes (its report changed by `over`), read at
   * `now`, its `part` in the scroll. */
  const read = (over: Partial<ReportView> = {}, part = 0, now = 14 * MIN, t: ClientPack = FANTASY, s: Parameters<typeof session>[0] = {}) =>
    reportScreen({ session: session({ status: 'waiting', activity: '', report: report(over), ...s }), part, now }, t);
  /** A reply too long for one box, in words that take three bytes a character. */
  const LONG_REPLY = Array.from({ length: 40 }, (_, i) => `Paragraph ${i + 1}: ★ the tests — all of them — pass… “quoted” ● and ─ done.`).join('\n\n');

  it('is read as what a session asks is: a banner, the Steward\'s face small, a title, the report in a bright scroll that takes the swipes, then what the ring does', () => {
    const s = read();
    expect(geometry(s)).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['title', 4, 64, 40, 512, 28],
      ['report', 5, 64, 70, 512, 186],
      ['foot', 6, 0, 260, 576, 28],
      ['face', 2, 4, 40, 52, 52],
    ]);
    expect(box(s, 'report')).toMatchObject({ capture: true, scroll: true, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    expect([box(s, 'foot').capture, box(s, 'foot').level, box(s, 'title').level]).toEqual([undefined, 1, 3]);
    expect(s.images.map((i) => i.picture)).toEqual([{ kind: 'sprite', sprite: FACE, size: 'small' }]);
    // Laid out as what a session asks, open on what it asks.
    const asked = announcementScreen({ announcement: announcement(), cursor: 0, open: true }, FANTASY);
    expect(geometry(s).map(([, ...at]) => at)).toEqual(geometry(asked).map(([, ...at]) => at));
  });

  it('heads it in the theme\'s words with the project; its title says how long ago the work was done, how long it took and the files it changed', () => {
    expect(text(read(), 'banner')).toMatch(/^◆ THE STEWARD REPORTS {3,}notes-app$/);
    expect(text(read({}, 0, 14 * MIN, STARSHIP), 'banner')).toMatch(/^◆ FIRST OFFICER REPORTING {3,}notes-app$/);
    expect(text(read(), 'title')).toMatch(/^◇ Done 4 min ago {3,}6 min · 3 files changed$/);
    expect(text(read({}, 0, 10 * MIN + 30_000), 'title')).toMatch(/^◇ Done just now {3,}6 min · 3 files changed$/);
    expect(text(read({ took: 0, files: 1 }), 'title')).toMatch(/^◇ Done 4 min ago {3,}1 file changed$/);
    expect(text(read({ took: 0, files: 0 }), 'title')).toBe('◇ Done 4 min ago');
  });

  it('says its summary, its other points, then Claude\'s whole reply, every line of it, for the glasses to scroll', () => {
    const lines = text(read(), 'report').split('\n');
    expect(lines).toEqual([
      'The sign-up form checks email addresses.',
      '• Added 4 tests for it; all 58 pass.',
      '• Asks you: should a bad address block sign-up?',
      '────────── The reply ──────────',
      'The sign-up form checks email addresses.',
      '',
      '• Added 4 tests for it; all 58 pass.',
      '• Asks you: should a bad address block sign-up?',
    ]);
    // The reply's heading is a divider, its rules as wide as the scroll leaves them.
    expect(lines[3]).toBe(REPLY_DIVIDER);
    const [w] = roomIn(box(read(), 'report'));
    expect(width(REPLY_DIVIDER)).toBeLessThanOrEqual(w);
    expect(width(REPLY_DIVIDER) + 2 * width('─')).toBeGreaterThan(w);
    // More than the box shows: the glasses scroll it, and the foot says so.
    expect(lines.length * LINE).toBeGreaterThan(roomIn(box(read(), 'report'))[1]);
    expect(text(read(), 'foot')).toMatch(/^▲▼ scroll {3,}Tap: back {3,}Hold: Stewards$/);
    // All of it shown: nothing to scroll.
    const short = read({ points: [], text: '' });
    expect(text(short, 'report')).toBe('The sign-up form checks email addresses.');
    expect(text(short, 'foot')).toMatch(/^Tap: back {3,}Hold: Stewards$/);
    // With nothing else to say, how the work went.
    expect(text(read({ took: 0, files: 1, summary: '', points: [], text: '' }), 'report')).toBe('Done, 1 file changed');
    expect(text(read({}, 0, 14 * MIN, STUB), 'foot')).toMatch(/Holb: Zibbers$/);
  });

  it('breaks a long point under its bullet, and gives the reply without its markdown, in what the glasses\' fonts have', () => {
    const lines = text(read({ summary: '', points: [LONG.slice(0, 90)], text: '## Done\n\n**All** tests pass ✓ in `app.ts`.\n\n```ts\nconst x = 1;\n```\n\n\n\nSee [the docs](http://x.example).' }), 'report').split('\n');
    expect(lines[0]).toMatch(/^• Majesty, /);
    expect(lines[1]).toMatch(/^ {2}\S/);
    expect(lines.slice(lines.indexOf(REPLY_DIVIDER) + 1)).toEqual(['Done', '', 'All tests pass • in app.ts.', '', 'const x = 1;', '', 'See the docs.']);
  });

  it('gives a reply too long for one box in parts, each under 999 bytes, each but the last ending on the way to the next, and each after the first starting with the last line of the one before', () => {
    const s = session({ status: 'waiting', report: report({ text: LONG_REPLY }) });
    const parts = reportParts(s).map((p) => p.split('\n'));
    expect(parts.length).toBeGreaterThan(2);
    for (const p of parts) expect(new TextEncoder().encode(p.join('\n')).length).toBeLessThan(999);
    parts.slice(0, -1).forEach((p, i) => expect(p.at(-1)).toBe(`─── ▼ on to part ${i + 2} of ${parts.length} ───`));
    expect(parts.at(-1)!.some((l) => l.startsWith('Paragraph 40: '))).toBe(true);
    expect(parts.at(-1)!.some((l) => l.startsWith('─── '))).toBe(false);
    parts.slice(1).forEach((p, i) => expect(p[0]).toBe(parts[i]!.at(-2)));
    // Together, every line once, in order.
    const all = parts.flatMap((p, i) => p.slice(i ? 1 : 0, i < parts.length - 1 ? -1 : undefined));
    expect(all[0]).toBe('The sign-up form checks email addresses.');
    expect(all.filter((l) => l.startsWith('Paragraph ')).map((l) => Number(/^Paragraph (\d+)/.exec(l)![1]))).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
    // Each part on the same page: only the scroll's words, and which part the banner says, change.
    const screens = parts.map((_, part) => reportScreen({ session: s, part, now: 0 }, FANTASY));
    for (const x of screens) expect(sameLayout(screens[0]!, x)).toBe(true);
    expect(screens.map((x) => text(x, 'report'))).toEqual(parts.map((p) => p.join('\n')));
    expect(screens.map((x) => text(x, 'banner').replace(/^.* · /, ''))).toEqual(parts.map((_, i) => `part ${i + 1} of ${parts.length}`));
    expect(text(screens[0]!, 'banner')).toMatch(/^◆ THE STEWARD REPORTS {3,}notes-app · part 1 of \d$/);
    expect(text(screens.at(-1)!, 'foot')).toMatch(/^▲▼ scroll {3,}Tap: back/);
    expect(reportScreen({ session: s, part: 99, now: 0 }, FANTASY)).toEqual(screens.at(-1));
    expect(reportParts(session({ report: report() }))).toHaveLength(1);
  });

  it('fits the glasses in every theme, every part of it', () => {
    const long = LONG.slice(0, 120);
    for (const t of PACKS) {
      for (const over of [{}, { text: LONG_REPLY }, { summary: long, points: [long, long, long, long, long], text: LONG }, { summary: '', points: [], text: '', took: 0, files: 0 }, { took: 99 * 86_400_000, files: 9999 }]) {
        const s = session({ status: 'waiting', steward: long, office: long, project: long, report: report(over) });
        reportParts(s).forEach((_, part) => {
          const shown = reportScreen({ session: s, part, now: 9e12 }, t);
          checkLimits(shown);
          expect([shown.texts.length, shown.images.length]).toEqual([4, 1]);
        });
      }
    }
  });
});

describe('a Steward\'s report to court, on the main screen', () => {
  /** A Steward's report from session s1, as the server brings it. */
  const REPORT = visitor({ id: 'v9', kind: 'news', name: 'Steward Bartholomew', look: 'elder', request: 'Word from Steward Bartholomew: running npm test.', approve: [], refuse: [], written: false, steward: 's1' });
  /** The main screen with the report (changed by `v`) before the ruler, the court open for s1
   * (changed by `over`), in a state changed by `s`, under `t`. */
  const at = (v: Partial<VisitorView> = {}, over: Parameters<typeof session>[0] = {}, s: Partial<State> = {}, t: ClientPack = FANTASY) =>
    mainScreen({ state: state({ visitor: { ...REPORT, look: t.news_look, ...v }, work: { sessions: [session({ theme: t.id, steward: 'Bartholomew', ...over })], court: 's1', announcement: null }, ...s }, t), error: null, now: 10 * MIN }, t);
  const names = (s: Screen) => [...s.texts, ...s.images].map((b) => b.name);
  /** The end of a session's turn, open on what it said. */
  const turn = announcementScreen({ announcement: announcement({ kind: 'turn', heading: 'THE STEWARD REPORTS', label: '', text: 'The site is built.', options: ['Carry on', 'The work is done'], notes: ['', ''], blocking: false }), cursor: 0, open: true }, FANTASY);

  it('is read as what a session asks is, the court\'s interface cleared away: a banner, the Steward\'s face, their name, their words in the scroll, and what the ring does', () => {
    const s = at();
    expect(geometry(s)).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['title', 4, 64, 40, 512, 28],
      ['said', 5, 64, 70, 512, 186],
      ['foot', 6, 0, 260, 576, 28],
      ['face', 2, 4, 40, 52, 52],
    ]);
    // No head, meters, plea or bubble.
    for (const gone of ['head', 'who', 'plea', 'choices', 'bubble', 'portrait', 'bars']) expect(names(s)).not.toContain(gone);
    // Where the end of a turn has them, and framed alike.
    expect(geometry(s)).toEqual(geometry(turn));
    for (const name of ['banner', 'said']) expect(box(s, name).border).toEqual(box(turn, name).border);

    expect(text(s, 'banner')).toMatch(/^◆ THE STEWARD REPORTS {3,}notes-app$/);
    expect(s.images.map((i) => i.picture)).toEqual([{ kind: 'sprite', sprite: FACE, size: 'small' }]);
    expect([text(s, 'title'), box(s, 'title').level]).toEqual(['◇ Steward Bartholomew', 3]);
    expect(text(s, 'said').split('\n')).toEqual(['○ Now: running the tests', '“Word from Steward Bartholomew: running npm test.”']);
    // The scroll takes the ring, so the swipes scroll it.
    expect(box(s, 'said')).toMatchObject({ capture: true, scroll: true, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    expect(text(s, 'foot')).toMatch(/^Tap: Carry on {3,}Hold: Stewards$/);
    expect([box(s, 'foot').level, box(s, 'foot').capture]).toEqual([1, undefined]);
    expect(s.art).toEqual({ hash: FANTASY.hash, art: FANTASY.art });
  });

  /** A line with its two sides run together, the gap between them marked. */
  const spaced = (line: string) => line.replace(/(?<=\S) {3,}(?=\S)/g, ' … ');
  /** At work since four minutes in (it is ten now), on step 3 of 7, running npm test; before
   * that, changing order.ts two minutes ago, reading menu.ts four, searching the code five, and
   * thinking six. */
  const BUSY = {
    since: 4 * MIN,
    activity: 'running npm test',
    plan: { done: 2, total: 7, step: 'Fixing the order form' },
    trail: [
      { what: 'running npm test', at: 9.5 * MIN },
      { what: 'changing order.ts', at: 8 * MIN },
      { what: 'reading menu.ts', at: 6 * MIN },
      { what: 'searching the code', at: 5 * MIN },
      { what: 'thinking', at: 4 * MIN },
    ],
  };

  it('says how long its session has been at work; in the scroll, how far through its plan it is, the step under way, what it is doing and what it did before, then the Steward\'s words', () => {
    const s = at({}, BUSY);
    expect(text(s, 'title')).toMatch(/^◇ Steward Bartholomew {3,}at work 6 min$/);
    const lines = text(s, 'said').split('\n');
    expect(lines.map(spaced)).toEqual([
      '■ ■ ▶ □ □ □ □ … step 3 of 7',
      'Fixing the order form',
      '○ Now: running npm test',
      'Before: changing order.ts · 2 min ago',
      'reading menu.ts · 4 min ago',
      'searching the code · 5 min ago',
      '“Word from Steward Bartholomew: running npm test.”',
    ]);
    // The track at the left and the step at the right, across the scroll.
    const [w, h] = roomIn(box(s, 'said'));
    expect(width(lines[0]!)).toBeGreaterThan(w - width('  '));
    // As much of what it did before as is in view: the Steward's words just past it, for the swipes.
    expect(lines.indexOf('“Word from Steward Bartholomew: running npm test.”')).toBe(Math.floor(h / LINE));
    expect(text(s, 'foot')).toMatch(/^▲▼ scroll {3,}Tap: Carry on {3,}Hold: Stewards$/);
    // Each report on the same page as ever: only words change.
    expect(sameLayout(at(), s)).toBe(true);
  });

  it('marks each step of the plan, done, under way and ahead; with more than the line holds, says which alone', () => {
    const said = (plan: { done: number; total: number; step: string } | null, over: Parameters<typeof session>[0] = {}) => text(at({}, { ...BUSY, plan, ...over }), 'said').split('\n');
    expect(spaced(said({ done: 0, total: 3, step: 'Read the code' })[0]!)).toBe('▶ □ □ … step 1 of 3');
    // All done: the last step, every mark filled, and no step named.
    expect(said({ done: 3, total: 3, step: '' }).slice(0, 2).map(spaced)).toEqual(['■ ■ ■ … step 3 of 3', '○ Now: running npm test']);
    expect(said({ done: 11, total: 40, step: 'Read the code' })[0]).toBe('Step 12 of 40');
    // A step too long for a line goes on to the next.
    const long = said({ done: 2, total: 7, step: LONG.slice(0, 100) });
    expect([long[1], long[2]]).toEqual([expect.stringMatching(/^Majesty, /), expect.stringMatching(/^\S/)]);
    // No plan: what it is doing, then all it did before, and the Steward's words in view.
    const planless = at({}, { ...BUSY, plan: null });
    expect(text(planless, 'said').split('\n')).toEqual([
      '○ Now: running npm test',
      'Before: changing order.ts · 2 min ago',
      'reading menu.ts · 4 min ago',
      'searching the code · 5 min ago',
      'thinking · 6 min ago',
      '“Word from Steward Bartholomew: running npm test.”',
    ]);
    expect(text(planless, 'foot')).toMatch(/^Tap: Carry on {3,}Hold: Stewards$/);
    // What it did before, cut to its line, keeps how long ago.
    expect(said(null, { trail: [BUSY.trail[0]!, { what: LONG, at: 8 * MIN }] })[1]).toMatch(/^Before: Majesty, .*… · 2 min ago$/);
  });

  it('says its session is at work only while it is, and how long ago only with a clock to tell by', () => {
    // Its turn over: not at work; what it is doing in plain words, and the last thing it did before.
    const waiting = at({}, { ...BUSY, plan: null, status: 'waiting', activity: '' });
    expect(text(waiting, 'title')).toBe('◇ Steward Bartholomew');
    expect(text(waiting, 'said').split('\n').slice(0, 2)).toEqual(['○ Now: waiting on you', 'Before: running npm test · just now']);
    // Asking you on the way: still at work.
    expect(text(at({}, { ...BUSY, status: 'asking', activity: '' }), 'title')).toMatch(/ {3,}at work 6 min$/);
    // No clock to tell by.
    const timeless = mainScreen({ state: state({ visitor: REPORT, work: { sessions: [session({ steward: 'Bartholomew', ...BUSY, plan: null })], court: 's1', announcement: null } }), error: null }, FANTASY);
    expect(text(timeless, 'title')).toBe('◇ Steward Bartholomew');
    expect(text(timeless, 'said').split('\n')[1]).toBe('Before: changing order.ts');
  });

  it('is carried on by a tap alone: the swipes scroll its words', () => {
    const v: MainView = { state: state({ visitor: REPORT, work: { sessions: [session()], court: 's1', announcement: null } }), error: null };
    expect(moves(v)).toEqual({ tap: 'carry' });
    // Even with the court's report unseen: a tap carries the report to court on, and the foot says so.
    const done = at({}, { status: 'waiting', activity: '', report: report() });
    expect(text(done, 'foot')).toMatch(/^Tap: Carry on {3,}Hold: Stewards$/);
    expect(names(done)).not.toContain('bubble');
    // Other news is carried on by any of them, as ever.
    expect(moves({ ...v, state: state({ visitor: NEWS }) })).toEqual({ up: 'carry', down: 'carry', tap: 'carry' });
  });

  it('speaks in the theme\'s words: what it is, the way on and what a hold opens', () => {
    const ship = at({}, { office: 'First Officer', steward: 'Vance' }, {}, STARSHIP);
    expect(text(ship, 'banner')).toMatch(/^◆ FIRST OFFICER REPORTING {3,}notes-app$/);
    expect(text(ship, 'title')).toBe('◇ First Officer Vance');
    expect(text(ship, 'foot')).toMatch(/^Tap: As you were {3,}Hold: Officers$/);
    expect(text(at({}, {}, {}, STUB), 'foot')).toMatch(/Holb: Zibbers$/);
  });

  it('with its session not known (a report kept from before) or gone, shows the visitor\'s own portrait, small, and name, and no project', () => {
    const portrait = { kind: 'sprite', sprite: portraitOf(FANTASY.art, 'herald'), size: 'small' };
    for (const s of [at({ steward: '' }), at({ steward: 's9' })]) {
      expect(text(s, 'banner')).toBe('◆ THE STEWARD REPORTS');
      expect(s.images.map((i) => [i.name, i.picture])).toEqual([['face', portrait]]);
      expect(text(s, 'title')).toBe('◇ Steward Bartholomew');
      expect(geometry(s)).toEqual(geometry(at()));
      // Their words alone, as ever.
      expect(text(s, 'said')).toBe('“Word from Steward Bartholomew: running npm test.”');
      expect(text(s, 'foot')).toBe(text(at(), 'foot'));
    }
    // A session that sent no face: the visitor's portrait.
    expect(at({}, { face: [] }).images[0]!.picture).toEqual(portrait);
  });

  it('holds words too long for the screen in full for the glasses to scroll, and says so; cuts only what is more than a box takes, marked', () => {
    const long = at({ request: LONG });
    expect(words(long, 'said')).toBe(`○ Now: running the tests “${LONG.trim()}”`);
    expect(lineCount(text(long, 'said'), roomIn(box(long, 'said'))[0]) * LINE).toBeGreaterThan(roomIn(box(long, 'said'))[1]);
    expect(text(long, 'foot')).toMatch(/^▲▼ scroll {3,}Tap: Carry on {3,}Hold: Stewards$/);
    const heavy = at({ request: '★ ● … ─ • “quoted” — '.repeat(120) });
    expect(new TextEncoder().encode(text(heavy, 'said')).length).toBeLessThan(999);
    expect(text(heavy, 'said').endsWith('…')).toBe(true);
    expect(words(at({ request: 'Word from Steward Bartholomew: checking ✓ `app.ts`\n\n  ok' }), 'said')).toBe('○ Now: running the tests “Word from Steward Bartholomew: checking • app.ts ok”');
    // What the session did, in what the glasses' fonts have.
    expect(text(at({}, { activity: 'checking ✓ `app.ts` ► ok', trail: [{ what: 'reading ✓ notes', at: 0 }] }), 'said').split('\n').slice(0, 2)).toEqual(['○ Now: checking • app.ts ▶ ok', 'Before: reading • notes · 10 min ago']);
  });

  it('is a new page from a visitor and back; from one report to another, the same page with new words and face', () => {
    const court = at({ ...visitor(), steward: null });
    expect(sameLayout(court, at())).toBe(false);
    expect(sameLayout(at(), court)).toBe(false);
    const next = at({ id: 'v10', request: 'Word from Steward Bartholomew: writing the notes.' }, { face: CREST });
    expect(sameLayout(at(), next)).toBe(true);
    expect(next.images[0]!.picture).toEqual({ kind: 'sprite', sprite: CREST, size: 'small' });
  });

  it('leaves other news as it was: the herald, a war dispatch, and a report from a server that names no session', () => {
    const herald = mainScreen(view({ state: state({ visitor: NEWS }) }), FANTASY);
    expect(geometry(herald)).toEqual(geometry(mainScreen(view(), FANTASY)));
    expect(text(herald, 'who').split('\n')[0]).toBe('NEWS FROM THE REALM');
    expect(text(herald, 'choices')).toBe('Tap: Carry on     Hold: Stewards');
    const war = mainScreen(view({ state: state({ visitor: visitor({ kind: 'news', look: ASHEN.news_look, approve: [], refuse: [] }) }, ASHEN) }, ASHEN), ASHEN);
    expect(text(war, 'who').split('\n')[0]).toBe('WAR DISPATCH');
    expect(text(war, 'choices')).toBe('Tap: It is willed     Hold: Scribes');
    const { steward: _, ...older } = REPORT;
    const before = mainScreen(view({ state: state({ visitor: older as VisitorView }) }), FANTASY);
    expect(geometry(before)).toEqual(geometry(herald));
    expect(text(before, 'plea')).toBe('Word from Steward Bartholomew: running npm test.');
    // Out of reach, the main screen says so, as ever.
    expect(geometry(mainScreen({ ...view({ state: state({ visitor: REPORT }) }), error: 'gone' }, FANTASY))).toEqual(geometry(herald));
  });

  it('fits the glasses in every theme, its session found or not, at its longest: four boxes of words and a picture, each under 999 bytes', () => {
    const long = LONG.slice(0, 120);
    const heavy = '★ ● … ─ • “quoted” — '.repeat(120);
    for (const t of PACKS) {
      const cases: [Partial<VisitorView>, Parameters<typeof session>[0]][] = [
        [{}, {}],
        [{ steward: '' }, {}],
        [{ request: LONG.repeat(3) }, { steward: long, office: long, project: long, plan: { done: 98, total: 99, step: long } }],
        [{ request: heavy, name: heavy.slice(0, 60), steward: '' }, {}],
        [{ request: heavy }, { steward: heavy.slice(0, 40), office: heavy.slice(0, 40), project: heavy.slice(0, 60), face: [] }],
        [{ request: '', name: '' }, { steward: '', office: '', project: '' }],
        // At work for days, on a long plan, with a long trail.
        [{ request: LONG.repeat(3) }, { ...BUSY, since: 1, steward: long, office: long, activity: long, plan: { done: 0, total: 14, step: long }, trail: Array.from({ length: 6 }, (_, i) => ({ what: long, at: i })) }],
        [{ request: heavy }, { ...BUSY, since: 1, activity: heavy.slice(0, 200), plan: { done: 3, total: 9, step: heavy.slice(0, 200) }, trail: Array.from({ length: 6 }, () => ({ what: heavy.slice(0, 100), at: 1 })) }],
        [{}, { ...BUSY, status: 'waiting', activity: '', plan: { done: 99, total: 99, step: '' } }],
      ];
      for (const [v, over] of cases) {
        const s = at(v, over, { items: [item('second_wind', { name: LONG_NAME }, t)] }, t);
        checkLimits(s);
        expect([s.texts.length, s.images.length]).toEqual([4, 1]);
        for (const b of s.texts) expect(new TextEncoder().encode(b.content).length, b.name).toBeLessThan(999);
      }
    }
  });
});

describe('every box of words', () => {
  it('stays under 999 bytes of UTF-8, the most the glasses take, on every screen in every theme, at its longest', () => {
    /** Words of three bytes a character, as long as a screen could be given. */
    const heavy = '★ ● … ─ • “quoted” — '.repeat(120);
    const shown: Screen[] = [];
    for (const t of PACKS) {
      const s = session({ steward: heavy.slice(0, 40), office: heavy.slice(0, 40), project: heavy.slice(0, 60), activity: heavy, since: 1, plan: { done: 1, total: 9, step: heavy.slice(0, 60) } });
      const done = { ...s, status: 'waiting' as const, report: report({ summary: heavy.slice(0, 90), points: Array.from({ length: 5 }, () => heavy.slice(0, 90)), text: heavy.slice(0, 2000) }) };
      const look = t.looks[0]!;
      const v = visitor({ look, kind: 'seed', name: heavy.slice(0, 60), request: heavy, story: { title: heavy.slice(0, 40), part: 1, of: 4 } });
      for (const court of [s, done]) shown.push(mainScreen({ state: state({ visitor: v, work: { sessions: [court], court: 's1', announcement: null } }, t), error: null, now: 1e12 }, t));
      reportParts(done).forEach((_, part) => shown.push(reportScreen({ session: done, part, now: 1e12 }, t)));
      const asked = announcement({ heading: heavy.slice(0, 60), project: heavy.slice(0, 60), label: heavy.slice(0, 60), text: heavy.repeat(2), options: [heavy, heavy, heavy, heavy], notes: [heavy, heavy, heavy, heavy], steward: heavy.slice(0, 40), office: heavy.slice(0, 40) });
      for (const cursor of [0, 3, 5]) for (const over of [{}, { open: true }, { chosen: 3 }, { chosen: 3, open: true }]) shown.push(announcementScreen({ announcement: asked, cursor, ...over }, t));
      shown.push(arrivalScreen(asked, t));
      shown.push(sessionsScreen({ work: { sessions: Array.from({ length: 6 }, (_, i) => ({ ...s, id: `s${i}` })), court: 's1', announcement: null }, cursor: 0 }, t));
      const c = chronicle({
        facts: Array.from({ length: 12 }, () => heavy.slice(0, 200)),
        items: (['ward', 'steady_power', 'second_wind', 'keepsake'] as const).map((kind) => item(kind, { name: heavy.slice(0, 40), about: heavy.slice(0, 120) }, t)),
        stories: chronicle().stories.map((st) => ({ ...st, title: heavy.slice(0, 40), premise: heavy.slice(0, 200), people: [heavy.slice(0, 40), heavy.slice(0, 40)], ending: st.ending && heavy.slice(0, 150), entries: st.entries.map((e) => ({ ...e, outcome: heavy.slice(0, 150) })) })),
        majors: Array.from({ length: 12 }, () => ({ title: heavy.slice(0, 40), epithet: heavy.slice(0, 40), ending: 'won' as const, reign: 1 })),
      }, t);
      chroniclePlaces(c, t).forEach((place) => shown.push(chronicleScreen({ chronicle: c, error: null, ...place }, t)));
    }
    const over = shown.flatMap((s) => s.texts).filter((t) => new TextEncoder().encode(t.content).length >= 999);
    expect(over.map((t) => t.name)).toEqual([]);
    expect(shown.length).toBeGreaterThan(50);
  });
});

describe('what a session needs from you, on the glasses', () => {
  /** What a session asks (changed by `over`), its cursor at `cursor`, `chosen` chosen, and open or not. */
  const asked = (over: Parameters<typeof announcement>[0] = {}, at: Omit<Asked, 'announcement'> = { cursor: 0 }, t: ClientPack = FANTASY) => announcementScreen({ announcement: announcement(over), ...at }, t);
  /** Open to read: what is asked (0), or a response (1 on). */
  const opened = (over: Parameters<typeof announcement>[0] = {}, cursor = 0, chosen: number | null = null, t: ClientPack = FANTASY) => asked(over, { cursor, chosen, open: true }, t);
  /** The list, the cursor on what is asked (0), a response (1 on), or Confirm. */
  const listed = (over: Parameters<typeof announcement>[0] = {}, cursor = 0, chosen: number | null = null, t: ClientPack = FANTASY) => asked(over, { cursor, chosen }, t);
  const leave = { kind: 'permission' as const, heading: 'THE STEWARD ASKS YOUR LEAVE', label: '', text: 'Run: npm install --save-dev vitest', options: ['Grant leave', 'Refuse leave'], notes: ['', ''] };
  const turn = { kind: 'turn' as const, heading: 'THE STEWARD REPORTS', label: '', text: 'The site is built. All 12 tests pass.', options: ['Carry on', 'The work is done'], notes: ['', 'ends this reign with honour'], blocking: false };
  /** The response rows shown. */
  const rows = (s: Screen) => s.texts.filter((t) => t.name.startsWith('response'));
  /** The box that takes the ring. */
  const ring = (s: Screen) => s.texts.find((t) => t.capture)?.name;
  /** What a long question asks: more than its scroll shows at once. */
  const READ = 'Which look should the menu page have? The home page uses cream paper and a hand-drawn logo, the order form is plain, and the owner wants the menu to feel like the shop itself, warm and a little old-fashioned, with the prices easy to read from across the counter. The photos are of uneven quality, some taken on a phone in poor light, so the menu must not lean on them.';
  /** What a response means, as long as Claude may say it: too long for its row. */
  const NOTE = 'One file beside the app with nothing else to run; it lasts through a restart, though it is slower under heavy writes.';

  it('opens on what it asks: a banner, the Steward\'s face small at the left, a title, and the session\'s words in a bright scroll that takes the ring', () => {
    const s = opened();
    expect(geometry(s)).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['title', 4, 64, 40, 512, 28],
      ['said', 5, 64, 70, 512, 186],
      ['foot', 6, 0, 260, 576, 28],
      ['face', 2, 4, 40, 52, 52],
    ]);
    const banner = text(s, 'banner');
    expect(banner).toMatch(/^◆ THE STEWARD SEEKS AN AUDIENCE {3,}notes-app$/);
    // The project at the banner's right.
    expect(width(banner)).toBeGreaterThan(roomIn(box(s, 'banner'))[0] - width(' '));
    expect(box(s, 'banner').border).toEqual({ width: 1, level: 2, radius: 8, pad: 3 });
    expect(s.images.map((i) => [i.name, i.picture])).toEqual([['face', { kind: 'sprite', sprite: FACE, size: 'small' }]]);
    expect([text(s, 'title'), box(s, 'title').level]).toEqual([expect.stringMatching(/^◇ Prompt · Cache {3,}● Claude is waiting$/), 3]);
    expect(text(s, 'said')).toBe('“Which database should the cache use?”');
    expect(box(s, 'said')).toMatchObject({ capture: true, scroll: true, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    expect(ring(s)).toBe('said');
    // Nothing chosen yet: a tap goes to the responses. All of it shown: nothing to scroll.
    expect(text(s, 'foot')).toMatch(/^Tap: to the responses {3,}Hold: at the keyboard$/);
    expect([box(s, 'foot').level, box(s, 'foot').capture]).toEqual([1, undefined]);
  });

  it('titles each kind in plain words, in the banner the words of the session\'s own theme: a question\'s prompt and its label, leave\'s request, a turn\'s report', () => {
    expect(text(opened(leave), 'banner')).toMatch(/^◆ THE STEWARD ASKS YOUR LEAVE {3,}notes-app$/);
    expect(text(opened(leave), 'title')).toMatch(/^◇ Request · what it asks to do {3,}● Claude is waiting$/);
    // What a tool would do is no one's words: not quoted.
    expect(text(opened(leave), 'said')).toBe('Run: npm install --save-dev vitest');
    expect(text(opened(turn), 'banner')).toMatch(/^◆ THE STEWARD REPORTS {3,}notes-app$/);
    // A turn waits for nothing, and says nothing of waiting; a hold carries on.
    expect(text(opened(turn), 'title')).toBe('◇ Report');
    expect(text(opened(turn), 'said')).toBe('“The site is built. All 12 tests pass.”');
    expect(text(opened(turn), 'foot')).toMatch(/^Tap: to the responses {3,}Hold: carry on$/);
    expect(text(opened({ heading: 'FIRST OFFICER ON THE LINE', office: 'First Officer', steward: 'Vance' }, 0, null, STUB), 'banner')).toMatch(/^◆ FIRST OFFICER ON THE LINE {3,}notes-app$/);
    // A question with no label; its words as they were said, on as few lines as they will go.
    const plain = opened({ label: '', text: 'Done.\n\n  - tests pass\n  - lint is clean' });
    expect(text(plain, 'title')).toMatch(/^◇ Prompt {3,}● Claude is waiting$/);
    expect(text(plain, 'said')).toBe('“Done. - tests pass - lint is clean”');
  });

  it('holds a long prompt in full for the glasses to scroll, and says the swipes scroll it', () => {
    const s = opened({ text: READ });
    const lines = text(s, 'said').split('\n');
    expect(lines.join(' ')).toBe(`“${READ}”`);
    expect(lines.length * LINE).toBeGreaterThan(roomIn(box(s, 'said'))[1]);
    expect(text(s, 'foot')).toMatch(/^▲▼ scroll {3,}Tap: to the responses {3,}Hold: at the keyboard$/);
  });

  it('lists what is asked in two lines, a row for each response with what it means, and Confirm, dim until a response is chosen', () => {
    const s = listed();
    expect(geometry(s)).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['prompt', 3, 64, 40, 512, 62],
      ['response1', 7, 64, 106, 512, 28],
      ['response2', 8, 64, 134, 512, 28],
      ['response3', 9, 64, 162, 512, 28],
      ['confirm', 11, 64, 220, 512, 36],
      ['foot', 6, 0, 260, 576, 28],
      ['face', 2, 4, 40, 52, 52],
    ]);
    expect([words(s, 'prompt'), box(s, 'prompt').level, box(s, 'prompt').border]).toEqual(['▶ ◇ Prompt · Cache · “Which database should the cache use?”', 4, { width: 1, level: 2, radius: 10, pad: 3 }]);
    expect(rows(s).map((r) => [r.content, r.level])).toEqual([['     ○ Redis', 2], ['     ○ SQLite · One file, nothing else to run', 2], ['     ○ Keep it in memory', 2]]);
    expect(width('     ')).toBe(width('▶ '));
    expect(box(s, 'confirm')).toMatchObject({ content: '     □ Confirm · choose a response first', level: 1, border: { width: 1, level: 2, radius: 10, pad: 3 } });
    // The foot takes the ring: it never runs over, so every swipe reaches the app.
    expect(text(s, 'foot')).toMatch(/^▲▼ move {3,}Tap: read it {3,}Hold: at the keyboard$/);
    expect([box(s, 'foot').level, ring(s)]).toEqual([1, 'foot']);
    expect(s.images).toEqual(opened().images);
    // The other kinds: what is asked named for what it is.
    expect(text(listed(leave), 'prompt')).toBe('▶ ◇ Request · Run: npm install --save-dev vitest');
    expect(text(listed(turn), 'prompt')).toBe('▶ ◇ Report · “The site is built. All 12 tests pass.”');
    expect(rows(listed(turn)).map((r) => r.content)).toEqual(['     ○ Carry on', '     ○ The work is done · ends this reign with honour']);
    expect(text(listed(turn), 'foot')).toMatch(/Hold: carry on$/);
    // Long words cut to the two lines, marked.
    expect(text(listed({ text: READ }), 'prompt').split('\n')).toHaveLength(2);
    expect(text(listed({ text: READ }), 'prompt').endsWith('…')).toBe(true);
  });

  it('marks the cursor\'s line and makes it brightest, a response chosen a step brighter than the rest, and Confirm saying which', () => {
    const s = listed({}, 2, 0);
    expect([words(s, 'prompt'), box(s, 'prompt').level]).toEqual(['◇ Prompt · Cache · “Which database should the cache use?”', 3]);
    expect(rows(s).map((r) => [r.content, r.level])).toEqual([['     ● Redis', 3], ['▶ ○ SQLite · One file, nothing else to run', 4], ['     ○ Keep it in memory', 2]]);
    expect([text(s, 'confirm'), box(s, 'confirm').level]).toEqual(['     ■ Confirm response 1: Redis', 3]);
    // A response shown whole is just chosen.
    expect(text(s, 'foot')).toMatch(/^▲▼ move {3,}Tap: choose it {3,}Hold: at the keyboard$/);
    const confirming = listed({}, 4, 1);
    expect([text(confirming, 'confirm'), box(confirming, 'confirm').level]).toEqual(['▶ ■ Confirm response 2: SQLite', 4]);
    expect(text(confirming, 'foot')).toMatch(/^▲▼ move {3,}Tap: send this response {3,}Hold: at the keyboard$/);
    // Nothing chosen: Confirm sends nothing, and the foot says no tap.
    const none = listed({}, 4);
    expect([text(none, 'confirm'), box(none, 'confirm').level]).toEqual(['▶ □ Confirm · choose a response first', 4]);
    expect(text(none, 'foot')).toMatch(/^▲▼ move {3,}Hold: at the keyboard$/);
    expect(listed({}, 99, 0)).toEqual(listed({}, 4, 0));
    // Leave granted, the cursor on Confirm.
    expect(text(listed(leave, 3, 0), 'confirm')).toBe('▶ ■ Confirm response 1: Grant leave');
  });

  it('moves the cursor and chooses by words and brightness alone: the same boxes, and no picture sent again', () => {
    const screens = [0, 1, 2, 3, 4].flatMap((cursor) => [null, 0, 1, 2].map((chosen) => listed({}, cursor, chosen)));
    for (const s of screens) {
      expect(sameLayout(screens[0]!, s)).toBe(true);
      expect(s.images).toEqual(screens[0]!.images);
    }
    const changed = (a: Screen, b: Screen) => a.texts.filter((t, i) => t.content !== b.texts[i]!.content || t.level !== b.texts[i]!.level).map((t) => t.name);
    expect(changed(listed({}, 1), listed({}, 2))).toEqual(['response1', 'response2']);
    expect(changed(listed({}, 0), listed({}, 1))).toEqual(['prompt', 'response1', 'foot']);
    expect(changed(listed({}, 2), listed({}, 2, 1))).toEqual(['response2', 'confirm']);
    expect(changed(listed({}, 2, 0), listed({}, 2, 1))).toEqual(['response1', 'response2', 'confirm']);
    // Another announcement with as many responses, from another Steward: laid out alike, so only
    // the words and the face change.
    expect(sameLayout(screens[0]!, listed({ id: 'a2', steward: 'Vance', office: 'First Officer', face: CREST, text: LONG }))).toBe(true);
    expect(sameLayout(listed(leave), listed(turn))).toBe(true);
    expect(sameLayout(screens[0]!, listed(leave))).toBe(false);
    // Opening and closing are new pages.
    expect(sameLayout(listed(), opened())).toBe(false);
    expect(sameLayout(opened(), opened({}, 2, 1))).toBe(false);
    expect(sameLayout(opened({}, 1, 0), opened({}, 3, 2))).toBe(true);
  });

  it('cuts a response\'s row to the line, marked, and says a tap reads it and chooses it; one shown whole a tap just chooses', () => {
    const notes = ['', NOTE, ''];
    expect(NOTE.length).toBeLessThanOrEqual(120);
    const s = listed({ notes }, 2);
    expect(rows(s)[1]!.content).toMatch(/^▶ ○ SQLite · One file beside the app .*…$/);
    expect(text(s, 'foot')).toMatch(/^▲▼ move {3,}Tap: read it and choose it {3,}Hold: at the keyboard$/);
    expect([0, 1, 2].map((i) => responseWhole(announcement({ notes }), i))).toEqual([true, false, true]);
    expect([0, 1, 2].map((i) => responseWhole(announcement(), i))).toEqual([true, true, true]);
    expect(responseWhole(announcement({ options: ['Redis', LONG.slice(0, 120)] }), 1)).toBe(false);
  });

  it('opens a response to read in full: what is asked above it in its two lines, its place and label and that it is chosen, then what it means in the scroll', () => {
    const s = opened({ notes: ['', NOTE, ''] }, 2, 1);
    expect(geometry(s)).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['prompt', 3, 64, 40, 512, 62],
      ['title', 4, 64, 106, 512, 28],
      ['said', 5, 64, 136, 512, 120],
      ['foot', 6, 0, 260, 576, 28],
      ['face', 2, 4, 40, 52, 52],
    ]);
    // What is asked as the list has it, the cursor on the response.
    expect(box(s, 'prompt')).toEqual(box(listed({}, 2), 'prompt'));
    expect([text(s, 'title'), box(s, 'title').level]).toEqual([expect.stringMatching(/^● Response 2 of 3 · SQLite {3,}chosen$/), 4]);
    expect(words(s, 'said')).toBe(NOTE);
    expect(box(s, 'said')).toMatchObject({ capture: true, scroll: true, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    expect(ring(s)).toBe('said');
    expect(text(s, 'foot')).toMatch(/^Tap: back to the list {3,}Hold: at the keyboard$/);
    // A label too long for the title is in the scroll in full, before what it means; a response
    // with nothing more said, its label alone.
    const label = 'Keep every cached entry in memory, and write them out to a file when the app closes';
    const long = opened({ options: ['Redis', label], notes: ['', NOTE] }, 2, 1);
    expect(text(long, 'title')).toMatch(/…\s+chosen$/);
    expect(words(long, 'said')).toBe(`${label} ${NOTE}`);
    expect(words(opened({ options: ['Redis', label], notes: ['', ''] }, 2, 1), 'said')).toBe(label);
    // A response not chosen says so.
    expect(text(opened({}, 1), 'title')).toBe('○ Response 1 of 3 · Redis');
    // What is asked, opened again once a response is chosen: a tap goes back to the list.
    expect(text(opened({}, 0, 1), 'foot')).toMatch(/^Tap: back to the list {3,}Hold: at the keyboard$/);
    // Confirm does not open.
    expect(asked({}, { cursor: 4, chosen: 1, open: true })).toEqual(listed({}, 4, 1));
  });

  it('lists four responses at once, all AskUserQuestion has, and with more keeps the cursor\'s among them', () => {
    const four = listed({ options: ['A', 'B', 'C', 'D'], notes: ['', '', '', ''] }, 4, 3);
    expect(geometry(four).filter(([name]) => String(name).startsWith('response') || name === 'confirm')).toEqual([
      ['response1', 7, 64, 106, 512, 28],
      ['response2', 8, 64, 134, 512, 28],
      ['response3', 9, 64, 162, 512, 28],
      ['response4', 10, 64, 190, 512, 28],
      ['confirm', 11, 64, 220, 512, 36],
    ]);
    expect([four.texts.length, four.images.length]).toEqual([8, 1]);
    const options = Array.from({ length: 6 }, (_, i) => `Option ${i + 1}`);
    const notes = options.map(() => '');
    expect(rows(listed({ options, notes }, 6)).map((r) => r.content)).toEqual(['     ○ Option 3', '     ○ Option 4', '     ○ Option 5', '▶ ○ Option 6']);
    expect(rows(listed({ options, notes }, 0)).map((r) => r.content.trim())).toEqual(['○ Option 1', '○ Option 2', '○ Option 3', '○ Option 4']);
    expect(sameLayout(listed({ options, notes }, 0), listed({ options, notes }, 7, 5))).toBe(true);
  });

  it('with nothing to choose from, is open on what it asks, and a hold is the way to answer', () => {
    const none = { options: [], notes: [] };
    const s = listed(none);
    expect(s).toEqual(opened(none));
    expect(ring(s)).toBe('said');
    expect(text(s, 'foot')).toMatch(/^Hold: answer at the keyboard$/);
    expect(rows(s)).toEqual([]);
    expect(text(listed({ ...none, blocking: false }), 'foot')).toBe('Hold: carry on');
  });

  it('fits the glasses in every kind, view and theme, with the longest words and responses: eight boxes of words at most and a face', () => {
    const long = LONG.slice(0, 120);
    const heavy = '★ ● … ─ • “quoted” — '.repeat(40).slice(0, 700);
    for (const t of PACKS) {
      const overs: Parameters<typeof announcement>[0][] = [
        {},
        leave,
        turn,
        { text: LONG.repeat(5), label: long },
        { text: heavy, label: heavy.slice(0, 60) },
        { options: [long, long, long, long], notes: [long, long, long, long] },
        { options: [heavy.slice(0, 120), heavy.slice(0, 120), heavy.slice(0, 120), heavy.slice(0, 120)], notes: [heavy.slice(0, 120), heavy.slice(0, 120), heavy.slice(0, 120), heavy.slice(0, 120)] },
        { options: Array.from({ length: 8 }, () => long), notes: Array.from({ length: 8 }, () => long) },
        { options: [], notes: [] },
        { ...turn, heading: long, project: long, steward: long, office: long },
        { project: '', label: '', heading: '', steward: '', office: '', face: [], crest: [] },
      ];
      for (const over of overs) {
        const n = announcement(over).options.length;
        for (const cursor of [0, 1, n, n + 1]) {
          for (const chosen of [null, 0, n - 1]) {
            for (const open of [false, true]) {
              const s = asked(over, { cursor, chosen, open }, t);
              checkLimits(s);
              expect(s.texts.length).toBeLessThanOrEqual(8);
              expect(s.images).toHaveLength(1);
            }
          }
        }
        checkLimits(arrivalScreen(announcement(over), t));
      }
    }
  });

  it('holds a long prompt and a long note in full, within the bytes the glasses take, marking only what is more than a box takes', () => {
    const plain = 'word '.repeat(140).trim();
    const heavy = '★ ● … ─ • “quoted” — '.repeat(40).slice(0, 700);
    for (const t of PACKS) {
      for (const kind of [{}, leave, turn, { options: [], notes: [] }]) {
        for (const words of [plain, heavy]) {
          const s = opened({ ...kind, text: words }, 0, null, t);
          checkLimits(s);
          for (const b of s.texts) expect(new TextEncoder().encode(b.content).length, b.name).toBeLessThan(999);
        }
      }
    }
    // All 700 characters the server sends, of plain words: every one in the scroll.
    expect(words(opened({ text: plain }), 'said')).toBe(`“${plain}”`);
    // More than a box takes: cut, and marked.
    const cut = text(opened({ text: heavy }), 'said');
    expect(new TextEncoder().encode(cut).length).toBeGreaterThan(900);
    expect(cut.endsWith('…')).toBe(true);
    // A note of the most the server sends, in full.
    const note = heavy.slice(0, 120).trim();
    expect(words(opened({ notes: ['', note, ''] }, 2, 1), 'said')).toBe(note);
  });

  it('first shows its Steward arriving, while the ring is still: framed, their face between their realm\'s crest, what they come for, then who they are', () => {
    const s = arrivalScreen(announcement(), FANTASY);
    expect([s.texts.length, s.images.length]).toEqual([3, 3]);
    expect(box(s, 'frame')).toMatchObject({ frame: true, content: '', border: { width: 2, level: 3, radius: 14, pad: 0 } });
    expect(text(s, 'heading').trim()).toBe('◆ THE STEWARD SEEKS AN AUDIENCE ◆');
    expect([text(s, 'who').trim(), box(s, 'who').level]).toEqual(['Steward Aldric · notes-app', 3]);
    expect(box(s, 'heading').capture).toBe(true);
    // Centred, as are the face and the crests either side of it.
    const startsAt = (b: TextBox, line: string) => b.x + PAD + width(/^ */.exec(line)![0]);
    for (const name of ['heading', 'who']) {
      const b = box(s, name);
      const middle = startsAt(b, b.content) + width(b.content.trim()) / 2;
      expect(Math.abs(middle - SCREEN_W / 2), name).toBeLessThanOrEqual(width(' '));
    }
    expect(s.images.map((i) => [i.name, i.picture])).toEqual([
      ['left-crest', { kind: 'sprite', sprite: CREST, size: 'crest' }],
      ['face', { kind: 'sprite', sprite: FACE, size: 'large' }],
      ['right-crest', { kind: 'sprite', sprite: CREST, size: 'crest' }],
    ]);
    const [left, face, right] = s.images as [AnyBox, AnyBox, AnyBox];
    expect(face.x + face.w / 2).toBe(SCREEN_W / 2);
    expect(left.x + left.w / 2 + right.x + right.w / 2).toBe(SCREEN_W);
    // Everything inside the frame, which is behind it.
    for (const b of [...s.texts.slice(1), ...s.images]) expect(framed(s.texts[0]!, b), b.name).toBe(true);
    expect(sameLayout(s, opened())).toBe(false);
    expect(text(arrivalScreen(announcement(leave), FANTASY), 'heading').trim()).toBe('◆ THE STEWARD ASKS YOUR LEAVE ◆');
  });

  it('holds the game: no gesture answers a visitor while one is asked', () => {
    expect(moves(view({ state: state({ work: { sessions: [], court: null, announcement: announcement() } }) }))).toEqual({});
    expect(moves(view({ state: state({ over: true, work: { sessions: [], court: null, announcement: announcement() } }) }))).toEqual({});
  });
});

describe('your own words, on the glasses', () => {
  /** What a session asks that may be answered in your own words (changed by `over`), with a
   * microphone to hear them, where `at` says. */
  const spoken = (over: Parameters<typeof announcement>[0] = {}, at: Omit<Asked, 'announcement'> = { cursor: 0 }, t: ClientPack = FANTASY) =>
    announcementScreen({ announcement: announcement({ speak: true, ...over }), mic: true, ...at }, t);
  const turn = { kind: 'turn' as const, heading: 'THE STEWARD REPORTS', label: '', text: 'The site is built. All 12 tests pass.', options: ['Carry on', 'The work is done'], notes: ['', 'ends this reign with honour'], blocking: false };
  const rows = (s: Screen) => s.texts.filter((t) => t.name.startsWith('response'));
  const ring = (s: Screen) => s.texts.find((t) => t.capture)?.name;
  /** The lines in the frame while your words are heard, without the spaces that centre them. */
  const heard = (s: Screen) => text(s, 'hearing').split('\n').map((l) => l.trim());
  /** The boxes whose words or brightness differ from one screen to the next. */
  const changed = (a: Screen, b: Screen) => a.texts.filter((t, i) => t.content !== b.texts[i]!.content || t.level !== b.texts[i]!.level).map((t) => t.name);
  /** Listening for `seconds` so far, heard lately at `level`. */
  const listening = (seconds: number, over: Parameters<typeof announcement>[0] = {}, level = 0) => spoken(over, { cursor: 4, hearing: { stage: 'listening', seconds, level } });

  it('are offered in a row before Confirm only when the announcement may be answered so and there is a microphone to hear them', () => {
    const s = spoken();
    expect(rows(s).map((r) => [r.content, r.level])).toEqual([['     ○ Redis', 2], ['     ○ SQLite · One file, nothing else to run', 2], ['     ○ Keep it in memory', 2], ['     ☆ Say your own answer', 2]]);
    expect(geometry(s).filter(([name]) => String(name).startsWith('response') || name === 'confirm')).toEqual([
      ['response1', 7, 64, 106, 512, 28],
      ['response2', 8, 64, 134, 512, 28],
      ['response3', 9, 64, 162, 512, 28],
      ['response4', 10, 64, 190, 512, 28],
      ['confirm', 11, 64, 220, 512, 36],
    ]);
    // Without a microphone, or when it may not be answered so, the list as ever.
    const plain = announcementScreen({ announcement: announcement(), cursor: 0 }, FANTASY);
    expect(announcementScreen({ announcement: announcement({ speak: true }), cursor: 0 }, FANTASY)).toEqual(plain);
    expect(announcementScreen({ announcement: announcement(), cursor: 0, mic: true }, FANTASY)).toEqual(plain);
    expect([responseCount(announcement({ speak: true })), responseCount(announcement({ speak: true }), true), responseCount(announcement(), true)]).toEqual([3, 4, 3]);
    expect([confirmAt(announcement({ speak: true }), true), confirmAt(announcement({ speak: true }))]).toEqual([5, 4]);
    // Once a turn ends: what to do next.
    expect(rows(spoken(turn)).map((r) => r.content)).toEqual(['     ○ Carry on', '     ○ The work is done · ends this reign with honour', '     ☆ Say what to do next']);
  });

  it('put their row after the responses and before Confirm, the cursor\'s mark on it and brightest, and a tap there listens', () => {
    const on = spoken({}, { cursor: 4 });
    expect([rows(on)[3]!.content, rows(on)[3]!.level]).toEqual(['▶ ☆ Say your own answer', 4]);
    expect(text(on, 'foot')).toMatch(/^▲▼ move {3,}Tap: say it {3,}Hold: at the keyboard$/);
    expect(text(spoken({}, { cursor: 3 }), 'foot')).toMatch(/Tap: choose it/);
    expect(text(spoken({}, { cursor: 5 }), 'confirm')).toBe('▶ □ Confirm · choose a response first');
    expect(spoken({}, { cursor: 99 })).toEqual(spoken({}, { cursor: 5 }));
    // The same boxes wherever the cursor is and whatever is chosen: words and brightness alone.
    const screens = [0, 1, 2, 3, 4, 5].flatMap((cursor) => [null, 0, 3].map((chosen) => spoken({}, { cursor, chosen, spoken: 'Use SQLite' })));
    for (const s of screens) {
      expect(sameLayout(screens[0]!, s)).toBe(true);
      expect(s.images).toEqual(screens[0]!.images);
    }
    expect(changed(spoken({}, { cursor: 3 }), spoken({}, { cursor: 4 }))).toEqual(['response3', 'response4', 'foot']);
  });

  it('say your words in their row once written down, chosen, and Confirm says them; another chosen, they stay to be chosen again', () => {
    const s = spoken({}, { cursor: 4, chosen: 3, spoken: 'Use SQLite' });
    expect([rows(s)[3]!.content, rows(s)[3]!.level]).toEqual(['▶ ● Your answer: “Use SQLite”', 4]);
    expect([text(s, 'confirm'), box(s, 'confirm').level]).toEqual(['     ■ Confirm your answer: “Use SQLite”', 3]);
    // Chosen already: a tap there listens again.
    expect(text(s, 'foot')).toMatch(/^▲▼ move {3,}Tap: say it again {3,}Hold: at the keyboard$/);
    expect(text(spoken({}, { cursor: 5, chosen: 3, spoken: 'Use SQLite' }), 'foot')).toMatch(/^▲▼ move {3,}Tap: send this response {3,}Hold: at the keyboard$/);
    const other = spoken({}, { cursor: 4, chosen: 0, spoken: 'Use SQLite' });
    expect(rows(other).map((r) => [r.content, r.level])).toEqual([['     ● Redis', 3], ['     ○ SQLite · One file, nothing else to run', 2], ['     ○ Keep it in memory', 2], ['▶ ○ Your answer: “Use SQLite”', 4]]);
    expect(text(other, 'foot')).toMatch(/^▲▼ move {3,}Tap: read it and choose it {3,}Hold: at the keyboard$/);
    expect(text(other, 'confirm')).toBe('     ■ Confirm response 1: Redis');
    // Too long for the line: cut inside the quotes, marked.
    const long = spoken({}, { cursor: 5, chosen: 3, spoken: LONG });
    expect(rows(long)[3]!.content).toMatch(/^ {5}● Your answer: “Majesty, .*…”$/);
    expect(text(long, 'confirm')).toMatch(/^▶ ■ Confirm your answer: “Majesty, .*…”$/);
    // Once a turn ends, what to do next.
    const next = spoken(turn, { cursor: 4, chosen: 2, spoken: 'Now write the\n  tests' });
    expect(rows(next)[2]!.content).toBe('     ● What to do next: “Now write the tests”');
    expect(text(next, 'confirm')).toBe('▶ ■ Confirm what to do next: “Now write the tests”');
    // Not chosen and none written down: nothing chosen.
    expect(spoken({}, { cursor: 5, chosen: 3 })).toEqual(spoken({}, { cursor: 5 }));
  });

  it('open as a response does: what is asked above, their title and that they are chosen, then the words in full in the scroll', () => {
    const s = spoken({}, { cursor: 4, chosen: 3, spoken: LONG, open: true });
    expect(geometry(s)).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['prompt', 3, 64, 40, 512, 62],
      ['title', 4, 64, 106, 512, 28],
      ['said', 5, 64, 136, 512, 120],
      ['foot', 6, 0, 260, 576, 28],
      ['face', 2, 4, 40, 52, 52],
    ]);
    expect(box(s, 'prompt')).toEqual(box(spoken({}, { cursor: 4 }), 'prompt'));
    expect([text(s, 'title'), box(s, 'title').level]).toEqual([expect.stringMatching(/^● Your answer {3,}chosen$/), 4]);
    expect(words(s, 'said')).toBe(`“${LONG.replace(/\s+/g, ' ').trim()}”`);
    expect(box(s, 'said')).toMatchObject({ capture: true, scroll: true, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    expect(text(s, 'foot')).toMatch(/^▲▼ scroll {3,}Tap: back to the list {3,}Hold: at the keyboard$/);
    // As a response open is laid out, so the glasses only change its words.
    expect(sameLayout(s, announcementScreen({ announcement: announcement(), cursor: 2, chosen: 1, open: true }, FANTASY))).toBe(true);
    const short = spoken({}, { cursor: 4, chosen: 3, spoken: 'Use SQLite', open: true });
    expect([text(short, 'said'), text(short, 'foot')]).toEqual(['“Use SQLite”', expect.stringMatching(/^Tap: back to the list {3,}Hold: at the keyboard$/)]);
    expect(text(spoken(turn, { cursor: 3, chosen: 2, spoken: 'Now write the tests', open: true }), 'title')).toMatch(/^● What to do next {3,}chosen$/);
    // None written down yet: nothing to open, so the list.
    expect(spoken({}, { cursor: 4, open: true })).toEqual(spoken({}, { cursor: 4 }));
  });

  it('are listened for under what is asked, in a bright frame telling how loud they are heard and the seconds so far, then said to be written down, or why not, in the same boxes', () => {
    const s = listening(4, {}, 7 / 12);
    expect(geometry(s)).toEqual([
      ['banner', 1, 0, 0, 576, 36],
      ['prompt', 3, 64, 40, 512, 62],
      ['hearing', 5, 64, 106, 512, 150],
      ['foot', 6, 0, 260, 576, 28],
      ['face', 2, 4, 40, 52, 52],
    ]);
    expect(box(s, 'prompt')).toEqual(box(spoken({}, { cursor: 4 }), 'prompt'));
    expect(heard(s)).toEqual(['● Listening… say it now', '■ ■ ■ ■ ■ ■ ■ □ □ □ □ □', 'hearing you', '0:04 · 26 seconds left']);
    expect(box(s, 'hearing')).toMatchObject({ level: 4, border: { width: 2, level: 4, radius: 10, pad: 3 } });
    // Each line centred in its frame.
    for (const line of text(s, 'hearing').split('\n')) {
      const middle = width(/^ */.exec(line)![0]) + width(line.trim()) / 2;
      expect(Math.abs(middle - roomIn(box(s, 'hearing'))[0] / 2)).toBeLessThanOrEqual(width(' '));
    }
    // The foot takes the ring.
    expect([text(s, 'foot'), ring(s)]).toEqual([expect.stringMatching(/^Tap: done {3,}Hold: cancel$/), 'foot']);
    expect(heard(listening(SPEAK_MOST_S - 1))[3]).toBe('0:29 · 1 second left');
    expect(heard(listening(SPEAK_MOST_S))[3]).toBe('0:30 · 0 seconds left');
    // Each second, and each change in how loud, changes words alone.
    expect(sameLayout(listening(7), listening(8))).toBe(true);
    expect(changed(listening(7), listening(8))).toEqual(['hearing']);
    expect(sameLayout(listening(7, {}, 0), listening(7, {}, 1))).toBe(true);
    expect(changed(listening(7, {}, 0), listening(7, {}, 1))).toEqual(['hearing']);
    const writing = spoken({}, { cursor: 4, hearing: { stage: 'writing' } });
    expect([heard(writing), box(writing, 'hearing').level, text(writing, 'foot')]).toEqual([['', '○ Writing it down…'], 3, 'One moment']);
    const failed = spoken({}, { cursor: 4, hearing: { stage: 'failed', reason: 'speaking is off on the server' } });
    expect([heard(failed), box(failed, 'hearing').level]).toEqual([['', '○ Speaking is off on the server'], 4]);
    expect(text(failed, 'foot')).toMatch(/^Tap: try again {3,}Hold: back to the list$/);
    for (const other of [listening(29), writing, failed]) expect(sameLayout(s, other)).toBe(true);
    // A reason too long for a line takes two, cut there.
    expect(heard(spoken({}, { cursor: 4, hearing: { stage: 'failed', reason: LONG } })).slice(1).map((l) => l.length > 0)).toEqual([true, true]);
    // From the list, and back to it, a new page.
    expect(sameLayout(spoken({}, { cursor: 4 }), s)).toBe(false);
    // Once a turn ends, what is asked is its report.
    expect(text(listening(0, turn), 'prompt')).toBe('◇ Report · “The site is built. All 12 tests pass.”');
    // Never without a microphone.
    expect(announcementScreen({ announcement: announcement({ speak: true }), cursor: 4, hearing: { stage: 'writing' } }, FANTASY)).toEqual(announcementScreen({ announcement: announcement(), cursor: 4 }, FANTASY));
  });

  it('show how loud they are heard as twelve marks, a mark lit for each twelfth, and that it hears you only above the quiet of a room', () => {
    const level = (at: number) => heard(listening(3, {}, at)).slice(1, 3);
    expect(level(0)).toEqual(['□ □ □ □ □ □ □ □ □ □ □ □', 'say something']);
    // The quiet of a room lights a few.
    expect(level(3 / 12)).toEqual(['■ ■ ■ □ □ □ □ □ □ □ □ □', 'say something']);
    expect(level(4 / 12)).toEqual(['■ ■ ■ ■ □ □ □ □ □ □ □ □', 'hearing you']);
    expect(level(1)).toEqual(['■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■ ■', 'hearing you']);
    // Rounded to the nearest mark; nothing past the ends, or that is not a number, lights more or less.
    expect(levelMarks(0.54)).toBe(6);
    expect(levelMarks(0.55)).toBe(7);
    expect([levelMarks(-1), levelMarks(2), levelMarks(Number.NaN)]).toEqual([0, LEVEL_MARKS, 0]);
    expect(level(2)).toEqual(level(1));
  });

  it('count as a row among the four shown, so four responses and them fit, the rows following the cursor', () => {
    const options = ['A', 'B', 'C', 'D'];
    const at = (cursor: number) => spoken({ options, notes: options.map(() => '') }, { cursor });
    expect(rows(at(0)).map((r) => r.content.trim())).toEqual(['○ A', '○ B', '○ C', '○ D']);
    expect(rows(at(5)).map((r) => r.content.trim())).toEqual(['○ B', '○ C', '○ D', '▶ ☆ Say your own answer']);
    expect(text(at(6), 'confirm')).toBe('▶ □ Confirm · choose a response first');
    expect([at(5).texts.length, at(5).images.length]).toEqual([8, 1]);
    expect(sameLayout(at(0), at(6))).toBe(true);
  });

  it('fit the glasses in every theme with the longest words and responses, listed, open and heard: eight boxes of words at most and a face', () => {
    const long = LONG.slice(0, 120);
    const heavy = '★ ● … ─ • “quoted” — '.repeat(40).slice(0, 700);
    const hearings: Hearing[] = [
      { stage: 'listening', seconds: 0, level: 0 },
      { stage: 'listening', seconds: SPEAK_MOST_S, level: 1 },
      { stage: 'listening', seconds: 99, level: Number.NaN },
      { stage: 'writing' },
      { stage: 'failed', reason: heavy },
      { stage: 'failed', reason: LONG },
    ];
    for (const t of PACKS) {
      const overs: Parameters<typeof announcement>[0][] = [
        { text: heavy, label: heavy.slice(0, 60), options: [long, long, long, long], notes: [long, long, long, long] },
        { ...turn, text: LONG.repeat(5), heading: long, project: long, steward: long, office: long },
        { options: [heavy.slice(0, 120), heavy.slice(0, 120)], notes: [heavy.slice(0, 120), heavy.slice(0, 120)] },
      ];
      for (const over of overs) {
        const n = announcement(over).options.length;
        for (const words of [null, heavy, LONG]) {
          for (const cursor of [0, n, n + 1, n + 2]) {
            for (const chosen of [null, 0, n]) {
              for (const open of [false, true]) {
                const s = spoken(over, { cursor, chosen, open, spoken: words }, t);
                checkLimits(s);
                expect(s.texts.length).toBeLessThanOrEqual(8);
                expect(s.images).toHaveLength(1);
              }
            }
          }
        }
        for (const hearing of hearings) {
          const s = spoken(over, { cursor: n + 1, hearing }, t);
          checkLimits(s);
          expect([s.texts.length, s.images.length]).toEqual([4, 1]);
        }
      }
    }
  }, 60_000);
});

describe('the glasses font', () => {
  it('measures the way the layout assumes', () => {
    expect(width('Baroness Aria Moonwhisper')).toBeGreaterThan(150);
    expect(width('Baroness Aria Moonwhisper')).toBeLessThan(400);
  });
});
