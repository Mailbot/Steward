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
// While the game is in front, one request for the state is held at the server (a long-poll), so a
// new visitor shows as soon as it is written; a state whose rev has not changed is not drawn again.
// A state names its theme by hash, so a switch made elsewhere is noticed: the new pack is fetched
// before the state is drawn. When the server pauses the long-poll (no one has played for a while),
// it stops, and the screen stays as it is: the player's next move carries on, and starts it again.

import type { Chronicle, ClientPack, Difficulty, SessionView, State, ThemeList } from '@steward/engine';
import { Paused, type StewardApi } from './api.ts';
import type { Action } from './input.ts';
import {
  CONTENTS,
  announcementScreen,
  arrivalScreen,
  bubbleOf,
  bubbleSteps,
  chronicleScreen,
  confirmAt,
  contentsRows,
  courtReport,
  hasReaction,
  mainScreen,
  moves,
  reactionScreen,
  reportParts,
  reportScreen,
  responseWhole,
  rowOf,
  sectionPages,
  sessionOrder,
  sessionsScreen,
  workOf,
  type ChronicleAt,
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
}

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

const clamp = (n: number, least: number, most: number) => Math.min(Math.max(n, least), most);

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
  /** The response chosen, by its place among the options; null until one is. */
  chosen: number | null = null;
  /** The cursor's item open, to be read in full. */
  open = true;
  /** The court's session whose report is read, as it was when opened, and the part of it shown. */
  report: SessionView | null = null;
  part = 0;
  /** A call under way: a swipe or tap meanwhile is not a second choice. */
  busy = false;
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

  constructor(api: StewardApi, displays: readonly Display[], opts: GameOptions = {}) {
    this.api = api;
    this.displays = displays;
    this.opts = opts;
    this.now = opts.now ?? (() => Date.now());
    this.after = opts.after ?? ((ms, f) => void setTimeout(f, ms));
  }

  /** Another server (the phone's settings): the game there. */
  useApi(api: StewardApi): Promise<void> {
    this.stopPoll();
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
    return { state: this.state, error: this.error, now: this.now(), tick: this.tick };
  }

  screen(): Screen {
    const t = this.theme!;
    const asked = workOf(this.state).announcement!;
    switch (this.shown()) {
      case 'arrival':
        return arrivalScreen(asked, t);
      case 'announcement':
        return announcementScreen({ announcement: asked, cursor: this.cursor, chosen: this.chosen, open: this.open }, t);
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
    // The bubble's words start again from the beginning when they change.
    const bubble = this.shown() === 'main' ? bubbleOf(this.mainView(), this.theme) : null;
    if ((bubble?.said ?? '') !== this.said) [this.said, this.tick] = [bubble?.said ?? '', 0];
    const s = this.screen();
    for (const d of this.displays) d.show(s);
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
      // Out of sight: the long-poll stops; the game is kept on the server.
      this.active = false;
      this.busy = false;
      this.generation++;
      this.stopPoll();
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

  private leave(): void {
    for (const d of this.displays) d.leave?.();
  }

  private gesture(g: 'up' | 'down' | 'tap'): Promise<void> | void {
    if (this.view === 'reaction') return g === 'tap' ? this.carryOn() : undefined;
    const move = moves({ state: this.state, error: this.error })[g];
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
   * nothing). A hold leaves it to the keyboard (or carries on, when nothing waits on it). With
   * nothing to choose from, what is asked stays open. For a moment after it appears, nothing but
   * leaving. */
  private answering(action: Action): Promise<void> | void {
    if (action === 'double') return this.leave();
    const a = workOf(this.state).announcement;
    if (!a || this.busy || this.arriving()) return;
    if (action === 'long') return this.answer(a.id, a.blocking ? 'defer' : 0);
    if (!a.options.length) return;
    if (this.open) {
      if (action !== 'tap') return;
      this.open = false;
      return this.render();
    }
    const last = confirmAt(a);
    if (action === 'up' || action === 'down') {
      const cursor = clamp(this.cursor + (action === 'up' ? -1 : 1), 0, last);
      if (cursor === this.cursor) return;
      this.cursor = cursor;
      return this.render();
    }
    if (action !== 'tap') return;
    if (this.cursor >= last) return this.chosen === null ? undefined : this.answer(a.id, this.chosen);
    if (this.cursor === 0) this.open = true;
    else [this.chosen, this.open] = [this.cursor - 1, !responseWhole(a, this.cursor - 1)];
    return this.render();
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
      this.error = null;
      then?.(s);
    } catch (e) {
      if (gen !== this.generation) return;
      this.error = (e as Error).message;
      this.opts.log?.(`could not reach the server: ${this.error}`);
      this.opts.onError?.(e as Error);
    } finally {
      if (gen === this.generation) this.busy = false;
    }
    if (this.view !== 'chronicle' && this.seen() !== before) this.render();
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
   * nothing chosen; once nothing is asked, the main screen is back. */
  private heed(s: State): void {
    const a = workOf(s).announcement;
    if (!a) {
      this.heard = null;
      if (this.view === 'announcement') this.view = 'main';
      return;
    }
    if (this.heard?.id !== a.id) {
      const heard = { id: a.id, at: this.now(), settled: false };
      this.heard = heard;
      [this.cursor, this.chosen, this.open] = [0, null, true];
      this.after(SETTLE_MS, () => this.settle(heard));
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
          return;
        }
        if (++failures < pollTries) {
          await sleep(retryMs * failures);
          continue;
        }
        this.error = (e as Error).message;
        this.opts.log?.(`lost the server: ${this.error}`);
        this.opts.onError?.(e as Error);
      }
      if (!current()) return;
      // What came of an answer, the chronicle and a report are drawn from what they were opened on.
      if (this.view !== 'reaction' && this.view !== 'chronicle' && this.view !== 'report') this.render();
      if (this.error) return;
    }
  }
}
