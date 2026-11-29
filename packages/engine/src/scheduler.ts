// The asynchronous part of the game: what to have the model write ahead, the queue it fills, who
// comes before the ruler next, and the book's petitioner when no one written is ready in time.
// One request at a time (a local model takes one anyway), the most needed first: a story's next
// part as soon as its last decision is made; a major story's outline once one is wanted; a new
// story once one is due (sooner while a chapter wants one); a petitioner if none is queued, then
// more up to the target; news; an echo. Stories come first so that a player quicker than the model
// still meets them: the book's petitioner covers the wait. The major story's own visitors (the
// herald, a keystone, the finale) are the engine's, and come before the rest. A request no longer
// needed is aborted. The queue is part of the realm's state, so it is saved with it and survives a
// restart.

import { bookVisitor, numbered, type Draft } from './book.ts';
import { leanNext, leanSlot, type Difficulty } from './difficulty.ts';
import { MAJOR, chapterNow, chapterRole, outlineWanted, placeMajor, takeOutline } from './major.ts';
import { parseAnswer, parseOutline } from './parse.ts';
import { pickOne, type Clock, type Rng, type Writer } from './ports.ts';
import { buildRequest, outlineRequest, taskKind } from './prompt.ts';
import { decide, succeed, type Decision } from './realm.ts';
import { pickItemKind } from './rules.ts';
import type { Theme } from './theme.ts';
import {
  LIMITS,
  addFact,
  cloneRealm,
  findStory,
  heldKinds,
  openStories,
  type Entry,
  type MajorRole,
  type Queue,
  type RealmState,
  type Reign,
  type RequestKind,
  type Story,
  type Visitor,
  type World,
} from './world.ts';

/** How often a petitioner echoes the Steward's work, when there is work. */
export const ECHO_ODDS = 1 / 3;

/** Petitions to keep written ahead. */
export const QUEUE_TARGET = 3;
/** How long the hall waits for a written visitor before the book's petitioner comes in. */
export const FALLBACK_MS = 8000;

/** A story's next part waits at least this many days, and comes for certain after `forced`. */
const STORY_REST = 2;
const STORY_FORCED = 6;
/** Days between new stories, and between news. */
const SEED_EVERY = 5;
const NEWS_EVERY = 4;
/** An echo returns to a decision at least this many days old, or one from an earlier reign. */
const ECHO_AGE = 4;
/** The chance, on a day it could come, of each kind coming instead of a petitioner. */
const ODDS = { story: 0.45, seed: 0.5, news: 0.25, echo: 0.12 };

/** Something to have written: its queue key ('petition', 'seed', 'news', 'echo', 'story:<id>', or
 * 'major' for an outline). */
export interface Need {
  key: string;
  kind: RequestKind;
  story?: Story;
  /** The part a story's request is for. */
  part?: number;
  /** The decision an echo returns to. */
  past?: Entry;
  /** A new story's first visitor, for the chapter under way. */
  major?: MajorRole;
}

const isBefore = (reign: Reign, storyId: string) => reign.current?.kind === 'story' && reign.current.storyId === storyId;

/** Days since the last new story before the next may come: fewer while a chapter wants one. */
export const seedEvery = (world: World): number => (chapterNow(world) === null ? SEED_EVERY : MAJOR.seedEvery);

/** The same chapter story, or both none. */
const sameRole = (a: MajorRole | null | undefined, b: MajorRole | null | undefined) => (a?.id ?? null) === (b?.id ?? null) && (a?.chapter ?? null) === (b?.chapter ?? null);

/** What to write next, most needed first; null when everything is written. */
export function nextNeed(state: RealmState, target: number, rng: Rng): Need | null {
  const { world, reign, queue } = state;
  const failed = (key: string) => queue.failed[key] === world.tick;
  const open = openStories(world).sort((a, b) => a.touched - b.touched);
  for (const s of open) {
    const key = `story:${s.id}`;
    if (queue.ahead[key]?.part !== s.part && !failed(key) && !isBefore(reign, s.id)) return { key, kind: 'story', story: s, part: s.part };
  }
  if (outlineWanted(world) && !failed('major')) return { key: 'major', kind: 'major' };
  // A new story only once one could come in (pickNext's rule), so it never waits written for days.
  const seedDue = open.length < LIMITS.open && world.tick - world.lastSeed >= seedEvery(world);
  if (seedDue && !queue.ahead.seed && !failed('seed')) {
    const major = chapterRole(world);
    return major ? { key: 'seed', kind: 'seed', major } : { key: 'seed', kind: 'seed' };
  }
  // A petitioner when none is queued, then more up to the target.
  if (queue.petitions.length < Math.max(1, target)) return { key: 'petition', kind: 'petition' };
  if (!queue.ahead.news && !failed('news')) return { key: 'news', kind: 'news' };
  if (!queue.ahead.echo && !failed('echo')) {
    const past = world.stories.flatMap((s) => s.entries.filter((e) => e.reign < world.reign || e.day < reign.day - ECHO_AGE).map((e) => [s, e] as const));
    if (past.length) {
      const [story, entry] = pickOne(rng, past);
      return { key: 'echo', kind: 'echo', story, past: entry };
    }
  }
  return null;
}

/** Whether a request made for `need` is still wanted now. */
export function stillNeeded(state: RealmState, need: Need): boolean {
  const { world, reign, queue } = state;
  if (need.kind === 'petition') return true;
  if (need.kind === 'major') return outlineWanted(world);
  if (need.kind === 'story') {
    const s = findStory(world, need.story?.id ?? null);
    return !!s && !s.resolved && s.part === need.part && queue.ahead[need.key]?.part !== s.part && !isBefore(reign, s.id);
  }
  // A new story written for a chapter already won, or before the major story began, is not wanted.
  if (need.kind === 'seed') return openStories(world).length < LIMITS.open && !queue.ahead.seed && sameRole(need.major, chapterRole(world));
  return !queue.ahead[need.key];
}

function take(queue: Queue, key: string): Visitor | undefined {
  const v = queue.ahead[key];
  delete queue.ahead[key];
  return v;
}

/** Who comes before the ruler next, from the queue: the herald with news of the major story, and
 * its finale, before anyone; a story's next part once it has rested (and surely once it has waited
 * long); a chapter's keystone; a new story now and then; news; someone back about the past; else
 * the next petitioner. The same state back if no one written is ready. */
export function pickNext(state: RealmState, rng: Rng): RealmState {
  if (state.reign.current || state.reign.over) return state;
  const s = cloneRealm(state);
  const { world, queue } = s;
  const open = openStories(world);
  const due = open
    .filter((st) => world.tick - st.touched >= STORY_REST && queue.ahead[`story:${st.id}`]?.part === st.part)
    .sort((a, b) => a.touched - b.touched);
  const first = due[0];
  let v: Visitor | undefined;
  if (queue.ahead.herald) v = take(queue, 'herald');
  else if (queue.ahead.steward) v = take(queue, 'steward');
  else if (queue.ahead.finale) v = take(queue, 'finale');
  else if (first && (rng() < ODDS.story || world.tick - first.touched >= STORY_FORCED)) v = take(queue, `story:${first.id}`);
  else if (queue.ahead.keystone) v = take(queue, 'keystone');
  else if (queue.ahead.seed && open.length < LIMITS.open && world.tick - world.lastSeed >= seedEvery(world) && rng() < ODDS.seed) v = take(queue, 'seed');
  else if (queue.ahead.news && world.tick - world.lastNews >= NEWS_EVERY && rng() < ODDS.news) v = take(queue, 'news');
  else if (queue.ahead.echo && rng() < ODDS.echo) v = take(queue, 'echo');
  else if (queue.petitions.length) {
    // The first written, at normal; at another difficulty, whichever the hall leans toward.
    const i = leanNext(rng, queue.petitions.map((p) => p.slot), s.reign.meters, world.difficulty);
    v = queue.petitions.splice(i, 1)[0];
  }
  if (!v) return state;
  s.reign.current = v;
  return s;
}

/** The state with what was written for `need` taken into the queue. A petition that could not be
 * written is the book's; anything else that could not be is not asked for again until tomorrow. A
 * chapter story's first visitor is marked as one. */
export function queueWritten(state: RealmState, need: Need, draft: Draft | null, theme: Theme, rng: Rng): RealmState {
  const s = cloneRealm(state);
  const { queue, world } = s;
  if (need.kind === 'petition') {
    queue.petitions.push(numbered(queue, draft ?? bookVisitor(theme, leanSlot(rng, s.reign.meters, world.difficulty))));
  } else if (!draft) {
    queue.failed[need.key] = world.tick;
  } else if (draft.kind === 'petition') {
    // A story the model gave no name: a petitioner all the same.
    queue.petitions.push(numbered(queue, draft));
    queue.failed[need.key] = world.tick;
  } else {
    queue.ahead[need.key] = numbered(queue, need.major && draft.kind === 'seed' ? { ...draft, major: need.major } : draft);
  }
  return s;
}

/** The state with the book's petitioner before the ruler. */
export function placeBook(state: RealmState, theme: Theme, rng: Rng): RealmState {
  const s = cloneRealm(state);
  s.reign.current = numbered(s.queue, bookVisitor(theme, leanSlot(rng, s.reign.meters, s.world.difficulty)));
  return s;
}

/** One model call, as it went. */
export interface WriteReport {
  key: string;
  kind: RequestKind;
  ms: number;
  /** written: a visitor queued; failed: no usable answer; aborted: no longer needed; error: the call threw. */
  result: 'written' | 'failed' | 'aborted' | 'error';
  error?: string;
}

export interface SchedulerOptions {
  theme: Theme;
  writer: Writer;
  clock: Clock;
  rng: Rng;
  state: RealmState;
  /** Petitions to keep written ahead (QUEUE_TARGET). */
  target?: number;
  /** How long before the book's petitioner comes in (FALLBACK_MS). */
  fallbackMs?: number;
  /** How often a petitioner echoes the Steward's work, when there is work (ECHO_ODDS). */
  echo?: number;
  /** Called whenever the state changes, with the new state (to save it, or to tell clients). */
  onChange?: (state: RealmState) => void;
  /** Called after every model call. */
  onWrite?: (report: WriteReport) => void;
}

export class Scheduler {
  private realm: RealmState;
  private readonly opts: SchedulerOptions;
  private readonly target: number;
  private readonly fallbackMs: number;
  private started = false;
  private stopped = false;
  /** The writer is at work; cleared by the run itself, in the same step it finds nothing left. */
  private busy = false;
  private done: Promise<void> = Promise.resolve();
  private inflight: { need: Need; ctrl: AbortController } | null = null;
  private cancelWait: (() => void) | null = null;
  /** What the Steward is working on, for petitioners to echo; null when nothing is. */
  private stewardWork: string | null = null;
  private readonly echo: number;

  constructor(opts: SchedulerOptions) {
    this.opts = opts;
    this.realm = opts.state;
    this.target = opts.target ?? QUEUE_TARGET;
    this.fallbackMs = opts.fallbackMs ?? FALLBACK_MS;
    this.echo = opts.echo ?? ECHO_ODDS;
  }

  /** What the Steward is working on now, in plain words, or null: petitioners written from now on
   * may echo it. */
  setWork(work: string | null): void {
    this.stewardWork = work;
  }

  get state(): RealmState {
    return this.realm;
  }

  /** No one before the ruler yet: the next visitor is still being written. */
  get waiting(): boolean {
    return !this.realm.reign.current && !this.realm.reign.over;
  }

  /** The request being written now, if any. */
  get writing(): Need | null {
    return this.inflight?.need ?? null;
  }

  /** Brings the next visitor in if there is none, and starts writing ahead. */
  start(): void {
    if (this.started || this.stopped) return;
    this.started = true;
    const before = this.realm;
    if (this.waiting) this.next();
    if (this.realm !== before) this.changed();
    this.work();
  }

  /** Stops for good: the call in flight is aborted and the book's timer cancelled. */
  stop(): void {
    this.stopped = true;
    this.cancelWait?.();
    this.cancelWait = null;
    this.inflight?.ctrl.abort();
  }

  /** The ruler's choice. With `visitor` given, it applies only if that visitor is the one before
   * the ruler (a late answer to someone already gone changes nothing). */
  decide(approve: boolean, visitor?: string): Decision & { applied: boolean } {
    const cur = this.realm.reign.current;
    if (this.stopped || !cur || this.realm.reign.over || (visitor !== undefined && visitor !== cur.id)) {
      return { state: this.realm, events: [], applied: false };
    }
    const d = decide(this.realm, approve, this.opts.theme);
    this.realm = d.state;
    this.dropStale();
    if (this.waiting) this.next();
    this.changed();
    this.work();
    return { state: this.realm, events: d.events, applied: true };
  }

  /** The next ruler; `why` words the reign's end when the ruler steps down for a reason. */
  succeed(why?: (nth: string, days: number) => string): RealmState {
    if (this.stopped) return this.realm;
    this.realm = succeed(this.realm, this.opts.theme, why);
    this.dropStale();
    this.next();
    this.changed();
    this.work();
    return this.realm;
  }

  /** Remembers `text` in the realm, about the work your sessions do. */
  note(text: string): RealmState {
    if (this.stopped) return this.realm;
    const s = cloneRealm(this.realm);
    addFact(s.world, text, ['work']);
    this.realm = s;
    this.changed();
    return this.realm;
  }

  /** Brings `name` before the ruler next, with news of the work in `text`: a Steward's report
   * comes before anyone but the herald, and a newer report replaces one not yet heard. */
  report(name: string, look: string, text: string, session = ''): RealmState {
    if (this.stopped) return this.realm;
    const s = cloneRealm(this.realm);
    const draft: Draft = { kind: 'news', name, look, request: text, slot: 'D01', storyId: null, part: null, title: null, premise: null, about: [], remember: '', ifApproved: '', ifRefused: '', gift: 'none', giftName: null, giftAbout: null, giftKind: null, written: false, steward: session };
    s.queue.ahead.steward = numbered(s.queue, draft);
    this.realm = s;
    if (this.waiting) this.next();
    this.changed();
    return this.realm;
  }

  /** Plays on at `difficulty` from the next visitor picked. Whoever is before the ruler stays. */
  setDifficulty(difficulty: Difficulty): RealmState {
    if (this.stopped || this.realm.world.difficulty === difficulty) return this.realm;
    const s = cloneRealm(this.realm);
    s.world.difficulty = difficulty;
    this.realm = s;
    this.changed();
    return this.realm;
  }

  /** Resolves once nothing is being written (tests, and a player that wants to wait). */
  async idle(): Promise<void> {
    while (this.busy) await this.done;
  }

  private changed(): void {
    this.opts.onChange?.(this.realm);
  }

  private dropStale(): void {
    const f = this.inflight;
    if (f && !stillNeeded(this.realm, f.need)) f.ctrl.abort();
  }

  /**
   * Someone before the ruler, from the queue; else, after a while, the book's petitioner.
   * The wait's timer starts once: something written that can't come in yet does not
   * push the book back.
   */
  private next(): void {
    if (!this.stopped) this.realm = pickNext(placeMajor(this.realm, this.opts.theme, this.opts.rng), this.opts.rng);
    if (this.stopped || !this.waiting) {
      this.cancelWait?.();
      this.cancelWait = null;
      return;
    }
    if (this.cancelWait) return;
    this.cancelWait = this.opts.clock.after(this.fallbackMs, () => {
      this.cancelWait = null;
      if (this.stopped || !this.waiting) return;
      this.realm = placeBook(this.realm, this.opts.theme, this.opts.rng);
      this.changed();
    });
  }

  private work(): void {
    if (this.busy || this.stopped) return;
    this.busy = true;
    this.done = this.run();
  }

  private async run(): Promise<void> {
    try {
      for (let need = nextNeed(this.realm, this.target, this.opts.rng); need && !this.stopped; need = nextNeed(this.realm, this.target, this.opts.rng)) {
        await this.write(need);
      }
    } finally {
      this.busy = false;
    }
  }

  private async write(need: Need): Promise<void> {
    const { clock, writer, theme, rng } = this.opts;
    const started = clock.now();
    const ctrl = new AbortController();
    this.inflight = { need, ctrl };
    let raw: string | null = null;
    let error: string | undefined;
    const kind = need.kind;
    // What a climax or an echo may win is the engine's pick, made now and told to the model.
    const task = kind === 'major' ? null : taskKind(kind, need.story);
    const gift = task === 'climax' || task === 'echo' ? pickItemKind(heldKinds(this.realm), task, rng) : undefined;
    try {
      const { world, reign, queue } = this.realm;
      const avoid = [...reign.recent, ...queue.petitions.map((p) => p.slot)];
      // Now and then a petitioner's concern echoes the Steward's work (no draw at all without it).
      const work = kind === 'petition' && this.stewardWork && rng() < this.echo ? this.stewardWork : undefined;
      const req = kind === 'major' ? outlineRequest(theme, { world, reign }, rng) : buildRequest(theme, kind, { world, reign, story: need.story, past: need.past, avoid, gift, work }, rng);
      raw = await writer.write(req, ctrl.signal);
    } catch (e) {
      error = e instanceof Error ? e.message : String(e);
    } finally {
      this.inflight = null;
    }
    const report = { key: need.key, kind, ms: clock.now() - started };
    if (this.stopped || ctrl.signal.aborted || !stillNeeded(this.realm, need)) {
      this.opts.onWrite?.({ ...report, result: 'aborted' });
      return;
    }
    const written = (ok: boolean) => this.opts.onWrite?.(error ? { ...report, result: 'error', error } : { ...report, result: ok ? 'written' : 'failed' });
    if (kind === 'major') {
      const outline = raw === null ? null : parseOutline(raw, theme, rng);
      written(!!outline);
      this.realm = takeOutline(this.realm, outline, theme);
    } else {
      const draft = raw === null ? null : parseAnswer(raw, kind, theme, rng, need.story, gift);
      written(!!draft);
      this.realm = queueWritten(this.realm, need, draft, theme, rng);
    }
    // A chapter story that could not be begun today gets its keystone instead.
    this.realm = placeMajor(this.realm, theme, rng);
    if (this.waiting) this.next();
    this.changed();
  }
}
