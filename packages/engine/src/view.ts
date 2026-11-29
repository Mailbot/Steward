// The realm as the wire shows it (wire.ts): the reign now, and the chronicle. A choice shows which
// meters it touches, never by how much. An item shows what it does in the theme's words, and
// whether its once-a-ruler charge is spent. A visitor of the major story shows the chapter they
// serve; the chronicle shows the major story under way only once the herald has announced it.

import { DILEMMAS, touches } from './dilemmas.ts';
import { needed, storyChapter, underWay } from './major.ts';
import { METER_MAX } from './meters.ts';
import { stakesLabel } from './rules.ts';
import { itemText, type Theme } from './theme.ts';
import type { Chronicle, ItemView, MajorView, State, ThemeRef, VisitorView, WorkView } from './wire.ts';
import { LIMITS, findStory, isChoice, openStories, spent, type RealmState, type Reign, type Visitor, type World } from './world.ts';

/** How many of the newest facts the chronicle shows. */
const CHRONICLE_FACTS = 12;

/** The theme's words an item view is told in. */
export type ItemWordsOf = Pick<Theme, 'items' | 'meters'>;

const itemsOf = (world: World, reign: Reign, theme: ItemWordsOf): ItemView[] =>
  world.items.map(({ name, about, kind }) => ({ name, about, kind, effect: itemText(theme, kind), used: spent(kind, reign) }));

/** The major story a visitor serves, and the chapter: a chapter story's visitors (its first, from
 * what it was written for; the rest, from the story), a keystone, and the finale. */
function majorOf(v: Visitor, world: World): VisitorView['major'] {
  const m = world.major;
  if (!m) return null;
  const at = (c: number | null) => (c === null ? null : { title: m.outline.title, chapter: { numeral: c + 1, title: m.outline.chapters[c]!.title } });
  if (v.major?.id === m.id) {
    if (v.major.as === 'finale') return { title: m.outline.title, chapter: null };
    return v.major.as === 'chapter' || v.major.as === 'keystone' ? at(v.major.chapter) : null;
  }
  return v.kind === 'story' ? at(storyChapter(world, findStory(world, v.storyId))) : null;
}

export function visitorView(v: Visitor, world: World): VisitorView {
  const story = findStory(world, v.storyId);
  const of = LIMITS.parts;
  const told =
    v.kind === 'seed' ? { title: v.title ?? '', part: 1, of }
    : v.kind === 'story' ? { title: story?.title ?? '', part: v.part, of }
    : v.kind === 'echo' && story ? { title: story.title, part: null, of }
    : null;
  return {
    id: v.id,
    kind: v.kind,
    name: v.name,
    request: v.request,
    look: v.look,
    written: v.written,
    story: told,
    stakes: stakesLabel(v),
    approve: isChoice(v) ? touches(DILEMMAS[v.slot].approve) : [],
    refuse: isChoice(v) ? touches(DILEMMAS[v.slot].refuse) : [],
    major: majorOf(v, world),
    // Kept from before reports named their session, a report is a Steward's all the same.
    steward: typeof v.steward === 'string' ? v.steward : v.steward ? '' : null,
  };
}

/** No sessions, and nothing asked of you. */
export const NO_WORK: WorkView = { sessions: [], court: null, announcement: null };

/** The reign now, as a client draws it, under `theme` (`ref` names it), with the work your
 * sessions are doing. */
export function stateView(state: RealmState, theme: ItemWordsOf, ref: ThemeRef, rev: number, work: WorkView = NO_WORK): State {
  const { world, reign } = state;
  return {
    rev,
    theme: ref,
    difficulty: world.difficulty,
    reign: world.reign,
    day: reign.day,
    best: world.best,
    max: METER_MAX,
    meters: { ...reign.meters },
    over: reign.over,
    end: reign.end,
    waiting: !reign.current && !reign.over,
    visitor: reign.current ? visitorView(reign.current, world) : null,
    last: reign.last,
    items: itemsOf(world, reign, theme),
    legacy: reign.legacy,
    work,
  };
}

/** The major story under way, once announced: its chapters and who won each, how far the one
 * under way has got, and the ruler who has won the most of them. */
export function majorView(world: World): MajorView | null {
  const m = underWay(world);
  if (!m) return null;
  const counts = new Map<number, number>();
  for (const w of m.winners) counts.set(w, (counts.get(w) ?? 0) + 1);
  let best: MajorView['best'] = null;
  for (const [reign, won] of counts) if (!best || won >= best.won) best = { reign, won };
  return {
    title: m.outline.title,
    premise: m.outline.premise,
    chapters: m.outline.chapters.map((c, i) => ({ title: c.title, by: m.winners[i] ?? null })),
    chapter: m.chapter,
    won: m.won,
    needed: needed(m),
    best,
  };
}

/** The realm's stories (under way first, then the latest ended), its items, the newest of what it
 * remembers, and its major stories. */
export function chronicleView(state: RealmState, theme: ItemWordsOf): Chronicle {
  const { world, reign } = state;
  const ended = world.stories.filter((s) => s.resolved).reverse();
  return {
    reign: world.reign,
    best: world.best,
    stories: [...openStories(world), ...ended].map((s) => ({
      title: s.title,
      premise: s.premise,
      people: s.people,
      part: s.resolved ? LIMITS.parts : s.part - 1,
      of: LIMITS.parts,
      resolved: s.resolved,
      ending: s.ending,
      entries: s.entries,
    })),
    items: itemsOf(world, reign, theme),
    facts: world.facts.slice(-CHRONICLE_FACTS).reverse().map((f) => f.text),
    major: majorView(world),
    majors: [...world.majors].reverse().map(({ title, epithet, ending, reign: r }) => ({ title, epithet, ending, reign: r })),
  };
}
