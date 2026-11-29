// What is kept. The world outlasts every ruler: stories, the bigger threads visitors carry from
// part to part with every decision on them; the major story above them, five chapters long, and
// those already completed; facts, one-off things worth remembering; and the items held, each
// steadying a meter, rescuing the reign once a ruler, or simply part of the tale. The reign is one
// ruler's run, with the once-a-ruler charges it has used. The queue is every visitor already
// written ahead. All three are plain data, saved as one JSON document, so a restart (or a new
// ruler) carries on where the realm was.

import { isDifficulty, type Difficulty } from './difficulty.ts';
import { isSlotId, type Effect, type SlotId } from './dilemmas.ts';
import { METERS, isMeterId, startMeters, type Edge, type MeterId, type Meters } from './meters.ts';

/** What kind of day it is: a request of the visitor's own; one that begins a story; a story's next
 * part; someone back about a decision made long ago; or news, with no choice. */
export const VISITOR_KINDS = ['petition', 'seed', 'story', 'echo', 'news'] as const;
export type VisitorKind = (typeof VISITOR_KINDS)[number];

/** What the model is asked to write: a visitor of each kind, or a major story's outline. */
export const REQUEST_KINDS = [...VISITOR_KINDS, 'major'] as const;
export type RequestKind = (typeof REQUEST_KINDS)[number];

/** What an item does, by its kind: steadies one meter; keeps one meter from its edges once a
 * ruler (a meter ward); keeps any meter from its edge once a ruler (the ward); turns back a choice
 * that would end the reign once a ruler (second wind); or nothing (a keepsake). The engine picks
 * the kind and decides the effect, so no item can break the balance; the model only names it. */
export const ITEM_KINDS = [
  'steady_wealth',
  'steady_people',
  'steady_power',
  'steady_magic',
  'ward_wealth',
  'ward_people',
  'ward_power',
  'ward_magic',
  'ward',
  'second_wind',
  'keepsake',
] as const;
export type ItemKind = (typeof ITEM_KINDS)[number];

/** How rare each kind is. A climax or an echo mostly gives a common one (rules.ts). */
export const ITEM_TIERS: Readonly<Record<'common' | 'rare', readonly ItemKind[]>> = {
  common: ['steady_wealth', 'steady_people', 'steady_power', 'steady_magic', 'ward_wealth', 'ward_people', 'ward_power', 'ward_magic', 'keepsake'],
  rare: ['ward', 'second_wind'],
};

export const LIMITS = {
  /** Facts remembered; past this, the oldest go. */
  facts: 60,
  /** Items held; past this, the oldest is lost. */
  items: 4,
  /** Stories under way at once. */
  open: 2,
  /** Ended stories kept; what came of older ones stays as facts. */
  ended: 12,
  /** Parts in a story; the last is its climax. */
  parts: 4,
  /** Chapters in a major story, the same for every theme; then its finale. */
  chapters: 5,
} as const;

/** One decision on a story: what was asked, what the ruler chose, what came of it. */
export interface Entry {
  reign: number;
  day: number;
  asked: string;
  approved: boolean;
  outcome: string;
}

export interface Story {
  id: string;
  title: string;
  premise: string;
  people: string[];
  entries: Entry[];
  /** The part the next visitor brings (1 was the visitor who began it). */
  part: number;
  /** The tick it last moved on. */
  touched: number;
  resolved: boolean;
  ending: string | null;
  /** A chapter story: the major story it serves, and the chapter (0 to 4). Absent for the rest. */
  major?: { id: string; chapter: number };
}

/** Which choice serves a major story. */
export type Serves = 'approve' | 'refuse';

/** A visitor written into a major story's outline: a chapter's keystone, or the finale. */
export interface OutlineVisitor {
  name: string;
  look: string;
  request: string;
  slot: SlotId;
  serves: Serves;
}

/** A major story as planned in one go: five chapters, each with its keystone, then the finale,
 * with a clean ending (`won`) and a costly one, and the relic it leaves. */
export interface Outline {
  /** The id of the theme's own outline it is; null for one the model wrote. */
  book: string | null;
  title: string;
  premise: string;
  /** What the herald says to announce it. */
  opening: string;
  /** What the line of rulers is called once it is finished. */
  epithet: string;
  chapters: { title: string; brief: string; keystone: OutlineVisitor }[];
  finale: OutlineVisitor & { won: string; costly: string };
  relic: { name: string; about: string };
}

/** The major story under way. */
export interface Major {
  id: string;
  outline: Outline;
  /** The tick the herald announced it; null until then, and no chapter story begins before. */
  begun: number | null;
  /** The chapter under way, 0 to 4; 5 once every chapter is won and the finale is next. */
  chapter: number;
  /** Steps won and setbacks in the chapter under way. */
  won: number;
  setbacks: number;
  /** Which ruler won each chapter, by reign, in order. */
  winners: number[];
  /** The furthest chapter each ruler who carried it reached (1 to 5; 6: the finale). */
  reached: { reign: number; chapter: number }[];
  /** The tick its last chapter story or keystone began, or it did. */
  lastStory: number;
  /** The tick its last chapter was won, or it began. */
  lastWon: number;
}

/** A major story completed. */
export interface MajorDone {
  title: string;
  epithet: string;
  ending: 'won' | 'costly';
  /** The ruler it ended under. */
  reign: number;
  tick: number;
  /** The id of the theme's own outline it was, if it was one. */
  book: string | null;
}

/** What a visitor is to the major story: a chapter story's first visitor, a chapter's keystone,
 * the finale, or the herald's news that it begins or passes to a new ruler. */
export interface MajorRole {
  id: string;
  as: 'chapter' | 'keystone' | 'finale' | 'begins' | 'inherited';
  /** The chapter (0 to 4) a chapter story or keystone serves; null for the rest. */
  chapter: number | null;
}

/** What a decision did to the major story: a step won toward the chapter, the chapter won with
 * it, a setback, or the finale decided and the major story complete. */
export type MajorStep =
  | { kind: 'step' | 'won' | 'setback'; title: string; chapter: string; numeral: number; won: number; needed: number }
  | { kind: 'complete'; title: string; epithet: string; ending: 'won' | 'costly' };

/** One line on a reign that ended with a major story under way: this ruler won more of its
 * chapters than any before, or one before won more (`chapter`: where they left it; null for the
 * finale). */
export type Legacy = { kind: 'furthest'; title: string } | { kind: 'behind'; reign: number; chapter: string | null };

/** Something worth remembering, and who or what it is about. */
export interface Fact {
  text: string;
  about: string[];
  tick: number;
}

/** Something held: its name and story are the model's, what it does is its kind's. */
export interface Item {
  name: string;
  about: string;
  kind: ItemKind;
  tick: number;
}

export interface World {
  /** Which ruler this is (1: the first). */
  reign: number;
  /** Days, counted across every reign. */
  tick: number;
  /** The longest reign, in days. */
  best: number;
  lastSeed: number;
  lastNews: number;
  stories: Story[];
  facts: Fact[];
  items: Item[];
  /** The major story under way, or waiting for the herald; null between them. */
  major: Major | null;
  /** Major stories completed, oldest first. */
  majors: MajorDone[];
  /** Outlines that came to nothing since the last was taken; at two, the theme's own is used. */
  outlineFails: number;
  /** Which requests the hall leans toward (difficulty.ts). */
  difficulty: Difficulty;
}

/** Which choice wins the visitor's item, if either. */
export type Gift = 'approve' | 'refuse' | 'none';

/** A day's visitor (or news), as written and checked. */
export interface Visitor {
  /** Unique within the realm: a decision names the visitor it answers. */
  id: string;
  kind: VisitorKind;
  name: string;
  look: string;
  /** Their plea; for news, the news. */
  request: string;
  /** What they ask for: its effects are the engine's (news: unused). */
  slot: SlotId;
  ifApproved: string;
  ifRefused: string;
  /** Something worth remembering from it ('' for nothing). */
  remember: string;
  /** The people (and places) in it. */
  about: string[];
  /** The story it carries on (story) or returns to (echo), and which part it is (story). */
  storyId: string | null;
  part: number | null;
  /** The story it begins (seed). */
  title: string | null;
  premise: string | null;
  gift: Gift;
  giftName: string | null;
  giftAbout: string | null;
  /** What the item does: the engine's pick, made when the request was written. */
  giftKind: ItemKind | null;
  /** Written by the model (false: from the theme's book). */
  written: boolean;
  /** What it is to the major story, if anything. */
  major?: MajorRole;
  /** A Steward's report to court, from the session it names (at a succession it goes back ahead of
   * the rest, as it came). */
  steward?: string;
  /** Which choice serves the major story: a chapter story's climax, a keystone, the finale. */
  serves?: Serves;
}

/** What the last decision did. */
export interface Last {
  visitor: string;
  effect: Effect;
  outcome: string | null;
  /** Null after news, which has no choice. */
  approved: boolean | null;
  /** The name of an item won. */
  gift: string | null;
  /** A ward that kept a meter from its edge (the first, when more than one did). */
  saved: { item: string; meter: MeterId } | null;
  /** Second wind, that turned back a choice that would have ended the reign. */
  reprieved: { item: string } | null;
  /** What it did to the major story. */
  major: MajorStep | null;
}

/** One ruler's run. */
export interface Reign {
  day: number;
  meters: Meters;
  over: boolean;
  /** How it ended: the meter, and which end it reached. */
  end: { meter: MeterId; edge: Edge } | null;
  /** The ward has been used this reign. */
  warded: boolean;
  /** The meters whose own ward has been used this reign. */
  wardedMeters: MeterId[];
  /** Second wind has been used this reign. */
  reprieved: boolean;
  current: Visitor | null;
  last: Last | null;
  /** Slots asked for lately, so the next petitioners ask for something else. */
  recent: SlotId[];
  /** How the reign compares with those before it on the major story, once it is over. */
  legacy: Legacy | null;
}

/** Visitors written ahead. `ahead` holds one per slot key: 'seed', 'news', 'echo', 'story:<id>',
 * and the major story's own: 'herald', 'keystone', 'finale'. */
export interface Queue {
  petitions: Visitor[];
  ahead: Record<string, Visitor>;
  /** A slot key the model could not write, and the tick: not asked again until the next. */
  failed: Record<string, number>;
  /** The number of the next visitor's id. */
  next: number;
}

/** The save's version: 2 keeps the major stories. */
export const REALM_VERSION = 2;

export interface RealmState {
  version: typeof REALM_VERSION;
  world: World;
  reign: Reign;
  queue: Queue;
}

export function newWorld(difficulty: Difficulty = 'normal'): World {
  return { reign: 1, tick: 0, best: 0, lastSeed: -99, lastNews: -99, stories: [], facts: [], items: [], major: null, majors: [], outlineFails: 0, difficulty };
}

export function newReign(): Reign {
  return { day: 1, meters: startMeters(), over: false, end: null, warded: false, wardedMeters: [], reprieved: false, current: null, last: null, recent: [], legacy: null };
}

export function newQueue(): Queue {
  return { petitions: [], ahead: {}, failed: {}, next: 1 };
}

export function newRealm(difficulty: Difficulty = 'normal'): RealmState {
  return { version: REALM_VERSION, world: newWorld(difficulty), reign: newReign(), queue: newQueue() };
}

/** A deep copy: the reducer changes the copy, never what it was given. */
export function cloneRealm(state: RealmState): RealmState {
  return JSON.parse(JSON.stringify(state)) as RealmState;
}

export const isChoice = (v: Visitor): boolean => v.kind !== 'news';
export const isClimax = (v: Visitor): boolean => v.kind === 'story' && (v.part ?? 0) >= LIMITS.parts;

export function openStories(world: World): Story[] {
  return world.stories.filter((s) => !s.resolved);
}

export function findStory(world: World, id: string | null): Story | undefined {
  return id === null ? undefined : world.stories.find((s) => s.id === id);
}

/** Remembers `text` (once), keeping the newest 60. Changes `world`. */
export function addFact(world: World, text: string, about: readonly string[]): void {
  const t = text.trim();
  if (!t || world.facts.some((f) => f.text === t)) return;
  world.facts.push({ text: t, about: [...about], tick: world.tick });
  if (world.facts.length > LIMITS.facts) world.facts.splice(0, world.facts.length - LIMITS.facts);
}

/** A new item; past the most that can be held, the oldest is lost. Changes `world`. */
export function addItem(world: World, item: Item): void {
  world.items.push(item);
  if (world.items.length > LIMITS.items) world.items.splice(0, world.items.length - LIMITS.items);
}

/** Lets ended stories past the newest dozen go. Changes `world`. */
export function trimEnded(world: World): void {
  const ended = world.stories.filter((s) => s.resolved);
  if (ended.length <= LIMITS.ended) return;
  const gone = new Set(ended.slice(0, ended.length - LIMITS.ended));
  world.stories = world.stories.filter((s) => !gone.has(s));
}

const wordsOf = (s: string): Set<string> => new Set(s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 3));

/** The facts most about `words` (shared words count), then the newest. */
export function relevant(world: World, words: readonly string[], n = 4): Fact[] {
  const keys = new Set(words.flatMap((w) => [...wordsOf(w)]));
  const score = (f: Fact) => {
    const own = new Set([...wordsOf(f.text), ...f.about.flatMap((a) => [...wordsOf(a)])]);
    let shared = 0;
    for (const w of own) if (keys.has(w)) shared++;
    return shared;
  };
  return [...world.facts].sort((a, b) => score(b) - score(a) || b.tick - a.tick).slice(0, n);
}

/** The meter a steadying item steadies (steady_power: power), or null. */
export function steadies(kind: ItemKind): MeterId | null {
  for (const m of METERS) if (kind === `steady_${m}`) return m;
  return null;
}

/** The meter a meter ward keeps from its edges (ward_power: power), or null. */
export function wards(kind: ItemKind): MeterId | null {
  for (const m of METERS) if (kind === `ward_${m}`) return m;
  return null;
}

/** Whether an item of this kind has used its once-a-ruler charge this reign (never, for a kind
 * that has none). */
export function spent(kind: ItemKind, reign: Reign): boolean {
  const own = wards(kind);
  if (own) return reign.wardedMeters.includes(own);
  if (kind === 'ward') return reign.warded;
  return kind === 'second_wind' && reign.reprieved;
}

export function isItemKind(x: unknown): x is ItemKind {
  return typeof x === 'string' && (ITEM_KINDS as readonly string[]).includes(x);
}

/** The kinds of item held, and those that visitors already written may win: a new item is none
 * of them while any other kind is left. */
export function heldKinds(state: RealmState): ItemKind[] {
  const { world, reign, queue } = state;
  const written = [reign.current, ...queue.petitions, ...Object.values(queue.ahead)];
  return [...world.items.map((i) => i.kind), ...written.flatMap((v) => (v?.giftKind ? [v.giftKind] : []))];
}

// ---------- reading a kept realm back ----------

/** A kept realm, read back and checked; throws, saying what is wrong, if it is not one. */
export function parseRealm(text: string): RealmState {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (e) {
    throw new Error(`not JSON (${(e as Error).message})`);
  }
  const s = asObject(raw, 'realm');
  if (s.version !== 1 && s.version !== REALM_VERSION) throw new Error(`realm: unknown version ${JSON.stringify(s.version)}`);
  const w = asObject(s.world, 'world');
  const r = asObject(s.reign, 'reign');
  const q = asObject(s.queue, 'queue');
  if (s.version === 1) {
    // A realm kept before major stories: none under way, none completed, and the reign has no
    // legacy line (nor did its last decision move one: below).
    Object.assign(w, { major: null, majors: [], outlineFails: 0 });
    r.legacy = null;
    s.version = REALM_VERSION;
  }
  for (const k of ['reign', 'tick', 'best', 'lastSeed', 'lastNews', 'outlineFails'] as const) asNumber(w[k], `world.${k}`);
  for (const k of ['stories', 'facts', 'items', 'majors'] as const) asArray(w[k], `world.${k}`);
  // A realm kept before difficulty plays at normal.
  w.difficulty ??= 'normal';
  if (!isDifficulty(w.difficulty)) throw new Error(`world.difficulty: unknown difficulty ${JSON.stringify(w.difficulty)}`);
  if (w.major !== null) checkMajor(w.major);
  if (r.legacy !== null) asObject(r.legacy, 'reign.legacy');
  asNumber(r.day, 'reign.day');
  const meters = asObject(r.meters, 'reign.meters');
  for (const m of METERS) asNumber(meters[m], `reign.meters.${m}`);
  if (typeof r.over !== 'boolean' || typeof r.warded !== 'boolean') throw new Error('reign: over and warded must be true or false');
  // A realm kept before the meter wards and second wind: their charges are unused, and the last
  // decision turned nothing back. Kept before major stories, it moved none.
  r.wardedMeters ??= [];
  r.reprieved ??= false;
  for (const m of asArray(r.wardedMeters, 'reign.wardedMeters')) if (!isMeterId(m)) throw new Error(`reign.wardedMeters: unknown meter ${JSON.stringify(m)}`);
  if (typeof r.reprieved !== 'boolean') throw new Error('reign.reprieved: must be true or false');
  if (r.last != null) {
    const last = asObject(r.last, 'reign.last');
    last.reprieved ??= null;
    last.major ??= null;
  }
  if (r.end !== null) {
    const end = asObject(r.end, 'reign.end');
    if (!isMeterId(end.meter) || (end.edge !== 'empty' && end.edge !== 'full')) throw new Error('reign.end: not a meter and an edge');
  }
  if (r.current !== null) checkVisitor(r.current, 'reign.current');
  for (const slot of asArray(r.recent, 'reign.recent')) if (!isSlotId(slot)) throw new Error(`reign.recent: unknown slot ${JSON.stringify(slot)}`);
  asArray(q.petitions, 'queue.petitions').forEach((v, i) => checkVisitor(v, `queue.petitions.${i}`));
  for (const [key, v] of Object.entries(asObject(q.ahead, 'queue.ahead'))) checkVisitor(v, `queue.ahead.${key}`);
  asObject(q.failed, 'queue.failed');
  asNumber(q.next, 'queue.next');
  return raw as RealmState;
}

function checkVisitor(v: unknown, where: string): void {
  const o = asObject(v, where);
  for (const k of ['id', 'kind', 'name', 'look', 'request', 'slot'] as const) {
    if (typeof o[k] !== 'string') throw new Error(`${where}.${k}: not text`);
  }
  if (!(VISITOR_KINDS as readonly string[]).includes(o.kind as string)) throw new Error(`${where}.kind: unknown kind`);
  if (!isSlotId(o.slot)) throw new Error(`${where}.slot: unknown slot`);
  if (o.major !== undefined && typeof asObject(o.major, `${where}.major`).id !== 'string') throw new Error(`${where}.major.id: not text`);
}

function checkMajor(v: unknown): void {
  const m = asObject(v, 'world.major');
  if (typeof m.id !== 'string') throw new Error('world.major.id: not text');
  const outline = asObject(m.outline, 'world.major.outline');
  if (asArray(outline.chapters, 'world.major.outline.chapters').length !== LIMITS.chapters) throw new Error(`world.major.outline.chapters: not ${LIMITS.chapters}`);
  asObject(outline.finale, 'world.major.outline.finale');
  asObject(outline.relic, 'world.major.outline.relic');
  for (const k of ['chapter', 'won', 'setbacks', 'lastStory', 'lastWon'] as const) asNumber(m[k], `world.major.${k}`);
  if (m.begun !== null) asNumber(m.begun, 'world.major.begun');
  asArray(m.winners, 'world.major.winners');
  asArray(m.reached, 'world.major.reached');
}

function asObject(v: unknown, where: string): Record<string, unknown> {
  if (typeof v !== 'object' || v === null || Array.isArray(v)) throw new Error(`${where}: not an object`);
  return v as Record<string, unknown>;
}

function asArray(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v)) throw new Error(`${where}: not a list`);
  return v;
}

function asNumber(v: unknown, where: string): number {
  if (typeof v !== 'number' || !Number.isFinite(v)) throw new Error(`${where}: not a number`);
  return v;
}
