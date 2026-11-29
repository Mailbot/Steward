// Major stories: the long arc above the four-part stories, one at a time. Its outline is planned
// in one go, by the model or from the theme's own book, and announced by the herald. Five
// chapters follow, each won by two stories that serve it; a story that ends the other way is a
// setback, and lost. A chapter with no story open for a while, or whose story could not be
// written, gets its keystone, who counts as a story on their own. Then the finale, with a clean
// ending and a costly one, a relic and a name for the line of rulers. The engine builds the
// herald's lines, the keystones and the finale from the outline, so a major story moves on with
// no model at all.
// Every number here is the same for every theme.

import { numbered, type Draft } from './book.ts';
import { fill, ordinal } from './fill.ts';
import type { Rng } from './ports.ts';
import { pickItemKind } from './rules.ts';
import type { Theme } from './theme.ts';
import {
  LIMITS,
  addFact,
  addItem,
  cloneRealm,
  heldKinds,
  openStories,
  type ItemKind,
  type Legacy,
  type Major,
  type MajorRole,
  type MajorStep,
  type Outline,
  type RealmState,
  type Story,
  type Visitor,
  type World,
} from './world.ts';

export const MAJOR = {
  /** Days into the realm before its first major story is wanted. */
  first: 3,
  /** Days after one completes before the next is wanted. */
  next: 6,
  /** Steps won a chapter needs; one more for each setback, up to `setbacks` of them. None since
   * the balance run (`steward balance`): a setback already costs the story it lost. */
  steps: 2,
  setbacks: 0,
  /** Days between new stories while a chapter wants them (other new stories wait 5). */
  seedEvery: 3,
  /** Days with no chapter story begun, and none open, before the chapter's keystone comes. */
  keystoneAfter: 8,
  /** Days the finale waits after the last chapter is won. */
  finaleRest: 2,
  /** Outlines that may come to nothing before the theme's own is used. */
  tries: 2,
} as const;

export type MajorEvent =
  | { type: 'major-begun'; title: string }
  | { type: 'chapter-won'; title: string; chapter: string; numeral: number }
  | { type: 'chapter-setback'; title: string; chapter: string }
  | { type: 'major-complete'; title: string; epithet: string; ending: 'won' | 'costly' };

/** Where the events of a decision go (realm.ts's list of every kind). */
type Events = { push(event: MajorEvent): unknown };

/** The major story under way, once the herald has announced it. */
export function underWay(world: World): Major | null {
  return world.major && world.major.begun !== null ? world.major : null;
}

/** The chapter under way (0 to 4); null with no major story under way, or only its finale left. */
export function chapterNow(world: World): number | null {
  const m = underWay(world);
  return m && m.chapter < LIMITS.chapters ? m.chapter : null;
}

/** The chapter a story serves now (0 to 4), or null: a chapter story whose chapter was won
 * meanwhile serves the one under way. */
export function storyChapter(world: World, story: Story | undefined): number | null {
  const m = underWay(world);
  return story?.major && m && story.major.id === m.id ? chapterNow(world) : null;
}

/** What a new story's first visitor is to the major story: a chapter story's, while a chapter is
 * under way. */
export function chapterRole(world: World): MajorRole | null {
  const c = chapterNow(world);
  return c === null ? null : { id: world.major!.id, as: 'chapter', chapter: c };
}

/** Whether an outline is wanted: no major story under way or waiting for the herald, and 3 days
 * into the realm (the first) or 6 since the last one completed. */
export function outlineWanted(world: World): boolean {
  if (world.major) return false;
  const last = world.majors.at(-1);
  return last ? world.tick - last.tick >= MAJOR.next : world.tick >= MAJOR.first;
}

/** Steps won the chapter under way needs: two, and one for each setback. */
export const needed = (m: Major): number => MAJOR.steps + Math.min(m.setbacks, MAJOR.setbacks);

/** A chapter's title (0 to 4); past the fifth, the theme's name for the finale. */
export function chapterTitle(m: Major, chapter: number, theme: Pick<Theme, 'lexicon'>): string {
  return m.outline.chapters[chapter]?.title ?? theme.lexicon.major.last;
}

/** The theme's own outline to use: the first not yet told, else the next in turn. */
export function bookOutline(theme: Pick<Theme, 'major_book'>, world: World): Outline {
  const told = world.majors.map((d) => d.book);
  const book = theme.major_book;
  const pick = book.find((o) => !told.includes(o.book)) ?? book[told.filter((b) => b !== null).length % book.length]!;
  return JSON.parse(JSON.stringify(pick)) as Outline;
}

/** The state with an outline taken in (null: none came): kept as the major story waiting for the
 * herald, who comes before anyone else. After two that came to nothing, the theme's own is taken. */
export function takeOutline(state: RealmState, outline: Outline | null, theme: Theme): RealmState {
  const s = cloneRealm(state);
  const { world, queue } = s;
  let o = outline;
  if (!o) {
    world.outlineFails++;
    queue.failed.major = world.tick;
    if (world.outlineFails < MAJOR.tries) return s;
    o = bookOutline(theme, world);
  }
  world.outlineFails = 0;
  const m: Major = { id: `m${world.tick}r${world.reign}`, outline: o, begun: null, chapter: 0, won: 0, setbacks: 0, winners: [], reached: [], lastStory: world.tick, lastWon: world.tick };
  world.major = m;
  queue.ahead.herald = numbered(queue, herald(theme, m, 'begins', fill(theme.lexicon.major.begins, { title: o.title, opening: o.opening })));
  return s;
}

/** A visitor the engine builds from the outline. */
function built(m: Major, over: Pick<Draft, 'kind' | 'name' | 'look' | 'request' | 'slot' | 'major'> & Partial<Draft>): Draft {
  return {
    ifApproved: '',
    ifRefused: '',
    remember: '',
    about: [],
    storyId: null,
    part: null,
    title: null,
    premise: null,
    gift: 'none',
    giftName: null,
    giftAbout: null,
    giftKind: null,
    written: m.outline.book === null,
    ...over,
  };
}

/** The herald's news: the major story begins, or passes to a new ruler. */
function herald(theme: Theme, m: Major, as: 'begins' | 'inherited', request: string): Draft {
  return built(m, { kind: 'news', name: theme.lexicon.major.herald, look: theme.news_look, request, slot: m.outline.finale.slot, major: { id: m.id, as, chapter: null } });
}

/** The chapter's keystone, at a third part's stakes; what comes of either choice is the book's. */
export function keystoneVisitor(theme: Theme, m: Major): Draft {
  const chapter = Math.min(m.chapter, LIMITS.chapters - 1);
  const k = m.outline.chapters[chapter]!.keystone;
  return built(m, {
    kind: 'petition',
    name: k.name,
    look: k.look,
    request: k.request,
    slot: k.slot,
    ifApproved: fill(theme.book_outcome.approved, { name: k.name }),
    ifRefused: fill(theme.book_outcome.refused, { name: k.name }),
    about: [k.name, m.outline.title],
    major: { id: m.id, as: 'keystone', chapter },
    serves: k.serves,
  });
}

/** The finale, at a climax's stakes: the serving choice ends it cleanly, the other at a cost. The
 * relic it leaves is of `relic`'s kind. */
export function finaleVisitor(m: Major, relic: ItemKind): Draft {
  const f = m.outline.finale;
  const ending = (approve: boolean) => (approve === (f.serves === 'approve') ? f.won : f.costly);
  return built(m, {
    kind: 'petition',
    name: f.name,
    look: f.look,
    request: f.request,
    slot: f.slot,
    ifApproved: ending(true),
    ifRefused: ending(false),
    about: [f.name, m.outline.title],
    giftName: m.outline.relic.name,
    giftAbout: m.outline.relic.about,
    giftKind: relic,
    major: { id: m.id, as: 'finale', chapter: null },
    serves: f.serves,
  });
}

/**
 * The state with the major story's next visitor queued, if one is due and none is waiting: the
 * finale, once every chapter is won and 2 days have rested (its relic's kind picked now, rare and
 * never one held or promised); else the chapter's keystone, when no chapter story is open and none
 * has begun for 8 days, or when a chapter story's first visitor could not be written today.
 */
export function placeMajor(state: RealmState, theme: Theme, rng: Rng): RealmState {
  const m = underWay(state.world);
  if (!m) return state;
  const { world, reign, queue } = state;
  const queued = (as: MajorRole['as']) => [reign.current, ...Object.values(queue.ahead)].some((v) => v?.major?.as === as && v.major.id === m.id);
  let place: [string, Draft] | null = null;
  if (m.chapter >= LIMITS.chapters) {
    if (!queued('finale') && world.tick - m.lastWon >= MAJOR.finaleRest) place = ['finale', finaleVisitor(m, pickItemKind(heldKinds(state), 'relic', rng))];
  } else if (!queued('keystone')) {
    const open = openStories(world).some((st) => st.major?.id === m.id);
    const quiet = !open && world.tick - m.lastStory >= MAJOR.keystoneAfter;
    if (quiet || queue.failed.seed === world.tick) place = ['keystone', keystoneVisitor(theme, m)];
  }
  if (!place) return state;
  const s = cloneRealm(state);
  s.queue.ahead[place[0]] = numbered(s.queue, place[1]);
  return s;
}

// ---------- what a decision does to it (realm.ts) ----------

/** Notes how far ruler `reign` has carried it: the chapter under way, 1 to 5, or 6 for the finale. */
function reach(m: Major, reign: number): void {
  const at = m.chapter + 1;
  const r = m.reached.find((x) => x.reign === reign);
  if (r) r.chapter = Math.max(r.chapter, at);
  else m.reached.push({ reign, chapter: at });
}

/** The herald's announcement heard: the major story begins under this ruler. A new story written
 * ahead before then is not for a chapter, so it is written again. Changes `s`. */
export function beginMajor(s: RealmState, role: MajorRole, events: Events): void {
  const { world, queue } = s;
  const m = world.major;
  if (!m || m.id !== role.id || m.begun !== null) return;
  m.begun = m.lastStory = m.lastWon = world.tick;
  reach(m, world.reign);
  if (queue.ahead.seed && !queue.ahead.seed.major) delete queue.ahead.seed;
  events.push({ type: 'major-begun', title: m.outline.title });
}

/** A story begun by a chapter story's first visitor: it serves the chapter under way. Changes
 * `story` and the major story. */
export function joinChapter(world: World, story: Story, role: MajorRole | undefined): void {
  const c = chapterNow(world);
  if (role?.as !== 'chapter' || c === null || role.id !== world.major!.id) return;
  story.major = { id: role.id, chapter: c };
  world.major!.lastStory = world.tick;
}

/** A step on the chapter under way: won if the choice served it, else a setback, which loses that
 * story and adds as many more as MAJOR.setbacks allows (none). Changes `s`. */
export function stepChapter(s: RealmState, served: boolean, theme: Theme, events: Events): MajorStep | null {
  const m = underWay(s.world);
  if (!m || m.chapter >= LIMITS.chapters) return null;
  const chapter = m.outline.chapters[m.chapter]!.title;
  const at = { title: m.outline.title, chapter, numeral: m.chapter + 1 };
  if (!served) {
    m.setbacks++;
    events.push({ type: 'chapter-setback', title: at.title, chapter });
    return { kind: 'setback', ...at, won: m.won, needed: needed(m) };
  }
  m.won++;
  const step: MajorStep = { kind: m.won >= needed(m) ? 'won' : 'step', ...at, won: m.won, needed: needed(m) };
  if (step.kind === 'won') winChapter(s, theme, events);
  return step;
}

/** The chapter under way won: who won it is kept, and remembered, and the next begins. A chapter
 * story still open serves the next; what was written ahead for this one is not wanted now. */
function winChapter(s: RealmState, theme: Theme, events: Events): void {
  const { world, queue } = s;
  const m = world.major!;
  const chapter = m.outline.chapters[m.chapter]!.title;
  m.winners.push(world.reign);
  addFact(world, fill(theme.lexicon.facts.chapter, { nth: ordinal(world.reign), chapter, title: m.outline.title }), [m.outline.title, chapter]);
  events.push({ type: 'chapter-won', title: m.outline.title, chapter, numeral: m.chapter + 1 });
  m.chapter++;
  m.won = 0;
  m.setbacks = 0;
  m.lastWon = world.tick;
  reach(m, world.reign);
  for (const st of openStories(world)) if (st.major?.id === m.id && m.chapter < LIMITS.chapters) st.major.chapter = m.chapter;
  if (queue.ahead.seed?.major) delete queue.ahead.seed;
  delete queue.ahead.keystone;
}

/** The finale decided: the major story is complete, cleanly if the choice served it, else at a
 * cost. Its relic is the realm's, and its epithet the line's. Changes `s`; the relic's name. */
export function completeMajor(s: RealmState, v: Visitor, approve: boolean, theme: Theme, events: Events): { step: MajorStep; relic: string } | null {
  const { world, queue } = s;
  const m = world.major;
  if (!m || v.major?.id !== m.id) return null;
  const { title, epithet, relic } = m.outline;
  const ending = approve === (v.serves === 'approve') ? 'won' : 'costly';
  addFact(world, fill(theme.lexicon.facts.major, { title, epithet }), [title]);
  addItem(world, { name: relic.name, about: relic.about, kind: v.giftKind ?? 'keepsake', tick: world.tick });
  world.majors.push({ title, epithet, ending, reign: world.reign, tick: world.tick, book: m.outline.book });
  world.major = null;
  if (queue.ahead.seed?.major) delete queue.ahead.seed;
  events.push({ type: 'major-complete', title, epithet, ending });
  return { step: { kind: 'complete', title, epithet, ending }, relic: relic.name };
}

/** How the reign that just ended compares with those before it that carried the major story
 * under way. Chapters never go back, so each ruler starts where the last stopped: how far a ruler
 * got is the chapters they won, and where they left it is the chapter they reached. None for the
 * first ruler to carry it, or level with the best before. */
export function legacyOf(world: World): Legacy | null {
  const m = underWay(world);
  if (!m) return null;
  const before = m.reached.filter((r) => r.reign < world.reign);
  if (!before.length) return null;
  const won = (reign: number) => m.winners.filter((w) => w === reign).length;
  const best = before.reduce((a, b) => (won(b.reign) >= won(a.reign) ? b : a));
  const mine = won(world.reign);
  if (mine > won(best.reign)) return { kind: 'furthest', title: m.outline.title };
  if (mine < won(best.reign)) return { kind: 'behind', reign: best.reign, chapter: m.outline.chapters[best.chapter - 1]?.title ?? null };
  return null;
}

/** A new ruler takes the major story on: it is noted as theirs, and the herald says where ruler
 * `previous` left it, unless the herald already has something to say. Changes `s`. */
export function inherit(s: RealmState, previous: number, theme: Theme): void {
  const m = underWay(s.world);
  if (!m) return;
  reach(m, s.world.reign);
  if (s.queue.ahead.herald) return;
  const request = fill(theme.lexicon.major.inherited, { nth: ordinal(previous), title: m.outline.title, chapter: chapterTitle(m, m.chapter, theme) });
  s.queue.ahead.herald = numbered(s.queue, herald(theme, m, 'inherited', request));
}
