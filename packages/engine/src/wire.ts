// What the server and its clients say to each other: the reign now (State), the work your Claude
// Code sessions are doing, the chronicle, the themes installed, a theme's client pack, and the debug
// panel's entries. Defined once here and imported by both sides.
// Meter ids are the engine's; the titles shown come from the theme pack.

import type { Effect } from './dilemmas.ts';
import type { Difficulty } from './difficulty.ts';
import type { Edge, MeterId, Meters } from './meters.ts';
import type { Art, ItemWords, Lexicon, MeterWords } from './theme.ts';
import type { Entry, ItemKind, Legacy, MajorStep, RequestKind, VisitorKind } from './world.ts';

/** The active theme, as a state names it: a client notices a switch made elsewhere by the hash. */
export interface ThemeRef {
  id: string;
  hash: string;
}

/** The visitor before the ruler, as a client shows it. A choice shows which meters it touches,
 * never by how much. */
export interface VisitorView {
  id: string;
  kind: VisitorKind;
  name: string;
  request: string;
  look: string;
  /** Written by the model (false: from the theme's book). */
  written: boolean;
  story: { title: string; part: number | null; of: number } | null;
  /** More at stake than a petition. */
  stakes: 'high' | 'climax' | null;
  approve: MeterId[];
  refuse: MeterId[];
  /** A visitor of the major story: its title, and the chapter they serve (null: the finale). */
  major: { title: string; chapter: { numeral: number; title: string } | null } | null;
  /** A Steward's report to court: the session it comes from ('' if not known); null for anyone else. */
  steward: string | null;
}

export interface ItemView {
  name: string;
  about: string;
  kind: ItemKind;
  /** What it does, in the theme's words. */
  effect: string;
  /** A once-a-ruler item whose charge this reign has used. */
  used: boolean;
}

/** What the last decision did. */
export interface LastView {
  visitor: string;
  effect: Effect;
  outcome: string | null;
  approved: boolean | null;
  gift: string | null;
  saved: { item: string; meter: MeterId } | null;
  reprieved: { item: string } | null;
  /** What it did to the major story: a step, a chapter won, a setback, or its finale decided. */
  major: MajorStep | null;
}

/** The reign now. `rev` changes whenever anything in it does. */
export interface State {
  rev: number;
  theme: ThemeRef;
  /** Which requests come (difficulty.ts). Each theme's realm keeps its own. */
  difficulty: Difficulty;
  reign: number;
  day: number;
  best: number;
  /** A meter's top: a meter at 0 or at this is the end of the reign. */
  max: number;
  meters: Meters;
  over: boolean;
  end: { meter: MeterId; edge: Edge } | null;
  /** The next visitor is still being written. */
  waiting: boolean;
  visitor: VisitorView | null;
  last: LastView | null;
  items: ItemView[];
  /** Once the reign is over: how it compares with those before it on the major story. */
  legacy: Legacy | null;
  /** Your Claude Code sessions, and anything one of them needs from you. */
  work: WorkView;
}

/** What a session is doing: working, asking you something, waiting for your next words, or
 * closed. */
export type WorkStatus = 'working' | 'asking' | 'waiting' | 'ended';

/** Claude's own plan, from its to-do list: steps done, all the steps, and the one under way. */
export interface PlanView {
  done: number;
  total: number;
  step: string;
}

/** Something a session did, and when (ms since the epoch). */
export interface TrailStep {
  what: string;
  at: number;
}

/** What a session reported when it last finished a piece of work. */
export interface ReportView {
  /** When it finished, and how long the work took, in ms. */
  at: number;
  took: number;
  /** How many files it changed. */
  files: number;
  /** Its reply in a line, and its main points. */
  summary: string;
  points: string[];
  /** The reply as it was written (cut short if very long). */
  text: string;
  /** You have seen it (opened it, answered its announcement, or set it aside). */
  seen: boolean;
}

/** A Claude Code session, as the sessions page shows it. Its words are plain: they come from the
 * session, not from a theme. */
export interface SessionView {
  id: string;
  /** The project folder's name. */
  project: string;
  /** What it was asked to do, in a line; empty until it is asked something. */
  title: string;
  /** The theme whose realm it plays in. */
  theme: string;
  /** That theme's name, as its theme.yaml gives it. */
  realm: string;
  status: WorkStatus;
  /** What it is doing now, in a few plain words ("running the tests"). */
  activity: string;
  /** Its Steward's name, in its theme. */
  steward: string;
  /** What a Steward is called in its theme ("First Officer"). */
  office: string;
  /** Its Steward's portrait, from its theme's art: rows of # (lit) and . (dark). */
  face: string[];
  /** Moved on: a newer session in the same theme has its own Steward now. */
  retired: boolean;
  /** When its current piece of work began (its prompt), in ms; 0 before any. */
  since: number;
  /** Its own plan, while it keeps one. */
  plan: PlanView | null;
  /** The last few things it did, the latest first. */
  trail: TrailStep[];
  /** What it reported when it last finished, until it starts on something new. */
  report: ReportView | null;
  /** When it last did anything, in ms since the epoch. */
  at: number;
}

/** What a session needs from you. A question with its own options, leave to use a tool (allow or
 * deny), or the end of a turn (carry on, or the work is done). The game waits while one is shown. */
export interface AnnouncementView {
  id: string;
  session: string;
  project: string;
  /** The Steward who brings it, their office, and their portrait, all in the session's own theme
   * (which may not be the one being played). */
  steward: string;
  office: string;
  face: string[];
  /** Their realm's emblem, the same way. */
  crest: string[];
  kind: 'question' | 'permission' | 'turn';
  /** What it is, in the words of the session's own theme ("THE STEWARD SEEKS AN AUDIENCE"). */
  heading: string;
  /** A question's short label, as Claude gave it ("Menu style"); empty for the rest. */
  label: string;
  /** The question; the tool and what it would do; or what the session said last. */
  text: string;
  /** What can be answered, in order. For leave, [allow, deny]; for a turn, [carry on, done]. */
  options: string[];
  /** A line on each option, in the same order: what Claude said it means, or what calling the work
   * done does; empty where there is none. */
  notes: string[];
  /** Whether the session is waiting on the answer; a turn's end only tells you, and waits for nothing. */
  blocking: boolean;
  /** Whether it may be answered in your own words, spoken (a question, or what to do next once a
   * turn ends): only while the server can write speech down, and the session waits on the answer. */
  speak: boolean;
}

export interface WorkView {
  sessions: SessionView[];
  /** The session whose court is open, so its theme's realm is the one being played; null: none. */
  court: string | null;
  /** The oldest thing a session needs from you; null: nothing. */
  announcement: AnnouncementView | null;
}

export interface StoryView {
  title: string;
  premise: string;
  people: string[];
  /** Parts done (all of them once it has ended). */
  part: number;
  of: number;
  resolved: boolean;
  ending: string | null;
  entries: Entry[];
}

/** The major story under way, as the chronicle shows it. */
export interface MajorView {
  title: string;
  premise: string;
  /** Each chapter's title, and the ruler who won it (null: not yet). */
  chapters: { title: string; by: number | null }[];
  /** The chapter under way (0 to 4), or 5 when only the finale is left. */
  chapter: number;
  /** Steps won in the chapter under way, and how many it needs. */
  won: number;
  needed: number;
  /** The ruler who has won the most of its chapters, and how many; null before any is won. */
  best: { reign: number; won: number } | null;
}

/** A major story completed. */
export interface MajorDoneView {
  title: string;
  epithet: string;
  ending: 'won' | 'costly';
  /** The ruler it ended under. */
  reign: number;
}

/** The realm's stories (under way first, then the latest ended), the items held, the newest
 * things it remembers, the major story under way and those completed (newest first). */
export interface Chronicle {
  reign: number;
  best: number;
  stories: StoryView[];
  items: ItemView[];
  facts: string[];
  major: MajorView | null;
  majors: MajorDoneView[];
}

export interface ThemeInfo {
  id: string;
  name: string;
  /** Null for a broken theme. */
  hash: string | null;
  builtIn: boolean;
  /** Why the theme was refused, or null. */
  broken: string | null;
}

/** The themes installed, and which is active. */
export interface ThemeList {
  active: string;
  themes: ThemeInfo[];
}

/** What a client needs of a theme to draw it: its words and its art. Cacheable by hash. */
export interface ClientPack {
  id: string;
  name: string;
  hash: string;
  lexicon: Lexicon;
  meters: Record<MeterId, MeterWords>;
  items: ItemWords;
  looks: string[];
  news_look: string;
  art: Art;
}

/** One model call, as the server saw it. */
export interface ModelCallEntry {
  /** When it ended (ms since the epoch). */
  at: number;
  kind: RequestKind;
  result: 'answered' | 'stalled' | 'aborted' | 'failed';
  /** From the request to the first token; null if none came. */
  firstMs: number | null;
  totalMs: number;
  /** Tokens the model says it wrote; null if it did not say. */
  tokens: number | null;
}

/** One decision, and the queue it left behind. */
export interface DecisionEntry {
  at: number;
  visitor: string;
  /** Null: carried on (news). */
  approved: boolean | null;
  /** Petitions written ahead, and the other visitors written ahead. */
  petitions: number;
  ahead: number;
  /** No one was ready, so the player was left waiting. */
  waiting: boolean;
  /** The difficulty it was made at. */
  difficulty: Difficulty;
}

/** GET /api/debug: the latest model calls and decisions, newest first. */
export interface DebugEntries {
  calls: ModelCallEntry[];
  decisions: DecisionEntry[];
}

/** The body of POST /api/decide. */
export interface DecideBody {
  visitor: string;
  approve: boolean;
}

/** The body of PUT /api/theme. */
export interface ThemeSwitchBody {
  id: string;
}

/** The body of PUT /api/difficulty. */
/** An answer to an announcement: the option chosen, by its place, or "defer" to answer at the
 * keyboard instead. */
/** An answer to what a session asks: one of its options (or defer, to the keyboard), or your own
 * words where it takes them (its speak). */
export type AnswerBody = { announcement: string; choice: number | 'defer' } | { announcement: string; text: string };

/** Open a session's court. */
export interface CourtBody {
  session: string;
}

export interface DifficultyBody {
  level: Difficulty;
}
