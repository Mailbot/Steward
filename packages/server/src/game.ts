// The game the server plays: the active theme's realm and its scheduler, the realm saved on every
// change, and a `rev` that changes with it so a held request can be answered the moment it does.
// Each theme keeps a realm of its own. A switch stops the scheduler (aborting the model call in
// flight), saves that realm with its queue as it stands, and loads the other theme's. The
// difficulty is the realm's too: a new realm starts at the server's, and one already kept plays at
// its own until it is changed. Decisions, successions, switches and changes of difficulty are
// applied one at a time, in the order they came. A visitor can be given a least time before the
// ruler (minAnswerMs): an answer sent sooner waits until then, so no one can answer faster than
// they could read, and the model is never asked for visitors faster than that. The game also keeps
// your Claude Code sessions (work.ts): while one needs you, no answer is taken, and its theme's
// realm hears from its Steward. Given a transcriber (voice.ts), it can write your speech down, so
// a session can be answered in your own words.

import {
  Scheduler,
  fill,
  chronicleView,
  stateView,
  type Chronicle,
  type ClientPack,
  type Clock,
  type DebugEntries,
  type Difficulty,
  type RealmState,
  type Rng,
  type State,
  type ThemeList,
  type WriteReport,
  type Writer,
} from '@steward/engine';
import { systemClock } from './clock.ts';
import type { DebugRing } from './debug.ts';
import { decisionLine, queueDepth, type Logger } from './log.ts';
import { loadRealm, type RealmStore } from './store.ts';
import { brokenReason, clientPack, isGood, themeInfo, type GoodEntry, type ThemeEntry, type ThemeLibrary } from './themes.ts';
import type { Transcriber } from './voice.ts';
import { Work, type Answer, type HookInput, type WorkHost, type WorkSaved } from './work.ts';

/** How long after a page last asked anything an announcement still counts as seen. */
export const WATCHING_MS = 120_000;

/** The sessions kept from before; none if none are kept, or they cannot be read. */
/** Whether `v` is the sessions as they are kept: a list of them, each with its id and theme. */
function isWorkSaved(v: unknown): v is WorkSaved {
  const w = v as Partial<WorkSaved> | null;
  return !!w && typeof w === 'object' && Array.isArray(w.sessions) && w.sessions.every((s) => !!s && typeof s === 'object' && typeof s.id === 'string' && typeof s.theme === 'string');
}

/** The sessions kept; none when there are none, or they cannot be read (then set aside as .bad). */
async function loadWork(opts: GameOptions): Promise<WorkSaved | null> {
  let why: string;
  try {
    const text = await opts.store.load('work');
    if (!text) return null;
    const saved: unknown = JSON.parse(text);
    if (isWorkSaved(saved)) return saved;
    why = 'they are not a list of sessions';
  } catch (e) {
    why = e instanceof Error ? e.message : String(e);
  }
  const aside = await opts.store.setAside('work').catch(() => null);
  opts.log.warn(`the sessions kept could not be read (${why})${aside ? `; set aside as ${aside}` : ''}; starting with none`);
  return null;
}

/** Names run together: "a", "a and b", "a, b and c". */
function listed(names: readonly string[]): string {
  return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}`;
}

/** The theme played when the one asked for cannot be. */
export const DEFAULT_THEME = 'fantasy';

export interface GameOptions {
  library: ThemeLibrary;
  store: RealmStore;
  writer: Writer;
  log: Logger;
  clock?: Clock;
  rng?: Rng;
  /** Petitions to keep written ahead. */
  target?: number;
  /** How long before the book's petitioner comes in. */
  fallbackMs?: number;
  /** Where each decision is kept for the debug panel (the model calls go there from the writer). */
  debug?: DebugRing;
  /** The difficulty a new realm starts at (normal by default). A realm already kept plays at its own. */
  difficulty?: Difficulty;
  /** The least time a visitor is before the ruler before an answer to them is taken, in ms: one
   * sent sooner waits until then (0, the default: taken at once). */
  minAnswerMs?: number;
  /** How long a session's question may wait for an answer here (work.ts HOLD_MS by default). */
  holdMs?: number;
  /** How often a petitioner echoes what the open court's Steward is doing (the engine's ECHO_ODDS). */
  echo?: number;
  /** What writes speech down (POST /api/voice). With one, a question or the end of a turn may be
   * answered in your own words, and the end of a turn waits for you while you play; without one
   * (the default), neither does. */
  transcriber?: Transcriber | null;
}

export type SwitchResult = { ok: true; state: State } | { ok: false; status: 404 | 409; error: string };

interface Active {
  entry: GoodEntry;
  scheduler: Scheduler;
}

/** The theme to start on: the one asked for if it loads; else, saying why, the default; else any
 * theme that loads. Throws if none does. */
export function chooseTheme(entries: readonly ThemeEntry[], wanted: string, log: Logger): GoodEntry {
  const asked = entries.find((e) => e.id === wanted);
  if (isGood(asked)) return asked;
  const fallback = entries.find((e) => e.id === DEFAULT_THEME && isGood(e)) ?? entries.find(isGood);
  if (!fallback) throw new Error(`no theme can be played (${entries.map((e) => `${e.id}: ${brokenReason(e.errors)}`).join('; ') || 'none installed'})`);
  const why = asked ? `is broken (${brokenReason(asked.errors)})` : 'is not installed';
  log.warn(`theme "${wanted}" ${why}; starting on "${fallback.id}"`);
  return fallback as GoodEntry;
}

export class Game {
  private readonly opts: GameOptions;
  private readonly clock: Clock;
  private active!: Active;
  /** Starts at the time the server did, so a rev a client kept from before a restart never matches. */
  private rev: number;
  private readonly waiters = new Set<() => void>();
  private queue: Promise<unknown> = Promise.resolve();
  private closed = false;
  /** The visitor before the ruler, and when they came. */
  private shown: { id: string | null; at: number } = { id: null, at: 0 };
  /** When someone last played (anything but the page's automatic checks; the app says which). */
  private played: number;
  /** When a page last asked anything, a held request too. */
  /** When someone last played (not when the game started): a question is held only then. */
  private playedAt = -Infinity;
  private work!: Work;
  /** The session whose court the game last followed to its realm. */
  private followed: string | null = null;
  /** What the realms not being played are to remember, and the work seen done in each, kept until
   * they are played. */
  private readonly later = new Map<string, { notes: string[]; done: string[] }>();

  /** The game on theme `id`, with its realm as it was kept. */
  static async start(opts: GameOptions, id: string): Promise<Game> {
    const entry = opts.library.find(id);
    if (!isGood(entry)) throw new Error(`theme "${id}" cannot be played`);
    const state = await loadRealm(opts.store, id, opts.log, opts.difficulty);
    return new Game(opts, entry, state, await loadWork(opts));
  }

  private constructor(opts: GameOptions, entry: GoodEntry, state: RealmState, work: WorkSaved | null) {
    this.opts = opts;
    this.clock = opts.clock ?? systemClock;
    this.rev = Math.floor(this.clock.now());
    this.played = this.clock.now();
    this.activate(entry, state);
    this.work = new Work(this.workHost(), work, { holdMs: opts.holdMs });
    this.followed = this.work.courtSession()?.id ?? null;
    this.active.scheduler.setWork(this.courtWork());
  }

  get themeId(): string {
    return this.active.entry.id;
  }

  /** Someone played: an answer, a look at the state or the chronicle, a switch. */
  touch(): void {
    this.played = this.clock.now();
    this.playedAt = this.played;
  }

  /** How long since anyone played, in ms. */
  idleMs(): number {
    return this.clock.now() - this.played;
  }


  /** A Claude Code hook: what to answer it, once there is an answer. */
  hook(input: HookInput, gone?: AbortSignal): Promise<Record<string, unknown>> {
    return this.work.hook(input, gone);
  }

  /** What writes speech down here; null: nothing does. */
  transcriber(): Transcriber | null {
    return this.opts.transcriber ?? null;
  }

  /** The answer to an announcement: an option, your own words, or 'defer'. Why not, if it is not
   * taken. */
  answer(id: string, given: Answer): Promise<State | 'gone' | 'no such option' | 'not in words'> {
    return this.inTurn(() => {
      const r = this.work.answer(id, given);
      if (r !== 'taken') return r;
      // Whoever was before the ruler counts as just come, so a swipe meant for the announcement
      // cannot answer them too.
      this.shown = { id: this.active.scheduler.state.reign.current?.id ?? null, at: this.clock.now() };
      return this.state();
    });
  }

  /** Sets aside a session's report, as seen. Null if it has none. */
  seen(session: string): Promise<State | null> {
    return this.inTurn(() => (this.work.seen(session) ? this.state() : null));
  }

  /** Opens a session's court: its theme's realm is played from now on. Null if there is no such session. */
  async openCourt(session: string): Promise<State | null> {
    const theme = this.work.open(session);
    if (theme === null) return null;
    if (theme !== this.active.entry.id) {
      const r = await this.switchTheme(theme);
      if (!r.ok) return null;
    }
    return this.state();
  }

  /** The reign now. */
  state(): State {
    const { entry, scheduler } = this.active;
    return stateView(scheduler.state, entry.theme, { id: entry.id, hash: entry.hash }, this.rev, this.work?.view());
  }

  chronicle(): Chronicle {
    const { entry, scheduler } = this.active;
    return chronicleView(scheduler.state, entry.theme);
  }

  /** Resolves when the state's rev is no longer `since`, after `ms`, or when `signal` aborts. */
  waitForChange(since: number, ms: number, signal?: AbortSignal): Promise<void> {
    if (this.rev !== since || ms <= 0 || this.closed || signal?.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        cancel();
        this.waiters.delete(done);
        signal?.removeEventListener('abort', done);
        resolve();
      };
      const cancel = this.clock.after(ms, done);
      this.waiters.add(done);
      signal?.addEventListener('abort', done, { once: true });
    });
  }

  /** The choice, for the visitor named; any other visitor's changes nothing. Sent before the
   * visitor has been there minAnswerMs, it waits until then; if `signal` aborts meanwhile, it is
   * dropped. */
  async decide(visitor: string, approve: boolean, signal?: AbortSignal): Promise<State> {
    // A session needs you first.
    if (this.work.holding()) return this.state();
    const early = this.tooSoon(visitor);
    if (early > 0) {
      await this.pause(early, signal);
      if (signal?.aborted || this.closed) return this.state();
      return this.decide(visitor, approve, signal);
    }
    return this.inTurn(() => {
      // Something may have been asked while this waited its turn.
      if (this.work.holding()) return this.state();
      const sch = this.active.scheduler;
      const d = sch.decide(approve, visitor);
      if (d.applied) {
        const first = d.events[0];
        const approved = first?.type === 'decided' ? first.approved : approve;
        this.opts.log.info(decisionLine({ visitor, approved, state: d.state, waiting: sch.waiting }));
        this.opts.debug?.decision({ visitor, approved, ...queueDepth(d.state), waiting: sch.waiting, difficulty: d.state.world.difficulty });
      }
      return this.state();
    });
  }

  /** The latest model calls and decisions, newest first (none when nothing keeps them). */
  debug(): DebugEntries {
    return this.opts.debug?.entries() ?? { calls: [], decisions: [] };
  }

  /** The next ruler. */
  succeed(): Promise<State> {
    return this.inTurn(() => {
      this.active.scheduler.succeed();
      return this.state();
    });
  }

  /** The themes installed, read afresh; the active one as it is being played. */
  themes(): ThemeList {
    const active = this.active.entry;
    const entries = this.opts.library.scan();
    const themes = entries.map((e) => themeInfo(e.id === active.id ? active : e));
    if (!entries.some((e) => e.id === active.id)) themes.unshift(themeInfo(active));
    return { active: active.id, themes };
  }

  /** A theme's client pack: null if there is no such theme, it is broken, or it has no art. */
  pack(id: string): ClientPack | null {
    const active = this.active.entry;
    const entry = id === active.id ? active : this.opts.library.find(id);
    return isGood(entry) ? clientPack(entry.theme, entry.hash) : null;
  }

  /** Plays theme `id` from now on, with its own realm as it was left. */
  switchTheme(id: string): Promise<SwitchResult> {
    return this.inTurn(async (): Promise<SwitchResult> => {
      const old = this.active;
      if (id === old.entry.id) return { ok: true, state: this.state() };
      const entry = this.opts.library.scan().find((e) => e.id === id);
      if (!entry) return { ok: false, status: 404, error: `no theme "${id}" is installed` };
      if (!isGood(entry)) return { ok: false, status: 409, error: `theme "${id}" is broken: ${brokenReason(entry.errors)}` };
      const state = await loadRealm(this.opts.store, id, this.opts.log, this.opts.difficulty);
      old.scheduler.stop();
      await this.keep(old);
      this.activate(entry, state);
      this.opts.log.info(`theme "${old.entry.id}" -> "${id}"`);
      this.bump();
      return { ok: true, state: this.state() };
    });
  }

  /** Plays the active theme's realm at `level` from the next visitor picked. Whoever is before the
   * ruler stays, and the realm keeps the level. */
  setDifficulty(level: Difficulty): Promise<State> {
    return this.inTurn(() => {
      const { entry, scheduler } = this.active;
      const was = scheduler.state.world.difficulty;
      if (level !== was) {
        scheduler.setDifficulty(level);
        this.opts.log.info(`difficulty "${was}" -> "${level}" (theme "${entry.id}")`);
      }
      return this.state();
    });
  }

  /** Resolves once nothing is being written (tests). */
  async idle(): Promise<void> {
    await this.queue;
    return this.active.scheduler.idle();
  }

  /** Stops writing, answers every held request, and saves the realm. */
  async close(): Promise<void> {
    if (this.closed) return;
    this.closed = true;
    this.work.close();
    for (const done of [...this.waiters]) done();
    // A switch already under way finishes first, so the scheduler stopped is the last one started.
    await this.queue;
    this.active.scheduler.stop();
    await this.keep(this.active);
    await this.opts.store.flush();
  }

  /** How long before an answer to `visitor` may be taken, in ms: 0 if it may be now, or if they are
   * not the one before the ruler (an answer to anyone else changes nothing anyway). */
  private tooSoon(visitor: string): number {
    const min = this.opts.minAnswerMs ?? 0;
    const state = this.active.scheduler.state;
    if (min <= 0 || state.reign.current?.id !== visitor) return 0;
    this.see(state);
    return Math.max(0, this.shown.at + min - this.clock.now());
  }

  /** Notes when the visitor before the ruler came. */
  private see(state: RealmState): void {
    const id = state.reign.current?.id ?? null;
    if (id !== this.shown.id) this.shown = { id, at: this.clock.now() };
  }

  /** Resolves after `ms`, or as soon as `signal` aborts. */
  private pause(ms: number, signal?: AbortSignal): Promise<void> {
    if (signal?.aborted) return Promise.resolve();
    return new Promise((resolve) => {
      const done = () => {
        cancel();
        signal?.removeEventListener('abort', done);
        resolve();
      };
      const cancel = this.clock.after(ms, done);
      signal?.addEventListener('abort', done, { once: true });
    });
  }

  private activate(entry: GoodEntry, state: RealmState): void {
    const { writer, rng, target, fallbackMs } = this.opts;
    const scheduler = new Scheduler({
      theme: entry.theme,
      writer,
      clock: this.clock,
      rng: rng ?? Math.random,
      state,
      target,
      fallbackMs,
      echo: this.opts.echo,
      onChange: (s) => this.changed(entry.id, s),
      onWrite: (r) => this.wrote(r),
    });
    this.active = { entry, scheduler };
    this.see(scheduler.state);
    scheduler.start();
    // What this realm missed while another was played.
    const missed = this.later.get(entry.id);
    this.later.delete(entry.id);
    for (const text of missed?.notes ?? []) scheduler.note(text);
    const done = missed?.done ?? [];
    if (done.length) scheduler.succeed(this.completedWords(entry, listed([...new Set(done)])));
    scheduler.setWork(this.work ? this.courtWork() : null);
  }

  /** When the court moves to another session, its theme's realm is the one played from then on. */
  private followCourt(): void {
    const s = this.work.courtSession();
    if ((s?.id ?? null) === this.followed) return;
    this.followed = s?.id ?? null;
    if (!s || s.theme === this.active.entry.id) return;
    void this.switchTheme(s.theme).then((r) => {
      if (!r.ok) this.opts.log.warn(`the court's realm could not be opened (${r.error})`);
    });
  }

  /** What the open court's Steward is doing, in plain words, if the court is in the realm played. */
  private courtWork(): string | null {
    const s = this.work.courtSession();
    if (!s || s.theme !== this.active.entry.id || s.retired || s.status === 'ended') return null;
    return [s.title || s.project, s.activity].filter(Boolean).join(', ');
  }

  /** How a reign ends when its ruler sees `title` done, in `entry`'s words. */
  private completedWords(entry: GoodEntry, title: string): (nth: string, days: number) => string {
    return (nth, days) => fill(entry.theme.lexicon.work.completed, { nth, days, title });
  }

  /** What the work may do to the game. */
  private workHost(): WorkHost {
    const entryOf = (id: string): GoodEntry => {
      const e = id === this.active.entry.id ? this.active.entry : this.opts.library.find(id);
      return isGood(e) ? e : this.active.entry;
    };
    const missed = (id: string) => {
      let m = this.later.get(id);
      if (!m) this.later.set(id, (m = { notes: [], done: [] }));
      return m;
    };
    return {
      now: () => this.clock.now(),
      activeTheme: () => this.active.entry.id,
      themes: () => this.opts.library.entries.filter(isGood).map((e) => e.id),
      realm: (id) => this.opts.library.find(id)?.name ?? id,
      hasTheme: (id) => isGood(this.opts.library.find(id)),
      words: (id) => entryOf(id).theme.lexicon.work,
      stewards: (id) => entryOf(id).theme.stewards,
      looks: (id) => entryOf(id).theme.looks,
      face: (id, look) => [...(entryOf(id).theme.art?.portraits[look] ?? [])],
      crest: (id) => [...(entryOf(id).theme.art?.chrome.emblem ?? [])],
      note: (id, text) => {
        if (id === this.active.entry.id) this.active.scheduler.note(text);
        else missed(id).notes.push(text);
      },
      report: (id, name, look, text, session) => {
        if (id === this.active.entry.id) this.active.scheduler.report(name, look || this.active.entry.theme.news_look, text, session);
      },
      complete: (id, title) => {
        if (id === this.active.entry.id) this.active.scheduler.succeed(this.completedWords(this.active.entry, title));
        else missed(id).done.push(title);
      },
      watching: () => this.clock.now() - this.playedAt < WATCHING_MS,
      hears: () => !!this.opts.transcriber,
      changed: () => {
        this.followCourt();
        this.active.scheduler.setWork(this.courtWork());
        this.bump();
        this.opts.store.save('work', JSON.stringify(this.work.saved())).catch((e: unknown) => {
          this.opts.log.error(`the sessions could not be saved (${e instanceof Error ? e.message : String(e)})`);
        });
      },
    };
  }

  /** Runs `f` after everything asked for before it. */
  private inTurn<T>(f: () => T | Promise<T>): Promise<T> {
    if (this.closed) return Promise.reject(new Error('the game is closed'));
    const run = this.queue.then(f);
    this.queue = run.catch(() => {});
    return run;
  }

  private changed(id: string, state: RealmState): void {
    this.see(state);
    this.opts.store.save(id, JSON.stringify(state)).catch((e: unknown) => {
      this.opts.log.error(`the realm "${id}" could not be saved (${e instanceof Error ? e.message : String(e)})`);
    });
    this.bump();
  }

  private bump(): void {
    this.rev++;
    for (const done of [...this.waiters]) done();
  }

  /** Saves a realm as it stands; a failure is logged, not thrown. */
  private async keep(a: Active): Promise<void> {
    try {
      await this.opts.store.save(a.entry.id, JSON.stringify(a.scheduler.state));
    } catch (e) {
      this.opts.log.error(`the realm "${a.entry.id}" could not be saved (${e instanceof Error ? e.message : String(e)})`);
    }
  }

  /** A call that came to nothing is told by the writer itself; here, only those cut short or that threw. */
  private wrote(r: WriteReport): void {
    if (r.result === 'aborted') this.opts.log.info(`write ${r.kind} aborted after ${r.ms} ms: no longer needed`);
    if (r.result === 'error') this.opts.log.warn(`write ${r.kind} failed after ${r.ms} ms (${r.error ?? 'no reason given'})`);
  }
}
