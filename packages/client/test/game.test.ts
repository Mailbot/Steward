// The game's flow: what each gesture does on each screen, what came of an answer and the swipes it
// ignores, the way round the chronicle, the long-poll that brings a new visitor and draws nothing
// when the rev has not changed and stops when the server pauses it, a theme's pack fetched when the
// state names another, and the difficulty asked of the server and told to the page with each
// state. Your sessions: the front page, a court opened from it, the chronicle at its end; what a
// session needs from you, over every other screen, read, chosen and confirmed with the ring once it
// has settled; and
// the report of the court's session, opened with a tap once it has finished, and set aside on the
// way back.

import type { AnnouncementView, Chronicle, ClientPack, DebugEntries, Difficulty, ReportView, State, StoryView, ThemeList, WorkView } from '@steward/engine';
import { describe, expect, it } from 'vitest';
import { Paused, TokenNeeded, type StewardApi } from '../src/api.ts';
import { BUBBLE_STEP_MS, Game, HEARD_MS, LEVEL_WINDOW_MS, PCM_MOST_BYTES, SECOND_MS, SETTLE_MS, levelOf, type Display, type GameOptions, type Status } from '../src/game.ts';
import { NO_MICROPHONE, PCM_BYTES, PCM_RATE, type Microphone } from '../src/microphone.ts';
import { CONTENTS, SPEAK_MOST_S, levelMarks, reportParts, sameLayout, type Screen, WAKING } from '../src/screens.ts';
import { FANTASY, STUB, announcement, chronicle, flush, item, last, report, session, state, visitor } from './helpers.ts';

/** A server: plain calls answer at once (with the next of `states`, or the state as it is); a held
 * request waits until the state changes, or `timeout()`, or it is stopped. */
class FakeApi implements StewardApi {
  calls: string[] = [];
  states: State[] = [];
  fail: string | Error | null = null;
  /** No one has played for a while: held requests are turned away, until a move. */
  paused = false;
  current: State;
  packs = new Map<string, ClientPack>([[FANTASY.hash, FANTASY], [STUB.hash, STUB]]);
  private held: { since: number; done: (s: State) => void }[] = [];

  constructor(current: State) {
    this.current = current;
  }

  private reply(call: string): Promise<State> {
    this.calls.push(call);
    this.paused = false;
    if (this.fail) return Promise.reject(typeof this.fail === 'string' ? new Error(this.fail) : this.fail);
    this.current = this.states.shift() ?? this.current;
    return Promise.resolve(this.current);
  }

  state(hold?: { since: number; wait: number }, signal?: AbortSignal): Promise<State> {
    if (!hold) return this.reply('state');
    this.calls.push('hold');
    if (this.fail) return Promise.reject(typeof this.fail === 'string' ? new Error(this.fail) : this.fail);
    if (this.paused) return Promise.reject(new Paused());
    if (hold.since !== this.current.rev) return Promise.resolve(this.current);
    return new Promise((resolve, reject) => {
      const waiter = { since: hold.since, done: resolve };
      this.held.push(waiter);
      signal?.addEventListener('abort', () => {
        this.held = this.held.filter((w) => w !== waiter);
        reject(new Error('stopped'));
      });
    });
  }

  /** The state changes on the server: every held request answers. */
  change(s: State): void {
    this.current = s;
    for (const w of this.held.splice(0)) w.done(s);
  }

  /** Held requests run out of time, the state as it was. */
  timeout(): void {
    for (const w of this.held.splice(0)) w.done(this.current);
  }

  get holding(): number {
    return this.held.length;
  }

  decide(v: string, approve: boolean) {
    return this.reply(`decide:${v}:${approve}`);
  }
  succeed() {
    return this.reply('succeed');
  }
  answer(announcement: string, choice: number | 'defer') {
    return this.reply(`answer:${announcement}:${choice}`);
  }
  answerText(announcement: string, text: string) {
    return this.reply(`answer:${announcement}:“${text}”`);
  }
  /** The sound sent to be written down, and what the server makes of it: words, or why not. */
  voiced: Uint8Array[] = [];
  heardAs: string | Error = 'Use SQLite';
  /** Holds what is being written down until `wrote()`. */
  holdVoice = false;
  private writing: (() => void) | null = null;
  voice(pcm: Uint8Array): Promise<string> {
    this.calls.push(`voice:${pcm.length}`);
    this.voiced.push(pcm);
    const said = () => (this.heardAs instanceof Error ? Promise.reject(this.heardAs) : Promise.resolve(this.heardAs));
    if (!this.holdVoice) return said();
    return new Promise((resolve, reject) => {
      this.writing = () => void said().then(resolve, reject);
    });
  }
  /** What was held is written down. */
  wrote(): void {
    const w = this.writing;
    this.writing = null;
    w?.();
  }
  openCourt(session: string) {
    return this.reply(`court:${session}`);
  }
  /** Sessions with no report to set aside: the server answers 404. */
  noReport = new Set<string>();
  seen(session: string) {
    if (!this.noReport.has(session)) return this.reply(`seen:${session}`);
    this.calls.push(`seen:${session}`);
    return Promise.reject(new Error(`no report from session "${session}"`));
  }
  switchTheme(id: string) {
    return this.reply(`switch:${id}`);
  }
  setDifficulty(level: Difficulty) {
    return this.reply(`difficulty:${level}`);
  }
  /** The chronicle it reads out. */
  record: Chronicle = chronicle();
  chronicle(): Promise<Chronicle> {
    this.calls.push('chronicle');
    return this.fail ? Promise.reject(typeof this.fail === 'string' ? new Error(this.fail) : this.fail) : Promise.resolve(this.record);
  }
  themes(): Promise<ThemeList> {
    return Promise.resolve({ active: this.current.theme.id, themes: [] });
  }
  pack(id: string, hash: string): Promise<ClientPack> {
    this.calls.push(`pack:${id}`);
    const p = this.packs.get(hash);
    return p ? Promise.resolve(p) : Promise.reject(new Error(`no pack for theme "${id}"`));
  }
  debug(): Promise<DebugEntries> {
    return Promise.resolve({ calls: [], decisions: [] });
  }
}

class FakeDisplay implements Display {
  screens: Screen[] = [];
  left = 0;
  show(s: Screen) {
    this.screens.push(s);
  }
  leave() {
    this.left++;
  }
  get last(): Screen {
    return this.screens[this.screens.length - 1]!;
  }
  text(name: string) {
    return this.last.texts.find((t) => t.name === name)?.content ?? '';
  }
}

/** `ms` of sound `dbfs` loud, as the microphone sends it (16-bit little-endian): a square wave, so
 * its RMS is its height. */
function tone(dbfs: number, ms = 100): Uint8Array {
  const n = (PCM_RATE * ms) / 1000;
  const height = Math.min(0x7fff, Math.round(0x8000 * 10 ** (dbfs / 20)));
  const pcm = new DataView(new ArrayBuffer(n * PCM_BYTES));
  for (let i = 0; i < n; i++) pcm.setInt16(i * PCM_BYTES, i % 2 ? -height : height, true);
  return new Uint8Array(pcm.buffer);
}

/** A microphone that hears what it is told to, while it is on. */
class FakeMicrophone implements Microphone {
  available = true;
  on = false;
  /** How many times it was turned on, and off. */
  opened = 0;
  closed = 0;
  /** Whether it turns on when asked. */
  works = true;
  /** Where it was last told to send what it hears. */
  private given: ((pcm: Uint8Array) => void) | null = null;
  start(onFrame: (pcm: Uint8Array) => void): Promise<boolean> {
    this.opened++;
    if (!this.works) return Promise.resolve(false);
    [this.on, this.given] = [true, onFrame];
    return Promise.resolve(true);
  }
  stop(): void {
    if (this.on) this.closed++;
    this.on = false;
  }
  /** Hears `frames` tenths of a second while it is on, each filled with its own number from `from`. */
  hear(frames = 1, from = 1): void {
    for (let i = 0; i < frames && this.on; i++) this.given?.(new Uint8Array(3200).fill((from + i) % 256));
  }
  /** Hears `frames` tenths of a second `dbfs` loud while it is on. */
  hearAt(dbfs: number, frames = 1): void {
    for (let i = 0; i < frames && this.on; i++) this.given?.(tone(dbfs));
  }
  /** A frame that comes after all, once it has been turned off. */
  late(): void {
    this.given?.(new Uint8Array(3200).fill(99));
  }
}

function setup(s = state(), more: GameOptions = {}) {
  const api = new FakeApi(s);
  const display = new FakeDisplay();
  const themes: string[] = [];
  const levels: Difficulty[] = [];
  /** The game's time, moved on by hand, and what it asked to be called back for and when. */
  const clock = { now: 0 };
  const timers: { ms: number; f: () => void }[] = [];
  const game = new Game(api, [display], {
    sleep: () => Promise.resolve(),
    now: () => clock.now,
    after: (ms, f) => void timers.push({ ms, f }),
    pollTries: 3,
    onTheme: (p) => themes.push(p.id),
    onState: (st) => levels.push(st.difficulty),
    ...more,
  });
  /** The moment after an announcement appeared passes: the clock moves on, and its timers ring. */
  const settle = () => {
    clock.now += SETTLE_MS;
    for (const t of timers.splice(0)) t.f();
  };
  return { api, display, game, themes, levels, clock, timers, settle };
}

const plain = (over = {}) => state({ visitor: visitor({ written: false }), ...over });

/** Two sessions (the second the more recent), changed by `over`, in a state changed by `s`. */
const working = (over: Partial<WorkView> = {}, s: Partial<State> = {}) =>
  state({ ...s, work: { sessions: [session(), session({ id: 's2', project: 'billing', status: 'asking', activity: 'asking about the schema', at: 2000 })], court: null, announcement: null, ...over } });

/** A session asks something of you (changed by `over`), in a state changed by `s`. */
const asking = (over: Partial<AnnouncementView> = {}, s: Partial<State> = {}) =>
  state({ rev: 101, ...s, work: { sessions: [session({ status: 'asking' })], court: 's1', announcement: announcement(over) } });

/** The same, with nothing asked any more. */
const answered = (rev: number) => state({ rev, work: { sessions: [session()], court: 's1', announcement: null } });

const MIN = 60_000;

/** The bubble, as last shown: its Steward, and what is said of the work. */
const bubble = (d: FakeDisplay) => d.text('bubble').trim().split(' │ ');

/** The court open for a session that finished at ten minutes, its report unseen (or as `over` has
 * it), in a state changed by `s`. */
const finished = (over: Partial<ReportView> = {}, s: Partial<State> = {}) =>
  state({ ...s, work: { sessions: [session({ status: 'waiting', activity: '', report: report(over) })], court: 's1', announcement: null } });

/** A reply too long for the glasses to take in one box. */
const LONG_REPLY = Array.from({ length: 40 }, (_, i) => `Paragraph ${i + 1}: the tests, all of them, pass; the notes are written.`).join('\n\n');

describe('the main screen', () => {
  it('opens on the state, in its theme\'s words, then holds a request for the next change', async () => {
    const { api, display, game, themes } = setup();
    await game.start();
    await flush();
    expect(api.calls).toEqual(['state', 'pack:fantasy', 'hold']);
    expect(themes).toEqual(['fantasy']);
    expect(display.text('choices').startsWith('▲ Approve')).toBe(true);
    expect(api.holding).toBe(1);
  });

  it('a swipe down refuses and a swipe up approves, naming the visitor; a tap answers no one', async () => {
    // One of the theme's own visitors: nothing to tell, so straight on to the next.
    const { api, game } = setup(plain());
    await game.start();
    await game.act('down');
    expect(api.calls.filter((c) => c.startsWith('decide'))).toEqual(['decide:v7:false']);
    await game.act('up');
    expect(api.calls.filter((c) => c.startsWith('decide'))).toEqual(['decide:v7:false', 'decide:v7:true']);
    const before = api.calls.length;
    await game.act('tap');
    expect(api.calls).toHaveLength(before);
  });

  it('shows what came of an answer the model wrote, until a tap carries on; a swipe there does nothing', async () => {
    const { api, display, game } = setup();
    await game.start();
    api.states.push(state({ rev: 101, last: last({ visitor: 'v7' }) }));
    await game.act('up');
    expect(game.view).toBe('reaction');
    expect(display.text('outcome')).toBe('APPROVED · Baroness Aria Moonwhisper\nThe granaries swell and the people cheer.');
    // A swipe meant for this visitor does not answer the next.
    const decided = api.calls.filter((c) => c.startsWith('decide')).length;
    await game.act('down');
    await game.act('up');
    expect(api.calls.filter((c) => c.startsWith('decide'))).toHaveLength(decided);
    await game.act('tap');
    expect(game.view).toBe('main');
    expect(display.text('who')).toBe('Baroness Aria Moonwhisper');
  });

  it('shows an item won, whoever asked', async () => {
    const { api, game } = setup(plain());
    await game.start();
    api.states.push(state({ rev: 101, last: last({ visitor: 'v7', gift: 'Amulet of the Deep' }) }));
    await game.act('up');
    expect(game.view).toBe('reaction');
    expect(game.screen().images[0]!.picture).toMatchObject({ kind: 'scene', scene: 'treasure' });
  });

  it('brings the next visitor as soon as the server has one, while what came of the answer is shown', async () => {
    const { api, display, game } = setup();
    await game.start();
    api.states.push(state({ rev: 101, waiting: true, visitor: null, last: last({ visitor: 'v7' }) }));
    await game.act('up');
    await flush();
    expect(game.view).toBe('reaction');
    const shown = display.screens.length;
    api.change(state({ rev: 102, visitor: visitor({ id: 'v8', name: 'Brother Ansel' }) }));
    await flush();
    // Not drawn over what came of the answer; there on carrying on.
    expect(display.screens).toHaveLength(shown);
    await game.act('tap');
    expect(display.text('who')).toBe('Brother Ansel');
  });

  it('opens your sessions from what came of an answer, the chronicle from there, and goes back the way it came', async () => {
    const { api, game } = setup();
    await game.start();
    api.states.push(state({ rev: 101, last: last({ visitor: 'v7' }) }));
    await game.act('up');
    expect(game.view).toBe('reaction');
    await game.act('long');
    expect(game.view).toBe('sessions');
    await game.act('tap');
    expect(game.view).toBe('chronicle');
    await game.act('long');
    expect(game.view).toBe('sessions');
    await game.act('long');
    expect(game.view).toBe('main');
  });

  it('carries on after news, and starts the next ruler on a tap (not a swipe) when the reign is over', async () => {
    const { api, game } = setup(state({ visitor: visitor({ kind: 'news', approve: [], refuse: [] }) }));
    await game.start();
    api.states.push(state({ rev: 101, over: true, visitor: null, end: { meter: 'people', edge: 'empty' } }));
    await game.act('down');
    expect(api.calls.filter((c) => c.startsWith('decide'))).toEqual(['decide:v7:true']);
    // A swipe does not skip how the reign ended.
    const before = api.calls.length;
    await game.act('up');
    expect(api.calls).toHaveLength(before);
    await game.act('tap');
    expect(api.calls.at(-2)).toBe('succeed');
  });

  it('draws a Steward\'s report as the other Steward screens, its words scrolled by the swipes and carried on by a tap alone; a hold opens your sessions', async () => {
    const reporting = state({
      visitor: visitor({ kind: 'news', name: 'Steward Aldric', request: 'Word from Steward Aldric: running the tests.', approve: [], refuse: [], written: false, steward: 's1' }),
      work: { sessions: [session()], court: 's1', announcement: null },
    });
    const { api, display, game } = setup(reporting);
    await game.start();
    expect(game.view).toBe('main');
    expect(display.text('title')).toBe('◇ Steward Aldric');
    expect(display.text('foot')).toMatch(/^Tap: Carry on {3,}Hold: Stewards$/);
    expect(display.last.texts.find((t) => t.capture)?.name).toBe('said');
    expect(display.last.texts.map((t) => t.name)).not.toContain('choices');
    // The glasses scroll its words, and pass a swipe on only past their ends: it does nothing.
    const drawn = display.screens.length;
    await game.act('down');
    await game.act('up');
    expect(api.calls.filter((c) => c.startsWith('decide'))).toEqual([]);
    expect(display.screens).toHaveLength(drawn);
    // A tap carries it on; news has nothing to tell after it, so the next visitor is drawn as the
    // court has them.
    api.states.push(state({ rev: 101, visitor: visitor({ id: 'v8', name: 'Brother Ansel' }), work: { sessions: [session()], court: 's1', announcement: null } }));
    await game.act('tap');
    expect(api.calls.filter((c) => c.startsWith('decide'))).toEqual(['decide:v7:true']);
    expect(game.view).toBe('main');
    expect(display.text('who')).toBe('Brother Ansel');
    expect(display.text('choices').startsWith('▲ Approve')).toBe(true);
    await game.act('long');
    expect(game.view).toBe('sessions');
  });

  it('waits on the server for the next visitor rather than asking again and again', async () => {
    const { api, display, game } = setup(state({ waiting: true, visitor: null }));
    await game.start();
    await flush();
    expect(display.text('plea')).toBe('Someone is climbing the stairs…');
    expect(api.calls).toEqual(['state', 'pack:fantasy', 'hold']);
    api.change(state({ rev: 101 }));
    await flush();
    expect(display.text('who')).toBe('Baroness Aria Moonwhisper');
    // The next request held from the new rev.
    expect(api.calls).toEqual(['state', 'pack:fantasy', 'hold', 'hold']);
  });

  it('draws nothing when a held request ends with the rev unchanged, or a stale answer changes nothing', async () => {
    const { api, display, game } = setup();
    await game.start();
    await flush();
    const drawn = display.screens.length;
    api.timeout();
    await flush();
    expect(display.screens).toHaveLength(drawn);
    expect(api.holding).toBe(1);
    // A decision the server did not take (the visitor was not the one before the ruler).
    await game.act('up');
    expect(display.screens).toHaveLength(drawn);
  });

  it('says when the server is out of reach, and tries again on a tap', async () => {
    const { api, display, game } = setup();
    api.fail = 'no connection';
    await game.start();
    expect(display.text('plea')).toBe('no connection');
    expect(display.text('choices')).toBe('Tap: retry');
    api.fail = null;
    await game.act('tap');
    expect(game.error).toBeNull();
    expect(display.text('who')).toBe('Baroness Aria Moonwhisper');
    // Lost after it was reached: the theme's words for it.
    api.fail = 'no connection';
    api.timeout();
    await flush();
    expect(display.text('plea')).toBe("Couldn't reach the throne room: no connection");
    expect(display.text('choices')).toBe('Tap: Try again');
  });

  it('tries again by itself while out of reach, waiting longer each time, when asked to', async () => {
    const { api, game, timers } = setup(state(), { outOfReachRetryMs: 5000 });
    api.fail = 'no connection';
    await game.start();
    expect(game.status()).toEqual({ kind: 'out', error: 'no connection' });
    expect(timers.map((t) => t.ms)).toEqual([5000]);
    timers.splice(0)[0]!.f();
    await flush();
    expect(timers.map((t) => t.ms)).toEqual([10000]);
    api.fail = null;
    timers.splice(0)[0]!.f();
    await flush();
    expect(game.error).toBeNull();
    expect(game.status()).toEqual({ kind: 'playing' });
    // A tap meanwhile tries at once, and the try that was waiting lets it be.
    api.fail = 'no connection';
    await game.retry();
    const waiting = timers.splice(0);
    expect(waiting.map((t) => t.ms)).toEqual([5000]);
    api.fail = null;
    await game.retry();
    const calls = api.calls.length;
    waiting[0]!.f();
    await flush();
    expect(api.calls.filter((c) => c === 'state')).toHaveLength(api.calls.slice(0, calls).filter((c) => c === 'state').length);
  });

  it('says the server is waking when the first state is slow to come', async () => {
    const told: Status[] = [];
    const { display, game } = setup(state(), { onStatus: (s) => told.push(s) });
    const started = game.start();
    game.slow();
    expect(display.text('plea').replace(/\s+/g, ' ')).toBe(WAKING);
    await started;
    await flush();
    expect(told.map((s) => s.kind)).toEqual(['opening', 'waking', 'playing']);
    // Once there's a state, being slow later is not waking.
    game.slow();
    expect(game.status()).toEqual({ kind: 'playing' });
  });

  it('tells a token turned away from the server being out of reach, and offers no tap for it', async () => {
    const logged: string[] = [];
    const { api, display, game, timers } = setup(state(), { outOfReachRetryMs: 5000, log: (l) => logged.push(l) });
    api.fail = new TokenNeeded('https://sign-in.example', true);
    await game.start();
    expect(game.status()).toEqual({ kind: 'token', given: true, signIn: 'https://sign-in.example' });
    expect(display.text('plea')).toBe("That token didn't work: sign in again for a new one");
    expect(display.text('choices')).toBe('');
    expect(timers).toEqual([]);
    expect(logged).toContain("the server turned the token away: That token didn't work: sign in again for a new one");
    await game.act('tap');
    expect(api.calls).toEqual(['state']);
  });

  it('tells the page when the server pauses while no one plays, and when a move carries on', async () => {
    const told: Status[] = [];
    const { api, game } = setup(plain(), { onStatus: (s) => told.push(s) });
    await game.start();
    await flush();
    api.paused = true;
    api.timeout();
    await flush();
    expect(game.status()).toEqual({ kind: 'paused' });
    await game.act('up');
    await flush();
    expect(game.status()).toEqual({ kind: 'playing' });
    expect(told.map((s) => s.kind)).toEqual(['opening', 'playing', 'paused', 'playing']);
  });

  it('gives up holding requests after a few fail in a row, saying so', async () => {
    const { api, display, game } = setup();
    await game.start();
    await flush();
    api.fail = 'no connection';
    api.timeout();
    await flush();
    expect(api.calls.filter((c) => c === 'hold')).toHaveLength(1 + 3);
    expect(game.error).toBe('no connection');
    expect(display.text('who')).toBe('The throne room\nis out of reach');
  });

  it('double tap asks the glasses to leave; going back stops holding, coming to the front asks again', async () => {
    const { api, display, game } = setup();
    await game.start();
    await game.act('double');
    expect(display.left).toBe(1);
    await flush();
    await game.act('back');
    await flush();
    expect(api.holding).toBe(0);
    await game.act('front');
    await flush();
    expect(api.calls.slice(-2)).toEqual(['state', 'hold']);
    expect(api.holding).toBe(1);
  });

  it('stops holding requests when the server pauses, the screen as it was, and carries on at the next move', async () => {
    const logged: string[] = [];
    const api = new FakeApi(state());
    const display = new FakeDisplay();
    const game = new Game(api, [display], { sleep: () => Promise.resolve(), pollTries: 3, log: (l) => logged.push(l) });
    await game.start();
    await flush();
    const drawn = display.screens.length;
    api.paused = true;
    api.timeout();
    await flush();
    // One held request turned away, and no more asked: nothing is wrong, and nothing is drawn.
    expect(api.calls.filter((c) => c === 'hold')).toHaveLength(2);
    expect(api.holding).toBe(0);
    expect(game.error).toBeNull();
    expect(display.screens).toHaveLength(drawn);
    expect(logged).toContain('paused while no one plays; your next move carries on');
    await game.act('up');
    await flush();
    expect(api.calls.slice(-2)).toEqual(['decide:v7:true', 'hold']);
    expect(api.holding).toBe(1);
  });

  it('does not decide twice while a choice is on its way', async () => {
    const { api, game } = setup();
    await game.start();
    const first = game.act('up');
    await game.act('down');
    await first;
    expect(api.calls.filter((c) => c.startsWith('decide'))).toHaveLength(1);
  });
});

describe('your sessions', () => {
  it('are the front page when the app starts with a session and no court open, the most recently active first', async () => {
    const { display, game } = setup(working());
    await game.start();
    expect(game.view).toBe('sessions');
    expect(display.text('head')).toBe('◆ YOUR STEWARDS');
    expect(['session1', 'session2', 'chronicle'].map((n) => display.text(n))).toEqual(['billing\nSteward Aldric · ● asking you', 'notes-app\nSteward Aldric · ○ running the tests', 'CHRONICLE of the realm']);
    expect(display.text('cursor').split('\n')[0]).toBe('▶');
    expect(display.last.images.map((i) => i.picture)).toEqual([session().face, session().face].map((sprite) => ({ kind: 'sprite', sprite, size: 'small' })));
    // A court open, or no session at all: the main screen.
    for (const s of [working({ court: 's1' }), state()]) {
      const other = setup(s);
      await other.game.start();
      expect(other.game.view).toBe('main');
    }
  });

  it('open with a hold from the main screen, the open court marked, and go back with another; a double tap leaves', async () => {
    const { display, game } = setup(working({ court: 's1' }));
    await game.start();
    await game.act('long');
    expect(game.view).toBe('sessions');
    expect(display.text('session2').split('\n')[0]).toBe('★ notes-app');
    await game.act('long');
    expect(game.view).toBe('main');
    expect(display.text('who')).toBe('Baroness Aria Moonwhisper');
    await game.act('long');
    await game.act('double');
    expect(display.left).toBe(1);
  });

  it('open a session\'s court from its row, then the main screen, with what it is doing in the bubble at its foot, changed in place as it goes', async () => {
    const { api, display, game, clock } = setup(working());
    clock.now = 10 * MIN;
    await game.start();
    await game.act('down');
    expect(display.text('cursor').split('\n').indexOf('▶')).toBe(2);
    expect(display.last.texts.find((t) => t.name === 'session2')?.level).toBe(4);
    api.states.push(working({ court: 's1', sessions: [session({ since: 6 * MIN })] }, { rev: 101 }));
    await game.act('tap');
    expect(api.calls).toContain('court:s1');
    expect(game.view).toBe('main');
    expect(bubble(display)).toEqual(['★ Aldric · 4 min', '○ running the tests']);
    expect(display.text('head')).toBe('CROOKED CROWN · Ruler III · Day 12 · Best 30 · ◆ 1 treasure');
    // What it is doing, as it changes, and for how long by the game's clock.
    const before = display.last;
    await flush();
    clock.now = 12 * MIN;
    api.change(working({ court: 's1', sessions: [session({ since: 6 * MIN, activity: 'changing notes.ts', plan: { done: 0, total: 3, step: 'Notes' } })] }, { rev: 102 }));
    await flush();
    expect(bubble(display)).toEqual(['★ Aldric · 1 of 3', '○ changing notes.ts · Notes']);
    expect(sameLayout(before, display.last)).toBe(true);
  });

  it('move the bubble\'s words on a word at a time when they are longer than it, from the start when they change, and only while they show', async () => {
    const long = (activity: string) => [session({ activity, plan: { done: 2, total: 7, step: 'Move the Steward box to the foot of the screen, under the answers' } })];
    const { api, display, game, timers } = setup(working({ court: 's1', sessions: long('running npm test') }));
    await game.start();
    expect(game.view).toBe('main');
    const start = bubble(display)[1]!;
    expect(start).toMatch(/^○ running npm test · Move the .*…$/);
    // One step due at a time; at rest at the start for three, then a word on with each.
    const step = () => {
      expect(timers.map((t) => t.ms)).toEqual([BUBBLE_STEP_MS]);
      timers.splice(0)[0]!.f();
    };
    for (let i = 0; i < 3; i++) step();
    expect(bubble(display)[1]).toBe(start);
    const before = display.last;
    step();
    expect(bubble(display)[1]).toMatch(/^running npm test · Move/);
    // Moving on changes words in place: no new page.
    expect(sameLayout(before, display.last)).toBe(true);
    step();
    expect(bubble(display)[1]).toMatch(/^npm test · Move/);
    // New words start from the beginning.
    api.change(working({ court: 's1', sessions: long('changing screens.ts') }, { rev: 102 }));
    await flush();
    expect(bubble(display)[1]).toMatch(/^○ changing screens\.ts · Move/);
    // Off the main screen, they stop.
    await game.act('long');
    expect(game.view).toBe('sessions');
    timers.splice(0).forEach((t) => t.f());
    expect(timers).toEqual([]);
  });

  it('leave words that fit the bubble where they are', async () => {
    const { display, game, timers } = setup(working({ court: 's1', sessions: [session()] }));
    await game.start();
    expect(bubble(display)).toEqual(['★ Aldric', '○ running the tests']);
    expect(timers).toEqual([]);
  });

  it('keep the cursor on its session as the list reorders, so a tap opens the one it was on', async () => {
    const { api, game } = setup(working());
    await game.start();
    // billing (s2) was active last, so it is first; the cursor moves to notes-app (s1).
    await game.act('down');
    expect(game.picked).toBe('s1');
    // notes-app reports, and goes to the top of the list: the cursor goes with it.
    api.change(working({ sessions: [session({ at: 3000 }), session({ id: 's2', project: 'billing', status: 'asking', at: 2000 })] }, { rev: 102 }));
    await flush();
    expect(game.row).toBe(0);
    await game.act('tap');
    expect(api.calls).toContain('court:s1');
  });

  it('keep the cursor on their rows, and open the chronicle from the last, a hold there coming back to it', async () => {
    const { api, game } = setup(working());
    await game.start();
    for (let i = 0; i < 5; i++) await game.act('down');
    expect(game.row).toBe(2);
    for (let i = 0; i < 5; i++) await game.act('up');
    expect(game.row).toBe(0);
    await game.act('down');
    await game.act('down');
    await game.act('tap');
    expect(game.view).toBe('chronicle');
    expect(api.calls.at(-1)).toBe('chronicle');
    expect(api.calls.filter((c) => c.startsWith('court'))).toEqual([]);
    await game.act('long');
    expect(game.view).toBe('sessions');
    expect(game.row).toBe(2);
    await game.act('long');
    expect(game.view).toBe('main');
  });
});

describe('what a session needs from you', () => {
  /** What it asks, as it opens on it. */
  const ASKED = '“Which database should the cache use?”';
  /** The response rows, as last shown. */
  const rows = (d: FakeDisplay) => d.last.texts.filter((t) => t.name.startsWith('response')).map((t) => t.content);
  /** The box that takes the ring, as last shown. */
  const ring = (d: FakeDisplay) => d.last.texts.find((t) => t.capture)?.name;
  /** What one response means, too long for its row. */
  const NOTE = 'One file beside the app with nothing else to run; it lasts through a restart, though it is slower under heavy writes.';

  it('takes the screen from the main screen, what came of an answer, the chronicle and your sessions: its Steward arrives, then it opens on what it asks', async () => {
    const ways: [string, (g: ReturnType<typeof setup>) => Promise<void>][] = [
      ['main', async () => {}],
      ['reaction', async ({ api, game }) => {
        api.states.push(state({ rev: 101, last: last({ visitor: 'v7' }) }));
        await game.act('up');
      }],
      ['chronicle', async ({ game }) => {
        await game.act('long');
        await game.act('tap');
      }],
      ['sessions', ({ game }) => game.act('long')],
    ];
    for (const [view, go] of ways) {
      const g = setup();
      await g.game.start();
      await go(g);
      expect(g.game.view).toBe(view);
      await flush();
      g.api.change(asking({}, { rev: 110 }));
      await flush();
      expect(g.game.view, view).toBe('announcement');
      expect(g.display.text('heading').trim()).toBe('◆ THE STEWARD SEEKS AN AUDIENCE ◆');
      expect(g.display.text('who').trim()).toBe('Steward Aldric · notes-app');
      g.settle();
      expect(g.display.text('banner')).toMatch(/^◆ THE STEWARD SEEKS AN AUDIENCE +notes-app$/);
      expect(g.display.text('title')).toMatch(/^◇ Prompt · Cache +● Claude is waiting$/);
      expect(g.display.text('said')).toBe(ASKED);
      expect([g.game.open, g.game.cursor, g.game.chosen, ring(g.display)]).toEqual([true, 0, null, 'said']);
      // Its Steward's face, never the meters.
      expect(g.display.last.images.map((i) => i.picture)).toEqual([{ kind: 'sprite', sprite: announcement().face, size: 'small' }]);
    }
  });

  it('takes the screen from a reign that is over, and from the front page when the app starts', async () => {
    for (const s of [asking({}, { over: true, visitor: null, end: { meter: 'people', edge: 'empty' } }), state({ work: { ...working().work, announcement: announcement() } })]) {
      const { display, game, settle } = setup(s);
      await game.start();
      expect(game.view).toBe('announcement');
      expect(display.text('heading').trim()).toBe('◆ THE STEWARD SEEKS AN AUDIENCE ◆');
      settle();
      expect(display.text('said')).toBe(ASKED);
    }
  });

  it('shows its Steward arriving until the moment is over, when the timer draws what they ask; asked again, they do not arrive again', async () => {
    const { api, display, game, timers, settle } = setup();
    await game.start();
    await flush();
    api.change(asking());
    await flush();
    expect(timers.map((t) => t.ms)).toEqual([SETTLE_MS]);
    const arrival = display.last;
    expect(arrival.texts.map((t) => t.name)).toEqual(['frame', 'heading', 'who']);
    expect(arrival.images.map((i) => i.picture)).toEqual([
      { kind: 'sprite', sprite: announcement().crest, size: 'crest' },
      { kind: 'sprite', sprite: announcement().face, size: 'large' },
      { kind: 'sprite', sprite: announcement().crest, size: 'crest' },
    ]);
    // Drawn again meanwhile (the same state held), still arriving.
    api.change(asking({}, { rev: 102 }));
    await flush();
    expect(display.last.texts[0]!.name).toBe('frame');
    const drawn = display.screens.length;
    settle();
    expect(display.screens).toHaveLength(drawn + 1);
    expect(display.text('said')).toBe(ASKED);
    // The same announcement in a later state is not a new arrival.
    api.change(asking({}, { rev: 103 }));
    await flush();
    expect(timers).toEqual([]);
    expect(display.text('said')).toBe(ASKED);
  });

  it('lets a timer from an arrival gone by end no later one early', async () => {
    const { api, display, game, timers, clock } = setup();
    await game.start();
    await flush();
    api.change(asking());
    await flush();
    const first = timers.splice(0);
    clock.now += SETTLE_MS - 1;
    // Played on another server, where the same is asked, before the first one's timer rang.
    await game.useApi(api);
    await flush();
    expect(display.last.texts[0]!.name).toBe('frame');
    for (const t of first) t.f();
    expect(display.last.texts[0]!.name).toBe('frame');
    expect(timers).toHaveLength(1);
    timers.splice(0)[0]!.f();
    expect(display.text('said')).toBe(ASKED);
  });

  it('lets the glasses scroll what is open, a swipe past its ends doing nothing; a tap goes to the list, where the swipes move the cursor by words and brightness alone, never round', async () => {
    const { api, display, game, settle } = setup(asking());
    await game.start();
    settle();
    const drawn = display.screens.length;
    for (const a of ['down', 'up', 'down'] as const) await game.act(a);
    expect(display.screens).toHaveLength(drawn);
    await game.act('tap');
    expect([game.open, game.cursor, ring(display)]).toEqual([false, 0, 'foot']);
    expect(display.text('prompt')).toMatch(/^▶ ◇ Prompt · Cache/);
    expect(rows(display)).toEqual(['     ○ Redis', '     ○ SQLite · One file, nothing else to run', '     ○ Keep it in memory']);
    const list = display.last;
    // Above what is asked: nothing.
    await game.act('up');
    expect(display.screens).toHaveLength(drawn + 1);
    for (let i = 0; i < 6; i++) await game.act('down');
    expect(game.cursor).toBe(4);
    expect(display.text('confirm')).toBe('▶ □ Confirm · choose a response first');
    await game.act('up');
    expect(rows(display)[2]).toBe('▶ ○ Keep it in memory');
    expect(display.last.texts.filter((t) => t.name.startsWith('response')).map((t) => t.level)).toEqual([2, 2, 4]);
    // The same boxes and pictures: the glasses change words and brightness in place.
    expect(sameLayout(list, display.last)).toBe(true);
    expect(display.last.images).toEqual(list.images);
    // Nothing is decided or answered meanwhile: the game waits.
    expect(api.calls.filter((c) => c.startsWith('decide') || c.startsWith('answer'))).toEqual([]);
  });

  it('chooses a response with a tap, another in its place with another, and sends the one chosen from Confirm; then the main screen', async () => {
    const { api, display, game, settle } = setup(asking());
    await game.start();
    settle();
    await game.act('tap');
    const list = display.last;
    await game.act('down');
    // Shown whole in its row: a tap just chooses it.
    await game.act('tap');
    expect([game.chosen, game.open]).toEqual([0, false]);
    expect(rows(display)[0]).toBe('▶ ● Redis');
    expect(display.text('confirm')).toBe('     ■ Confirm response 1: Redis');
    await game.act('down');
    await game.act('down');
    await game.act('tap');
    expect(game.chosen).toBe(2);
    expect(rows(display)).toEqual(['     ○ Redis', '     ○ SQLite · One file, nothing else to run', '▶ ● Keep it in memory']);
    expect(sameLayout(list, display.last)).toBe(true);
    await game.act('down');
    expect(display.text('confirm')).toBe('▶ ■ Confirm response 3: Keep it in memory');
    expect(api.calls.filter((c) => c.startsWith('answer'))).toEqual([]);
    api.states.push(answered(102));
    await game.act('tap');
    expect(api.calls.filter((c) => c.startsWith('answer'))).toEqual(['answer:a1:2']);
    expect(game.view).toBe('main');
    expect(display.text('who')).toBe('Baroness Aria Moonwhisper');
  });

  it('sends nothing from Confirm until a response is chosen', async () => {
    const { api, display, game, settle } = setup(asking());
    await game.start();
    settle();
    await game.act('tap');
    for (let i = 0; i < 4; i++) await game.act('down');
    const drawn = display.screens.length;
    await game.act('tap');
    expect(display.screens).toHaveLength(drawn);
    expect(api.calls.filter((c) => c.startsWith('answer'))).toEqual([]);
    expect(game.view).toBe('announcement');
  });

  it('opens a response cut short in its row as it chooses it, to be read in full; a tap goes back to the list, the cursor on it and it still chosen', async () => {
    const { api, display, game, settle } = setup(asking({ notes: ['', NOTE, ''] }));
    await game.start();
    settle();
    await game.act('tap');
    await game.act('down');
    await game.act('down');
    expect(display.text('foot')).toMatch(/Tap: read it and choose it/);
    await game.act('tap');
    expect([game.chosen, game.open, ring(display)]).toEqual([1, true, 'said']);
    expect(display.text('title')).toMatch(/^● Response 2 of 3 · SQLite +chosen$/);
    expect(display.text('said').replace(/\n/g, ' ')).toBe(NOTE);
    // What is asked stays above it.
    expect(display.text('prompt')).toMatch(/^◇ Prompt · Cache · “Which database/);
    const open = display.screens.length;
    await game.act('down');
    await game.act('up');
    expect(display.screens).toHaveLength(open);
    await game.act('tap');
    expect([game.cursor, game.chosen, game.open, ring(display)]).toEqual([2, 1, false, 'foot']);
    expect(rows(display)[1]).toMatch(/^▶ ● SQLite · One file beside the app .*…$/);
    // What is asked opens again, and back to the list from it.
    await game.act('up');
    await game.act('up');
    await game.act('tap');
    expect([game.open, display.text('said')]).toEqual([true, ASKED]);
    expect(display.text('foot')).toMatch(/^Tap: back to the list +Hold: at the keyboard$/);
    await game.act('tap');
    expect([game.open, game.cursor]).toEqual([false, 0]);
    // Another chosen in its place; Confirm sends it.
    await game.act('down');
    await game.act('tap');
    for (let i = 0; i < 3; i++) await game.act('down');
    api.states.push(answered(102));
    await game.act('tap');
    expect(api.calls.filter((c) => c.startsWith('answer'))).toEqual(['answer:a1:0']);
  });

  it('returns to the main screen, not what was shown before, once answered', async () => {
    const { api, game, settle } = setup();
    await game.start();
    api.states.push(state({ rev: 101, last: last({ visitor: 'v7' }) }));
    await game.act('up');
    expect(game.view).toBe('reaction');
    await flush();
    api.change(asking({}, { rev: 102 }));
    await flush();
    settle();
    api.states.push(answered(103));
    await game.act('long');
    expect(game.view).toBe('main');
    // Answered at the keyboard instead: gone from the glasses too.
    const other = setup(asking());
    await other.game.start();
    await flush();
    other.api.change(answered(102));
    await flush();
    expect(other.game.view).toBe('main');
  });

  it('leaves it to the keyboard on a hold, open or on the list, or carries on after a turn, which waits for nothing', async () => {
    const { api, display, game, settle } = setup(asking());
    await game.start();
    settle();
    api.states.push(asking({ id: 'a2', kind: 'turn', heading: 'THE STEWARD REPORTS', label: '', text: 'All the tests pass.', options: ['Carry on', 'The work is done'], notes: ['', 'ends this reign with honour'], blocking: false }, { rev: 102 }));
    await game.act('long');
    expect(api.calls.filter((c) => c.startsWith('answer'))).toEqual(['answer:a1:defer']);
    expect(display.text('heading').trim()).toBe('◆ THE STEWARD REPORTS ◆');
    settle();
    expect(display.text('banner')).toMatch(/^◆ THE STEWARD REPORTS +notes-app$/);
    expect(display.text('title')).toBe('◇ Report');
    expect(display.text('foot')).toMatch(/Hold: carry on$/);
    await game.act('tap');
    expect(rows(display)).toEqual(['     ○ Carry on', '     ○ The work is done · ends this reign with honour']);
    api.states.push(answered(103));
    await game.act('long');
    expect(api.calls.filter((c) => c.startsWith('answer'))).toEqual(['answer:a1:defer', 'answer:a2:0']);
  });

  it('with nothing to choose from, stays open on what it asks: a hold is the way to answer', async () => {
    const { api, display, game, settle } = setup(asking({ options: [], notes: [] }));
    await game.start();
    settle();
    const drawn = display.screens.length;
    for (const a of ['down', 'tap', 'up'] as const) await game.act(a);
    expect([display.screens.length, game.open, ring(display)]).toEqual([drawn, true, 'said']);
    await game.act('long');
    expect(api.calls.filter((c) => c.startsWith('answer'))).toEqual(['answer:a1:defer']);
  });

  it('lets the ring do nothing while its Steward arrives, so a swipe meant for a visitor cannot answer it', async () => {
    const { api, display, clock, game, timers } = setup();
    await game.start();
    await flush();
    clock.now = 5000;
    api.change(asking());
    await flush();
    clock.now = 5000 + SETTLE_MS - 1;
    for (const a of ['down', 'up', 'down', 'tap', 'long'] as const) await game.act(a);
    expect(api.calls.filter((c) => c.startsWith('answer') || c.startsWith('decide'))).toEqual([]);
    expect(display.text('heading').trim()).toBe('◆ THE STEWARD SEEKS AN AUDIENCE ◆');
    expect([game.open, game.cursor, game.chosen]).toEqual([true, 0, null]);
    // Leaving is never held back.
    await game.act('double');
    expect(display.left).toBe(1);
    // Its timer has rung: the ring answers at once, the clock a moment behind.
    timers.splice(0)[0]!.f();
    expect(display.text('said')).toBe(ASKED);
    await game.act('tap');
    expect(game.open).toBe(false);
    // And by the clock alone, whether or not the timer has rung yet.
    const late = setup();
    await late.game.start();
    await flush();
    late.api.change(asking());
    await flush();
    late.clock.now = SETTLE_MS;
    await late.game.act('tap');
    expect([late.game.open, rows(late.display)[0]]).toEqual([false, '     ○ Redis']);
  });

  it('is answered from the phone at once', async () => {
    const { api, game } = setup(asking());
    await game.start();
    api.states.push(answered(102));
    await game.answer('a1', 2);
    expect(api.calls.filter((c) => c.startsWith('answer'))).toEqual(['answer:a1:2']);
    expect(game.view).toBe('main');
  });

  it('says when the answer cannot be sent, and is shown again once the server is back, as it was', async () => {
    const { api, display, game, settle } = setup(asking());
    await game.start();
    settle();
    await game.act('tap');
    await game.act('down');
    await game.act('tap');
    for (let i = 0; i < 3; i++) await game.act('down');
    api.fail = 'no connection';
    await game.act('tap');
    expect(display.text('plea')).toBe("Couldn't reach the throne room: no connection");
    api.fail = null;
    await game.act('tap');
    expect(game.view).toBe('announcement');
    expect(display.text('confirm')).toBe('▶ ■ Confirm response 1: Redis');
  });

  it('starts each new announcement afresh, open on what it asks, nothing chosen; the same one asked again keeps its place', async () => {
    const { api, display, game, settle } = setup(asking());
    await game.start();
    settle();
    await game.act('tap');
    await game.act('down');
    await game.act('tap');
    await flush();
    api.change(asking({}, { rev: 102 }));
    await flush();
    expect([game.open, game.cursor, game.chosen]).toEqual([false, 1, 0]);
    expect(rows(display)[0]).toBe('▶ ● Redis');
    api.change(asking({ id: 'a2' }, { rev: 103 }));
    await flush();
    settle();
    expect([game.open, game.cursor, game.chosen]).toEqual([true, 0, null]);
    expect(display.text('said')).toBe(ASKED);
  });
});

describe('answering in your own words', () => {
  /** The response rows, as last shown. */
  const rows = (d: FakeDisplay) => d.last.texts.filter((t) => t.name.startsWith('response')).map((t) => t.content);
  /** The lines in the frame while your words are heard, without the spaces that centre them. */
  const heard = (d: FakeDisplay) => d.text('hearing').split('\n').map((l) => l.trim()).filter(Boolean);
  const answers = (api: FakeApi) => api.calls.filter((c) => c.startsWith('answer') || c.startsWith('voice'));
  const turn = { id: 'a2', kind: 'turn' as const, heading: 'THE STEWARD REPORTS', label: '', text: 'All the tests pass.', options: ['Carry on', 'The work is done'], notes: ['', 'ends this reign with honour'], blocking: false };

  /** What a session asks that may be answered in your own words (changed by `over`), on the list,
   * with a microphone (or as `more` has it). */
  async function onList(over: Partial<AnnouncementView> = {}, more: GameOptions = {}) {
    const mic = new FakeMicrophone();
    const g = setup(asking({ speak: true, ...over }), { microphone: mic, ...more });
    await g.game.start();
    g.settle();
    await g.game.act('tap');
    /** A second passes, and the seconds' timers ring, `n` times over. */
    const seconds = (n = 1) => {
      for (let i = 0; i < n; i++) {
        g.clock.now += SECOND_MS;
        const due = g.timers.filter((t) => t.ms === SECOND_MS);
        g.timers.splice(0, g.timers.length, ...g.timers.filter((t) => t.ms !== SECOND_MS));
        for (const t of due) t.f();
      }
    };
    /** Down to the row for your words, and a tap there. */
    const toWords = async () => {
      const at = g.game.state!.work.announcement!.options.length + 1;
      while (g.game.cursor < at) await g.game.act('down');
      while (g.game.cursor > at) await g.game.act('up');
      await g.game.act('tap');
    };
    /** Listens, hears `frames` tenths of a second, and taps: done. */
    const say = async (frames = 10) => {
      await toWords();
      mic.hear(frames);
      await g.game.act('tap');
    };
    return { ...g, mic, seconds, toWords, say };
  }

  it('are offered only when the announcement may be answered so and there is a microphone, in a row after the responses and before Confirm', async () => {
    const cases: [speak: boolean, mic: Microphone, offered: boolean][] = [[true, new FakeMicrophone(), true], [true, NO_MICROPHONE, false], [false, new FakeMicrophone(), false]];
    for (const [speak, mic, offered] of cases) {
      const { display, game, settle } = setup(asking({ speak }), { microphone: mic });
      await game.start();
      settle();
      await game.act('tap');
      expect(rows(display).at(-1), `${speak} ${mic.available}`).toBe(offered ? '     ☆ Say your own answer' : '     ○ Keep it in memory');
      for (let i = 0; i < 9; i++) await game.act('down');
      expect(game.cursor).toBe(offered ? 5 : 4);
      expect(display.text('confirm')).toMatch(/^▶ □ Confirm/);
    }
    // Without a microphone given at all, none.
    const none = setup(asking({ speak: true }));
    await none.game.start();
    none.settle();
    await none.game.act('tap');
    expect(rows(none.display)).toHaveLength(3);
    // The cursor's way: what is asked, each response, your words, Confirm.
    const { display, game } = await onList();
    const marked: [number, string | undefined][] = [];
    for (let i = 0; i < 6; i++) {
      marked.push([game.cursor, display.last.texts.find((t) => /^▶/.test(t.content))?.name]);
      await game.act('down');
    }
    expect(marked).toEqual([[0, 'prompt'], [1, 'response1'], [2, 'response2'], [3, 'response3'], [4, 'response4'], [5, 'confirm']]);
    expect(rows(display)[3]).toBe('     ☆ Say your own answer');
  });

  it('listen on a tap on their row, telling each second by words alone, and on a tap send what was heard to be written down; written down, it is chosen and open to read', async () => {
    const { api, display, game, mic, seconds, toWords } = await onList();
    api.holdVoice = true;
    await toWords();
    expect([mic.on, game.hearing]).toEqual([true, { stage: 'listening', seconds: 0, level: 0 }]);
    expect(heard(display)).toEqual(['● Listening… say it now', '□ □ □ □ □ □ □ □ □ □ □ □', 'say something', '0:00 · 30 seconds left']);
    expect(display.text('foot')).toMatch(/^Tap: done {3,}Hold: cancel$/);
    expect(display.text('prompt')).toMatch(/^◇ Prompt · Cache · “Which database/);
    mic.hear(4, 1);
    const before = display.last;
    seconds();
    // How loud the last of it was heard, with the second.
    expect(heard(display)).toEqual(['● Listening… say it now', '■ ■ ■ ■ ■ ■ ■ □ □ □ □ □', 'hearing you', '0:01 · 29 seconds left']);
    expect(sameLayout(before, display.last)).toBe(true);
    // A swipe while listening does nothing.
    const drawn = display.screens.length;
    await game.act('down');
    await game.act('up');
    expect(display.screens).toHaveLength(drawn);
    mic.hear(6, 5);
    // Held at the server while it is written down.
    void game.act('tap');
    await flush();
    // Off, and what was heard sent, all of it in order.
    expect([mic.on, mic.closed]).toEqual([false, 1]);
    expect(answers(api)).toEqual(['voice:32000']);
    expect(Array.from(api.voiced[0]!.filter((_, i) => i % 3200 === 0))).toEqual([1, 2, 3, 4, 5, 6, 7, 8, 9, 10]);
    expect(heard(display)).toEqual(['○ Writing it down…']);
    // While it is written down, the ring does nothing but leave.
    const writing = display.screens.length;
    for (const a of ['tap', 'long', 'down', 'up'] as const) await game.act(a);
    expect(display.screens).toHaveLength(writing);
    expect(answers(api)).toEqual(['voice:32000']);
    await game.act('double');
    expect(display.left).toBe(1);
    seconds(3);
    expect(display.screens).toHaveLength(writing);
    api.wrote();
    await flush();
    expect([game.hearing, game.spoken, game.chosen, game.cursor, game.open]).toEqual([null, 'Use SQLite', 3, 4, true]);
    expect(display.text('title')).toMatch(/^● Your answer {3,}chosen$/);
    expect(display.text('said')).toBe('“Use SQLite”');
    expect(display.text('foot')).toMatch(/^Tap: back to the list {3,}Hold: at the keyboard$/);
    expect(display.text('prompt')).toMatch(/^◇ Prompt · Cache/);
  });

  it('send your words from Confirm as the answer, saying them; then the main screen', async () => {
    const { api, display, game, say } = await onList();
    await say();
    await game.act('tap');
    expect(rows(display)[3]).toBe('▶ ● Your answer: “Use SQLite”');
    expect(display.text('foot')).toMatch(/Tap: say it again/);
    await game.act('down');
    expect(display.text('confirm')).toBe('▶ ■ Confirm your answer: “Use SQLite”');
    api.states.push(answered(102));
    await game.act('tap');
    expect(answers(api)).toEqual(['voice:32000', 'answer:a1:“Use SQLite”']);
    expect(game.view).toBe('main');
  });

  it('once a turn ends, say what to do next, and send it as the next instruction', async () => {
    const { api, display, game, say } = await onList(turn);
    expect(rows(display)).toEqual(['     ○ Carry on', '     ○ The work is done · ends this reign with honour', '     ☆ Say what to do next']);
    api.heardAs = 'Now write the tests';
    await say();
    expect(display.text('title')).toMatch(/^● What to do next {3,}chosen$/);
    await game.act('tap');
    await game.act('down');
    expect(display.text('confirm')).toBe('▶ ■ Confirm what to do next: “Now write the tests”');
    api.states.push(answered(102));
    await game.act('tap');
    expect(answers(api)).toEqual(['voice:32000', 'answer:a2:“Now write the tests”']);
  });

  it('stop listening by themselves at 30 seconds, or at the most that may be sent, and send what was heard', async () => {
    const { api, display, mic, seconds, toWords } = await onList();
    await toWords();
    mic.hear(5);
    seconds(SPEAK_MOST_S - 1);
    expect([mic.on, heard(display)[3]]).toEqual([true, '0:29 · 1 second left']);
    expect(answers(api)).toEqual([]);
    seconds();
    expect(mic.on).toBe(false);
    await flush();
    expect(answers(api)).toEqual(['voice:16000']);
    // More sound than may be sent: cut at the most, then done.
    const full = await onList();
    await full.toWords();
    full.mic.hear(PCM_MOST_BYTES / 3200 + 2);
    await flush();
    expect([full.mic.on, full.api.voiced[0]!.length]).toEqual([false, PCM_MOST_BYTES]);
    expect(full.game.spoken).toBe('Use SQLite');
  });

  it('show how loud you are heard as the frames come, by words alone, held back to a quarter of a second after the last update', async () => {
    const { clock, display, game, mic, timers, toWords } = await onList();
    await toWords();
    const before = display.screens.length;
    /** The update held back, if one is, taken from the timers to be rung. */
    const held = () => {
      const due = timers.filter((t) => t.ms > 0 && t.ms <= HEARD_MS);
      timers.splice(0, timers.length, ...timers.filter((t) => !due.includes(t)));
      return due;
    };
    // The quiet of a room lights nothing: nothing new to show, nothing sent.
    mic.hearAt(-90, 5);
    expect([display.screens.length, game.hearing]).toEqual([before, { stage: 'listening', seconds: 0, level: 0 }]);
    // A voice, a while after the last update: shown at once (the last 300 ms of it: two quiet
    // tenths and a loud one), a change of words alone.
    clock.now += HEARD_MS;
    mic.hearAt(-20);
    expect(display.screens.length).toBe(before + 1);
    expect(heard(display).slice(1, 3)).toEqual(['■ ■ ■ ■ ■ ■ ■ ■ □ □ □ □', 'hearing you']);
    expect(sameLayout(display.screens[before - 1]!, display.last)).toBe(true);
    // Louder straight after: held back until a quarter of a second after that, then shown as it is
    // by then, once.
    mic.hearAt(-20, 2);
    const louder = held();
    expect([display.screens.length, louder.map((t) => t.ms)]).toEqual([before + 1, [HEARD_MS]]);
    louder[0]!.f();
    expect(display.screens.length).toBe(before + 2);
    expect(heard(display)[1]).toBe('■ ■ ■ ■ ■ ■ ■ ■ ■ ■ □ □');
    // As loud as it was: nothing new to show.
    mic.hearAt(-20, 3);
    expect([display.screens.length, held()]).toEqual([before + 2, []]);
    // Quiet again, a tenth of a second on: held back for what is left of the quarter.
    clock.now += 100;
    mic.hearAt(-90, 3);
    const quieter = held();
    expect([display.screens.length, quieter.map((t) => t.ms)]).toEqual([before + 2, [HEARD_MS - 100]]);
    quieter[0]!.f();
    expect(heard(display).slice(1, 3)).toEqual(['□ □ □ □ □ □ □ □ □ □ □ □', 'say something']);
    // One held back that is overtaken (the next second drawn first) is let go.
    clock.now += 100;
    mic.hearAt(-20);
    const [overtaken] = held();
    clock.now += SECOND_MS;
    timers.filter((t) => t.ms === SECOND_MS).forEach((t) => t.f());
    const drawn = display.screens.length;
    expect(heard(display).slice(1)).toEqual(['■ ■ ■ ■ ■ ■ ■ ■ □ □ □ □', 'hearing you', '0:01 · 29 seconds left']);
    overtaken!.f();
    expect(display.screens).toHaveLength(drawn);
  });

  it('send the glasses at most four updates a second, however the sound comes and goes', async () => {
    const g = await onList();
    await g.toWords();
    // The game's time runs on a twentieth of a second at a time, each timer ringing when it falls due.
    const due: { at: number; f: () => void }[] = [];
    const take = () => due.push(...g.timers.splice(0).map((t) => ({ at: g.clock.now + t.ms, f: t.f })));
    const shown: number[] = [];
    let count = g.display.screens.length;
    const note = () => {
      for (; count < g.display.screens.length; count++) shown.push(g.clock.now);
    };
    const tick = (ms: number) => {
      take();
      g.clock.now += ms;
      for (due.sort((a, b) => a.at - b.at); due[0] && due[0].at <= g.clock.now; due.sort((a, b) => a.at - b.at)) {
        due.shift()!.f();
        note();
        take();
      }
    };
    // Three seconds of a voice that comes and goes every frame, a frame every twentieth of a second.
    for (let i = 0; i < 60; i++) {
      g.mic.hearAt(i % 2 ? -20 : -70);
      note();
      tick(50);
    }
    tick(HEARD_MS);
    // It kept up, but never sent two updates within a quarter of a second.
    expect(shown.length).toBeGreaterThanOrEqual(10);
    expect(shown.length).toBeLessThanOrEqual(3 * (SECOND_MS / HEARD_MS) + 1);
    shown.slice(1).forEach((at, i) => expect(at - shown[i]!, `update ${i + 2}`).toBeGreaterThanOrEqual(HEARD_MS));
    // Showing the latest of it (two loud tenths of the last three), and every second.
    expect(heard(g.display).slice(1)).toEqual(['■ ■ ■ ■ ■ ■ ■ ■ ■ □ □ □', 'hearing you', '0:03 · 27 seconds left']);
  });

  it('cancel on a hold: the microphone off, nothing sent, back to the list on their row, and nothing heard later counts', async () => {
    const { api, display, game, mic, seconds, toWords } = await onList();
    await toWords();
    mic.hear(5);
    await game.act('long');
    expect([mic.on, game.hearing, game.spoken, game.chosen]).toEqual([false, null, null, null]);
    expect(answers(api)).toEqual([]);
    expect(rows(display)[3]).toBe('▶ ☆ Say your own answer');
    const drawn = display.screens.length;
    mic.late();
    seconds(SPEAK_MOST_S);
    await flush();
    expect([display.screens.length, answers(api)]).toEqual([drawn, []]);
    // A hold there is the keyboard's, as ever.
    api.states.push(answered(102));
    await game.act('long');
    expect(answers(api)).toEqual(['answer:a1:defer']);
  });

  it('move the choice off your words when a response is chosen, and back on a tap without listening again', async () => {
    const { api, display, game, mic, say } = await onList();
    await say();
    await game.act('tap');
    for (let i = 0; i < 3; i++) await game.act('up');
    await game.act('tap');
    expect([game.chosen, game.spoken]).toEqual([0, 'Use SQLite']);
    expect(rows(display)).toEqual(['▶ ● Redis', '     ○ SQLite · One file, nothing else to run', '     ○ Keep it in memory', '     ○ Your answer: “Use SQLite”']);
    expect(display.text('confirm')).toBe('     ■ Confirm response 1: Redis');
    for (let i = 0; i < 3; i++) await game.act('down');
    expect(display.text('foot')).toMatch(/Tap: read it and choose it/);
    await game.act('tap');
    expect([game.chosen, game.open, mic.opened]).toEqual([3, true, 1]);
    expect(display.text('title')).toMatch(/^● Your answer {3,}chosen$/);
    await game.act('tap');
    await game.act('down');
    api.states.push(answered(102));
    await game.act('tap');
    expect(answers(api)).toEqual(['voice:32000', 'answer:a1:“Use SQLite”']);
  });

  it('listen again on a tap on your words once chosen, keeping the words until new ones are written down', async () => {
    const { api, display, game, mic, say, toWords } = await onList();
    await say();
    await game.act('tap');
    await toWords();
    expect([mic.on, mic.opened]).toEqual([true, 2]);
    await game.act('long');
    expect([game.spoken, game.chosen]).toEqual(['Use SQLite', 3]);
    expect(rows(display)[3]).toBe('▶ ● Your answer: “Use SQLite”');
    api.heardAs = 'Keep it in memory after all';
    await say();
    expect([game.spoken, game.chosen, mic.opened]).toEqual(['Keep it in memory after all', 3, 3]);
    expect(display.text('said')).toBe('“Keep it in memory after all”');
  });

  it('say why your words could not be had: a tap tries again, a hold goes back to the list', async () => {
    const { api, display, game, mic, say, seconds } = await onList();
    api.heardAs = new Error('speaking is off on the server');
    await say();
    expect(game.hearing).toEqual({ stage: 'failed', reason: 'speaking is off on the server' });
    expect(heard(display)).toEqual(['○ Speaking is off on the server']);
    expect(display.text('foot')).toMatch(/^Tap: try again {3,}Hold: back to the list$/);
    // A swipe does nothing; a tap listens again.
    const drawn = display.screens.length;
    await game.act('down');
    expect(display.screens).toHaveLength(drawn);
    await game.act('tap');
    expect([mic.on, mic.opened, heard(display)[0]]).toEqual([true, 2, '● Listening… say it now']);
    // Nothing heard: not sent at all.
    await game.act('tap');
    expect(heard(display)).toEqual(['○ Nothing was heard']);
    expect(answers(api)).toEqual(['voice:32000']);
    // Heard, but no words in it.
    api.heardAs = '  ';
    await game.act('tap');
    mic.hear(3);
    await game.act('tap');
    expect(heard(display)).toEqual(['○ No words were heard']);
    // The microphone would not open.
    mic.works = false;
    await game.act('tap');
    expect([mic.on, heard(display)]).toEqual([false, ['○ The microphone did not open']]);
    seconds(2);
    expect(heard(display)).toEqual(['○ The microphone did not open']);
    await game.act('long');
    expect([game.hearing, game.spoken, game.chosen]).toEqual([null, null, null]);
    expect(rows(display)[3]).toBe('▶ ☆ Say your own answer');
    // Then it works.
    [mic.works, api.heardAs] = [true, 'Use SQLite'];
    await game.act('tap');
    mic.hear(2);
    await game.act('tap');
    expect(game.spoken).toBe('Use SQLite');
  });

  it('turn the microphone off and let the words go when the announcement is answered elsewhere, gone or another, mid-listen or while they are written down', async () => {
    const elsewhere = await onList();
    await elsewhere.toWords();
    elsewhere.mic.hear(5);
    await flush();
    // The same one asked again: still listening.
    elsewhere.api.change(asking({ speak: true }, { rev: 102 }));
    await flush();
    expect([elsewhere.mic.on, heard(elsewhere.display)[0]]).toEqual([true, '● Listening… say it now']);
    elsewhere.api.change(answered(103));
    await flush();
    expect([elsewhere.mic.on, elsewhere.game.hearing, elsewhere.game.view]).toEqual([false, null, 'main']);
    elsewhere.seconds(SPEAK_MOST_S);
    elsewhere.mic.late();
    await flush();
    expect([answers(elsewhere.api), elsewhere.game.view]).toEqual([[], 'main']);

    // Written down after it has gone: let go.
    const writing = await onList();
    writing.api.holdVoice = true;
    await writing.toWords();
    writing.mic.hear(10);
    void writing.game.act('tap');
    await flush();
    expect(heard(writing.display)).toEqual(['○ Writing it down…']);
    writing.api.change(answered(102));
    await flush();
    writing.api.wrote();
    await flush();
    expect([writing.game.spoken, writing.game.view, writing.display.text('who')]).toEqual([null, 'main', 'Baroness Aria Moonwhisper']);

    // Another in its place: that one afresh, on what it asks.
    const another = await onList();
    await another.toWords();
    another.api.change(asking({ id: 'a2', speak: true }, { rev: 102 }));
    await flush();
    expect([another.mic.on, another.game.hearing, another.game.cursor, another.game.open]).toEqual([false, null, 0, true]);

    // No longer to be answered so (the server has stopped writing speech down): the words and
    // their row go.
    const off = await onList();
    await off.say();
    off.api.change(asking({ speak: false }, { rev: 102 }));
    await flush();
    expect([off.game.spoken, off.game.chosen]).toEqual([null, null]);
    expect(rows(off.display)).toHaveLength(3);
  });

  it('turn the microphone off first on a double tap, or when the app goes out of sight', async () => {
    const left = await onList();
    await left.toWords();
    await left.game.act('double');
    expect([left.mic.on, left.display.left, left.game.hearing]).toEqual([false, 1, null]);
    expect(rows(left.display)[3]).toBe('▶ ☆ Say your own answer');
    const away = await onList();
    await away.toWords();
    await away.game.act('back');
    expect([away.mic.on, away.game.hearing]).toEqual([false, null]);
  });
});

describe('how loud your words are heard', () => {
  const silence = (ms = 100) => new Uint8Array((PCM_RATE * PCM_BYTES * ms) / 1000);

  it('is the RMS of the last 300 ms, in decibels from the loudest PCM carries: -60 dBFS is nothing, -10 dBFS is all', () => {
    expect(LEVEL_WINDOW_MS).toBe(300);
    expect([levelOf([]), levelOf([silence(), silence()]), levelOf([tone(-80)])]).toEqual([0, 0, 0]);
    expect(levelOf([tone(-60)])).toBeCloseTo(0, 2);
    expect(levelOf([tone(-35)])).toBeCloseTo(0.5, 2);
    expect(levelOf([tone(-10)])).toBeCloseTo(1, 2);
    expect(levelOf([tone(0)])).toBe(1);
    // Signed samples: the troughs count as the peaks do.
    const troughs = new DataView(new ArrayBuffer(3200));
    for (let i = 0; i < 1600; i++) troughs.setInt16(2 * i, -3277, true);
    expect(levelOf([new Uint8Array(troughs.buffer)])).toBeCloseTo(levelOf([tone(-20)]), 3);
  });

  it('lights six to ten of the twelve marks for normal speech, about -35 to -20 dBFS', () => {
    expect([-35, -30, -25, -20].map((db) => levelMarks(levelOf([tone(db, 300)])))).toEqual([6, 7, 8, 10]);
    // The quiet of a room (-50 dBFS and below) lights no more than two.
    expect([-70, -60, -50].map((db) => levelMarks(levelOf([tone(db, 300)])))).toEqual([0, 0, 2]);
  });

  it('takes only the last 300 ms, across frames and from a frame within a larger buffer', () => {
    // Loud before them: nothing.
    expect(levelOf([tone(-20), silence(), silence(), silence()])).toBe(0);
    // Loud for a third of them: a third of the power, about 4.8 dB less.
    expect(levelOf([silence(), silence(), silence(), tone(-20)])).toBeCloseTo(levelOf([tone(-20 - 10 * Math.log10(3))]), 2);
    expect(levelOf([tone(-20, 50), tone(-20, 50), silence(300)])).toBe(0);
    // Less heard than that so far: what there is.
    expect(levelOf([tone(-30, 50)])).toBeCloseTo(levelOf([tone(-30, 300)]), 3);
    // A frame that is part of a larger buffer is read where it lies.
    const both = new Uint8Array(6400);
    both.set(silence(), 0);
    both.set(tone(-20), 3200);
    expect(levelOf([both.subarray(3200)])).toBeCloseTo(levelOf([tone(-20)]), 6);
    expect(levelOf([both.subarray(0, 3200)])).toBe(0);
  });
});

describe('the report of the court\'s session', () => {
  it('is told under the visitor\'s name once the work is done, and a tap opens it, the swipes still answering the visitor', async () => {
    const { api, display, game, clock } = setup(finished());
    clock.now = 14 * MIN;
    await game.start();
    expect(bubble(display)[0]).toBe('■ Aldric is done');
    expect(display.text('head')).toMatch(/ {3,}Tap: the report$/);
    await game.act('tap');
    expect(game.view).toBe('report');
    expect(display.text('banner')).toMatch(/^◆ THE STEWARD REPORTS {3,}notes-app$/);
    expect(display.text('title')).toMatch(/^◇ Done 4 min ago {3,}6 min · 3 files changed$/);
    expect(display.text('report').split('\n')[0]).toBe('The sign-up form checks email addresses.');
    expect(display.last.texts.find((t) => t.capture)?.name).toBe('report');
    // Nothing decided, nothing set aside by looking.
    expect(api.calls.filter((c) => c.startsWith('decide') || c.startsWith('seen'))).toEqual([]);
    const swiped = setup(plain({ work: finished().work }));
    await swiped.game.start();
    await swiped.game.act('up');
    expect(swiped.api.calls.filter((c) => c.startsWith('decide'))).toEqual(['decide:v7:true']);
  });

  it('opens on a tap only while unseen, and keeps a tap\'s other meanings: news carries on, a reign over brings the next ruler', async () => {
    const seen = setup(finished({ seen: true }));
    await seen.game.start();
    await seen.game.act('tap');
    expect(seen.game.view).toBe('main');
    const news = setup(finished({}, { visitor: visitor({ kind: 'news', approve: [], refuse: [] }) }));
    await news.game.start();
    await news.game.act('tap');
    expect(news.game.view).toBe('main');
    expect(news.api.calls.filter((c) => c.startsWith('decide'))).toEqual(['decide:v7:true']);
    const over = setup(finished({}, { over: true, visitor: null, end: { meter: 'people', edge: 'empty' } }));
    await over.game.start();
    await over.game.act('tap');
    expect(over.game.view).toBe('main');
    expect(over.api.calls).toContain('succeed');
    // No one before the ruler yet: a tap has nothing else to do.
    const waiting = setup(finished({}, { waiting: true, visitor: null }));
    await waiting.game.start();
    await waiting.game.act('tap');
    expect(waiting.game.view).toBe('report');
  });

  it('goes back on a tap once the server has set it aside, straight to the bubble as it is then', async () => {
    const { api, display, game } = setup(finished());
    await game.start();
    await game.act('tap');
    const reading = display.screens.length;
    api.states.push(finished({ seen: true }, { rev: 101 }));
    await game.act('tap');
    expect(api.calls.filter((c) => c.startsWith('seen'))).toEqual(['seen:s1']);
    expect(game.view).toBe('main');
    // One screen: not the done one first, then another.
    expect(display.screens).toHaveLength(reading + 1);
    expect(bubble(display)).toEqual(['★ Aldric', '● waiting on you']);
    expect(display.text('head')).not.toContain('Tap');
    expect(game.report).toBeNull();
  });

  it('goes back all the same when the report has gone (the session started on something new), with the state as it is', async () => {
    const { api, display, game } = setup(finished());
    await game.start();
    await game.act('tap');
    api.noReport.add('s1');
    api.states.push(state({ rev: 101, work: { sessions: [session()], court: 's1', announcement: null } }));
    await game.act('tap');
    expect(api.calls.slice(-3, -1)).toEqual(['seen:s1', 'state']);
    expect(game.error).toBeNull();
    expect(game.view).toBe('main');
    expect(bubble(display)[1]).toBe('○ running the tests');
  });

  it('says so on the main screen when the server is out of reach, and is not set aside', async () => {
    const { api, display, game } = setup(finished());
    await game.start();
    await game.act('tap');
    api.fail = 'no connection';
    await game.act('tap');
    expect(game.view).toBe('main');
    expect(display.text('plea')).toBe("Couldn't reach the throne room: no connection");
    api.fail = null;
    await game.act('tap');
    expect(game.view).toBe('main');
    expect(bubble(display)[0]).toBe('■ Aldric is done');
  });

  it('opens your sessions on a hold and leaves on a double tap, the report still unseen', async () => {
    const { api, display, game } = setup(finished());
    await game.start();
    await game.act('tap');
    await game.act('double');
    expect(display.left).toBe(1);
    await game.act('long');
    expect(game.view).toBe('sessions');
    expect(api.calls.filter((c) => c.startsWith('seen'))).toEqual([]);
  });

  it('brings the next part when a swipe comes past the end of the scroll, and the one before past its top, in place', async () => {
    const long = finished({ text: LONG_REPLY });
    const parts = reportParts(long.work.sessions[0]!);
    expect(parts.length).toBeGreaterThan(2);
    const { display, game } = setup(long);
    await game.start();
    await game.act('tap');
    const first = display.last;
    // At the top of the first part: nothing before it.
    await game.act('up');
    expect(display.last).toBe(first);
    for (let i = 1; i < parts.length; i++) {
      await game.act('down');
      expect(display.text('report')).toBe(parts[i]);
      expect(sameLayout(first, display.last)).toBe(true);
    }
    // Past the end of the last: nothing after it.
    const drawn = display.screens.length;
    await game.act('down');
    expect(display.screens).toHaveLength(drawn);
    await game.act('up');
    expect(display.text('report')).toBe(parts[parts.length - 2]);
    expect(display.text('banner').endsWith(` · part ${parts.length - 1} of ${parts.length}`)).toBe(true);
    // It ends on the way to the next, and starts with the last line of the one before.
    expect(display.text('report').split('\n').at(-1)).toBe(`─── ▼ on to part ${parts.length} of ${parts.length} ───`);
    expect(display.text('report').split('\n')[0]).toBe(parts[parts.length - 3]!.split('\n').at(-2));
  });

  it('is drawn from the report as it was opened, while the state moves on', async () => {
    const { api, display, game } = setup(finished());
    await game.start();
    await flush();
    await game.act('tap');
    const drawn = display.screens.length;
    api.change(state({ rev: 105, work: { sessions: [session()], court: 's1', announcement: null } }));
    await flush();
    expect(display.screens).toHaveLength(drawn);
    expect(game.view).toBe('report');
    // What a session asks still comes first.
    api.change(asking({}, { rev: 106 }));
    await flush();
    expect(game.view).toBe('announcement');
  });

  it('is set aside from the phone', async () => {
    const { api, display, game } = setup(finished());
    await game.start();
    api.states.push(finished({ seen: true }, { rev: 101 }));
    await game.setAside('s1');
    expect(api.calls).toContain('seen:s1');
    expect(bubble(display)).toEqual(['★ Aldric', '● waiting on you']);
    // One gone already: the state as it is, and nothing wrong.
    api.noReport.add('s1');
    await game.setAside('s1');
    expect(api.calls.slice(-3, -1)).toEqual(['seen:s1', 'state']);
    expect(game.error).toBeNull();
  });
});

describe('themes', () => {
  it('notices a switch made elsewhere by the hash, and draws the state in the new theme\'s words', async () => {
    const { api, display, game, themes } = setup();
    await game.start();
    await flush();
    api.change(state({ rev: 101, visitor: visitor({ look: 'blib' }) }, STUB));
    await flush();
    expect(themes).toEqual(['fantasy', 'stub']);
    expect(display.text('head').startsWith('BLORP QUAZZ · Zib 3 · Snorb 12 · Flarn 30')).toBe(true);
    expect(display.last.art?.hash).toBe(STUB.hash);
  });

  it('switches when asked, taking up each theme\'s pack in turn', async () => {
    const { api, display, game } = setup();
    await game.start();
    api.states.push(state({ rev: 101 }, STUB));
    await game.switchTheme('stub');
    expect(display.text('choices')).toBe('▲ Yarp · fizz, plim     ▼ Narp · wub');
    api.states.push(state({ rev: 102 }, FANTASY), state({ rev: 103 }, STUB));
    await game.switchTheme('fantasy');
    await game.switchTheme('stub');
    expect(api.calls.filter((c) => c.startsWith('switch') || c.startsWith('pack'))).toEqual([
      'pack:fantasy', 'switch:stub', 'pack:stub', 'switch:fantasy', 'pack:fantasy', 'switch:stub', 'pack:stub',
    ]);
  });

  it('says so when a pack cannot be had, and plays nothing until it can', async () => {
    const { api, display, game } = setup();
    api.packs.delete(FANTASY.hash);
    await game.start();
    expect(game.error).toBe('no pack for theme "fantasy"');
    expect(display.text('choices')).toBe('Tap: retry');
    await game.act('up');
    expect(api.calls.filter((c) => c.startsWith('decide'))).toEqual([]);
    api.packs.set(FANTASY.hash, FANTASY);
    await game.act('tap');
    expect(display.text('choices')).toBe('▲ Approve · gold, magic     ▼ Refuse · people');
  });
});

describe('the difficulty', () => {
  it('is asked of the server, and the page is told the difficulty of each state taken, one changed elsewhere too', async () => {
    const { api, game, levels } = setup();
    await game.start();
    api.states.push(state({ rev: 101, difficulty: 'hard' }));
    await game.setDifficulty('hard');
    expect(api.calls).toContain('difficulty:hard');
    expect(game.state?.difficulty).toBe('hard');
    api.change(state({ rev: 102, difficulty: 'easy' }));
    await flush();
    expect(levels).toEqual(['normal', 'hard', 'easy']);
  });

  it('refused, says why and leaves the state as it was', async () => {
    const { api, game, levels } = setup();
    await game.start();
    api.fail = 'level: one of easy, normal, hard';
    await game.setDifficulty('easy');
    expect(game.error).toBe('level: one of easy, normal, hard');
    expect(game.state?.difficulty).toBe('normal');
    expect(levels).toEqual(['normal']);
  });
});

describe('the chronicle', () => {
  const [bell, orchard] = chronicle().stories as [StoryView, StoryView];
  /** Two stories under way and one ended, two items held, and what is remembered. */
  const told = () => chronicle({
    stories: [bell, { ...bell, title: 'The Kite', part: 1 }, orchard],
    items: [item('steady_magic', { name: 'Moonwell Chalice' }), item('second_wind', { name: 'The Second Bell' })],
  });
  /** What each row of the contents is, as last shown, the cursor's marked. */
  const rows = (d: FakeDisplay) => d.last.texts.filter((t) => t.name.startsWith('row')).map((t) => t.content.trim().split(/ {3,}/)[0] ?? '');
  const marked = (d: FakeDisplay) => rows(d).find((r) => r.startsWith('▶'));
  /** The chronicle, opened from the last row of your sessions. */
  async function opened(record = told()) {
    const g = setup();
    g.api.record = record;
    await g.game.start();
    await g.game.act('long');
    await g.game.act('tap');
    return g;
  }

  it('opens on its contents from the last row of your sessions, read as it opens', async () => {
    const { api, display, game } = setup();
    await game.start();
    await game.act('long');
    expect(game.view).toBe('sessions');
    const before = display.screens.length;
    await game.act('tap');
    expect(game.view).toBe('chronicle');
    expect(api.calls.at(-1)).toBe('chronicle');
    // Said while it is read, then shown.
    expect(display.screens[before]!.texts.find((t) => t.name === 'said')?.content).toBe('Opening the chronicle…');
    expect(display.text('banner')).toMatch(/^◆ CHRONICLE of the realm +Ruler III · Best 30$/);
    expect(rows(display)).toEqual(['▶ ○ The Drowned Bell', '■ Stories told', "◆ THE CROWN'S TREASURES", '• THE REALM REMEMBERS']);
    expect(api.calls.filter((c) => c.startsWith('decide'))).toHaveLength(0);
  });

  it('moves the cursor on its contents, opens the section of its row with a tap, turns the pages with a swipe, and taps back to the contents on the row of the page it was on', async () => {
    const { display, game } = await opened();
    expect(marked(display)).toBe('▶ ○ The Drowned Bell');
    await game.act('down');
    expect(marked(display)).toBe('▶ ○ The Kite');
    // The cursor moves by words and brightness alone.
    expect(sameLayout(display.screens.at(-2)!, display.last)).toBe(true);
    await game.act('tap');
    expect(game.chronicleAt).toMatchObject({ section: 'stories', page: 1 });
    expect(display.text('banner')).toMatch(/^◆ THE KITE +part 1 of 4/);
    await game.act('up');
    expect(display.text('banner')).toMatch(/^◆ THE DROWNED BELL +part 2 of 4/);
    // Past the first page, nothing.
    const shown = display.screens.length;
    await game.act('up');
    expect(display.screens).toHaveLength(shown);
    await game.act('tap');
    expect(game.chronicleAt.section).toBeNull();
    expect(marked(display)).toBe('▶ ○ The Drowned Bell');
    // The stories told, then the last row.
    await game.act('down');
    await game.act('down');
    await game.act('tap');
    expect(display.text('banner')).toMatch(/^◆ THE GLASS ORCHARD +ENDED/);
    await game.act('tap');
    expect(marked(display)).toBe('▶ ■ Stories told');
    for (let i = 0; i < 5; i++) await game.act('down');
    expect(marked(display)).toBe('▶ • THE REALM REMEMBERS');
    await game.act('tap');
    expect(display.text('facts')).toMatch(/^• The lake bell rang\./);
  });

  it('on the items, moves the cursor, opens the one it is on in full with a tap and back with another, and goes to the contents with a hold', async () => {
    const { display, game } = await opened();
    for (let i = 0; i < 3; i++) await game.act('down');
    await game.act('tap');
    expect(display.text('banner')).toMatch(/^◆ THE CROWN'S TREASURES +2 of 4 held$/);
    expect(display.text('item1')).toBe('▶ Moonwell Chalice');
    const list = display.last;
    await game.act('down');
    expect(display.text('item2')).toBe('▶ The Second Bell');
    // By words and brightness alone: no icon is sent again.
    expect(sameLayout(list, display.last)).toBe(true);
    expect(display.last.images).toEqual(list.images);
    await game.act('tap');
    expect(display.text('banner')).toMatch(/^◆ THE SECOND BELL +rare$/);
    expect(display.text('foot')).toMatch(/^Tap: the treasures +Hold: back$/);
    // The glasses scroll it: a swipe past either end does nothing.
    const shown = display.screens.length;
    await game.act('down');
    await game.act('up');
    expect(display.screens).toHaveLength(shown);
    await game.act('tap');
    expect(display.text('item2')).toBe('▶ The Second Bell');
    await game.act('long');
    expect(game.view).toBe('chronicle');
    expect(marked(display)).toBe("▶ ◆ THE CROWN'S TREASURES");
  });

  it('goes back with a hold to where it was opened from, its row still chosen, from any page but the items; and leaves with a double tap from any', async () => {
    const paths: ('up' | 'down' | 'tap')[][] = [[], ['tap'], ['down', 'tap', 'up'], ['down', 'down', 'down', 'tap', 'tap']];
    for (const path of paths) {
      const { display, game } = await opened();
      for (const a of path) await game.act(a);
      await game.act('long');
      expect(game.view, path.join(' ')).toBe('sessions');
      expect(display.last.texts.find((t) => t.name === 'chronicle')?.level).toBe(4);
    }
    for (const path of paths) {
      const { display, game } = await opened();
      for (const a of path) await game.act(a);
      await game.act('double');
      expect([display.left, game.view]).toEqual([1, 'chronicle']);
    }
  });

  it('is read afresh each time it is opened, on its contents, the cursor on the first row', async () => {
    const { api, game, display } = await opened();
    await game.act('down');
    await game.act('tap');
    await game.act('long');
    api.record = chronicle({ stories: [orchard] });
    await game.act('tap');
    expect(api.calls.filter((c) => c === 'chronicle')).toHaveLength(2);
    expect(game.chronicleAt).toEqual(CONTENTS);
    expect(rows(display)).toEqual(['▶ ■ Stories told', "◆ THE CROWN'S TREASURES", '• THE REALM REMEMBERS']);
  });

  it('says when it cannot be read: then a tap or a swipe does nothing, and a hold goes back', async () => {
    const { api, display, game } = setup();
    await game.start();
    api.fail = 'gone';
    await game.act('long');
    await game.act('tap');
    expect(display.text('said')).toBe("Couldn't read the chronicle: gone");
    expect(display.text('foot')).toBe('Hold: back');
    const shown = display.screens.length;
    for (const a of ['tap', 'up', 'down'] as const) await game.act(a);
    expect(display.screens).toHaveLength(shown);
    await game.act('long');
    expect(game.view).toBe('sessions');
  });
});
