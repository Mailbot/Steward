// A theme pack: every word the player or the model reads, and every sprite, for one setting. Two
// files of data, theme.yaml and art.yaml; no code runs from a theme, and no theme changes a number.
// The lexicon's keys, the placeholders each may use and the sprite sizes are listed here, once;
// validate.ts checks a pack against them.

import type { SlotId } from './dilemmas.ts';
import { fill } from './fill.ts';
import { METERS, type Edge, type MeterId } from './meters.ts';
import { steadies, wards, type ItemKind, type Outline } from './world.ts';

// ---------- theme.yaml ----------

/** Every word the screens and the engine print. Some are templates, with `{slot}` placeholders. */
export interface Lexicon {
  title: string;
  ruler: string;
  rulers_numeral: 'roman' | 'arabic';
  reign: string;
  day: string;
  best: string;
  realm: string;
  seat: string;
  /** Whom items are won for ("the command"). */
  office: string;
  item: { one: string; many: string };
  approve: string;
  refuse: string;
  carry: string;
  next: string;
  retry: string;
  tap: string;
  hold: string;
  chronicle: string;
  back: string;
  news_tag: string;
  waiting: { who: string; text: string };
  over: { tag: string; who: string; text: string };
  opening: string;
  unreachable: { tag: string; who: string; text: string };
  story: { seed: string; part: string; climax: string; echo: string; ends: string; ended: string; progress: string };
  verdict: { approved: string; refused: string };
  won: string;
  saved: string;
  /** Second wind turned back a choice that would have ended the reign. */
  reprieved: string;
  /** Beside a once-a-ruler item whose charge this reign has used. */
  item_used: string;
  entry: string;
  choice: { approved: string; refused: string };
  ending: string;
  items_heading: string;
  facts_heading: string;
  no_stories: string;
  chronicle_opening: string;
  chronicle_error: string;
  facts: { reigned: string; stepped_down: string; ended: string; chapter: string; major: string };
  major: MajorWords;
  work: WorkWords;
}

/** The words for your Claude Code sessions in this setting: what the agent is called (your
 * Steward), the sessions page, the announcements that stop the game when a session needs you, and
 * the lines the realm keeps about its Stewards. */
export interface WorkWords {
  /** What the agent is called ("Steward"). */
  steward: string;
  /** The sessions page's heading. */
  front: string;
  /** The sessions page with no session on it. */
  quiet: string;
  /** The heading when a session asks you something. */
  audience: string;
  /** The heading when a session asks leave to use a tool. */
  leave: string;
  /** The heading when a session has finished a turn. */
  report: string;
  allow: string;
  deny: string;
  carry: string;
  done: string;
  /** What calling the work done does, told before it is chosen ("ends this reign with honour"). */
  ending: string;
  /** A new Steward takes up a session's work. */
  appointed: string;
  /** A Steward moves on: a newer session in the same setting has one of its own. */
  retired: string;
  /** The reign ends because the work is done. */
  completed: string;
  /** What a Steward reports to court while the work goes on. */
  news: string;
}

/** The major story's words: the herald's lines, the tag on a chapter's visitor, what came of a
 * step, the lines on a reign's end, and the chronicle's page. */
export interface MajorWords {
  heading: string;
  /** Who brings the herald's lines. */
  herald: string;
  begins: string;
  story: string;
  finale: string;
  won: string;
  setback: string;
  inherited: string;
  furthest: string;
  behind: string;
  complete: string;
  /** The finale, named as if it were a chapter ("as far as {chapter}"). */
  last: string;
  chapter_won: string;
  chapter_now: string;
  chapter_ahead: string;
  finale_next: string;
  best: string;
  done_heading: string;
  done: string;
  ending_won: string;
  ending_costly: string;
}

export const NUMERALS = ['roman', 'arabic'] as const;

/** Every lexicon key (dotted), with the placeholders it may use. `rulers_numeral` is one of NUMERALS. */
export const LEXICON_SLOTS: Readonly<Record<string, readonly string[]>> = {
  title: [],
  ruler: [],
  reign: [],
  day: [],
  best: [],
  realm: [],
  seat: [],
  office: [],
  'item.one': [],
  'item.many': [],
  approve: [],
  refuse: [],
  carry: [],
  next: [],
  retry: [],
  tap: ['move'],
  hold: [],
  chronicle: [],
  back: [],
  news_tag: [],
  'waiting.who': [],
  'waiting.text': [],
  'over.tag': [],
  'over.who': [],
  'over.text': ['end', 'nth', 'days'],
  opening: [],
  'unreachable.tag': [],
  'unreachable.who': [],
  'unreachable.text': ['error'],
  'story.seed': ['title'],
  'story.part': ['title', 'part', 'of'],
  'story.climax': ['title'],
  'story.echo': ['title'],
  'story.ends': ['title'],
  'story.ended': ['title'],
  'story.progress': ['title', 'part', 'of'],
  'verdict.approved': [],
  'verdict.refused': [],
  won: ['gift'],
  saved: ['item', 'meter'],
  reprieved: ['item'],
  item_used: [],
  entry: ['choice', 'reign', 'day', 'outcome'],
  'choice.approved': [],
  'choice.refused': [],
  ending: ['text'],
  items_heading: [],
  facts_heading: [],
  no_stories: [],
  chronicle_opening: [],
  chronicle_error: ['error'],
  'facts.reigned': ['nth', 'days', 'end'],
  'facts.stepped_down': ['nth', 'days'],
  'facts.ended': ['title', 'outcome'],
  'facts.chapter': ['nth', 'chapter', 'title'],
  'facts.major': ['title', 'epithet'],
  'work.steward': [],
  'work.front': [],
  'work.quiet': [],
  'work.audience': [],
  'work.report': [],
  'work.allow': [],
  'work.deny': [],
  'work.carry': [],
  'work.done': [],
  'work.leave': [],
  'work.ending': [],
  'work.appointed': ['name', 'steward', 'title'],
  'work.retired': ['name', 'steward', 'title'],
  'work.completed': ['nth', 'days', 'title'],
  'work.news': ['name', 'steward', 'activity'],
  'major.heading': ['title'],
  'major.herald': [],
  'major.begins': ['title', 'opening'],
  'major.story': ['title', 'numeral', 'chapter'],
  'major.finale': ['title'],
  'major.won': ['title', 'numeral', 'chapter'],
  'major.setback': ['title', 'chapter'],
  'major.inherited': ['nth', 'title', 'chapter'],
  'major.furthest': ['title'],
  'major.behind': ['nth', 'chapter'],
  'major.complete': ['title', 'epithet'],
  'major.last': [],
  'major.chapter_won': ['numeral', 'chapter', 'nth'],
  'major.chapter_now': ['numeral', 'chapter', 'won', 'needed'],
  'major.chapter_ahead': ['numeral', 'chapter'],
  'major.finale_next': [],
  'major.best': ['nth', 'won'],
  'major.done_heading': [],
  'major.done': ['title', 'epithet', 'ending'],
  'major.ending_won': [],
  'major.ending_costly': [],
};

/** A meter's words: its title, how a sentence names it, and the end of a reign at each edge. */
export interface MeterWords {
  label: string;
  noun: string;
  empty: string;
  full: string;
}

/** What each item kind is said to do: the model is told it, and names the item to fit; the
 * player sees it when the item is won and in the chronicle. `steady` and `meter_ward` may use
 * {meter} (the meter's noun). */
export interface ItemWords {
  steady: string;
  meter_ward: string;
  ward: string;
  second_wind: string;
  keepsake: string;
}

/** What an item of this kind is said to do, in the theme's words. */
export function itemText(theme: Pick<Theme, 'items' | 'meters'>, kind: ItemKind): string {
  const steady = steadies(kind);
  if (steady) return fill(theme.items.steady, { meter: theme.meters[steady].noun });
  const own = wards(kind);
  if (own) return fill(theme.items.meter_ward, { meter: theme.meters[own].noun });
  if (kind === 'ward') return theme.items.ward;
  return kind === 'second_wind' ? theme.items.second_wind : theme.items.keepsake;
}

/** How a reign ended, in the theme's words. */
export function endText(theme: Pick<Theme, 'meters'>, end: { meter: MeterId; edge: Edge }): string {
  return theme.meters[end.meter][end.edge];
}

/** A dilemma slot's words: the token the model sees and returns, what it asks, how its petitioner
 * looks, and its entry in the book (used when no model answers). */
export interface DilemmaWords {
  token: string;
  ask: string;
  look: string;
  book: { name: string; plea: string };
}

/** The task templates a theme may replace, one per kind of request (a story's climax has its own). */
export const TASK_KINDS = ['petition', 'seed', 'story', 'climax', 'echo', 'news'] as const;
export type TaskKind = (typeof TASK_KINDS)[number];

/** Placeholders every task template may use; prompt.ts says what each holds. */
export const TASK_COMMON_SLOTS = ['name', 'ruler', 'realm', 'seat', 'office', 'day', 'reign', 'herald', 'hooks', 'gifts', 'cast'] as const;

/** Placeholders each task template may use. A climax and an echo may also say what the item to
 * be won does ({effect}). */
export const TASK_SLOTS: Readonly<Record<TaskKind, readonly string[]>> = {
  petition: TASK_COMMON_SLOTS,
  seed: TASK_COMMON_SLOTS,
  story: [...TASK_COMMON_SLOTS, 'title', 'part', 'parts', 'turn'],
  climax: [...TASK_COMMON_SLOTS, 'title', 'effect'],
  echo: [...TASK_COMMON_SLOTS, 'title', 'effect'],
  news: TASK_COMMON_SLOTS,
};

/** The theme's part of every prompt. */
export interface PromptWords {
  /** What the setting is, in a sentence or two. */
  world: string;
  /** How visitors speak and are named. */
  voice: string;
  /** Who brings news. */
  herald: string;
  /** Who a visitor might be: one is offered to each new visitor. */
  cast: string[];
  /** What a new story might be about. */
  hooks: string;
  /** What a story's climax might win. */
  gifts: string;
  /** Never listed among a story's people (the ruler, the realm as a whole). */
  not_people: string[];
  /** What comes of a choice when a written answer leaves it blank. May use {name}. */
  fallback: { approved: string; refused: string };
  /** Task templates that replace the engine's, by kind. */
  tasks: Partial<Record<TaskKind, string>>;
  /** Ideas for a major story: one is offered with each request for an outline. */
  epics: string[];
}

export interface Theme {
  id: string;
  /** The game's title in this setting. */
  name: string;
  version: number;
  lexicon: Lexicon;
  meters: Record<MeterId, MeterWords>;
  items: ItemWords;
  looks: string[];
  /** How whoever brings news looks. */
  news_look: string;
  dilemmas: Record<SlotId, DilemmaWords>;
  /** What comes of a choice for a petitioner from the book. May use {name}. */
  book_outcome: { approved: string; refused: string };
  /** The theme's own major stories, used when no outline can be written; each `book` is its id. */
  major_book: Outline[];
  /** Names for the Stewards of your Claude Code sessions, one picked for each. */
  stewards: string[];
  prompt: PromptWords;
  /** Null when only theme.yaml was read. */
  art: Art | null;
}

// ---------- art.yaml ----------

/** A sprite: rows of '#' (lit) and '.' (dark), all the same width. */
export type Grid = readonly string[];

export const POSES = ['stand', 'cheer', 'hold', 'kneel', 'fallen', 'walk'] as const;
export const THINGS = ['wealth', 'prize', 'tool', 'container', 'goods', 'message', 'light'] as const;
export const PLACES = ['tower', 'house', 'barrier'] as const;
export const GLYPHS = ['heart', 'spark', 'cloud', 'raincloud', 'bolt', 'smoke', 'pest', 'missile', 'ground', 'stand'] as const;
export const SITUATIONS = ['crowd', 'solo', 'pair', 'pile', 'object', 'place'] as const;
export const MOODS = ['joy', 'wonder', 'glory', 'anger', 'sorrow', 'ruin', 'want', 'threat'] as const;

export type Pose = (typeof POSES)[number];
export type Thing = (typeof THINGS)[number];
export type Place = (typeof PLACES)[number];
export type Glyph = (typeof GLYPHS)[number];
export type Situation = (typeof SITUATIONS)[number];
export type Mood = (typeof MOODS)[number];

/** The scenes shown after an answer: a meter moved up or down, an item won, a meter saved, a story
 * begun, a major story's chapter won, and its finale. */
export type SceneId = `${MeterId}-${'up' | 'down'}` | 'treasure' | 'saved' | 'story' | 'chapter' | 'finale';
export const SCENE_IDS: readonly SceneId[] = [...METERS.flatMap((m) => [`${m}-up`, `${m}-down`] as const), 'treasure', 'saved', 'story', 'chapter', 'finale'];

/** A scene in one line: a situation, what fills it, and a mood. */
export interface SceneLine {
  situation: Situation;
  pose?: Pose;
  thing?: Thing;
  place?: Place;
  /** How many in a crowd. */
  count?: number;
  /** A place in ruins. */
  broken?: boolean;
  mood?: Mood;
}

/** The stage every scene is composed on, in cells. */
export const SCENE_W = 48;
export const SCENE_H = 17;
/** The most figures in a crowd. */
export const CROWD_MAX = 6;

export interface Art {
  /** One per look, plus 'empty' (no one there) and 'fallen' (the reign is over). */
  portraits: Record<string, Grid>;
  meters: Record<MeterId, Grid>;
  /** The emblem beside the reign, and the mark beside an item. */
  chrome: { emblem: Grid; item: Grid };
  figure: Record<Pose, Grid>;
  thing: Record<Thing, Grid>;
  place: Record<Place, Grid>;
  /** Redrawn moods; any left out are the engine's own. */
  glyph: Partial<Record<Glyph, Grid>>;
  /** Scene table overrides, by scene. */
  scenes: Partial<Record<SceneId, SceneLine[]>>;
}

/** Sprite sizes by group, in cells: exactly, or at most. */
export const ART_SIZES = {
  portraits: { w: 16, h: 16, exact: true },
  meters: { w: 8, h: 8, exact: true },
  chrome: { w: 8, h: 8, exact: false },
  figure: { w: 10, h: 8, exact: false },
  thing: { w: 11, h: 9, exact: false },
  place: { w: 12, h: 13, exact: false },
} as const;

/** The largest each glyph may be, [width, height]. */
export const GLYPH_SIZES: Readonly<Record<Glyph, readonly [number, number]>> = {
  heart: [5, 4],
  spark: [3, 3],
  cloud: [16, 5],
  raincloud: [12, 4],
  bolt: [4, 5],
  smoke: [10, 4],
  pest: [5, 3],
  missile: [6, 3],
  ground: [SCENE_W, 1],
  stand: [13, 2],
};

/** The portraits every theme has besides one per look. */
export const PORTRAIT_EXTRAS = ['empty', 'fallen'] as const;
