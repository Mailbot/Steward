// The game on the glasses, played with the R1 ring (or the temples):
//   Main screen   swipe up: approve, swipe down: refuse (either carries on after news, but for a
//                 Steward's report, whose words the swipes scroll), tap: the next ruler once a reign
//                 is over, else the report of the court's session while it is unseen (or carries a
//                 Steward's report on), hold: your sessions, double tap: leave (the glasses ask
//                 first; the game is kept on the server). See moves() in screens.ts.
//   Report        what the court's session reported when it finished, as it was when opened. The
//                 glasses scroll it themselves; a swipe past its end brings its next part (or the
//                 one before), when it has more than a box takes. Tap: back to the main screen, the
//                 report set aside as seen; hold: your sessions; double tap: leave.
//   Reaction      what came of an answer with something to tell (hasReaction() in screens.ts).
//                 Tap: carry on, hold: your sessions, double tap: leave; a swipe does nothing, so
//                 one meant for this visitor cannot answer the next unseen.
//   Sessions      the front page: your Claude Code sessions, most recently active first, then the
//                 chronicle. Swipe: the cursor, tap: open the row (a session's court, then the main
//                 screen), hold: back, double tap: leave. Shown first when the app starts with a
//                 session and no court open.
//   Chronicle     read once when opened, on its contents. Swipe: the cursor, tap: open its row's
//                 section, hold: back where it was opened from, double tap: leave. In a section,
//                 swipe: its pages, tap: the contents, hold: back. On the items, swipe: the cursor,
//                 tap: the one it is on in full (tap again: back to them), hold: the contents. See
//                 onChronicle() below.
//   Announcement  what a session needs from you, over every other screen while it is asked. It
//                 opens on what it asks, to be read in full: the glasses scroll it, and a tap goes
//                 to the list. There, swipe: the cursor (what is asked, each response, Confirm),
//                 tap: open what is asked again, choose a response (opening it too, to be read in
//                 full, when its row is cut short; a tap there goes back to the list), or on
//                 Confirm, send the response chosen. Hold: answer at the keyboard instead (after a
//                 turn, which waits for nothing: carry on), double tap: leave. For a moment after
//                 one appears its Steward arrives (a card of their own) and the ring does nothing
//                 else, so a swipe meant for a visitor cannot answer the session. Once it is
//                 answered, the main screen. See answering() below.
//   Your words    what may be answered in your own spoken words (and there is a microphone) has
//                 a row for them before Confirm. A tap there listens, showing how loud you are
//                 heard and for how long (updated at most four times a second); then tap: done
//                 (what was heard is written down by the server), hold: cancel, back to the list;
//                 it stops by itself at 30 s. Written down, the words are the response chosen,
//                 open to be read in full; if they could not be, tap: try again, hold: back to the
//                 list. See listen() below.
// While the game is in front, one request for the state is held at the server (a long-poll), so a
// new visitor shows as soon as it is written; a state whose rev has not changed is not drawn again.
// A state names its theme by hash, so a switch made elsewhere is noticed: the new pack is fetched
// before the state is drawn. When the server pauses the long-poll (no one has played for a while),
// it stops, and the screen stays as it is: the player's next move carries on, and starts it again.
// The page is told how things stand (`Status`): waking, playing, paused, out of reach or needing a
// token. Out of reach, it tries again by itself every so often, when `outOfReachRetryMs` is set.

import type { AnnouncementView, Chronicle, ClientPack, Difficulty, SessionView, State, ThemeList } from '@steward/engine';
import { Paused, TokenNeeded, type StewardApi } from './api.ts';
import type { Action } from './input.ts';
import { NO_MICROPHONE, PCM_BYTES, PCM_RATE, joined, type Microphone } from './microphone.ts';
import {
  CONTENTS,
  SPEAK_MOST_S,
  announcementScreen,
  arrivalScreen,
  bubbleOf,
  bubbleSteps,
  chronicleScreen,
  confirmAt,
  contentsRows,
  courtReport,
  hasReaction,
  levelMarks,
  mainScreen,
  moves,
  reactionScreen,
  reportParts,
  reportScreen,
  responseCount,
  responseWhole,
  rowOf,
  sectionPages,
  sessionOrder,
  sessionsScreen,
  speaks,
  spokenAt,
  workOf,
  type ChronicleAt,
  type Hearing,
  type MainView,
  type Reaction,
  type Screen,
} from './screens.ts';

export interface Display {
  show(screen: Screen): void;
  /** The player asked to leave (the glasses ask whether to close the app). */
  leave?(): void;
}

export interface GameOptions {
  /** How long the server may hold a request for the state, in seconds (it holds 30 at most). */
  waitS?: number;
  /** Failed long-polls in a row before the server is said to be out of reach. */
  pollTries?: number;
  /** The pause after a failed long-poll, times the failures so far. */
  retryMs?: number;
  sleep?: (ms: number) => Promise<void>;
  /** The time in ms, for the moment after an announcement appears, how long a session has been
   * at work, and how long ago it finished. */
  now?: () => number;
  /** Calls `f` once `ms` have passed: the end of that moment. */
  after?: (ms: number, f: () => void) => void;
  log?: (message: string) => void;
  /** Told when a theme's pack is taken up (the page shows its name). */
  onTheme?: (pack: ClientPack) => void;
  /** Told of each state taken up (the page shows its difficulty). */
  onState?: (state: State) => void;
  /** Told when the server could not be reached or turned a call away (the page says where to
   * sign in for a token). */
  onError?: (error: Error) => void;
  /** What hears your own words, to answer in them; with none, they are not offered. */
  microphone?: Microphone;
  /** Told when how things stand changes (the page shows the way in, a pause, or trouble). */
  onStatus?: (status: Status) => void;
  /** Out of reach, the wait before trying again by itself, doubled each time (a minute at most);
   * unset, it waits for a tap. */
  outOfReachRetryMs?: number;
}

/** How things stand, for the page. */
export type Status =
  | { kind: 'opening' }
  | { kind: 'waking' }
  | { kind: 'playing' }
  | { kind: 'paused' }
  | { kind: 'out'; error: string }
  | { kind: 'token'; given: boolean; signIn: string | null };

type View = 'main' | 'reaction' | 'chronicle' | 'sessions' | 'announcement' | 'report';

/** The announcement shown, when it appeared, and whether its moment is over. */
interface Heard {
  id: string;
  at: number;
  settled: boolean;
}

/** How long after an announcement appears its Steward is arriving, and the ring's gestures are let
 * go by. */
export const SETTLE_MS = 700;

/** How often the bubble's words move on a word, when they are longer than it. */
export const BUBBLE_STEP_MS = 900;

/** How often the time spent speaking is told. */
export const SECOND_MS = 1000;

/** The least time between two updates while you are heard (how loud, and for how long): about
 * four a second, so the glasses are not sent words more often than that. */
export const HEARD_MS = 250;

/** How much of the latest sound the level is taken over, in ms. */
export const LEVEL_WINDOW_MS = 300;

/** The loudness the level runs over, in decibels below the loudest 16-bit PCM can carry (dBFS):
 * from about the quiet of a room, at 0, to a raised voice close by, at 1. */
export const QUIET_DB = -60;
export const LOUD_DB = -10;

/** The most sound sent to be written down: as long as anyone may speak. */
export const PCM_MOST_BYTES = PCM_RATE * PCM_BYTES * SPEAK_MOST_S;

const clamp = (n: number, least: number, most: number) => Math.min(Math.max(n, least), most);

/** How loud the latest sound heard is, 0 (silence) to 1 (loud): the RMS of its last `ms` (signed
 * 16-bit little-endian samples), in dBFS, from QUIET_DB at 0 to LOUD_DB at 1. Normal speech, about
 * -35 to -20 dBFS, comes to 0.5 to 0.8: six to ten of the level line's twelve marks. */
export function levelOf(frames: readonly Uint8Array[], ms = LEVEL_WINDOW_MS): number {
  const want = Math.floor((PCM_RATE * ms) / 1000);
  let [sum, n] = [0, 0];
  // From the newest sample back.
  for (let f = frames.length - 1; f >= 0 && n < want; f--) {
    const frame = frames[f]!;
    const samples = new DataView(frame.buffer, frame.byteOffset, frame.byteLength);
    for (let at = (Math.floor(frame.length / PCM_BYTES) - 1) * PCM_BYTES; at >= 0 && n < want; at -= PCM_BYTES) {
      const v = samples.getInt16(at, true);
      sum += v * v;
      n++;
    }
  }
  if (!n || !sum) return 0;
  const db = 20 * Math.log10(Math.sqrt(sum / n) / 0x8000);
  return clamp((db - QUIET_DB) / (LOUD_DB - QUIET_DB), 0, 1);
}

export class Game {
  view: View = 'main';
  state: State | null = null;
  /** The pack of the state's theme; null until one is fetched. */
  theme: ClientPack | null = null;
  /** What came of the last answer, while it is shown. */
  reaction: Reaction | null = null;
  error: string | null = null;
  /** The chronicle as it was read when opened, where in it the screen is, and the screen it was
   * opened from (a hold goes back there). */
  chronicle: Chronicle | null = null;
  chronicleAt: ChronicleAt = CONTENTS;
  chronicleFrom: View = 'main';
  chronicleError: string | null = null;
  /** The sessions page's cursor: the session it is on (null: the chronicle's row, after them). It
   * follows the session, not the row: the list reorders itself as the sessions work. */
  picked: string | null = null;
  /** Where the announcement's cursor is: on what it asks (0), a response (1 on), or Confirm. */
  cursor = 0;
  /** The response chosen, by its place among the options (your own words after them); null until
   * one is. */
  chosen: number | null = null;
  /** The cursor's item open, to be read in full. */
  open = true;
  /** Your own words for what is asked, once written down. */
  spoken: string | null = null;
  /** While your words are heard or written down, or why they could not be. */
  hearing: Hearing | null = null;
  /** The court's session whose report is read, as it was when opened, and the part of it shown. */
  report: SessionView | null = null;
  part = 0;
  /** A call under way: a swipe or tap meanwhile is not a second choice. */
  busy = false;
  /** What went wrong, when something did (`error` is its message). */
  private trouble: Error | null = null;
  /** The server paused the long-poll while no one played. */
  private paused = false;
  /** No state yet, and it's taking a while. */
  private waking = false;
  /** Tries since the server was last reached, for the wait before the next. */
  private retries = 0;
  /** The status the page was last told. */
  private told = '';
  private api: StewardApi;
  private readonly displays: readonly Display[];
  private readonly opts: GameOptions;
  private readonly now: () => number;
  /** Bumped by each call, so an older call or long-poll stops. */
  private generation = 0;
  private active = true;
  private poll: AbortController | null = null;
  /** The theme hash the pack in hand was fetched for. */
  private packFor: string | null = null;
  private heard: Heard | null = null;
  private readonly after: (ms: number, f: () => void) => void;
  /** The bubble's words, and how many steps they have moved; a step is due while `stepping`. */
  private said = '';
  private tick = 0;
  private stepping = false;
  private readonly mic: Microphone;
  /** The sound heard so far, while listening, and how many bytes of it. */
  private frames: Uint8Array[] = [];
  private heardBytes = 0;
  /** Bumped each time it listens and each time it stops, so a frame, a second or words written
   * down from before are let go by. */
  private listening = 0;
  /** While listening: when the view was last drawn, and the update on its way, if one is (held
   * back until HEARD_MS after that). */
  private heardAt = 0;
  private heardDue: object | null = null;

  constructor(api: StewardApi, displays: readonly Display[], opts: GameOptions = {}) {
    this.api = api;
    this.displays = displays;
    this.opts = opts;
    this.now = opts.now ?? (() => Date.now());
    this.after = opts.after ?? ((ms, f) => void setTimeout(f, ms));
    this.mic = opts.microphone ?? NO_MICROPHONE;
  }

  /** Another server (the phone's settings): the game there. */
  useApi(api: StewardApi): Promise<void> {
    this.stopPoll();
    this.stopHearing();
    this.api = api;
    this.chronicle = null;
    this.chronicleAt = CONTENTS;
    this.reaction = null;
    this.report = null;
    this.heard = null;
    this.view = 'main';
    return this.call(() => this.api.state());
  }

  /** The state, and the front page: your sessions, when there is one and no court is open. */
  start(): Promise<void> {
    this.render();
    return this.call(() => this.api.state(), (s) => {
      const w = workOf(s);
      if (this.view === 'main' && !w.court && w.sessions.length) [this.view, this.picked] = ['sessions', sessionOrder(w)[0]?.id ?? null];
    });
  }

  /** Which screen shows now. Out of reach, the main screen says so (and a tap tries again) in place
   * of your sessions or what a session asks. */
  private shown(): View | 'arrival' {
    const t = this.theme;
    const asked = workOf(this.state).announcement;
    if (t && this.view === 'announcement' && asked && !this.error) return this.arriving() ? 'arrival' : 'announcement';
    if (t && this.view === 'chronicle') return 'chronicle';
    if (t && this.view === 'reaction' && this.reaction) return 'reaction';
    if (t && this.view === 'sessions' && !this.error) return 'sessions';
    if (t && this.view === 'report' && this.report && !this.error) return 'report';
    return 'main';
  }

  private mainView(): MainView {
    return { state: this.state, error: this.error, now: this.now(), tick: this.tick, stuck: this.trouble instanceof TokenNeeded, waking: this.waking && !this.state };
  }

  /** How things stand now. */
  status(): Status {
    const t = this.trouble;
    if (t instanceof TokenNeeded) return { kind: 'token', given: t.given, signIn: t.signIn };
    if (this.error) return { kind: 'out', error: this.error };
    if (!this.state) return { kind: this.waking ? 'waking' : 'opening' };
    return { kind: this.paused ? 'paused' : 'playing' };
  }

  /** The page is told how things stand, when that has changed. */
  private notify(): void {
    const s = this.status();
    const key = JSON.stringify(s);
    if (key === this.told) return;
    this.told = key;
    this.opts.onStatus?.(s);
  }

  /** The first state is taking a while (the page's own timer says): the screen says the server is
   * waking. */
  slow(): void {
    if (this.state || this.error || this.waking) return;
    this.waking = true;
    this.render();
  }

  /** Ask the server again now (the page's Try now). */
  retry(): Promise<void> {
    return this.call(() => this.api.state());
  }

  /** Out of reach: another try in a while, unless something else asks first. */
  private retryLater(): void {
    const first = this.opts.outOfReachRetryMs;
    if (!first || !this.active || this.trouble instanceof TokenNeeded) return;
    const ms = Math.min(first * 2 ** this.retries, 60_000);
    this.retries++;
    const gen = this.generation;
    this.after(ms, () => {
      if (gen === this.generation && this.error && this.active && !this.busy) void this.call(() => this.api.state());
    });
  }

  /** What went wrong, kept, logged and told. */
  private failed(e: unknown, lost = false): void {
    const err = e instanceof Error ? e : new Error(String(e));
    this.error = err.message;
    this.trouble = err;
    const why = err.cause instanceof Error ? ` (${err.cause.message})` : '';
    this.opts.log?.(err instanceof TokenNeeded ? `the server turned the token away: ${err.message}` : `${lost ? 'lost the server' : 'could not reach the server'}: ${err.message}${why}`);
    this.opts.onError?.(err);
    this.retryLater();
  }

  screen(): Screen {
    const t = this.theme!;
    const asked = workOf(this.state).announcement!;
    switch (this.shown()) {
      case 'arrival':
        return arrivalScreen(asked, t);
      case 'announcement':
        return announcementScreen(
          { announcement: asked, cursor: this.cursor, chosen: this.chosen, open: this.open, mic: this.mic.available, spoken: this.spoken, hearing: this.hearing },
          t,
        );
      case 'chronicle':
        return chronicleScreen({ chronicle: this.chronicle, error: this.chronicleError, ...this.chronicleAt }, t);
      case 'reaction':
        return reactionScreen(this.reaction!, t);
      case 'sessions':
        return sessionsScreen({ work: workOf(this.state), cursor: this.row }, t);
      case 'report':
        return reportScreen({ session: this.report!, part: this.part, now: this.now() }, t);
      default:
        return mainScreen(this.mainView(), this.theme);
    }
  }

  render(): void {
    // Your words are heard only while what they answer is shown (not while the server is out of
    // reach, say).
    if (this.hearing && this.shown() !== 'announcement') this.stopHearing();
    // The bubble's words start again from the beginning when they change.
    const bubble = this.shown() === 'main' ? bubbleOf(this.mainView(), this.theme) : null;
    if ((bubble?.said ?? '') !== this.said) [this.said, this.tick] = [bubble?.said ?? '', 0];
    const s = this.screen();
    for (const d of this.displays) d.show(s);
    this.notify();
    // Listening, this shows the latest: an update held back is no longer needed.
    if (this.hearing?.stage === 'listening') [this.heardAt, this.heardDue] = [this.now(), null];
    // Words longer than the bubble move on a step at a time while they show.
    if (bubble && this.active && !this.stepping && bubbleSteps(bubble.said, bubble.room) > 0) {
      this.stepping = true;
      this.after(BUBBLE_STEP_MS, () => {
        this.stepping = false;
        if (!this.active) return;
        this.tick++;
        this.render();
      });
    }
  }

  async act(action: Action): Promise<void> {
    if (action === 'front') {
      this.active = true;
      return this.call(() => this.api.state());
    }
    if (action === 'back' || action === 'closed') {
      // Out of sight: the long-poll stops, and the microphone; the game is kept on the server.
      this.active = false;
      this.busy = false;
      this.generation++;
      this.stopPoll();
      if (this.hearing?.stage === 'listening') {
        this.stopHearing();
        this.render();
      }
      return;
    }
    if (this.view === 'announcement' && !this.error) return this.answering(action);
    if (this.view === 'chronicle') return this.onChronicle(action);
    if (this.view === 'sessions' && !this.error) return this.choosing(action);
    if (this.view === 'report' && this.report && !this.error) return this.onReport(action);
    switch (action) {
      case 'long':
        return this.openSessions();
      case 'double':
        return this.leave();
      case 'up':
      case 'down':
      case 'tap':
        return this.gesture(action);
    }
  }

  /** The themes the server has, for the picker. */
  themes(): Promise<ThemeList> {
    return this.api.themes();
  }

  /** Asks the server to play another theme; the game is drawn in it once its pack is in. */
  switchTheme(id: string): Promise<void> {
    return this.call(() => this.api.switchTheme(id));
  }

  /** Asks the server to play on at another difficulty, from the next visitor it picks. */
  setDifficulty(level: Difficulty): Promise<void> {
    return this.call(() => this.api.setDifficulty(level));
  }

  /** Answers what a session needs from you: an option, by its place, or 'defer' to answer at the
   * keyboard instead. Once the server has it, the main screen (or what else is asked). */
  answer(announcement: string, choice: number | 'defer'): Promise<void> {
    const a = workOf(this.state).announcement;
    if (a?.id === announcement) this.opts.log?.(choice === 'defer' ? `left ${a.project} to the keyboard` : `answered ${a.project}: ${a.options[choice] ?? choice}`);
    return this.call(() => this.api.answer(announcement, choice));
  }

  /** Answers what a session needs from you in your own words. Once the server has them, the main
   * screen (or what else is asked). */
  answerText(announcement: string, text: string): Promise<void> {
    const a = workOf(this.state).announcement;
    if (a?.id === announcement) this.opts.log?.(`answered ${a.project} in your own words`);
    return this.call(() => this.api.answerText(announcement, text));
  }

  /** Sets aside a session's report, as seen. One gone already (the session has started on
   * something new) leaves the state as it is to say so. */
  setAside(session: string): Promise<void> {
    return this.call(() => this.seenOrState(session));
  }

  /** Opens a session's court: the server plays its theme's realm, and the main screen shows it. */
  openCourt(session: string): Promise<void> {
    return this.call(() => this.api.openCourt(session), () => {
      if (this.view === 'sessions') this.view = 'main';
    });
  }

  /** Your sessions, the cursor on the first. */
  openSessions(): void {
    if (!this.theme) return;
    this.view = 'sessions';
    this.picked = sessionOrder(workOf(this.state))[0]?.id ?? null;
    this.reaction = null;
    this.render();
  }

  /** The glasses ask whether to close the app; the microphone is off first. */
  private leave(): void {
    if (this.hearing?.stage === 'listening') {
      this.stopHearing();
      this.render();
    }
    for (const d of this.displays) d.leave?.();
  }

  private gesture(g: 'up' | 'down' | 'tap'): Promise<void> | void {
    if (this.view === 'reaction') return g === 'tap' ? this.carryOn() : undefined;
    const move = moves(this.mainView())[g];
    if (!move || this.busy || (!this.theme && move !== 'retry')) return;
    if (move === 'report') return this.openReport();
    if (move === 'next') return this.call(() => this.api.succeed());
    if (move === 'retry') return this.call(() => this.api.state());
    const v = this.state?.visitor;
    if (!v) return;
    if (move !== 'carry') this.opts.log?.(`${move === 'approve' ? 'approved' : 'refused'} ${v.name}`);
    return this.call(() => this.api.decide(v.id, move !== 'refuse'), (s) => {
      // A session that needs you comes first: what came of the answer is not shown after it.
      if (this.view !== 'announcement' && hasReaction(v, s)) [this.reaction, this.view] = [{ visitor: v, state: s }, 'reaction'];
    });
  }

  /** The ring on an announcement. Something open to read: the glasses scroll it and tell of a swipe
   * only past its top or end, which does nothing; a tap closes it, back to the list, the cursor on
   * it. On the list: a swipe moves the cursor; a tap opens what is asked, chooses a response
   * (opening it too when its row is cut short), or on Confirm sends the response chosen (with none,
   * nothing). On the row for your own words, a tap listens for them; once there are some, it
   * chooses them and opens them, or, chosen already, listens again. A hold leaves it to the
   * keyboard (or carries on, when nothing waits on it). With nothing to choose from, what is asked
   * stays open. For a moment after it appears, nothing but leaving. */
  private answering(action: Action): Promise<void> | void {
    if (action === 'double') return this.leave();
    const a = workOf(this.state).announcement;
    if (!a || this.busy || this.arriving()) return;
    if (this.hearing) return this.onHearing(action);
    if (action === 'long') return this.answer(a.id, a.blocking ? 'defer' : 0);
    const mic = this.mic.available;
    if (!responseCount(a, mic)) return;
    if (this.open) {
      if (action !== 'tap') return;
      this.open = false;
      return this.render();
    }
    const last = confirmAt(a, mic);
    if (action === 'up' || action === 'down') {
      const cursor = clamp(this.cursor + (action === 'up' ? -1 : 1), 0, last);
      if (cursor === this.cursor) return;
      this.cursor = cursor;
      return this.render();
    }
    if (action !== 'tap') return;
    if (this.cursor >= last) return this.confirm(a);
    const i = this.cursor - 1;
    if (this.cursor === 0) this.open = true;
    else if (i === spokenAt(a)) {
      if (this.spoken === null || this.chosen === i) return this.listen();
      [this.chosen, this.open] = [i, true];
    } else [this.chosen, this.open] = [i, !responseWhole(a, i)];
    return this.render();
  }

  /** Sends the response chosen: an option, or your own words. With none, nothing. */
  private confirm(a: AnnouncementView): Promise<void> | void {
    if (this.chosen === null) return;
    if (this.chosen !== spokenAt(a)) return this.answer(a.id, this.chosen);
    if (this.spoken !== null) return this.answerText(a.id, this.spoken);
  }

  /** The ring while your own words are heard: a tap is done, and what was heard is written down; a
   * hold cancels, back to the list. While they are written down, nothing. If they could not be, a
   * tap listens again, and a hold goes back to the list. */
  private onHearing(action: Action): Promise<void> | void {
    const stage = this.hearing?.stage;
    if (stage === 'writing') return;
    if (action === 'tap') return stage === 'listening' ? this.written(this.listening) : this.listen();
    if (action !== 'long') return;
    this.stopHearing();
    return this.render();
  }

  /** Listens for your own words: the microphone on, and how loud they are and the seconds told as
   * they change, until a tap (or the most anyone may speak) sends what was heard to be written down. */
  private async listen(): Promise<void> {
    this.stopHearing();
    const n = ++this.listening;
    [this.hearing, this.frames, this.heardBytes] = [{ stage: 'listening', seconds: 0, level: 0 }, [], 0];
    this.render();
    let opened = false;
    try {
      opened = await this.mic.start((pcm) => this.heardFrame(n, pcm));
    } catch (e) {
      this.opts.log?.(`the microphone did not open: ${(e as Error).message}`);
    }
    if (n !== this.listening) return;
    if (!opened) return this.couldNot(n, 'the microphone did not open');
    this.after(SECOND_MS, () => this.second(n));
  }

  /** A frame heard while listening, kept up to the most that may be sent; at that, done. How loud
   * it is lately is told when that lights another number of marks. */
  private heardFrame(n: number, pcm: Uint8Array): void {
    if (n !== this.listening || this.hearing?.stage !== 'listening') return;
    const kept = pcm.slice(0, PCM_MOST_BYTES - this.heardBytes);
    this.frames.push(kept);
    this.heardBytes += kept.length;
    if (this.heardBytes >= PCM_MOST_BYTES) return void this.written(n);
    const level = levelOf(this.frames);
    const moved = levelMarks(level) !== levelMarks(this.hearing.level);
    this.hearing = { ...this.hearing, level };
    if (moved) this.heardChanged(n);
  }

  /** A second more heard: told, a change of words alone; at the most anyone may speak, done. */
  private second(n: number): void {
    if (n !== this.listening || this.hearing?.stage !== 'listening') return;
    const seconds = this.hearing.seconds + 1;
    if (seconds >= SPEAK_MOST_S) return void this.written(n);
    this.hearing = { ...this.hearing, seconds };
    this.heardChanged(n);
    this.after(SECOND_MS, () => this.second(n));
  }

  /** What is shown while listening has changed: drawn now, unless the last drawing was less than
   * HEARD_MS ago; then once that has passed (one update on its way at a time, showing the latest). */
  private heardChanged(n: number): void {
    const wait = this.heardAt + HEARD_MS - this.now();
    if (wait <= 0) return this.render();
    if (this.heardDue) return;
    const due = {};
    this.heardDue = due;
    this.after(wait, () => {
      if (this.heardDue !== due) return;
      this.heardDue = null;
      if (n === this.listening && this.hearing?.stage === 'listening') this.render();
    });
  }

  /** Done listening: the microphone off, and what was heard written down by the server. Written
   * down, the words are the response chosen, open to be read in full; else the view says why not.
   * Words that come once it has stopped (cancelled, or what they answer gone) are let go by. */
  private async written(n: number): Promise<void> {
    const a = workOf(this.state).announcement;
    if (!a || n !== this.listening || this.hearing?.stage !== 'listening') return;
    this.mic.stop();
    const pcm = joined(this.frames);
    [this.frames, this.heardBytes] = [[], 0];
    if (!pcm.length) return this.couldNot(n, 'nothing was heard');
    this.hearing = { stage: 'writing' };
    this.render();
    let text: string;
    try {
      text = (await this.api.voice(pcm)).trim();
    } catch (e) {
      return this.couldNot(n, (e as Error).message);
    }
    if (n !== this.listening) return;
    if (!text) return this.couldNot(n, 'no words were heard');
    this.opts.log?.(`heard your answer to ${a.project}`);
    const at = spokenAt(a);
    [this.hearing, this.spoken, this.chosen, this.cursor, this.open] = [null, text, at, at + 1, true];
    this.render();
  }

  /** Your words could not be had: the view says why, and a tap tries again. */
  private couldNot(n: number, reason: string): void {
    if (n !== this.listening) return;
    this.opts.log?.(`could not hear you: ${reason}`);
    this.hearing = { stage: 'failed', reason };
    this.render();
  }

  /** Stops hearing your words, if it is: the microphone off, and what was heard (or is being
   * written down) let go. */
  private stopHearing(): void {
    if (!this.hearing) return;
    if (this.hearing.stage === 'listening') this.mic.stop();
    this.listening++;
    [this.hearing, this.frames, this.heardBytes, this.heardDue] = [null, [], 0, null];
  }

  /** The ring on the sessions page: a swipe moves the cursor, a tap opens the row it is on (a
   * session's court, or the chronicle), a hold goes back. */
  /** The cursor's row: where its session is now in the list (the chronicle's after them), or the
   * first row if its session has gone. */
  get row(): number {
    const sessions = sessionOrder(workOf(this.state));
    if (this.picked === null) return sessions.length;
    const at = sessions.findIndex((s) => s.id === this.picked);
    return at < 0 ? 0 : at;
  }

  private choosing(action: Action): Promise<void> | void {
    const sessions = sessionOrder(workOf(this.state));
    switch (action) {
      case 'up':
      case 'down': {
        const row = clamp(this.row + (action === 'up' ? -1 : 1), 0, sessions.length);
        this.picked = sessions[row]?.id ?? null;
        return this.render();
      }
      case 'tap': {
        const s = this.picked === null ? undefined : sessions.find((x) => x.id === this.picked) ?? sessions[0];
        return s ? this.openCourt(s.id) : this.openChronicle();
      }
      case 'long':
        this.view = 'main';
        return this.render();
      case 'double':
        return this.leave();
    }
  }

  /** The report of the court's session, from its start. */
  private openReport(): void {
    const s = courtReport(this.state);
    if (!s) return;
    [this.view, this.report, this.part] = ['report', s, 0];
    this.render();
  }

  /** The ring on the report: the glasses scroll it, and tell of a swipe only past its top or
   * bottom, which brings the part before or after, if there is one. A tap goes back, the report
   * set aside; a hold opens your sessions. */
  private onReport(action: Action): Promise<void> | void {
    switch (action) {
      case 'up':
      case 'down': {
        const part = clamp(this.part + (action === 'up' ? -1 : 1), 0, reportParts(this.report!).length - 1);
        if (part === this.part) return;
        this.part = part;
        return this.render();
      }
      case 'tap':
        return this.busy ? undefined : this.closeReport();
      case 'long':
        return this.openSessions();
      case 'double':
        return this.leave();
    }
  }

  /** From the report to the main screen once the server has set it aside, so the glasses go
   * straight to the bubble as it is then. */
  private async closeReport(): Promise<void> {
    const id = this.report!.id;
    await this.call(() => this.seenOrState(id), () => {
      if (this.view === 'report') this.view = 'main';
    });
    // Not set aside (out of reach, or overtaken): the main screen, which says why if it can.
    if (this.view === 'report') {
      this.view = 'main';
      this.render();
    }
    this.report = null;
  }

  /** The state once a session's report is set aside; if it has none to set aside, as it is. */
  private seenOrState(session: string): Promise<State> {
    return this.api.seen(session).catch(() => this.api.state());
  }

  /** From what came of an answer to the main screen, with the state as it is now. */
  private carryOn(): void {
    this.view = 'main';
    this.reaction = null;
    this.render();
  }

  /** The chronicle, read afresh, on its contents. */
  async openChronicle(): Promise<void> {
    if (!this.theme) return;
    if (this.view !== 'chronicle') this.chronicleFrom = this.view;
    this.view = 'chronicle';
    this.chronicle = null;
    this.chronicleAt = CONTENTS;
    this.chronicleError = null;
    this.render();
    try {
      this.chronicle = await this.api.chronicle();
    } catch (e) {
      this.chronicleError = (e as Error).message;
    }
    if (this.view === 'chronicle') this.render();
  }

  /** The ring in the chronicle. On its contents a swipe moves the cursor, a tap opens the section
   * of the row it is on, and a hold goes back to where the chronicle was opened from. In a section a
   * swipe turns its pages (a scroll the glasses move themselves tells of one only past its top or
   * end), a tap goes back to the contents, and a hold goes back as from them. On the items a swipe
   * moves the cursor and a tap opens the one it is on in full (and a tap there, back to them), so a
   * hold on them goes to the contents. A double tap leaves. */
  private onChronicle(action: Action): void {
    if (action === 'double') return this.leave();
    const c = this.chronicle;
    const at = this.chronicleAt;
    const rows = c && this.theme && !this.chronicleError ? contentsRows(c, this.theme) : [];
    const contents = (): ChronicleAt => ({ ...CONTENTS, row: at.section ? rowOf(rows, at.section, at.page) : at.row });
    let next = at;
    switch (action) {
      case 'up':
      case 'down': {
        const by = action === 'up' ? -1 : 1;
        if (!at.section) next = { ...at, row: clamp(at.row + by, 0, Math.max(rows.length - 1, 0)) };
        else if (c && !at.full) next = { ...at, page: clamp(at.page + by, 0, Math.max(sectionPages(c, at.section) - 1, 0)) };
        break;
      }
      case 'tap': {
        const row = rows[at.row];
        if (!at.section) next = row ? { row: at.row, section: row.section, page: row.page } : at;
        else next = at.section === 'items' ? { ...at, full: !at.full } : contents();
        break;
      }
      case 'long':
        if (at.section !== 'items' || at.full) {
          this.view = this.chronicleFrom;
          return this.render();
        }
        next = contents();
        break;
      default:
        return;
    }
    if (JSON.stringify(next) === JSON.stringify(at)) return;
    this.chronicleAt = next;
    this.render();
  }

  /** A call to the game, drawn when it answers if anything changed (`then` first sees what it
   * said); then the long-poll starts again from it. */
  private async call(f: () => Promise<State>, then?: (s: State) => void): Promise<void> {
    this.stopPoll();
    const gen = ++this.generation;
    const before = this.seen();
    this.busy = true;
    try {
      const s = await f();
      if (gen !== this.generation) return;
      await this.take(s);
      if (gen !== this.generation) return;
      [this.error, this.trouble, this.paused, this.retries] = [null, null, false, 0];
      then?.(s);
    } catch (e) {
      if (gen !== this.generation) return;
      this.failed(e);
    } finally {
      if (gen === this.generation) this.busy = false;
    }
    if (this.view !== 'chronicle' && this.seen() !== before) this.render();
    this.notify();
    this.startPoll();
  }

  /** What the screen is drawn from, in short: the same, and drawing it again would change nothing. */
  private seen(): string {
    return JSON.stringify([this.state?.rev ?? null, this.error, this.view, this.packFor]);
  }

  /** Takes a state: first, if it names a theme other than the one in hand, that theme's pack. */
  private async take(s: State): Promise<void> {
    if (s.theme.hash !== this.packFor) {
      const pack = await this.api.pack(s.theme.id, s.theme.hash);
      if (this.theme) {
        // A switch: what was shown in the old theme goes with it.
        this.view = 'main';
        this.reaction = null;
        this.chronicle = null;
        this.report = null;
      }
      this.theme = pack;
      this.packFor = s.theme.hash;
      this.opts.onTheme?.(pack);
    }
    this.state = s;
    this.heed(s);
    this.opts.onState?.(s);
  }

  /** What a session needs from you takes the screen from whatever is on it, open on what it asks,
   * nothing chosen; once nothing is asked, the main screen is back. Your words for one that has
   * gone (answered elsewhere, or no longer to be answered so) are no longer heard. */
  private heed(s: State): void {
    const a = workOf(s).announcement;
    if (!a) {
      this.heard = null;
      this.stopHearing();
      if (this.view === 'announcement') this.view = 'main';
      return;
    }
    if (this.heard?.id !== a.id) {
      const heard = { id: a.id, at: this.now(), settled: false };
      this.heard = heard;
      this.stopHearing();
      [this.cursor, this.chosen, this.open, this.spoken] = [0, null, true, null];
      this.after(SETTLE_MS, () => this.settle(heard));
    } else if (!speaks(a, this.mic.available) && (this.hearing || this.spoken !== null)) {
      // The server has stopped writing speech down: your words go, and their row with them.
      this.stopHearing();
      if (this.chosen === spokenAt(a)) [this.chosen, this.open] = [null, false];
      [this.spoken, this.cursor] = [null, Math.min(this.cursor, confirmAt(a))];
    }
    this.view = 'announcement';
    this.reaction = null;
  }

  /** Its Steward still arriving: the moment after an announcement appears, while the ring is let be. */
  private arriving(): boolean {
    return !!this.heard && !this.heard.settled && this.now() - this.heard.at < SETTLE_MS;
  }

  /** The moment after an announcement appeared is over: what it asks is drawn, if it is still shown. */
  private settle(heard: Heard): void {
    if (this.heard !== heard || heard.settled) return;
    heard.settled = true;
    if (this.view === 'announcement') this.render();
  }

  private startPoll(): void {
    if (!this.active || this.error || !this.state || this.poll) return;
    const ctrl = new AbortController();
    this.poll = ctrl;
    void this.held(this.generation, ctrl).finally(() => {
      if (this.poll === ctrl) this.poll = null;
    });
  }

  private stopPoll(): void {
    this.poll?.abort();
    this.poll = null;
  }

  /** The long-poll: one request held at a time, each from the rev last seen. */
  private async held(gen: number, ctrl: AbortController): Promise<void> {
    const { waitS = 25, pollTries = 3, retryMs = 2000, sleep = (ms: number) => new Promise<void>((r) => setTimeout(r, ms)) } = this.opts;
    const current = () => gen === this.generation && !ctrl.signal.aborted && this.active;
    let failures = 0;
    while (current() && this.state) {
      try {
        const asked = Date.now();
        const next = await this.api.state({ since: this.state.rev, wait: waitS }, ctrl.signal);
        if (!current()) return;
        failures = 0;
        if (next.rev === this.state.rev && next.theme.hash === this.packFor) {
          // Held to the end with nothing new: nothing to draw. One back at once was not held at
          // all, so the next waits a moment rather than spin.
          if (Date.now() - asked < 1000) await sleep(retryMs);
          continue;
        }
        await this.take(next);
      } catch (e) {
        if (!current()) return;
        if (e instanceof Paused) {
          this.opts.log?.('paused while no one plays; your next move carries on');
          this.paused = true;
          this.notify();
          return;
        }
        if (++failures < pollTries) {
          await sleep(retryMs * failures);
          continue;
        }
        this.failed(e, true);
      }
      if (!current()) return;
      // What came of an answer, the chronicle and a report are drawn from what they were opened on.
      if (this.view !== 'reaction' && this.view !== 'chronicle' && this.view !== 'report') this.render();
      if (this.error) return;
    }
  }
}
