// Your Claude Code sessions, as their hooks report them: what each is doing, the Steward named for
// it in its theme, and anything one needs from you.
//
// A session is a project folder and what it was asked to do. Each new one takes a theme of its own,
// so no two sessions at work share a realm: one no session at work is in, the one given out least
// lately first; once every theme is taken, the one whose session has been quiet longest. It is
// given a Steward from that theme's names when it is first asked something, and the older Stewards
// in that theme move on; the realm remembers them. The newest Steward takes over the court (unless
// you opened another yourself that is still at work).
//
// What a session needs from you is an announcement. A question (Claude Code's AskUserQuestion) or
// a request for leave to use a tool (its permission prompt) is held until you answer it on the
// glasses, send it back to the keyboard, or it has waited the longest a hook may; and it is held
// only while someone is playing, so a session never waits on glasses nobody is wearing. The end of
// a turn is told, and waits for nothing, unless speech can be written down here: then, while
// someone is playing, it is held too, so you can tell Claude what to do next in your own words. A
// question can be answered in your own words as well, as if typed at the keyboard; leave to use a
// tool cannot. Hooks are answered as Claude Code reads them: an empty object lets it carry on as it
// would have.

import { fill, type AnnouncementView, type PlanView, type ReportView, type SessionView, type TrailStep, type WorkStatus, type WorkView, type WorkWords } from '@steward/engine';
import { activityOf, clip, newsOf, planOf, stepDoing, summarize } from './dispatch.ts';

/** What a hook sends: the fields used here, of the many it may carry. */
export interface HookInput {
  hook_event_name?: unknown;
  session_id?: unknown;
  cwd?: unknown;
  source?: unknown;
  session_title?: unknown;
  prompt?: unknown;
  tool_name?: unknown;
  tool_input?: unknown;
  tool_response?: unknown;
  notification_type?: unknown;
  last_assistant_message?: unknown;
  stop_hook_active?: unknown;
}

/** What the game does for the work. */
export interface WorkHost {
  now(): number;
  /** The theme being played. */
  activeTheme(): string;
  /** The themes that can be played, in order. */
  themes(): string[];
  /** A theme's name. */
  realm(theme: string): string;
  /** Whether a theme can be played. */
  hasTheme(id: string): boolean;
  words(theme: string): WorkWords;
  stewards(theme: string): string[];
  /** A theme's looks, for a Steward's portrait. */
  looks(theme: string): string[];
  /** The portrait for a look in a theme, as rows of # and . (empty when the theme has no art). */
  face(theme: string, look: string): string[];
  /** A theme's emblem, the same way. */
  crest(theme: string): string[];
  /** Remember `text` in a theme's realm (now, or when it is next played). */
  note(theme: string, text: string): void;
  /** A Steward's report, brought in their own look, before the ruler next, if `theme` is the one
   * being played. */
  report(theme: string, name: string, look: string, text: string, session: string): void;
  /** The work of `session` is done: the reign in its theme ends with it. */
  complete(theme: string, title: string): void;
  /** Whether someone has played lately, so an announcement would be seen. */
  watching(): boolean;
  /** Whether speech can be written down, so an announcement may be answered in your own words (no,
   * if not said). */
  hears?(): boolean;
  /** The work changed: held requests for the state are answered, and it is kept. */
  changed(): void;
}

interface Session {
  id: string;
  project: string;
  title: string;
  theme: string;
  status: WorkStatus;
  activity: string;
  steward: string;
  /** The look the Steward's portrait is drawn from, in its theme. */
  look?: string;
  appointed: boolean;
  retired: boolean;
  at: number;
  /** The current piece of work: when it began, its plan, what it did, and the files it changed. */
  since?: number;
  plan?: PlanView | null;
  trail?: TrailStep[];
  changed?: string[];
  report?: ReportView | null;
  /** When its Steward last reported to court. */
  reported: number;
  /** The step of the plan last reported ('' for none), and the step under way in Claude's words. */
  reportedStep?: string;
  doingStep?: string;
  /** Its turn was carried on with your words, so the next end of a turn comes from a hook
   * (stop_hook_active) and is reported as any other. */
  continued?: boolean;
}

/** An answer to an announcement: an option's place, your own words, or 'defer' (to the keyboard). */
export type Answer = number | 'defer' | { text: string };

/** The fields of an announcement that say who brings it. */
type Brought = 'id' | 'session' | 'project' | 'steward' | 'office' | 'face' | 'crest';

interface Pending {
  view: AnnouncementView;
  /** Settles the hook waiting on it: with the answer, or null when it gave up. */
  settle: (answer: Answer | null) => void;
}

/** What the work keeps between starts: sessions and the open court. */
export interface WorkSaved {
  sessions: Session[];
  court: string | null;
  /** The court is one you opened, not the newest. */
  chosen?: boolean;
}

/** The most sessions listed; the oldest go first. */
export const MAX_SESSIONS = 12;
/** How long a question may wait for you before the keyboard takes it (the cloud's ingress holds a
 * request for 240 s at most). */
export const HOLD_MS = 220_000;
/** How often a Steward reports the work to court, at most. */
export const REPORT_EVERY_MS = 300_000;
/** A Steward reports a new step of the plan sooner, once the last report is this old. */
export const STEP_REPORT_MS = 45_000;

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;
/** The most of what a session says or asks that an announcement carries: the glasses scroll it, and
 * a box holds 999 bytes at most, with room left for its label. */
export const SAID_MOST = 700;
/** The most a session keeps of what it did. */
const TRAIL = 6;
/** The most of a reply kept for its report. */
const REPLY_MOST = 2000;

/** A request for leave, in a line: what the tool would do. */
export function leaveText(tool: string, input: unknown): string {
  const i = (input ?? {}) as Record<string, unknown>;
  if (tool === 'Bash') return `Run: ${clip(text(i.command), SAID_MOST)}`;
  const file = text(i.file_path) || text(i.notebook_path);
  if (file) return `${tool} ${baseName(file)}`;
  if (tool === 'WebFetch') return `Fetch ${clip(text(i.url), 300)}`;
  return `Use ${tool}`;
}

/** A Steward's name for `session` from `names`, the same each time. */
export function stewardFor(session: string, names: readonly string[]): string {
  let h = 0;
  for (const c of session) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return names[h % names.length] ?? 'Steward';
}

/** A Steward's look for `session` from `looks`, the same each time (and not tied to the name). */
export function lookFor(session: string, looks: readonly string[]): string {
  let h = 7;
  for (const c of session) h = (h * 37 + c.charCodeAt(0)) >>> 0;
  return looks[h % looks.length] ?? '';
}

export class Work {
  private readonly host: WorkHost;
  private sessions: Session[] = [];
  private court: string | null = null;
  /** You opened the court yourself, so a newer session does not take it over. */
  private chosen = false;
  private pending: Pending[] = [];
  /** End-of-turn reports, one per session, waiting to be seen. */
  private told = new Map<string, AnnouncementView>();
  private next = 1;
  private readonly holdMs: number;
  private closed = false;

  constructor(host: WorkHost, saved: WorkSaved | null = null, opts: { holdMs?: number } = {}) {
    this.host = host;
    this.holdMs = opts.holdMs ?? HOLD_MS;
    if (saved) {
      this.sessions = saved.sessions.filter((s) => host.hasTheme(s.theme));
      this.court = this.sessions.some((s) => s.id === saved.court) ? saved.court : null;
      this.chosen = !!saved.chosen && this.court !== null;
    }
  }

  /** The work as the game's state shows it. */
  view(): WorkView {
    const sessions: SessionView[] = [...this.sessions]
      .sort((a, b) => b.at - a.at)
      .map((s) => ({ id: s.id, project: s.project, title: s.title, theme: s.theme, realm: this.host.realm(s.theme), status: s.status, activity: s.activity, steward: s.steward, office: this.host.words(s.theme).steward, face: this.faceOf(s), retired: s.retired, at: s.at, since: s.since ?? 0, plan: s.plan ?? null, trail: s.trail ?? [], report: s.report ?? null }));
    return { sessions, court: this.court, announcement: this.pending[0]?.view ?? this.told.values().next().value ?? null };
  }

  /** Whether the game waits: something is before you that a session needs. */
  holding(): boolean {
    return this.pending.length > 0 || this.told.size > 0;
  }

  /** Whether speech can be written down here. */
  private hears(): boolean {
    return this.host.hears?.() ?? false;
  }

  saved(): WorkSaved {
    return { sessions: this.sessions, court: this.court, chosen: this.chosen };
  }

  /** The session whose court is open; null if none. */
  courtSession(): Session | null {
    return this.sessions.find((s) => s.id === this.court) ?? null;
  }

  /** Opens `session`'s court. Its theme, for the game to play; null if there is no such session. */
  open(session: string): string | null {
    const s = this.sessions.find((x) => x.id === session);
    if (!s) return null;
    this.court = s.id;
    this.chosen = true;
    this.host.changed();
    return s.theme;
  }

  /** The answer to an announcement: taken, not asked any more (answered already, or gone), for an
   * option it does not have, or in words it is not answered in. */
  answer(id: string, given: Answer): 'taken' | 'gone' | 'no such option' | 'not in words' {
    const unfit = (view: AnnouncementView) => {
      if (typeof given === 'number' && (given < 0 || given >= view.options.length)) return 'no such option';
      if (typeof given === 'object' && !view.speak) return 'not in words';
      return null;
    };
    const p = this.pending.find((x) => x.view.id === id);
    if (p) {
      const no = unfit(p.view);
      if (no) return no;
      p.settle(given);
      return 'taken';
    }
    for (const [session, view] of this.told) {
      if (view.id !== id) continue;
      const no = unfit(view);
      if (no) return no;
      this.told.delete(session);
      const s = this.sessions.find((x) => x.id === session);
      // Its report has been seen, in the announcement.
      if (s?.report) s.report.seen = true;
      if (given === 1 && s) this.finish(s);
      this.host.changed();
      return 'taken';
    }
    return 'gone';
  }

  /** Sets aside the report of `session`, as seen. False if it has none. */
  seen(session: string): boolean {
    const s = this.sessions.find((x) => x.id === session);
    if (!s?.report) return false;
    s.report.seen = true;
    this.host.changed();
    return true;
  }

  /** `s` starts on a new piece of work: your prompt, or your words at the end of a turn. */
  private begin(s: Session): void {
    s.status = 'working';
    s.since = this.host.now();
    s.plan = null;
    s.doingStep = '';
    s.reportedStep = '';
    s.trail = [];
    s.changed = [];
    s.report = null;
    s.continued = false;
    this.doing(s, 'thinking');
  }

  /** What `s` is doing now, kept with what it did before. */
  private doing(s: Session, what: string): void {
    s.activity = what;
    const trail = (s.trail ??= []);
    if (trail[0]?.what === what) return;
    trail.unshift({ what, at: this.host.now() });
    trail.splice(TRAIL);
  }

  /** A tool `s` is using: what it does, its plan if it is one, and the file if it changes one. */
  private using(s: Session, tool: string, input: unknown): void {
    this.doing(s, activityOf(tool, input));
    if (tool === 'TodoWrite') {
      s.plan = planOf(input) ?? s.plan ?? null;
      s.doingStep = stepDoing(input);
    }
    if (['Edit', 'MultiEdit', 'Write', 'NotebookEdit'].includes(tool)) {
      const i = (input ?? {}) as Record<string, unknown>;
      const file = text(i.file_path) || text(i.notebook_path);
      const changed = (s.changed ??= []);
      if (file && !changed.includes(file) && changed.length < 500) changed.push(file);
    }
  }

  /** What `s` reports as it finishes: `reply` in brief, how long it took, the files it changed. */
  private finished(s: Session, reply: string): ReportView {
    const now = this.host.now();
    const { summary, points } = summarize(reply);
    return { at: now, took: s.since ? now - s.since : 0, files: s.changed?.length ?? 0, summary, points, text: reply.length > REPLY_MOST ? `${reply.slice(0, REPLY_MOST - 1)}…` : reply, seen: false };
  }

  /** Takes a hook, and resolves with what to answer Claude Code. If `gone` aborts (Claude Code stopped
   * waiting: interrupted, timed out, or the connection dropped), whatever it held is given up. */
  async hook(input: HookInput, gone?: AbortSignal): Promise<Record<string, unknown>> {
    const event = text(input.hook_event_name);
    const id = text(input.session_id);
    if (!id) return {};
    const s = this.session(id, input);
    s.at = this.host.now();
    switch (event) {
      case 'SessionStart': {
        this.titled(s, text(input.session_title));
        this.host.changed();
        // Said in the terminal, so you know which realm on the glasses is this session's.
        const w = this.host.words(s.theme);
        return { systemMessage: `Steward: this session plays in ${this.host.realm(s.theme)}, with ${w.steward} ${s.steward}.` };
      }
      case 'UserPromptSubmit':
        this.begin(s);
        this.titled(s, text(input.session_title) || firstLine(text(input.prompt)));
        break;
      case 'PreToolUse':
        if (text(input.tool_name) === 'AskUserQuestion') return this.ask(s, input.tool_input, gone);
        s.status = 'working';
        this.using(s, text(input.tool_name), input.tool_input);
        break;
      case 'PostToolUse':
        // A question answered: Claude takes up the answer, and is no longer asking.
        if (text(input.tool_name) === 'AskUserQuestion') this.doing(s, 'thinking');
        else this.using(s, text(input.tool_name), input.tool_input);
        this.reportIfDue(s);
        break;
      case 'PermissionRequest':
        return this.leave(s, text(input.tool_name), input.tool_input, gone);
      case 'Notification':
        if (text(input.notification_type) === 'idle_prompt') s.status = 'waiting';
        break;
      case 'Stop': {
        s.status = 'waiting';
        s.activity = '';
        // A turn some other hook carried on ends quietly; one carried on with your words is
        // reported as any other.
        const ours = s.continued === true;
        s.continued = false;
        if (input.stop_hook_active === true && !ours) break;
        s.report = this.finished(s, text(input.last_assistant_message));
        if (this.hears() && this.host.watching()) return this.endOfTurn(s, s.report, gone);
        this.tell(s, s.report);
        break;
      }
      case 'SessionEnd':
        s.status = 'ended';
        s.activity = '';
        this.told.delete(s.id);
        // Nothing it asked is waiting any more.
        for (const p of this.pending.filter((x) => x.view.session === s.id)) p.settle(null);
        break;
    }
    this.host.changed();
    return {};
  }

  /** The session `id`, made if new, in a theme of its own. */
  private session(id: string, input: HookInput): Session {
    let s = this.sessions.find((x) => x.id === id);
    if (s) return s;
    const cwd = text(input.cwd);
    const project = cwd ? baseName(cwd) : 'a session';
    const theme = this.freshTheme();
    s = { id, project, title: '', theme, status: 'working', activity: 'starting', steward: stewardFor(id, this.host.stewards(theme)), look: lookFor(id, this.host.looks(theme)), appointed: false, retired: false, at: this.host.now(), reported: 0 };
    this.sessions.push(s);
    this.trim();
    // A new session with no court open yet: its court is the one to open.
    this.court ??= s.id;
    return s;
  }

  /** Down to the most sessions kept: ended or moved-on ones first, then the quietest, but never the
   * open court or one that is asking you something. */
  private trim(): void {
    while (this.sessions.length > MAX_SESSIONS) {
      const asking = new Set(this.pending.map((p) => p.view.session));
      const free = this.sessions.filter((x) => x.id !== this.court && !asking.has(x.id)).sort((a, b) => a.at - b.at);
      const drop = free.find((x) => x.status === 'ended' || x.retired) ?? free[0];
      if (!drop) return;
      this.sessions.splice(this.sessions.indexOf(drop), 1);
      this.told.delete(drop.id);
    }
  }

  /** The theme for a new session: one no session at work is in, the one given out least lately (the
   * one being played first, then in order); else the one whose session has been quiet longest. */
  private freshTheme(): string {
    const themes = this.host.themes();
    const active = this.host.activeTheme();
    const busy = new Map<string, number>();
    for (const s of this.sessions) if (!s.retired && s.status !== 'ended') busy.set(s.theme, Math.max(busy.get(s.theme) ?? 0, s.at));
    const given = (theme: string) => this.sessions.map((s) => s.theme).lastIndexOf(theme);
    const free = themes.filter((t) => !busy.has(t));
    if (free.length) {
      const first = (t: string) => (t === active ? -1 : themes.indexOf(t));
      return free.sort((a, b) => given(a) - given(b) || first(a) - first(b))[0]!;
    }
    return [...busy.entries()].filter(([t]) => themes.includes(t)).sort((a, b) => a[1] - b[1])[0]?.[0] ?? active;
  }

  /** Gives `s` its title, and the first time, its Steward: the older Stewards in its theme move on. */
  private titled(s: Session, title: string): void {
    if (!title || s.appointed) {
      if (title && !s.title) s.title = clip(title, 60);
      return;
    }
    s.title = clip(title, 60);
    s.appointed = true;
    const w = this.host.words(s.theme);
    for (const old of this.sessions) {
      if (old === s || old.theme !== s.theme || old.retired || !old.appointed) continue;
      old.retired = true;
      this.host.note(s.theme, fill(w.retired, { name: old.steward, steward: w.steward, title: old.project }));
    }
    const appointed = fill(w.appointed, { name: s.steward, steward: w.steward, title: s.project });
    this.host.note(s.theme, appointed);
    this.faceOf(s);
    this.host.report(s.theme, `${w.steward} ${s.steward}`, s.look!, appointed, s.id);
    s.reported = this.host.now();
    // The newest Steward has the court, unless you opened another that is still at work.
    const court = this.sessions.find((x) => x.id === this.court);
    if (!court || !this.chosen || court.retired || !court.appointed || court.status === 'ended') {
      this.court = s.id;
      this.chosen = false;
    }
  }

  /** The Steward's portrait (a session kept from before portraits gets one now). */
  private faceOf(s: Session): string[] {
    s.look ??= lookFor(s.id, this.host.looks(s.theme));
    return this.host.face(s.theme, s.look);
  }

  /** A Steward's report to court: when a step of the plan begins or ends (if the last report was
   * not just now), else every few minutes. */
  private reportIfDue(s: Session): void {
    if (s.retired || !s.appointed) return;
    const since = this.host.now() - s.reported;
    const step = s.plan ? `${s.plan.done}/${s.plan.total}/${s.plan.step}` : '';
    const moved = step !== '' && step !== (s.reportedStep ?? '');
    if (since < REPORT_EVERY_MS && !(moved && since >= STEP_REPORT_MS)) return;
    const w = this.host.words(s.theme);
    s.reported = this.host.now();
    s.reportedStep = step;
    this.faceOf(s);
    const activity = newsOf(s.activity, s.plan ?? null, s.doingStep);
    this.host.report(s.theme, `${w.steward} ${s.steward}`, s.look!, fill(w.news, { name: s.steward, steward: w.steward, activity }), s.id);
  }

  /** The end of a turn, told: what the session said last, in brief, to carry on from or call done. */
  private tell(s: Session, report: ReportView): void {
    if (!this.host.watching()) return;
    this.told.set(s.id, { ...this.bringer(s), ...this.turn(s, report, false) });
  }

  /** The end of a turn as an announcement: what the session said last, in brief, with carry on and
   * the work is done; held, it may be answered in your own words too. */
  private turn(s: Session, report: ReportView, held: boolean): Omit<AnnouncementView, Brought> {
    const w = this.host.words(s.theme);
    const said = [report.summary, ...report.points].filter(Boolean).join(' ');
    return { kind: 'turn', heading: w.report, label: '', text: clip(said || 'Done.', SAID_MOST), options: [w.carry, w.done], notes: ['', w.ending], blocking: held, speak: held };
  }

  /** The end of a turn, held until you answer: carry on (Claude waits at the keyboard), the work is
   * done, or your own words, which Claude takes as what to do next. Sent back to the keyboard, it
   * waits there; left too long, or given up by its hook, it is told instead. */
  private async endOfTurn(s: Session, report: ReportView, gone?: AbortSignal): Promise<Record<string, unknown>> {
    this.told.delete(s.id);
    const answer = await this.hold(s, this.turn(s, report, true), gone, (a) => {
      if (a === null) {
        if (s.status !== 'ended' && !this.closed) this.tell(s, report);
        return;
      }
      report.seen = true;
      if (a === 1) this.finish(s);
      if (typeof a === 'object') {
        this.begin(s);
        s.continued = true;
      }
    });
    return answer !== null && typeof answer === 'object' ? { decision: 'block', reason: answer.text } : {};
  }

  /** The work of `s` is done: the reign in its theme ends with it. */
  private finish(s: Session): void {
    this.host.complete(s.theme, s.project);
  }

  /** Claude's questions, one at a time, each held until you answer it here: with one of its
   * options, or in your own words when speech can be written down. Any sent back to the keyboard,
   * or left too long, and Claude Code asks them there as it would have. */
  private async ask(s: Session, input: unknown, gone?: AbortSignal): Promise<Record<string, unknown>> {
    const questions = ((input ?? {}) as { questions?: unknown }).questions;
    if (!Array.isArray(questions) || !questions.length || !this.host.watching()) return {};
    const w = this.host.words(s.theme);
    s.status = 'asking';
    s.activity = '';
    const answers: Record<string, string> = {};
    for (const q of questions as { question?: unknown; header?: unknown; options?: { label?: unknown; description?: unknown }[] }[]) {
      const options = (q.options ?? []).filter((o) => text(o.label));
      const labels = options.map((o) => text(o.label));
      const question = text(q.question);
      if (!question || !labels.length) return this.unheld(s);
      const notes = options.map((o) => clip(text(o.description), 120));
      const answer = await this.hold(s, { kind: 'question', heading: w.audience, label: clip(text(q.header), 40), text: clip(question, SAID_MOST), options: labels, notes, blocking: true, speak: this.hears() }, gone);
      if (answer === null || answer === 'defer') return this.unheld(s);
      answers[question] = typeof answer === 'number' ? labels[answer]! : answer.text;
    }
    this.unheld(s, 'working');
    return { hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', updatedInput: { ...(input as object), answers } } };
  }

  /** Leave to use a tool, held until you grant or refuse it here, else the keyboard asks. */
  private async leave(s: Session, tool: string, input: unknown, gone?: AbortSignal): Promise<Record<string, unknown>> {
    if (!this.host.watching()) return {};
    const w = this.host.words(s.theme);
    s.status = 'asking';
    s.activity = '';
    const answer = await this.hold(s, { kind: 'permission', heading: w.leave, label: '', text: clip(leaveText(tool, input), SAID_MOST), options: [w.allow, w.deny], notes: ['', ''], blocking: true, speak: false }, gone);
    if (typeof answer !== 'number') return this.unheld(s);
    this.unheld(s, 'working');
    return { hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: answer === 0 ? 'allow' : 'deny' } } };
  }

  /** Who brings an announcement for `s`: its Steward, in its own theme. */
  private bringer(s: Session): Pick<AnnouncementView, Brought> {
    return { id: `a${this.next++}`, session: s.id, project: s.project, steward: s.steward, office: this.host.words(s.theme).steward, face: this.faceOf(s), crest: this.host.crest(s.theme) };
  }

  /** An announcement brought by `s`'s Steward, held until it is answered or the hold runs out
   * (null). `settled` hears how it ended as it ends, before the game's state is next read. */
  private hold(s: Session, said: Omit<AnnouncementView, Brought>, gone?: AbortSignal, settled?: (answer: Answer | null) => void): Promise<Answer | null> {
    if (gone?.aborted) {
      settled?.(null);
      return Promise.resolve(null);
    }
    const view: AnnouncementView = { ...this.bringer(s), ...said };
    return new Promise((resolve) => {
      const timer = setTimeout(() => settle(null), this.holdMs);
      const giveUp = () => settle(null);
      gone?.addEventListener('abort', giveUp, { once: true });
      const settle = (answer: Answer | null) => {
        clearTimeout(timer);
        gone?.removeEventListener('abort', giveUp);
        if (!this.pending.some((p) => p.view === view)) return;
        this.pending = this.pending.filter((p) => p.view !== view);
        settled?.(answer);
        this.host.changed();
        resolve(answer);
      };
      this.pending.push({ view, settle });
      this.host.changed();
    });
  }

  /** Nothing held for `s` any more: back to the keyboard (an empty answer), or back to work. */
  private unheld(s: Session, status: WorkStatus = 'waiting'): Record<string, unknown> {
    s.status = status;
    s.activity = '';
    this.host.changed();
    return {};
  }

  /** Gives up every announcement still held (the game is closing): the keyboard takes them. */
  close(): void {
    this.closed = true;
    for (const p of [...this.pending]) p.settle(null);
  }
}

function firstLine(s: string): string {
  return s.split('\n').map((l) => l.trim()).find((l) => l && !l.startsWith('/')) ?? '';
}
