// What the glasses show, as boxes on the G2's 576 x 288 display: text in the glasses' own font, and
// pictures drawn by @steward/art. Pure: the state (or the chronicle) and the theme's pack in, boxes
// out; display.ts puts them on the glasses, preview.ts on the phone. Every word comes from the
// theme's lexicon; the layouts are the same in every theme.
//
//   +----------------------------------------------------------------+
//   | title · ruler III · day 12 · best 30 · ◆ 3 items               | head
//   | +--------+ [] ########.. +1 | story tag                         | portrait, meters | who
//   | |portrait| [] ######....   | the visitor's name                |
//   | +--------+ [] ###.......   |                                   |
//   | "the request ..."                                              | plea (four lines)
//   | ▲ approve · meters      ▼ refuse · meters                       | choices (takes the ring's
//   +----------------------------------------------------------------+   swipes and taps)
//
// While the court is open for a session in the realm played, a bubble across the foot says what the
// session is doing, framed apart from the game, and the plea and the choices move up a line:
//
//   | "the request ..."                                              | plea (three lines)
//   | ▲ approve · meters      ▼ refuse · meters                       | choices
//   | ( ★ Steward's name · 3 of 7 │ ○ running npm test · Fix the…  ) | the bubble: dim while at
//   +----------------------------------------------------------------+   work, bright once done
//
// The Steward's name stays put at the left of the bubble; what is said of the work, when it is
// longer than the bubble, moves through it a word at a time, rests at its end, and starts again.
// Done, the bubble says so with what was done, and the head ends "Tap: the report". The report
// has a page of its own, read as what a session asks is (below): the banner, the Steward's face,
// when the work was done, how long it took and the files it changed, and the report in the scroll.
//
// The portrait and the meters are two pictures, in the same pixels the panel had as one: a choice
// that moves only the meters resends the meters alone. After an answer with something to tell, its
// reaction, laid out the same: the head; a scene for what came of it where the panel was, the
// meters just right of it; the verdict, what it did to the major story, what an item won does,
// and the whole outcome where the plea was. Your sessions: a head, a row for each (its Steward's
// face and two lines, the cursor's marked ▶ and brightest), then the chronicle's; with more
// sessions than rows, the head says how many are above and below them, and the last row how many
// come before the chronicle. What a session needs from you comes to court as a visitor does: for a
// moment its Steward arrives (a card with their face between their realm's crest, what they come
// for and who they are), then stays while you answer. Nothing it says is ever only shown cut short:
// it opens on what it asks, to be read in full, in a scroll the glasses move themselves:
//
//   +----------------------------------------------------------------+
//   | ( ◆ what it is                                       project ) | banner
//   | +----+  ◇ Prompt · label                   ● Claude is waiting | title
//   | |face| +-----------------------------------------------------+ |
//   | +----+ | “the session's words, all of them, a line a         | | the scroll, framed bright
//   |        |  swipe ...”                                         | |   (takes the ring)
//   |        +-----------------------------------------------------+ |
//   | ▲▼ scroll      Tap: to the responses     Hold: at the keyboard | foot (the dimmest)
//   +----------------------------------------------------------------+
//
// A tap closes it on the list: what is asked in two lines, a row for each response (its label and
// what it means), and Confirm. The cursor (▶) moves over all of them; its line is the brightest,
// and a response chosen (●) a step brighter than the rest:
//
//   +----------------------------------------------------------------+
//   | ( ◆ what it is                                       project ) | banner
//   | +----+ ( ◇ Prompt · label · “the session's words, cut        ) | what is asked
//   | |face| (   to two lines …”                                   ) |
//   | +----+     ○ a response · what it means, cut to the line…      | a row each (four at most;
//   |          ▶ ● the response chosen · what it means               |   more follow the cursor)
//   |            ○ another response                                  |
//   |        (   ■ Confirm response 2: the response chosen         ) | Confirm (dim till chosen)
//   | ▲▼ move              Tap: choose it      Hold: at the keyboard | foot (takes the ring)
//   +----------------------------------------------------------------+
//
// A tap on what is asked opens it again; on a response, chooses it, and opens it too if its row
// is cut short (what is asked stays above it in its two lines, then "● Response 2 of 3 · its
// label", "chosen" at the right, then what it means in full in the scroll); on Confirm, sends the
// response chosen. Opening and closing make a new page; moving the cursor or choosing changes only
// words and brightness.
//
// With a microphone, what may be answered in your own spoken words (a question, or what to do
// next once a turn ends) has one more row before Confirm: "☆ Say your own answer". A tap there
// listens, and what is asked stays above a bright frame that says so, how loud you are heard lately
// (a mark lit for each twelfth), whether that is you or only the quiet, and for how long:
//
//   | +----+ ( ◇ Prompt · label · “the session's words, cut        ) | what is asked
//   | |face| (   to two lines …”                                   ) |
//   | +----+ +-----------------------------------------------------+ |
//   |        |               ● Listening… say it now               | | the frame, bright: then
//   |        |                ■ ■ ■ ■ ■ ■ ■ □ □ □ □ □               | |   that they are written
//   |        |                     hearing you                     | |   down, or why not
//   |        |                0:04 · 26 seconds left               | |
//   |        +-----------------------------------------------------+ |
//   | Tap: done                                       Hold: cancel | foot (takes the ring)
//
// Once written down, your words are the response chosen, opened as a response is, and their row
// says them ("● Your answer: “…”"), cut to the line.
//
// A Steward's report to court comes as news, and is read as what a session asks is, the court's
// interface cleared away (no head, meters or bubble): the banner, the Steward's face, their name
// (and how long their session has been at work), the scroll, and the foot. The scroll says how far
// through its plan the session is (a mark a step), the step under way, what it is doing now and
// what it did before, then the Steward's own words. The swipes scroll it, and a tap carries it on.
//
// The chronicle has the same banner and foot. It opens on its contents, a row for each part of it
// with where that stands at the right, the cursor's marked and brightest:
//
//   +----------------------------------------------------------------+
//   | ( ◆ the chronicle                       the ruler · the best ) | banner
//   | ▶ ◆ THE MAJOR STORY                             chapter 3 of 5 | the major story
//   |      ○ a story under way                           part 2 of 4 | each story under way
//   |      ■ Stories told                                          4 | those ended
//   |      ◆ THE ITEMS HELD                                   3 of 4 | the items held
//   |      • WHAT IS REMEMBERED                                   12 | what is remembered
//   | ▲▼ choose               Tap: open                   Hold: back | foot
//   +----------------------------------------------------------------+
//
// A row opens its section. The major story: the realm's emblem beside its premise and a track of
// its chapters (each won, by whom; the one under way, brightest; those ahead and the finale, dim),
// then a page of those completed. A story: its premise framed, the latest decision on it and what
// came of it, its ending framed bright (told once: what came of the last decision, if the same, is
// left to it), and who is in it. The items: a row for each place, an icon and a name
// (the cursor's brightest), and beside them, framed, what the cursor's does and where it stands;
// one in full has its icon large at the left, and what it does and its story in a scroll. What is
// remembered, and the major stories completed, are a scroll the glasses move themselves.
//
// The words about sessions are plain, the same in every theme, but for those the theme has for
// them; a Steward's words and face are their own theme's, which may not be the one in hand. Moving
// a cursor changes only words and how bright they are, never the boxes, so the glasses update the
// page in place and send no picture again.

import { SPRITE_SIZE, portraitOf, type Picture } from '@steward/art';
import {
  ITEM_TIERS,
  LIMITS,
  METERS,
  METER_MAX,
  STEADY_EVERY,
  endText,
  fill,
  numeral,
  ordinal,
  steadies,
  wards,
  type AnnouncementView,
  type Art,
  type Chronicle,
  type ClientPack,
  type ItemKind,
  type ItemView,
  type Legacy,
  type MajorStep,
  type MajorView,
  type Meters,
  type MeterId,
  type PlanView,
  type ReportView,
  type SceneId,
  type SessionView,
  type State,
  type StoryView,
  type VisitorView,
  type WorkStatus,
  type WorkView,
} from '@steward/engine';
import { LINE, MOST_BYTES, bytesOf, drawable, fitLine, fitLines, lineCount, linesIn, width } from './text.ts';

export const SCREEN_W = 576;
export const SCREEN_H = 288;
/** The panel under the head: the portrait and meters, or a scene. */
export const PANEL_W = 288;
export const PANEL_H = 104;
export const PORTRAIT_W = 104;
/** The meters, just right of the portrait (where the old panel drew them) or of a scene. */
export const BARS_X = PORTRAIT_W + 10;
export const BARS_W = 168;
/** Left and right of the text in every box (a box's height is all lines). */
export const PAD = 4;

interface Box {
  id: number;
  name: string;
  x: number;
  y: number;
  w: number;
  h: number;
}

/** How bright words are on the glasses: 0 (unlit) to 4, the brightest and what a box has unless it
 * says. */
export type Level = 0 | 1 | 2 | 3 | 4;

/** A line round a box: how wide, how bright and how round, and the room left between it and the
 * words (on every side, so the box is that much taller as well as wider). */
export interface Border {
  width: number;
  level: Level;
  radius: number;
  pad: number;
}

export interface TextBox extends Box {
  content: string;
  /** The box that takes the swipes and taps (one per screen). */
  capture?: boolean;
  /** How bright its words are (4 unless it says): changed in place, as the words are. */
  level?: Level;
  /** A line round it. Part of the layout: another border is another page. */
  border?: Border;
  /** Holds no words: only its border, drawn behind the boxes inside it. */
  frame?: boolean;
  /** Has more lines than it shows, on purpose: the glasses scroll it a line a swipe, and pass a
   * swipe on only at its top or bottom. Only the capture box may. */
  scroll?: boolean;
}

export interface ImageBox extends Box {
  picture: Picture;
}

/** The art a screen's pictures are drawn with, and the hash of the pack it came from. */
export interface ArtRef {
  hash: string;
  art: Art;
}

export interface Screen {
  texts: TextBox[];
  images: ImageBox[];
  /** Null before any theme is known (then the pictures are drawn blank). */
  art: ArtRef | null;
}

/** The same boxes in the same places, with the same borders (only what is in them differs, and how
 * bright): updated in place, not rebuilt. */
export function sameLayout(a: Screen | null, b: Screen): boolean {
  const shape = (s: Screen) => JSON.stringify([
    ...s.texts.map((t) => [t.id, t.name, t.x, t.y, t.w, t.h, !!t.capture, t.border ?? null, !!t.frame, !!t.scroll]),
    ...s.images.map((i) => [i.id, i.name, i.x, i.y, i.w, i.h]),
  ]);
  return !!a && shape(a) === shape(b);
}

/** How far in from a box's sides its words start: past its border and the room by it, or set in. */
export const insetOf = (t: TextBox): number => (t.border ? t.border.width + t.border.pad : PAD);

/** The room a box gives its words, [width, height]: a bordered box's inside its border all round,
 * another's set in from the sides only. */
export function roomIn(t: TextBox): [number, number] {
  return t.border ? [t.w - 2 * insetOf(t), t.h - 2 * insetOf(t)] : [t.w - 2 * PAD, t.h];
}

const HEAD_H = 32;
const TOP = HEAD_H + 4;
const WHO_X = PANEL_W + 8;
const PLEA_Y = TOP + PANEL_H + 4;
const CHOICES_H = LINE + 2;
const CHOICES_Y = SCREEN_H - CHOICES_H;
const PLEA_H = CHOICES_Y - PLEA_Y - 2;
/** Room for text across the screen. */
const ROOM = SCREEN_W - 2 * PAD;
/** More lines than words for the glasses could ever take: a scroll's words are fitted to its width,
 * never cut to its height. */
const EVERY_LINE = 1000;
/** Before any theme is known there are no words but the app's name. */
const UNTHEMED = 'STEWARD';

const artOf = (t: ClientPack | null): ArtRef | null => (t ? { hash: t.hash, art: t.art } : null);
const lowerFirst = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);
const upperFirst = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
/** A theme's phrase as a sentence of its own: capitalised, with a full stop if it has none. */
const sentence = (s: string) => upperFirst(/[.!?…]$/.test(s) ? s : `${s}.`);
/** How a sentence names a meter: its label, in lower case. */
const meterWord = (t: ClientPack, m: MeterId) => t.meters[m].label.toLowerCase();

/** No sessions, and nothing asked of you. */
const NO_WORK: WorkView = { sessions: [], court: null, announcement: null };
/** The work your sessions are doing, as a state tells it (a server from before sessions tells none). */
export const workOf = (s: State | null): WorkView => s?.work ?? NO_WORK;

const STATUS: Record<WorkStatus, string> = { working: 'working', asking: 'asking you', waiting: 'waiting on you', ended: 'closed' };
/** A session's status in plain words (one this client does not know, as the server says it). */
export const statusText = (s: WorkStatus): string => STATUS[s] ?? s;

/** Marks what the session whose court is open is doing, and its row on the sessions page. */
const AT_WORK = '★';

/** A Steward as they are named: their office, then their name ("First Officer Vance"). */
export const stewardName = (office: string, name: string): string => [office, name].filter(Boolean).join(' ');

/** The session whose court is open; null with none open, or one in another theme's realm than the
 * one played. */
export function courtSession(s: State | null): SessionView | null {
  const w = workOf(s);
  const open = w.sessions.find((x) => x.id === w.court);
  return s && open && open.theme === s.theme.id ? open : null;
}

/** The session whose court is open, while what it reported on finishing is unseen; else null. */
export function courtReport(s: State | null): SessionView | null {
  const open = courtSession(s);
  return open?.report && !open.report.seen ? open : null;
}

const MINUTE = 60_000;

/** How long, in plain words: "<1 min", "4 min", "1 h 5 min", "3 days". */
export function duration(ms: number): string {
  const min = Math.floor(Math.max(0, ms) / MINUTE);
  if (min < 1) return '<1 min';
  if (min < 60) return `${min} min`;
  const h = Math.floor(min / 60);
  if (h < 24) return min % 60 ? `${h} h ${min % 60} min` : `${h} h`;
  const days = Math.floor(h / 24);
  return `${days} ${days === 1 ? 'day' : 'days'}`;
}

/** How long ago, in plain words: "just now", "4 min ago". */
export const ago = (ms: number): string => (ms < MINUTE ? 'just now' : `${duration(ms)} ago`);

/** How long a session has been at its piece of work, while it is at it (working, or asking you on
 * the way) and there is a clock to tell by; else null. Its turn over, the time since is not time at
 * work. */
function atWork(s: SessionView, now: number | undefined): string | null {
  const busy = s.status === 'working' || s.status === 'asking';
  return busy && s.since && now !== undefined ? duration(now - s.since) : null;
}

/** The step of its plan a session is on (the last, once all are done). */
export const planStep = (p: PlanView): number => Math.min(p.done + 1, p.total);

/** How a finished piece of work went: how long it took and the files it changed. */
export function doneLine(r: ReportView): string {
  const files = r.files ? `${r.files} ${r.files === 1 ? 'file' : 'files'} changed` : '';
  return [r.took ? `Done in ${duration(r.took)}` : 'Done', files].filter(Boolean).join(', ');
}

/** A report's points, its summary first unless it is one of them. */
export const reportPoints = (r: ReportView): string[] => [...new Set([r.summary, ...r.points].map((p) => p.trim()).filter(Boolean))];

/** How bright, from the brightest down to the hints. */
const BRIGHT: Level = 4;
const SOFT: Level = 3;
const DIM: Level = 2;
const FAINT: Level = 1;

/** Spaces as near `px` wide as they come (the glasses keep spaces as they are sent); no wider, if
 * what follows must fit. */
const spaces = (px: number, within = true): string => ' '.repeat(Math.max(0, (within ? Math.floor : Math.round)(px / width(' '))));

/** The cursor's mark, and the spaces as wide that the other rows start with. */
const POINTER = '▶ ';
const UNPOINTED = spaces(width(POINTER), false);

/** A line centred in `room`, by the spaces before it. */
const centred = (line: string, room: number): string => `${spaces((room - width(line)) / 2)}${line}`;

/** Parts spread across `room` on one line, the first at its left and the last at its right (at
 * least three spaces apart; cut at the end if even that is too wide). */
function spread(parts: readonly string[], room: number): string {
  if (parts.length < 2) return fitLine(parts[0] ?? '', room);
  let n = Math.max(3, Math.floor((room - width(parts.join(''))) / (parts.length - 1) / width(' ')));
  while (n > 3 && width(parts.join(' '.repeat(n))) > room) n--;
  return fitLine(parts.join(' '.repeat(n)), room);
}

/** Said at the head's right while a tap opens the court's report. */
export const TAP_REPORT = 'Tap: the report';

/** The reign, the best and how many items are held; with `report`, that a tap opens the court's
 * report, at the right. Short of room, the items make way first, then the best. */
function head(s: State | null, t: ClientPack, report = false): string {
  const lex = t.lexicon;
  if (!s) return lex.title;
  const reign = [lex.title, `${lex.ruler} ${numeral(s.reign, lex.rulers_numeral)}`, `${lex.day} ${s.day}`];
  const best = s.best > 0 ? [`${lex.best} ${s.best}`] : [];
  const n = s.items.length;
  const items = n ? [`◆ ${n} ${n === 1 ? lex.item.one : lex.item.many}`] : [];
  const room = report ? ROOM - width(TAP_REPORT) - 3 * width(' ') : ROOM;
  const left = [[...reign, ...best, ...items], [...reign, ...best], reign].map((parts) => parts.join(' · ')).find((h) => width(h) <= room) ?? fitLine(reign.join(' · '), room);
  return report ? spread([left, TAP_REPORT], ROOM) : left;
}

type BarsPicture = Extract<Picture, { kind: 'bars' }>;

function barsOf(s: State | null): BarsPicture {
  const meters: Meters = s ? { ...s.meters } : { wealth: 0, people: 0, power: 0, magic: 0 };
  // A choice turned back moved nothing.
  const effect = s?.last?.reprieved ? null : s?.last?.effect;
  const last = effect && Object.values(effect).some((d) => d) ? effect : null;
  return { kind: 'bars', meters, max: s?.max ?? METER_MAX, last };
}

/** Parts of a text, each fitted in turn with the most lines it may take, so the first are kept whole. */
function fitParts(parts: [text: string, most: number][], lines: number, room = ROOM): string {
  const out: string[] = [];
  let left = lines;
  for (const [text, most] of parts) {
    if (left <= 0) break;
    if (most <= 0 || !text) continue;
    out.push(fitLines(text, room, Math.min(most, left)));
    left -= lineCount(out[out.length - 1]!, room);
  }
  return out.join('\n');
}

export const isNews = (v: VisitorView): boolean => v.kind === 'news';

/** A Steward's report to court: news from one of your sessions (a server from before reports named
 * their session sends no `steward`, and its reports are news like any other). */
export const isStewardReport = (v: VisitorView): boolean => isNews(v) && typeof v.steward === 'string';

/** A visitor's story, as the theme tags it: begun, a part, its climax, back about it; or news. A
 * visitor of the major story shows its chapter instead, or that it is the finale. */
export function tag(v: VisitorView, t: ClientPack): string | null {
  const lex = t.lexicon;
  if (isNews(v)) return lex.news_tag;
  if (v.major) {
    const title = v.major.title.toUpperCase();
    const at = v.major.chapter;
    return at ? fill(lex.major.story, { title, numeral: numeral(at.numeral, lex.rulers_numeral), chapter: at.title.toUpperCase() }) : fill(lex.major.finale, { title });
  }
  if (!v.story) return null;
  const title = v.story.title.toUpperCase();
  if (v.kind === 'seed') return fill(lex.story.seed, { title });
  if (v.kind === 'echo') return fill(lex.story.echo, { title });
  if (v.stakes === 'climax') return fill(lex.story.climax, { title });
  return fill(lex.story.part, { title, part: v.story.part ?? 1, of: v.story.of });
}

/** How a reign that ended compares with those before it on the major story, in the theme's words. */
export function legacyLine(l: Legacy | null, t: ClientPack): string | null {
  if (!l) return null;
  const words = t.lexicon.major;
  return l.kind === 'furthest' ? fill(words.furthest, { title: l.title }) : fill(words.behind, { nth: ordinal(l.reign), chapter: l.chapter ?? words.last });
}

/** What an answer did to the major story, as a line: a step toward the chapter, the chapter won,
 * a setback, or the major story complete. */
export function majorLine(step: MajorStep, t: ClientPack): string {
  const lex = t.lexicon;
  if (step.kind === 'complete') return `◆ ${fill(lex.major.complete, { title: step.title, epithet: step.epithet })}`;
  const n = numeral(step.numeral, lex.rulers_numeral);
  if (step.kind === 'won') return `◆ ${fill(lex.major.won, { title: step.title, numeral: n, chapter: step.chapter })}`;
  if (step.kind === 'setback') return fill(lex.major.setback, { title: step.title, chapter: step.chapter });
  return fill(lex.major.chapter_now, { numeral: n, chapter: step.chapter, won: step.won, needed: step.needed });
}

// ---------- the main screen ----------

export type Move = 'approve' | 'refuse' | 'carry' | 'next' | 'retry' | 'report';
export type Gesture = 'up' | 'down' | 'tap';

export interface MainView {
  state: State | null;
  /** Why the server could not be reached. */
  error: string | null;
  /** The time (ms since the epoch), for how long the court's session has been at work; without
   * it, that is not said. */
  now?: number;
  /** How far the bubble's words have moved (see `bubbleWords`). */
  tick?: number;
  /** The error is the token's: missing or wrong. Trying again won't mend it, so a tap isn't offered. */
  stuck?: boolean;
  /** No state yet, and it's taking a while: the server is waking up. */
  waking?: boolean;
}

/** While a server that sleeps when no one plays wakes up. */
export const WAKING = 'Waking the server: the first visit after a quiet spell takes a few seconds';

/**
 * What each gesture does now. A swipe answers the visitor: up approves, down refuses (either
 * carries on after news, but for a Steward's report, whose words the swipes scroll: a tap carries
 * that on). A tap does what there is to do with no one to answer: the next ruler (never a swipe,
 * so how a reign ended is not swiped past), or another try; else, while the court's session has a
 * report unseen, it opens the report. While a session needs you, the game waits: nothing here (its
 * own screen takes the gestures). A hold is always your sessions (the chronicle is their last row),
 * and a double tap leaves.
 */
export function moves({ state: s, error, stuck }: MainView): Partial<Record<Gesture, Move>> {
  if (error) return stuck ? {} : { tap: 'retry' };
  if (workOf(s).announcement) return {};
  if (s?.over) return { tap: 'next' };
  const report: Partial<Record<Gesture, Move>> = courtReport(s) ? { tap: 'report' } : {};
  if (!s?.visitor) return report;
  if (isStewardReport(s.visitor)) return { tap: 'carry' };
  return isNews(s.visitor) ? { up: 'carry', down: 'carry', tap: 'carry' } : { up: 'approve', down: 'refuse', ...report };
}

/** The words of the main screen: [the who box's tag, its name, the plea, fitted to `lines`]. */
function mainWords(v: MainView, t: ClientPack | null, lines: number): [string, string, string] {
  const s = v.state;
  if (!t) return ['', '', v.error ?? (v.waking ? WAKING : '…')];
  const lex = t.lexicon;
  if (v.error && v.stuck) return ['', '', v.error];
  if (v.error) return [lex.unreachable.tag, lex.unreachable.who, fill(lex.unreachable.text, { error: v.error })];
  if (!s) return ['', '', lex.opening];
  if (s.over) {
    const text = fill(lex.over.text, { end: s.end ? endText(t, s.end) : '', nth: ordinal(s.reign), days: s.day }).trim();
    // How the reign compares on the major story gets what the end leaves, at least a line.
    const legacy = legacyLine(s.legacy, t);
    return [lex.over.tag, lex.over.who, legacy ? fitParts([[text, lines - 1], [legacy, lines]], lines) : text];
  }
  const p = s.visitor;
  if (!p) return ['', lex.waiting.who, lex.waiting.text];
  return [tag(p, t) ?? '', p.name, isNews(p) ? p.request : `“${p.request}”`];
}

/** The bubble: a line framed across the foot of the screen, the choices and the plea above it. At
 * work, a thin dim line round it and its words dimmer; done, a thicker bright one and its words
 * bright, with the same room inside (a new border is a new page, so the page is rebuilt then, and
 * not as the work goes on). */
const BUBBLE_AT_WORK: Border = { width: 1, level: DIM, radius: 8, pad: 1 };
const BUBBLE_DONE: Border = { width: 2, level: BRIGHT, radius: 8, pad: 0 };
const BUBBLE_H = LINE + 2 * (BUBBLE_DONE.width + BUBBLE_DONE.pad);
const BUBBLE_Y = SCREEN_H - BUBBLE_H;
const CHOICES_OVER_BUBBLE = BUBBLE_Y - CHOICES_H - 1;
/** Its line is set in by a space from the frame at each end. */
const BUBBLE_ROOM = SCREEN_W - 2 * (BUBBLE_DONE.width + BUBBLE_DONE.pad) - 2 * width(' ');
/** Between the Steward's name and what is said of the work. */
const BUBBLE_BAR = ' │ ';
/** The most of the bubble the Steward's name may take. */
const BUBBLE_NAME_MOST = Math.round(BUBBLE_ROOM * 0.45);
/** Steps the bubble's words rest, at their start and at their end, before moving on. */
const BUBBLE_REST = 3;

/** What the bubble says of the court's session: its Steward, fixed at the left (how far through
 * their plan they are, else how long they have been at work), and what is said of the work, to
 * move through the room left. Done (while its report is unseen): that the Steward is, and what was
 * done. Else what the session is doing, or that it asks or waits on you, and the step of its plan. */
export interface Bubble {
  named: string;
  said: string;
  /** The width `said` has. */
  room: number;
  done: boolean;
}

/** The bubble while the court is open for a session in the realm played (not out of reach: what it
 * was doing then may be long gone); null without one. */
export function bubbleOf(v: MainView, t: ClientPack | null): Bubble | null {
  const s = t && !v.error ? courtSession(v.state) : null;
  if (!s) return null;
  // The Steward's name is cut, rather than what is said of them.
  const named = (before: string, after: string) => {
    const most = Math.max(width(`${before}MM${after}`), BUBBLE_NAME_MOST);
    return `${before}${fitLine(drawable(s.steward), most - width(before) - width(after))}${after}`;
  };
  const room = (n: string) => BUBBLE_ROOM - width(n) - width(BUBBLE_BAR);
  const r = s.report;
  if (r && !r.seen) {
    const n = named('■ ', ' is done');
    return { named: n, said: drawable([r.summary, ...r.points].filter(Boolean).join(' · ') || doneLine(r)), room: room(n), done: true };
  }
  const so = s.plan?.total ? `${planStep(s.plan)} of ${s.plan.total}` : (atWork(s, v.now) ?? '');
  const n = named(`${AT_WORK} `, so ? ` · ${so}` : '');
  const step = s.status === 'working' && s.plan?.step ? ` · ${s.plan.step}` : '';
  return { named: n, said: drawable(`${doingMark(s)}${sessionDoing(s)}${step}`), room: room(n), done: false };
}

/** The places the bubble's words may start from as they move: the start, then each word but a
 * separator ("·"), up to the first from which the rest fit `room`. */
function bubbleStarts(said: string, room: number): string[] {
  const words = said.split(' ');
  const starts = [said];
  for (let k = 1; k < words.length && width(starts.at(-1)!) > room; k++) if (!/^[·│•]$/.test(words[k]!)) starts.push(words.slice(k).join(' '));
  return starts;
}

/** How many steps the bubble's words move on before their last are in view (0: they fit). */
export function bubbleSteps(said: string, room: number): number {
  return bubbleStarts(said, room).length - 1;
}

/** The bubble's words at `tick`: from the start, at rest a while; then a word further each tick
 * until the last are in view; at rest there; and round again. What does not fit is cut, "…". */
export function bubbleWords(said: string, room: number, tick = 0): string {
  const starts = bubbleStarts(said, room);
  const steps = starts.length - 1;
  const k = steps ? Math.min(steps, Math.max(0, (tick % (steps + 2 * BUBBLE_REST)) - BUBBLE_REST)) : 0;
  return fitLine(starts[k]!, room);
}

export function mainScreen(v: MainView, t: ClientPack | null): Screen {
  const s = v.state;
  const p = s?.visitor ?? null;
  // A Steward's report has a layout of its own (out of reach, the main screen says so as ever).
  if (t && p && !v.error && !s?.over && isStewardReport(p)) return stewardScreen(v, p, t);
  const bubble = bubbleOf(v, t);
  // The bubble takes the foot: the choices go above it, and the plea has what is left.
  const choicesY = bubble ? CHOICES_OVER_BUBBLE : CHOICES_Y;
  const pleaH = choicesY - PLEA_Y - 2;
  const [tagText, name, plea] = mainWords(v, t, linesIn(pleaH));
  // The name keeps its own line; a story's tag gets what is left.
  const whoW = SCREEN_W - WHO_X - 2 * PAD;
  const lines = linesIn(PANEL_H);
  const who = tagText ? `${fitLines(tagText, whoW, lines - 1)}\n${fitLine(name, whoW)}` : fitLines(name, whoW, lines);
  const foot: TextBox[] = bubble
    ? [{
        id: 6, name: 'bubble', x: 0, y: BUBBLE_Y, w: SCREEN_W, h: BUBBLE_H,
        content: ` ${bubble.named}${BUBBLE_BAR}${bubbleWords(bubble.said, bubble.room, v.tick)}`, level: bubble.done ? BRIGHT : SOFT, border: bubble.done ? BUBBLE_DONE : BUBBLE_AT_WORK,
      }]
    : [];
  return {
    texts: [
      { id: 1, name: 'head', x: 0, y: 0, w: SCREEN_W, h: HEAD_H, content: fitLine(t ? head(s, t, moves(v).tap === 'report') : UNTHEMED, ROOM) },
      { id: 3, name: 'who', x: WHO_X, y: TOP, h: PANEL_H, w: SCREEN_W - WHO_X, content: who },
      { id: 4, name: 'plea', x: 0, y: PLEA_Y, w: SCREEN_W, h: pleaH, content: fitLines(plea, ROOM, linesIn(pleaH)) },
      { id: 5, name: 'choices', x: 0, y: choicesY, w: SCREEN_W, h: CHOICES_H, content: choicesText(v, t), capture: true },
      ...foot,
    ],
    // Always there (blank until the reign is read), so the page keeps its layout and is only updated.
    images: [
      {
        id: 2, name: 'portrait', x: 0, y: TOP, w: PORTRAIT_W, h: PANEL_H,
        picture: { kind: 'portrait', look: p?.look ?? null, empty: !p && !s?.over, fallen: !!s?.over, heavy: p?.stakes != null },
      },
      { id: 7, name: 'bars', x: BARS_X, y: TOP, w: BARS_W, h: PANEL_H, picture: barsOf(s) },
    ],
    art: artOf(t),
  };
}

/** What the ring does now: approve and refuse, each with the meters it touches, or what a tap does. */
export function choicesText(v: MainView, t: ClientPack | null): string {
  const m = moves(v);
  if (!t) return m.tap === 'retry' ? 'Tap: retry' : '';
  const lex = t.lexicon;
  const p = v.state?.visitor;
  const labels: Record<Exclude<Move, 'report'>, string> = { approve: lex.approve, refuse: lex.refuse, carry: lex.carry, next: lex.next, retry: lex.retry };
  const touches = (ms?: readonly MeterId[]) => (ms?.length ? ` · ${ms.map((id) => meterWord(t, id)).join(', ')}` : '');
  // A visitor's two answers fill the line (closer together if need be); with no one to answer,
  // the theme's reminder of what a hold opens. (The head says what a tap does for a report.)
  const tap = m.tap && m.tap !== 'report' ? m.tap : null;
  const parts = m.up === 'approve'
    ? [`▲ ${lex.approve}${touches(p?.approve)}`, `▼ ${lex.refuse}${touches(p?.refuse)}`]
    : [...(tap ? [fill(lex.tap, { move: labels[tap] })] : []), ...(v.state && !v.error ? [lex.hold] : [])];
  const wide = parts.join('     ');
  return fitLine(width(wide) <= ROOM ? wide : parts.join('   '), ROOM);
}

// ---------- what came of an answer ----------

/** The visitor just answered, and the state the answer left. */
export interface Reaction {
  visitor: VisitorView;
  state: State;
}

/** Worth a screen of its own: an outcome the model wrote, an item won, a meter saved, a choice
 * turned back, a step on the major story (not news, nor the end of a reign). Only for an answer
 * the server took: its last decision names this visitor. */
export function hasReaction(v: VisitorView, s: State): boolean {
  const last = s.last;
  if (!last || last.visitor !== v.id || isNews(v) || s.over) return false;
  return last.gift != null || last.saved != null || last.reprieved != null || last.major != null || (v.written && !!last.outcome);
}

/** Its scene: the major story's finale, or a chapter of it won; an item won, a meter saved (or a
 * choice turned back), a story begun, or the meter the answer moved most (the first, if more than
 * one) going up or down. */
export function sceneFor(v: VisitorView, s: State): SceneId {
  if (s.last?.major?.kind === 'complete') return 'finale';
  if (s.last?.major?.kind === 'won') return 'chapter';
  if (s.last?.gift) return 'treasure';
  if (s.last?.saved || s.last?.reprieved) return 'saved';
  if (v.kind === 'seed') return 'story';
  const moved = Object.entries(s.last?.effect ?? {}).filter((e): e is [MeterId, number] => (METERS as readonly string[]).includes(e[0]) && !!e[1]);
  const first: [MeterId, number] = moved[0] ?? ['people', 1];
  const [meter, by] = moved.reduce((most, m) => (Math.abs(m[1]) > Math.abs(most[1]) ? m : most), first);
  return `${meter}-${by < 0 ? 'down' : 'up'}`;
}

export function reactionScreen(r: Reaction, t: ClientPack): Screen {
  const { visitor: v, state: s } = r;
  const lex = t.lexicon;
  const last = s.last;
  const story = v.story && v.stakes === 'climax' ? fill(lex.story.ends, { title: v.story.title.toUpperCase() }) : tag(v, t);
  // The newest of that name: the one just won.
  const item = last?.gift ? [...s.items].reverse().find((i) => i.name === last.gift) : undefined;
  const outcome = last?.outcome ? upperFirst(last.outcome) : '';
  const lines = linesIn(PLEA_H);
  const verdict = [last?.approved === false ? lex.verdict.refused : lex.verdict.approved, v.name, story].filter(Boolean).join(' · ');
  const won = last?.gift ? [`◆ ${fill(lex.won, { gift: last.gift })}`] : [];
  const rescues = [
    ...(last?.saved ? [`◆ ${fill(lex.saved, { item: last.saved.item, meter: meterWord(t, last.saved.meter) })}`] : []),
    ...(last?.reprieved ? [`◆ ${fill(lex.reprieved, { item: last.reprieved.item })}`] : []),
  ];
  // The major story's finale needs no verdict: its line says it, and the ending gets the room.
  const step = last?.major ?? null;
  const finale = step?.kind === 'complete';
  const major = step ? [majorLine(step, t)] : [];
  const first = finale ? [] : [verdict];
  // What the item won does goes under its name, unless that would leave the outcome no line (or,
  // at a finale, a second for its ending).
  const room = lines - first.length - major.length - won.length - rescues.length - (outcome ? (finale ? 2 : 1) : 0);
  const all = [...first, ...major, ...won, ...(item && room > 0 ? [sentence(item.effect)] : []), ...rescues];
  // With a step on the major story there is more to tell: the outcome keeps a line whatever.
  const told = step && outcome ? all.slice(0, lines - 1) : all;
  // The outcome gets the lines it needs first; what is left lets the verdict, then an item, take a second.
  let spare = lines - told.length - (outcome ? Math.min(lineCount(outcome, ROOM), lines - told.length) : 0);
  const text = fitParts([
    ...told.map((line): [string, number] => [line, lineCount(line, ROOM) > 1 && spare > 0 ? (spare--, 2) : 1]),
    ...(outcome ? [[outcome, lines] as [string, number]] : []),
  ], lines);
  return {
    texts: [
      { id: 1, name: 'head', x: 0, y: 0, w: SCREEN_W, h: HEAD_H, content: fitLine(head(s, t, false), ROOM) },
      { id: 4, name: 'outcome', x: 0, y: PLEA_Y, w: SCREEN_W, h: PLEA_H, content: text },
      // The way on in the theme's words as it writes them, as news and a Steward's report say it.
      { id: 5, name: 'choices', x: 0, y: CHOICES_Y, w: SCREEN_W, h: CHOICES_H, content: fitLine(`${fill(lex.tap, { move: lex.carry })}     ${lex.hold}`, ROOM), capture: true },
    ],
    images: [
      // A scene with several lines shows one by the day, so the same answer looks the same each time.
      { id: 2, name: 'scene', x: 0, y: TOP, w: PANEL_W, h: PANEL_H, picture: { kind: 'scene', scene: sceneFor(v, s), variant: s.reign + s.day } },
      { id: 7, name: 'bars', x: WHO_X, y: TOP, w: BARS_W, h: PANEL_H, picture: barsOf(s) },
    ],
    art: artOf(t),
  };
}

// ---------- rows with a cursor ----------

/** The first of the `shown` rows on the screen, of `count`, so the cursor's (`at`) is among them. */
const firstShown = (count: number, at: number, shown: number): number => Math.min(Math.max(at - shown + 1, 0), Math.max(count - shown, 0));

const clamp = (n: number, least: number, most: number): number => Math.min(Math.max(n, least), most);

/** A row of one line, with a pixel to spare. */
const ROW_H = LINE + 1;

// ---------- your sessions ----------

/** Your sessions, and the row the cursor is on: a session's, or the chronicle's after them. */
export interface SessionsView {
  work: WorkView;
  cursor: number;
}

/** The sessions as the page lists them: the most recently active first. */
export const sessionOrder = (w: WorkView): SessionView[] => [...w.sessions].sort((a, b) => b.at - a.at);

/** What a session is doing, in plain words: what it is at, that it asks or waits on you, that it
 * has closed, or that its Steward has moved on. */
export function sessionDoing(s: SessionView): string {
  if (s.retired) return 'moved on';
  return s.status === 'working' && s.activity ? s.activity : statusText(s.status);
}

/** How a session is now, as its card on the phone says it: its Steward moved on; finished, and
 * when; at work, and for how long; or else what it is doing. */
export function sessionState(s: SessionView, now: number): string {
  if (s.retired) return sessionDoing(s);
  if (s.report) return `finished ${ago(now - s.report.at)}`;
  if (s.status === 'working') return s.since ? `at work ${duration(now - s.since)}` : 'at work';
  return sessionDoing(s);
}

/** How far a session is through its plan, in words. */
export const planWords = (p: PlanView): string => `Step ${planStep(p)} of ${p.total}`;

/** What a session did lately, the latest first, each with how long ago; with none told, what it is
 * doing. */
export function lately(s: SessionView, now: number): [what: string, when: string][] {
  // A server from before trails sends none.
  if (s.trail?.length) return s.trail.map((step) => [step.what, ago(now - step.at)]);
  return s.activity ? [[s.activity, '']] : [];
}

/** Marks a session that needs you (●), and one at work (○). */
function doingMark(s: SessionView): string {
  if (s.retired) return '';
  if (s.status === 'asking' || s.status === 'waiting') return '● ';
  return s.status === 'working' ? '○ ' : '';
}

/** A session's two lines on the sessions page: its project and realm (marked if its court is
 * open), then its Steward and what it is doing. */
export function sessionLines(s: SessionView, court: boolean): [string, string] {
  const where = [s.project, s.realm].filter(Boolean).join(' · ');
  return [court ? `${AT_WORK} ${where}` : where, [stewardName(s.office, s.steward), `${doingMark(s)}${sessionDoing(s)}`].filter(Boolean).join(' · ')];
}

/** How bright a session's row is: the cursor's brightest, then one that needs you, then one at
 * work, and one closed or moved on dimmest. */
function sessionLevel(s: SessionView, on: boolean): Level {
  if (on) return BRIGHT;
  if (s.retired || s.status === 'ended') return FAINT;
  return s.status === 'asking' || s.status === 'waiting' ? SOFT : DIM;
}

/** Under the head, a column for the cursor's mark beside the rows: each a face and two lines,
 * then the chronicle's row. */
const LIST_Y = HEAD_H + 2;
const MARK_W = 28;
const FACE_X = MARK_W + 2;
const SMALL_FACE = SPRITE_SIZE.small;
const LINES_X = FACE_X + SMALL_FACE[0] + 4;
/** A session's row: two lines, its face beside them. */
const SESSION_H = 2 * LINE;
/** The most sessions shown at once (each face is a picture, and a page holds four). */
const SESSION_ROWS = 4;
const LIST_HINT = '▲▼ choose   Tap: open';

/** With more sessions than are shown, how many are above the rows and how many below. */
const moreHint = (above: number, below: number): string => [above ? `▲ ${above} more` : '', below ? `▼ ${below} more` : ''].filter(Boolean).join('   ');
/** Room at the head's right for its hint, however many there are. */
const HINT_W = Math.max(width(LIST_HINT), width(moreHint(99, 99))) + 2 * PAD + 2;

/** The chronicle's row while sessions are below the rows shown: how many, then the chronicle. */
const thenChronicle = (below: number, chronicle: string): string => `▼ ${below} more, then ${/^the\s/i.test(chronicle) ? chronicle : `the ${chronicle}`}`;

export function sessionsScreen({ work, cursor }: SessionsView, t: ClientPack): Screen {
  const lex = t.lexicon;
  const sessions = sessionOrder(work);
  const at = clamp(cursor, 0, sessions.length);
  // The rows shown follow the cursor; on the chronicle's, the last of them.
  const from = firstShown(sessions.length, Math.min(at, sessions.length - 1), SESSION_ROWS);
  const shown = sessions.slice(from, from + SESSION_ROWS);
  const room = SCREEN_W - LINES_X - 2 * PAD;
  const rows = shown.map((s, i): TextBox => ({
    id: 4 + i, name: `session${i + 1}`, x: LINES_X, y: LIST_Y + i * SESSION_H, w: SCREEN_W - LINES_X, h: SESSION_H,
    content: sessionLines(s, s.id === work.court).map((line) => fitLine(line, room)).join('\n'),
    level: sessionLevel(s, from + i === at),
  }));
  // With no session, the theme says so where the rows would be.
  const quiet: TextBox[] = sessions.length
    ? []
    : [{ id: 4, name: 'quiet', x: FACE_X, y: LIST_Y, w: SCREEN_W - FACE_X, h: SESSION_H, content: fitLines(lex.work.quiet, SCREEN_W - FACE_X - 2 * PAD, 2), level: SOFT }];
  // The mark's column has a line for each line beside it, and the mark on its row's first.
  const above = sessions.length ? 2 * shown.length : 2;
  const marked = at < sessions.length ? 2 * (at - from) : above;
  const marks = Array.from({ length: above + 1 }, (_, line) => (line === marked ? POINTER.trim() : ''));
  const headW = SCREEN_W - HINT_W - 4;
  // With more sessions than rows, the head says how many are above and below them, and the
  // chronicle's row how many come before it, until the rows reach the last.
  const below = sessions.length - from - shown.length;
  const more = sessions.length > SESSION_ROWS;
  const lastW = SCREEN_W - FACE_X - 2 * PAD;
  return {
    texts: [
      { id: 1, name: 'head', x: 0, y: 0, w: headW, h: HEAD_H, content: fitLine(`◆ ${lex.work.front}`, headW - 2 * PAD) },
      { id: 2, name: 'hint', x: SCREEN_W - HINT_W, y: 0, w: HINT_W, h: HEAD_H, content: more ? moreHint(from, below) : LIST_HINT, level: more ? SOFT : FAINT },
      { id: 3, name: 'cursor', x: 0, y: LIST_Y, w: MARK_W, h: marks.length * LINE + 1, content: marks.join('\n'), capture: true },
      ...rows,
      ...quiet,
      {
        id: 8, name: 'chronicle', x: FACE_X, y: LIST_Y + above * LINE, w: SCREEN_W - FACE_X, h: ROW_H,
        content: fitLine(below ? thenChronicle(below, lex.chronicle) : lex.chronicle, lastW), level: below ? FAINT : at === sessions.length ? BRIGHT : DIM,
      },
    ],
    images: shown.map((s, i) => ({
      id: 9 + i, name: `face${i + 1}`, x: FACE_X, y: LIST_Y + i * SESSION_H + 1, w: SMALL_FACE[0], h: SMALL_FACE[1],
      picture: { kind: 'sprite', sprite: s.face, size: 'small' },
    })),
    art: artOf(t),
  };
}

// ---------- what a session needs from you ----------

/** What a session needs from you, and where you are in it. The cursor is on one of its items: what
 * it asks (0), each response in turn (1 on), then Confirm, last. With a microphone (`mic`), when
 * it may be answered in your own spoken words, they are a response too, after the options.
 * `chosen` is the response chosen, by its place among them (none at first); `open`, that the
 * cursor's item is open to be read in full; `spoken`, your words once written down; `hearing`,
 * that they are being heard or written down, or why they could not be. */
export interface Asked {
  announcement: AnnouncementView;
  cursor: number;
  chosen?: number | null;
  open?: boolean;
  mic?: boolean;
  spoken?: string | null;
  hearing?: Hearing | null;
}

/** Your own words, spoken: heard for so many seconds so far, and how loud lately (0, silence, to
 * 1); being written down; or not written down, and why. */
export type Hearing = { stage: 'listening'; seconds: number; level: number } | { stage: 'writing' } | { stage: 'failed'; reason: string };

/** The longest you may speak, in seconds: the microphone stops by itself then. */
export const SPEAK_MOST_S = 30;

/** The marks on the line that shows how loud you are heard. */
export const LEVEL_MARKS = 12;

/** Marks lit by no more than the quiet of a room: with more, you are heard. */
const QUIET_MARKS = 3;

/** How many of the level line's marks a level lights (0 to 1, in twelfths, rounded). */
export const levelMarks = (level: number): number => Math.round(Math.min(Math.max(Number.isFinite(level) ? level : 0, 0), 1) * LEVEL_MARKS);

/** Said while Claude waits on the answer (on the phone, after the project). */
export const WAITING = 'Claude is waiting on you';

/** Where what a session asks comes from, and whether Claude waits on it. */
export const askedFrom = (a: AnnouncementView): string => `from ${a.project}${a.blocking ? ` · ${WAITING}` : ''}`;

/** Whether the list offers to hear your own words: the announcement may be answered so, and there
 * is a microphone to hear them. */
export const speaks = (a: AnnouncementView, mic = false): boolean => mic && a.speak === true;

/** How many responses the list has: the options, then your own words when it offers them. */
export const responseCount = (a: AnnouncementView, mic = false): number => a.options.length + (speaks(a, mic) ? 1 : 0);

/** Your own words' place among the responses: after the options. */
export const spokenAt = (a: AnnouncementView): number => a.options.length;

/** The cursor's place on Confirm: after what is asked and each response. */
export const confirmAt = (a: AnnouncementView, mic = false): number => responseCount(a, mic) + 1;

/** More of the session's words than the glasses could ever take are not measured. */
const SAID_MOST = 2000;

/** What each kind asks is called: a question's prompt, a request for leave, or a turn's report. */
const ASKED_AS: Record<AnnouncementView['kind'], string> = { question: 'Prompt', permission: 'Request', turn: 'Report' };

/** Words from Claude on as few lines as they will go, in what the glasses' fonts have. */
const oneLine = (s: string): string => drawable(s).replace(/\s+/g, ' ').trim();

/** The session's own words: quoted, but for what a tool would do, which no one said. */
function saidOf(a: AnnouncementView): string {
  const words = oneLine(a.text.slice(0, SAID_MOST));
  return a.kind === 'permission' ? words : `“${words}”`;
}

/** What is asked, as the list has it: what it is, its label, then the session's words. */
const promptLine = (a: AnnouncementView): string => `◇ ${[ASKED_AS[a.kind] ?? ASKED_AS.question, oneLine(a.label), saidOf(a)].filter(Boolean).join(' · ')}`;

/** What is asked, as the title over it says when it is open. */
function promptTitle(a: AnnouncementView): string {
  if (a.kind === 'permission') return '◇ Request · what it asks to do';
  if (a.kind === 'turn') return '◇ Report';
  return `◇ ${[ASKED_AS.question, oneLine(a.label)].filter(Boolean).join(' · ')}`;
}

/** A response in a line: its label, and what it means if Claude said. */
const responseText = (a: AnnouncementView, i: number): string => [a.options[i] ?? '', a.notes[i] ?? ''].map(oneLine).filter(Boolean).join(' · ');

/** What your own words are: once a turn ends, what to do next; else your answer. */
const spokenName = (a: AnnouncementView): string => (a.kind === 'turn' ? 'What to do next' : 'Your answer');

/** Words after `before`, quoted, and cut inside the quotes, marked "…", if the line is too short. */
const quoted = (before: string, words: string, room: number): string => `${before}“${fitLine(words, room - width(before) - width('“”'))}”`;

/** The row for your own words: to say them, until they are written down; then them, marked ● once
 * chosen, cut to the line. */
function spokenRow(a: AnnouncementView, words: string | null, chosen: boolean, room: number): string {
  if (words === null) return fitLine(`☆ ${a.kind === 'turn' ? 'Say what to do next' : 'Say your own answer'}`, room);
  return quoted(`${chosen ? '●' : '○'} ${spokenName(a)}: `, words, room);
}

/** What a tap on the row for your own words does: listens; with words there, chooses them (and
 * opens them, to be read in full); or, chosen, listens again. */
function spokenTap(words: string | null, chosen: boolean): string {
  if (words === null) return 'Tap: say it';
  return chosen ? 'Tap: say it again' : 'Tap: read it and choose it';
}

/** Seconds as a clock says them: "0:07". */
const clockOf = (seconds: number): string => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** The banner: what it is, and the project. */
const BANNER: Border = { width: 1, level: DIM, radius: 8, pad: 3 };
const BANNER_H = LINE + 2 * (BANNER.width + BANNER.pad) + 1;
const ASKED_Y = BANNER_H + 4;
/** Under the banner, the Steward's face, small, at the left; beside it, what is open. */
const ASKED_FACE_X = 4;
const OPEN_X = ASKED_FACE_X + SMALL_FACE[0] + 8;
const OPEN_W = SCREEN_W - OPEN_X;
/** One line along the foot: what the ring does. */
const FOOT_Y = SCREEN_H - ROW_H;
/** Open: a title line, then what is open in a scroll the glasses move themselves, framed bright,
 * down to the foot. */
const READING: Border = { width: 2, level: BRIGHT, radius: 10, pad: 3 };
const READ_Y = ASKED_Y + ROW_H + 2;
/** The width of a line in that scroll. */
const READ_ROOM = OPEN_W - 2 * (READING.width + READING.pad);
/** The list: what is asked, framed, in two lines; a row for each response; and Confirm, framed,
 * above the foot. A response open has the same two lines of what is asked above it. */
const PROMPT_FRAME: Border = { width: 1, level: DIM, radius: 10, pad: 3 };
const PROMPT_H = 2 * LINE + 2 * (PROMPT_FRAME.width + PROMPT_FRAME.pad);
const ROWS_Y = ASKED_Y + PROMPT_H + 4;
const CONFIRM_FRAME: Border = { width: 1, level: DIM, radius: 10, pad: 3 };
const CONFIRM_H = LINE + 2 * (CONFIRM_FRAME.width + CONFIRM_FRAME.pad) + 1;
const CONFIRM_Y = FOOT_Y - 4 - CONFIRM_H;
/** The most responses listed at once (AskUserQuestion has four at most); with more, they follow
 * the cursor. */
const RESPONSE_ROWS = Math.floor((CONFIRM_Y - ROWS_Y) / ROW_H);
/** A row's room after the cursor's; a response's, after its mark too, for its label and what it
 * means. */
const ROW_ROOM = OPEN_W - 2 * PAD - Math.max(width(POINTER), width(UNPOINTED));
const RESPONSE_ROOM = ROW_ROOM - Math.max(width('○ '), width('● '));
/** A response open: its title under what is asked, and its scroll under that. */
const RESPONSE_TITLE_Y = ROWS_Y;
const RESPONSE_READ_Y = RESPONSE_TITLE_Y + ROW_H + 2;
/** On the title's right while Claude waits on the answer. */
const CLAUDE_WAITS = '● Claude is waiting';

/** Whether a response's row shows all of it, its label and what it means: one that does not opens,
 * to be read in full, when it is chosen. */
export const responseWhole = (a: AnnouncementView, i: number): boolean => fitLine(responseText(a, i), RESPONSE_ROOM) === responseText(a, i);

/** Lines as one box's words, within the bytes the glasses take: cut, and marked "…", if need be. */
function withinBytes(lines: string[], w: number): string {
  if (bytesOf(lines.join('\n')) <= MOST_BYTES) return lines.join('\n');
  const kept: string[] = [];
  let bytes = 0;
  for (const line of lines) {
    const more = bytes + (kept.length ? 1 : 0) + bytesOf(line);
    if (more > MOST_BYTES - bytesOf('…')) break;
    kept.push(line);
    bytes = more;
  }
  const last = kept.pop() ?? '';
  // A line set in under a bullet stays set in.
  const indent = /^ */.exec(last)![0];
  return [...kept, `${indent}${fitLine(`${last.slice(indent.length)}…`, w - width(indent))}`].join('\n');
}

/** Lines in a scroll the glasses move a line a swipe, passing a swipe on only at its top or end:
 * from `x` to the right, from `y` down to the foot, framed bright, and cut to what the glasses take
 * in a box. The lines are given its width and how many are in view at once. Whether there are more
 * lines than it shows. */
function scrollBox(id: number, name: string, x: number, y: number, lines: (room: number, shown: number) => string[]): { box: TextBox; scrolls: boolean } {
  const box: TextBox = { id, name, x, y, w: SCREEN_W - x, h: FOOT_Y - 4 - y, content: '', border: READING, capture: true, scroll: true };
  const [w, h] = roomIn(box);
  const all = lines(w, linesIn(h));
  return { box: { ...box, content: withinBytes(all, w) }, scrolls: all.length > linesIn(h) };
}

/** A line with something at its left and something at its right: the right gets what the left
 * leaves, but at least a third, and the left is cut to what is left of that. */
function sides(left: string, right: string, room: number): string {
  if (!right) return fitLine(left, room);
  const gap = 3 * width(' ');
  const r = fitLine(right, Math.max(Math.floor(room / 3), room - width(left) - gap));
  return spread([fitLine(left, room - width(r) - gap), r], room);
}

/** The banner's line: what it is on the left (marked ◆), and where from on the right. */
const bannerLine = (what: string, from: string, room: number): string => sides(`◆ ${what}`, from, room);

/** The banner across the top of the page. */
function bannerBox(what: string, from: string): TextBox {
  const banner: TextBox = { id: 1, name: 'banner', x: 0, y: 0, w: SCREEN_W, h: BANNER_H, content: '', border: BANNER };
  return { ...banner, content: bannerLine(what, from, roomIn(banner)[0]) };
}

/** A Steward's face, small, at the left under the banner. */
const smallFace = (picture: Picture): ImageBox => ({ id: 2, name: 'face', x: ASKED_FACE_X, y: ASKED_Y, w: SMALL_FACE[0], h: SMALL_FACE[1], picture });

/** The line that says what is open, beside the face or under what is asked. */
const titleBox = (y: number, left: string, right: string, level: Level): TextBox => ({
  id: 4, name: 'title', x: OPEN_X, y, w: OPEN_W, h: ROW_H, content: sides(left, right, OPEN_W - 2 * PAD), level,
});

/** What the ring does, along the foot, dimmest; it takes the ring when nothing open does. */
const footBox = (hints: readonly (string | null)[], capture: boolean): TextBox => ({
  id: 6, name: 'foot', x: 0, y: FOOT_Y, w: SCREEN_W, h: ROW_H, content: spread(hints.filter((h): h is string => !!h), ROOM), level: FAINT,
  ...(capture && { capture: true }),
});

/** What a hold does: leaves the answer to the keyboard (with nothing to choose from, the only way
 * to answer); or, after a turn, which waits for nothing, carries on. */
function holdHint(a: AnnouncementView): string {
  if (!a.blocking) return 'Hold: carry on';
  return a.options.length ? 'Hold: at the keyboard' : 'Hold: answer at the keyboard';
}

/** What is asked, framed in two lines (cut, marked "…", if need be): on the list, marked when the
 * cursor is on it and brightest then; above a response open, as the list has it. */
function promptBox(a: AnnouncementView, on: boolean): TextBox {
  const box: TextBox = { id: 3, name: 'prompt', x: OPEN_X, y: ASKED_Y, w: OPEN_W, h: PROMPT_H, content: '', border: PROMPT_FRAME, level: on ? BRIGHT : SOFT };
  return { ...box, content: fitLines(`${on ? POINTER : ''}${promptLine(a)}`, roomIn(box)[0], 2) };
}

/** An item open, to be read in full. What is asked: its title beside the face, and the session's
 * words in the scroll. A response: what is asked above it, then its title (its place, its label,
 * and that it is chosen), then in the scroll what it means, and its label too if the title cut it.
 * Your own words, as a response is: their title, and them in full in the scroll. The scroll takes
 * the ring; a tap goes back to the list. */
function askedOpen(a: AnnouncementView, at: number, chosen: number | null, count: number, words: string | null): TextBox[] {
  const back = count ? (at === 0 && chosen === null ? 'Tap: to the responses' : 'Tap: back to the list') : null;
  if (at === 0) {
    const said = scrollBox(5, 'said', OPEN_X, READ_Y, (w) => fitLines(saidOf(a), w, EVERY_LINE).split('\n'));
    return [
      titleBox(ASKED_Y, promptTitle(a), a.blocking ? CLAUDE_WAITS : '', SOFT),
      said.box,
      footBox([said.scrolls ? '▲▼ scroll' : null, back, holdHint(a)], false),
    ];
  }
  const i = at - 1;
  if (i === spokenAt(a) && words !== null) {
    const title = titleBox(RESPONSE_TITLE_Y, `${chosen === i ? '●' : '○'} ${spokenName(a)}`, chosen === i ? 'chosen' : '', BRIGHT);
    const said = scrollBox(5, 'said', OPEN_X, RESPONSE_READ_Y, (w) => fitLines(`“${words}”`, w, EVERY_LINE).split('\n'));
    return [promptBox(a, false), title, said.box, footBox([said.scrolls ? '▲▼ scroll' : null, back, holdHint(a)], false)];
  }
  const label = oneLine(a.options[i] ?? '');
  const note = oneLine(a.notes[i] ?? '');
  const left = `${chosen === i ? '●' : '○'} Response ${at} of ${a.options.length} · ${label}`;
  const title = titleBox(RESPONSE_TITLE_Y, left, chosen === i ? 'chosen' : '', BRIGHT);
  const told = [...(note && title.content.startsWith(left) ? [] : [label]), ...(note ? [note] : [])];
  const said = scrollBox(5, 'said', OPEN_X, RESPONSE_READ_Y, (w) => told.flatMap((p) => fitLines(p, w, EVERY_LINE).split('\n')));
  return [promptBox(a, false), title, said.box, footBox([said.scrolls ? '▲▼ scroll' : null, back, holdHint(a)], false)];
}

/** The list: what is asked; a row for each response (its label and what it means, cut to the
 * line), then one for your own words when it offers them, each marked ● once chosen and a step
 * brighter than the rest; and Confirm, dim until a response is chosen, then saying which. The
 * cursor's line is marked and brightest. The rows follow the cursor, four at a time. The foot
 * takes the ring, since it never runs over and so passes every swipe on. */
function askedList(a: AnnouncementView, at: number, chosen: number | null, count: number, words: string | null): TextBox[] {
  const n = a.options.length;
  const shown = Math.min(count, RESPONSE_ROWS);
  const from = firstShown(count, clamp(at - 1, 0, count - 1), shown);
  const rows = Array.from({ length: shown }, (_, k): TextBox => {
    const i = from + k;
    const on = at === i + 1;
    const row = i < n ? `${chosen === i ? '●' : '○'} ${fitLine(responseText(a, i), RESPONSE_ROOM)}` : spokenRow(a, words, chosen === i, ROW_ROOM);
    return {
      id: 7 + k, name: `response${k + 1}`, x: OPEN_X, y: ROWS_Y + k * ROW_H, w: OPEN_W, h: ROW_H,
      content: `${on ? POINTER : UNPOINTED}${row}`,
      level: on ? BRIGHT : chosen === i ? SOFT : DIM,
    };
  });
  const onConfirm = at === count + 1;
  const confirm: TextBox = {
    id: 11, name: 'confirm', x: OPEN_X, y: CONFIRM_Y, w: OPEN_W, h: CONFIRM_H, content: '', border: CONFIRM_FRAME,
    level: onConfirm ? BRIGHT : chosen === null ? FAINT : SOFT,
  };
  const room = roomIn(confirm)[0] - width(POINTER);
  const confirming =
    chosen === null ? fitLine('□ Confirm · choose a response first', room)
    : chosen === n && words !== null ? quoted(`■ Confirm ${lowerFirst(spokenName(a))}: `, words, room)
    : fitLine(`■ Confirm response ${chosen + 1}: ${oneLine(a.options[chosen] ?? '')}`, room);
  const tap =
    at === 0 ? 'Tap: read it'
    : onConfirm ? (chosen === null ? null : 'Tap: send this response')
    : at - 1 === n ? spokenTap(words, chosen === n)
    : responseWhole(a, at - 1) ? 'Tap: choose it' : 'Tap: read it and choose it';
  return [
    promptBox(a, at === 0),
    ...rows,
    { ...confirm, content: `${onConfirm ? POINTER : UNPOINTED}${confirming}` },
    footBox(['▲▼ move', tap, holdHint(a)], true),
  ];
}

/** While listening: that it is, how loud you are heard lately (a mark lit for each twelfth), whether
 * that is you or only the quiet of a room, and how long you have spoken and have left. */
function listeningLines(h: Extract<Hearing, { stage: 'listening' }>): string[] {
  const lit = levelMarks(h.level);
  const left = Math.max(0, SPEAK_MOST_S - h.seconds);
  return [
    '● Listening… say it now',
    [...Array<string>(lit).fill('■'), ...Array<string>(LEVEL_MARKS - lit).fill('□')].join(' '),
    lit > QUIET_MARKS ? 'hearing you' : 'say something',
    `${clockOf(h.seconds)} · ${left} ${left === 1 ? 'second' : 'seconds'} left`,
  ];
}

/** Your own words being heard: what is asked above, as the list has it; under it, framed bright,
 * that the microphone is listening, how loud and for how long so far, that the words are being
 * written down, or why they could not be; and what the ring does. The same boxes throughout, so
 * each change while listening, and each step on, changes only words and brightness. */
function askedHearing(a: AnnouncementView, h: Hearing): TextBox[] {
  const box: TextBox = {
    id: 5, name: 'hearing', x: OPEN_X, y: ROWS_Y, w: OPEN_W, h: FOOT_Y - 4 - ROWS_Y, content: '', border: READING,
    level: h.stage === 'writing' ? SOFT : BRIGHT,
  };
  const [w] = roomIn(box);
  // Listening has four lines from the top of the frame; a line or two after it start a line down.
  const lines =
    h.stage === 'listening' ? listeningLines(h)
    : h.stage === 'writing' ? ['', '○ Writing it down…']
    : ['', ...fitLines(`○ ${upperFirst(oneLine(h.reason))}`, w, 2).split('\n')];
  const hints = h.stage === 'listening' ? ['Tap: done', 'Hold: cancel'] : h.stage === 'writing' ? ['One moment'] : ['Tap: try again', 'Hold: back to the list'];
  return [
    promptBox(a, false),
    { ...box, content: lines.map((line) => (line ? centred(fitLine(line, w), w) : '')).join('\n') },
    footBox(hints, true),
  ];
}

/** What a session needs from you: the banner (what it is, and the project), its Steward's face,
 * and the item the cursor is on open to read, the list, or your own words being heard. With
 * nothing to choose from, what it asks is all there is, open. */
export function announcementScreen({ announcement: a, cursor, chosen = null, open = false, mic = false, spoken = null, hearing = null }: Asked, t: ClientPack): Screen {
  const count = responseCount(a, mic);
  const at = clamp(cursor, 0, count + 1);
  const words = speaks(a, mic) && spoken ? oneLine(spoken) || null : null;
  const pick = chosen !== null && Number.isInteger(chosen) && chosen >= 0 && chosen < count && (chosen !== spokenAt(a) || words !== null) ? chosen : null;
  // Your own words open only once there are some.
  const opens = count === 0 || (open && at <= count && (at - 1 !== spokenAt(a) || words !== null));
  const shown = hearing && speaks(a, mic) ? askedHearing(a, hearing) : opens ? askedOpen(a, at, pick, count, words) : askedList(a, at, pick, count, words);
  return {
    texts: [bannerBox(a.heading, a.project), ...shown],
    images: [smallFace({ kind: 'sprite', sprite: a.face, size: 'small' })],
    art: artOf(t),
  };
}

/** The card a Steward arrives with, while the ring is still: framed, their face between their
 * realm's crest, what they come for, then who they are and from where. */
const BIG_FACE = SPRITE_SIZE.large;
const ARRIVAL_FRAME: Border = { width: 2, level: SOFT, radius: 14, pad: 0 };
const CREST = SPRITE_SIZE.crest;
const ARRIVAL_FACE_X = (SCREEN_W - BIG_FACE[0]) / 2;
const ARRIVAL_FACE_Y = 58;
/** Between the face and each crest. */
const CREST_GAP = 32;
const ARRIVAL_TEXT_X = 8;
const ARRIVAL_TEXT_Y = ARRIVAL_FACE_Y + BIG_FACE[1] + 10;

export function arrivalScreen(a: AnnouncementView, t: ClientPack): Screen {
  const w = SCREEN_W - 2 * ARRIVAL_TEXT_X;
  const room = w - 2 * PAD;
  const line = (text: string) => centred(fitLine(text, room), room);
  const crestY = ARRIVAL_FACE_Y + (BIG_FACE[1] - CREST[1]) / 2;
  const crest = { kind: 'sprite', sprite: a.crest, size: 'crest' } as const;
  return {
    texts: [
      { id: 1, name: 'frame', x: 4, y: 4, w: SCREEN_W - 8, h: SCREEN_H - 8, content: '', border: ARRIVAL_FRAME, frame: true },
      { id: 3, name: 'heading', x: ARRIVAL_TEXT_X, y: ARRIVAL_TEXT_Y, w, h: ROW_H, content: line(`◆ ${a.heading} ◆`), capture: true },
      { id: 4, name: 'who', x: ARRIVAL_TEXT_X, y: ARRIVAL_TEXT_Y + ROW_H, w, h: ROW_H, content: line([stewardName(a.office, a.steward), a.project].filter(Boolean).join(' · ')), level: SOFT },
    ],
    images: [
      { id: 5, name: 'left-crest', x: ARRIVAL_FACE_X - CREST_GAP - CREST[0], y: crestY, w: CREST[0], h: CREST[1], picture: crest },
      { id: 2, name: 'face', x: ARRIVAL_FACE_X, y: ARRIVAL_FACE_Y, w: BIG_FACE[0], h: BIG_FACE[1], picture: { kind: 'sprite', sprite: a.face, size: 'large' } },
      { id: 6, name: 'right-crest', x: ARRIVAL_FACE_X + BIG_FACE[0] + CREST_GAP, y: crestY, w: CREST[0], h: CREST[1], picture: crest },
    ],
    art: artOf(t),
  };
}

// ---------- what a session reported ----------

/** The report of the court's session, as it was when opened; which part of it the scroll holds
 * (the glasses take only so much in a box); and the time now. */
export interface ReportRead {
  session: SessionView;
  part: number;
  now: number;
}

const BULLET = '• ';
const UNDER_BULLET = spaces(width(BULLET));

/** Claude's reply as the glasses can show it: no code fences, no marks of markdown but a list's
 * (as a bullet), and never more than one empty line together. */
function readable(text: string): string {
  const lines = text
    .split('\n')
    .filter((line) => !/^\s*(```|~~~)/.test(line))
    .map((line) => line
      .replace(/^\s{0,3}(#{1,6}\s+|>\s?)/, '')
      .replace(/^\s*[-*+]\s+/, BULLET)
      .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
      .replace(/\*\*|__/g, '')
      .trimEnd());
  return drawable(lines.join('\n')).replace(/\n{3,}/g, '\n\n').trim();
}

/** A line of words broken to a scroll's width (the report's, unless it says); one that begins with
 * a bullet goes on under its words, not under the bullet. */
function scrollLines(line: string, room = READ_ROOM): string[] {
  if (!line.startsWith(BULLET)) return fitLines(line, room, EVERY_LINE).split('\n');
  return fitLines(line.slice(BULLET.length), room - width(BULLET), EVERY_LINE).split('\n').map((l, i) => `${i ? UNDER_BULLET : BULLET}${l}`);
}

/** Before Claude's whole reply, after the points. */
export const THE_REPLY = 'The reply';

/** That heading as a divider: between rules as wide as the report's scroll leaves them. */
export const REPLY_DIVIDER = ((): string => {
  const rule = '─'.repeat(Math.max(3, Math.floor((READ_ROOM - width(` ${THE_REPLY} `)) / 2 / width('─'))));
  return fitLine(`${rule} ${THE_REPLY} ${rule}`, READ_ROOM);
})();

/** The whole report, a line at a time as the scroll breaks it: its summary, its other points, then
 * Claude's whole reply under its divider (with none of those, how the work went). */
function reportLines(s: SessionView): string[] {
  const r = s.report;
  if (!r) return [];
  const summary = drawable(r.summary.trim());
  const reply = readable(r.text);
  const lines = [
    ...(summary ? scrollLines(summary) : []),
    ...reportPoints(r).filter((p) => p !== r.summary.trim()).flatMap((p) => scrollLines(`${BULLET}${drawable(p)}`)),
    ...(reply ? [REPLY_DIVIDER, ...reply.split('\n').flatMap((line) => scrollLines(line))] : []),
  ];
  return lines.length ? lines : [fitLine(doneLine(r), READ_ROOM)];
}

/** The last line of a part with another after it. */
const onTo = (next: number, of: number): string => `─── ▼ on to part ${next} of ${of} ───`;

/** The report in parts, each as much as the glasses take in a box. Each but the last ends saying
 * the next is on its way, and each after the first starts with the last line of the one before,
 * so the reader keeps their place. */
export function reportParts(s: SessionView): string[] {
  const lines = reportLines(s);
  // A part with another after it keeps room for the line that says so.
  const room = MOST_BYTES - 1 - bytesOf(onTo(99, 99));
  const parts: string[][] = [];
  for (let from = 0; ; ) {
    let to = from + 1;
    let bytes = bytesOf(lines[from] ?? '');
    while (to < lines.length && bytes + 1 + bytesOf(lines[to]!) <= MOST_BYTES) bytes += 1 + bytesOf(lines[to++]!);
    while (to < lines.length && to > from + 2 && bytes > room) bytes -= 1 + bytesOf(lines[--to]!);
    parts.push(lines.slice(from, to));
    if (to >= lines.length) break;
    from = to - 1;
  }
  return parts.map((p, i) => (i < parts.length - 1 ? [...p, onTo(i + 2, parts.length)] : p).join('\n'));
}

/** How long a finished piece of work took and the files it changed, as the title's right says it. */
function tookLine(r: ReportView): string {
  return [r.took ? duration(r.took) : '', r.files ? `${r.files} ${r.files === 1 ? 'file' : 'files'} changed` : ''].filter(Boolean).join(' · ');
}

/** The report of the court's session, read as what a session asks is: a banner with what it is and
 * the project (and, in parts, which part this is); the Steward's face; a title line, how long ago
 * the work was done, how long it took and the files it changed; the report in a scroll the glasses
 * move a line a swipe, framed bright (the swipe past its end brings the next part, if there is
 * one); and what the ring does. */
export function reportScreen({ session: s, part, now }: ReportRead, t: ClientPack): Screen {
  const parts = reportParts(s);
  const at = clamp(part, 0, parts.length - 1);
  const r = s.report;
  const from = [s.project, parts.length > 1 ? `part ${at + 1} of ${parts.length}` : ''].filter(Boolean).join(' · ');
  const report = scrollBox(5, 'report', OPEN_X, READ_Y, () => parts[at]!.split('\n'));
  return {
    texts: [
      bannerBox(t.lexicon.work.report, from),
      titleBox(ASKED_Y, r ? `◇ Done ${ago(now - r.at)}` : '◇ Done', r ? tookLine(r) : '', SOFT),
      report.box,
      footBox([parts.length > 1 || report.scrolls ? '▲▼ scroll' : null, 'Tap: back', t.lexicon.hold], false),
    ],
    images: [smallFace({ kind: 'sprite', sprite: s.face, size: 'small' })],
    art: artOf(t),
  };
}

// ---------- a Steward's report to court ----------

/** A plan's first line in a Steward's report: a mark for each step (■ done, ▶ under way, □ ahead)
 * and, at the right, which step it is on; with more steps than the line has room for, that alone. */
function planLine(p: PlanView, room: number): string {
  const done = clamp(p.done, 0, p.total);
  // Never more marks than a line could hold.
  const track = p.total <= room / width('■ ') ? Array.from({ length: p.total }, (_, i) => (i < done ? '■' : i === done ? '▶' : '□')).join(' ') : '';
  const at = lowerFirst(planWords(p));
  return track && width(`${track}   ${at}`) <= room ? spread([track, at], room) : fitLine(planWords(p), room);
}

const BEFORE = 'Before: ';

/** What a Steward's report says of its session, a line at a time at width `room`, `shown` of them in
 * view: with a plan, how far through it the session is and the step under way; what it is doing
 * now; then what it did before, the latest first, a line each, as many as are in view; then the
 * report's own words, `said`, so nothing it says is lost. Without a clock, not how long ago. */
function stewardLines(s: SessionView, said: string, now: number | undefined, room: number, shown: number): string[] {
  const wrapped = (text: string) => fitLines(text, room, EVERY_LINE).split('\n');
  const plan = s.plan?.total ? s.plan : null;
  const step = plan ? oneLine(plan.step) : '';
  const told = [...(plan ? [planLine(plan, room)] : []), ...(step ? wrapped(step) : []), ...wrapped(`○ Now: ${oneLine(sessionDoing(s))}`)];
  // The trail's latest is what it is doing now, while it works.
  const trail = (s.trail ?? []).filter((x, i) => (i > 0 || x.what !== s.activity) && oneLine(x.what));
  const before = trail.slice(0, Math.max(0, shown - told.length)).map((x, i) => {
    const lead = i ? '' : BEFORE;
    const when = now === undefined ? '' : ` · ${ago(now - x.at)}`;
    return `${lead}${fitLine(oneLine(x.what), room - width(lead) - width(when))}${when}`;
  });
  return [...told, ...before, ...wrapped(said)];
}

/** A Steward's report to court, read as what a session asks is, the court's interface cleared
 * away: a banner with what it is and the project; the Steward's face; their name, and how long
 * their session has been at work; in the scroll, which takes the ring and the swipes, how far
 * through its plan it is, what it is doing and what it did before, then their words, quoted; and
 * what the ring does, dimmest (a tap carries it on). With its session not known (a report kept
 * from before) or gone, the visitor's own portrait and name, no project, and their words alone. */
function stewardScreen(v: MainView, report: VisitorView, t: ClientPack): Screen {
  const lex = t.lexicon;
  const s = report.steward ? workOf(v.state).sessions.find((x) => x.id === report.steward) : undefined;
  const said = `“${oneLine(report.request.slice(0, SAID_MOST))}”`;
  const words = scrollBox(5, 'said', OPEN_X, READ_Y, (w, shown) => (s ? stewardLines(s, said, v.now, w, shown) : fitLines(said, w, EVERY_LINE).split('\n')));
  // The face the session sent, else the visitor's portrait from the theme's art.
  const face: Picture = { kind: 'sprite', sprite: s?.face.length ? s.face : portraitOf(t.art, report.look), size: 'small' };
  const tap = moves(v).tap === 'carry' ? [fill(lex.tap, { move: lex.carry })] : [];
  const busy = s ? atWork(s, v.now) : null;
  return {
    texts: [
      bannerBox(lex.work.report, s?.project ?? ''),
      titleBox(ASKED_Y, `◇ ${s ? stewardName(s.office, s.steward) : report.name}`, busy ? `at work ${busy}` : '', SOFT),
      words.box,
      footBox([words.scrolls ? '▲▼ scroll' : null, ...tap, lex.hold], false),
    ],
    images: [smallFace(face)],
    art: artOf(t),
  };
}

// ---------- the chronicle ----------

/** The chronicle's sections, each opened from its row of the contents: the major story (the one
 * under way, then a page of those completed), the stories under way and those ended (a page each),
 * the items held (one page, a cursor on them), and what the realm remembers. */
export type ChronicleSection = 'major' | 'stories' | 'ended' | 'items' | 'facts';

/** A row of the contents: the section it opens, at which of its pages; what it is, and where it
 * stands (at the right); and how bright it is when the cursor is not on it. */
export interface ContentsRow {
  section: ChronicleSection;
  page: number;
  what: string;
  stands: string;
  level: Level;
}

/** Where in the chronicle the screen is: its contents, the cursor on a row; or a section, at one of
 * its pages. On the items the page is the one the cursor is on, and `full` shows it in full. */
export interface ChronicleAt {
  row: number;
  section: ChronicleSection | null;
  page: number;
  full?: boolean;
}

/** Where the chronicle opens: its contents, the cursor on the first row. */
export const CONTENTS: ChronicleAt = { row: 0, section: null, page: 0 };

/** The chronicle as it was read when opened (null until it is, or if it could not be), why it
 * could not be read, and where in it the screen is. */
export interface ChronicleView extends ChronicleAt {
  chronicle: Chronicle | null;
  error: string | null;
}

const underWay = (c: Chronicle): StoryView[] => c.stories.filter((s) => !s.resolved);
const ended = (c: Chronicle): StoryView[] => c.stories.filter((s) => s.resolved);

/** The contents' row for the stories that have ended. */
const STORIES_TOLD = 'Stories told';

/** Where the major story under way stands: its chapter, or its finale once only that is left. */
const chapterAt = (m: MajorView): string => (m.chapter < m.chapters.length ? `chapter ${m.chapter + 1} of ${m.chapters.length}` : 'finale');

/** The contents: a row for the major story (the one under way, else those completed), one for each
 * story under way, then the stories ended, the items held and what is remembered; none for a part
 * with nothing in it. */
export function contentsRows(c: Chronicle, t: ClientPack): ContentsRow[] {
  const lex = t.lexicon;
  const rows: ContentsRow[] = [];
  if (c.major) rows.push({ section: 'major', page: 0, what: `◆ ${c.major.title.toUpperCase()}`, stands: chapterAt(c.major), level: SOFT });
  else if (c.majors.length) rows.push({ section: 'major', page: 0, what: `◇ ${lex.major.done_heading}`, stands: `${c.majors.length}`, level: DIM });
  underWay(c).forEach((s, page) => rows.push({ section: 'stories', page, what: `○ ${s.title}`, stands: `part ${s.part} of ${s.of}`, level: SOFT }));
  const told = ended(c).length;
  if (told) rows.push({ section: 'ended', page: 0, what: `■ ${STORIES_TOLD}`, stands: `${told}`, level: DIM });
  if (c.items.length) rows.push({ section: 'items', page: 0, what: `◆ ${lex.items_heading}`, stands: `${c.items.length} of ${LIMITS.items}`, level: SOFT });
  if (c.facts.length) rows.push({ section: 'facts', page: 0, what: `• ${lex.facts_heading}`, stands: `${c.facts.length}`, level: DIM });
  return rows;
}

/** How many pages a section has: on the items, how many are held (the places the cursor takes). */
export function sectionPages(c: Chronicle, section: ChronicleSection): number {
  switch (section) {
    case 'major':
      return (c.major ? 1 : 0) + (c.majors.length ? 1 : 0);
    case 'stories':
      return underWay(c).length;
    case 'ended':
      return ended(c).length;
    case 'items':
      return c.items.length;
    case 'facts':
      return c.facts.length ? 1 : 0;
  }
}

/** The row of the contents a section's page comes under: the last of the section's rows at or
 * before it (the first row if it has none). */
export function rowOf(rows: readonly ContentsRow[], section: ChronicleSection, page: number): number {
  let at = 0;
  rows.forEach((r, i) => {
    if (r.section === section && r.page <= page) at = i;
  });
  return at;
}

/** Every place in the chronicle: the contents, the cursor on each of its rows; then every page of
 * every section, and each item in full. */
export function chroniclePlaces(c: Chronicle | null, t: ClientPack): ChronicleAt[] {
  const rows = c ? contentsRows(c, t) : [];
  const contents = rows.length ? rows.map((_, row): ChronicleAt => ({ ...CONTENTS, row })) : [CONTENTS];
  const sections = [...new Set(rows.map((r) => r.section))].flatMap((section) =>
    Array.from({ length: sectionPages(c!, section) }, (_, page): ChronicleAt[] => {
      const at = { row: rowOf(rows, section, page), section, page };
      return section === 'items' ? [at, { ...at, full: true }] : [at];
    }).flat(),
  );
  return [...contents, ...sections];
}

/** A page of the chronicle: its boxes and pictures. */
type Page = Pick<Screen, 'texts' | 'images'>;

/** Under the banner, the page, down to the foot. */
const PAGE_Y = ASKED_Y;
const PAGE_H = FOOT_Y - 4 - PAGE_Y;
const TAP_CONTENTS = 'Tap: contents';
const HOLD_BACK = 'Hold: back';
/** A box of words framed thin and dim. */
const SCROLL: Border = { width: 1, level: DIM, radius: 10, pad: 4 };

/** What the ring does, along the foot, dimmest; the foot takes the gestures unless a scroll on the
 * page does. */
function chronicleFoot(hints: readonly (string | null)[], capture = true): TextBox {
  return {
    id: 8, name: 'foot', x: 0, y: FOOT_Y, w: SCREEN_W, h: ROW_H, content: spread(hints.filter((h): h is string => !!h), ROOM), level: FAINT,
    ...(capture && { capture: true }),
  };
}

/** The most rows the contents show at once: one for each part of the chronicle, two stories under
 * way among them. With more, they follow the cursor. */
const CONTENTS_ROWS = 6;

/** The contents: the banner (the chronicle, the reign and the best), a row for each part with where
 * it stands at its right, the cursor's marked and brightest; or, with nothing to show, why. */
function contentsPage(c: Chronicle | null, error: string | null, cursor: number, t: ClientPack): Page {
  const lex = t.lexicon;
  const rows = c && !error ? contentsRows(c, t) : [];
  const reign = c ? [`${lex.ruler} ${numeral(c.reign, lex.rulers_numeral)}`, ...(c.best > 0 ? [`${lex.best} ${c.best}`] : [])].join(' · ') : '';
  const said = error ? fill(lex.chronicle_error, { error }) : !c ? lex.chronicle_opening : rows.length ? '' : lex.no_stories;
  const at = clamp(cursor, 0, Math.max(rows.length - 1, 0));
  const from = firstShown(rows.length, at, CONTENTS_ROWS);
  const room = ROOM - width(POINTER);
  return {
    texts: [
      bannerBox(lex.chronicle, reign),
      ...rows.slice(from, from + CONTENTS_ROWS).map((r, i): TextBox => {
        const on = from + i === at;
        return {
          id: 2 + i, name: `row${i + 1}`, x: 0, y: PAGE_Y + i * ROW_H, w: SCREEN_W, h: ROW_H,
          content: `${on ? POINTER : UNPOINTED}${sides(r.what, r.stands, room)}`, level: on ? BRIGHT : r.level,
        };
      }),
      ...(said ? [{ id: 2, name: 'said', x: 0, y: PAGE_Y, w: SCREEN_W, h: PAGE_H, content: fitLines(said, ROOM, linesIn(PAGE_H)) }] : []),
      chronicleFoot(rows.length ? ['▲▼ choose', 'Tap: open', HOLD_BACK] : [HOLD_BACK]),
    ],
    images: [],
  };
}

/** The realm's emblem, left of the major story's track. */
const EMBLEM = SPRITE_SIZE.emblem;
const TRACK_X = PAD + EMBLEM[0] + 8;

/** How far the chapter under way has got: a mark for each story it needs, filled for each won
 * (when there are few enough to show), then in figures. */
function stepsWon(won: number, needed: number): string {
  const marks = needed > 0 && needed <= 6 ? `${'●'.repeat(clamp(won, 0, needed))}${'○'.repeat(clamp(needed - won, 0, needed))} ` : '';
  return `${marks}${won} of ${needed}`;
}

/** The major story under way: its title and chapter in the banner; the realm's emblem; then its
 * premise, dim, over its track: each chapter won and the ruler who won it, the one under way
 * (brightest, and how far it has got), those ahead (dim), and the finale. */
function majorPage(m: MajorView, t: ClientPack, more: boolean): Page {
  const lex = t.lexicon;
  const n = (k: number) => numeral(k, lex.rulers_numeral);
  const room = SCREEN_W - TRACK_X - 2 * PAD;
  const finale = upperFirst(lex.major.last);
  const going = m.chapter < m.chapters.length;
  const won = m.chapters.slice(0, m.chapter).map((ch, i) => sides(`■ ${n(i + 1)} · ${ch.title}`, ch.by !== null ? `${lex.ruler} ${n(ch.by)}` : '', room));
  const now = going ? [sides(`▶ ${n(m.chapter + 1)} · ${m.chapters[m.chapter]!.title}`, stepsWon(m.won, m.needed), room)] : [fitLine(`▶ ${finale}`, room)];
  const ahead = [...m.chapters.slice(m.chapter + 1).map((ch, i) => fitLine(`□ ${n(m.chapter + i + 2)} · ${ch.title}`, room)), ...(going ? [fitLine(`□ ${finale}`, room)] : [])];
  // The premise has what the track leaves, two lines at most.
  const most = clamp(linesIn(PAGE_H) - won.length - now.length - ahead.length, 0, 2);
  const premise = m.premise && most ? fitLines(m.premise, room, most).split('\n') : [];
  let y = PAGE_Y;
  const stacked = (id: number, name: string, lines: string[], level: Level): TextBox[] => {
    if (!lines.length) return [];
    const box: TextBox = { id, name, x: TRACK_X, y, w: SCREEN_W - TRACK_X, h: lines.length * LINE, content: lines.join('\n'), level };
    y += box.h;
    return [box];
  };
  return {
    texts: [
      bannerBox(m.title.toUpperCase(), chapterAt(m)),
      ...stacked(2, 'premise', premise, DIM),
      ...stacked(3, 'won', won, SOFT),
      ...stacked(4, 'now', now, BRIGHT),
      ...stacked(5, 'ahead', ahead, DIM),
      chronicleFoot([more ? '▲▼ pages' : null, TAP_CONTENTS, HOLD_BACK]),
    ],
    images: [{ id: 9, name: 'emblem', x: PAD, y: PAGE_Y + 4, w: EMBLEM[0], h: EMBLEM[1], picture: { kind: 'sprite', sprite: t.art.chrome.emblem, size: 'emblem' } }],
  };
}

/** The major stories completed, the newest first, each with what the line was called and how it
 * ended, in a scroll. */
function majorsDonePage(c: Chronicle, t: ClientPack, more: boolean): Page {
  const words = t.lexicon.major;
  const done = scrollBox(2, 'done', 0, PAGE_Y, (w) =>
    c.majors.flatMap((d) => scrollLines(`${BULLET}${fill(words.done, { title: d.title, epithet: d.epithet, ending: d.ending === 'won' ? words.ending_won : words.ending_costly })}`, w)),
  );
  return {
    texts: [bannerBox(words.done_heading, `${c.majors.length}`), done.box, chronicleFoot([done.scrolls ? '▲▼ scroll' : more ? '▲▼ pages' : null, TAP_CONTENTS, HOLD_BACK], false)],
    images: [],
  };
}

/** A story's premise, framed. */
const PREMISE: Border = { width: 1, level: DIM, radius: 10, pad: 2 };
/** What came of a decision is set in under it, as far as its words. */
const OUTCOME_X = width('▲ ');

/** A mark for each part done, and an empty one for each still to come, when there are few enough
 * to show. */
const partsDone = (done: number, of: number): string => (of > 0 && of <= 8 ? `${'■'.repeat(clamp(done, 0, of))}${'□'.repeat(clamp(of - done, 0, of))}` : '');

/** The theme's word for a story that has ended, as its line for one says it after the title. */
const endedWord = (t: ClientPack): string => fill(t.lexicon.story.ended, { title: '' }).replace(/^[\s·:;,.—–-]+|[\s·:;,.—–-]+$/g, '');

/** Names in a list: "A", "A and B", "A, B and C". */
const listed = (names: readonly string[]): string => (names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`);

/** An ended story's ending, framed bright, as a scroll is. */
const ENDING_FRAME: Border = READING;

/** Whether two sentences say the same, but for case, the spaces round them and a full stop. */
const sameSaid = (a: string, b: string): boolean => {
  const plain = (s: string) => s.trim().replace(/\.$/, '').trim().toLowerCase();
  return plain(a) === plain(b);
};

/** A story: its title in the banner, with how far it has got (or the theme's word for its end);
 * its premise, framed; the latest decision on it, dim, and what came of it under it; an ended
 * story's ending, framed bright (what came of the decision left to it when they say the same);
 * and who is in it, dim, along the bottom. */
function storyPage(s: StoryView, t: ClientPack, more: boolean): Page {
  const lex = t.lexicon;
  const stands = s.resolved ? `${endedWord(t)}  ${partsDone(s.of, s.of)}` : `part ${s.part} of ${s.of}  ${partsDone(s.part, s.of)}`;
  const inset = PREMISE.width + PREMISE.pad;
  const premiseRoom = SCREEN_W - 2 * inset;
  const premise = s.premise ? fitLines(`“${s.premise}”`, premiseRoom, 2) : '';
  const framed: TextBox[] = premise
    ? [{ id: 2, name: 'premise', x: 0, y: PAGE_Y, w: SCREEN_W, h: lineCount(premise, premiseRoom) * LINE + 2 * inset, content: premise, level: SOFT, border: PREMISE }]
    : [];
  const people: TextBox[] = s.people.length
    ? [{ id: 6, name: 'people', x: 0, y: PAGE_Y + PAGE_H - ROW_H, w: SCREEN_W, h: ROW_H, content: fitLine(`With ${listed(s.people)}`, ROOM), level: DIM }]
    : [];
  let y = PAGE_Y + (framed[0] ? framed[0].h + 4 : 0);
  const latest = s.entries.at(-1);
  const entry = latest
    ? `${latest.approved ? '▲' : '▼'} ${latest.approved ? lex.choice.approved : lex.choice.refused} · ${lex.ruler} ${numeral(latest.reign, lex.rulers_numeral)}, ${lowerFirst(lex.day)} ${latest.day}`
    : '';
  const ending = s.ending?.trim() ? `■ ${s.ending.trim()}` : '';
  // The ending's frame takes the room round its lines, and a gap above it.
  const endingInset = ENDING_FRAME.width + ENDING_FRAME.pad;
  const endingRoom = SCREEN_W - 2 * endingInset;
  const lines = Math.floor(((people[0]?.y ?? PAGE_Y + PAGE_H) - y - (ending ? 2 * endingInset + 4 : 0)) / LINE);
  // The ending is told once: what came of the last decision is left to it when they say the same.
  const outcome = latest?.outcome && !(s.ending && sameSaid(latest.outcome, s.ending)) ? upperFirst(latest.outcome) : '';
  const outcomeRoom = SCREEN_W - OUTCOME_X - 2 * PAD;
  // Under the entry, what came of it; an ended story's ending keeps two lines of what is left, and
  // what came of the decision at least one.
  const left = lines - (entry ? 1 : 0);
  const endingMost = ending ? Math.max(Math.min(lineCount(ending, endingRoom), 2, outcome ? left - 1 : left), 0) : 0;
  const outcomeMost = outcome ? left - endingMost : 0;
  const texts: TextBox[] = [bannerBox(s.title.toUpperCase(), stands), ...framed];
  const put = (id: number, name: string, x: number, content: string, room: number, level: Level) => {
    if (!content) return;
    const h = lineCount(content, room) * LINE;
    texts.push({ id, name, x, y, w: SCREEN_W - x, h, content, level });
    y += h;
  };
  put(3, 'entry', 0, entry && lines > 0 ? fitLine(entry, ROOM) : '', ROOM, DIM);
  put(4, 'outcome', OUTCOME_X, outcomeMost > 0 ? fitLines(outcome, outcomeRoom, outcomeMost) : '', outcomeRoom, BRIGHT);
  if (endingMost > 0) {
    const told = fitLines(ending, endingRoom, endingMost);
    texts.push({ id: 5, name: 'ending', x: 0, y: y + 4, w: SCREEN_W, h: lineCount(told, endingRoom) * LINE + 2 * endingInset, content: told, level: BRIGHT, border: ENDING_FRAME });
  }
  return { texts: [...texts, ...people, chronicleFoot([more ? '▲▼ pages' : null, TAP_CONTENTS, HOLD_BACK])], images: [] };
}

/** The items held, oldest first (the first is the one that goes when one more is won than can be
 * held): a row for each place, its icon then its name, the cursor's marked and brightest, and an
 * empty place saying so; beside them, framed, what the cursor's does. */
const LIST_W = 264;
const ICON = SPRITE_SIZE.icon;
const ICON_X = PAD;
const ITEM_X = ICON_X + ICON[0] + 4;
/** From one row to the next, and how far down its row the icon and the name are. */
const ITEM_PITCH = 46;
const ICON_DOWN = 2;
const NAME_DOWN = ICON_DOWN + (ICON[1] - ROW_H) / 2;
const DETAIL_X = LIST_W + 4;
/** With every place taken, the line above the foot says which item goes when the next is won. */
const NOTE_Y = FOOT_Y - 4 - ROW_H;
const ROOM_FOR_MORE = 'room for one more';

/** How an item works, by its kind: it steadies a meter, saves one meter (or any) from its end once
 * a reign, turns back a choice that would end the reign once a reign, or is only part of the story. */
type ItemSort = 'steady' | 'meter_ward' | 'ward' | 'second_wind' | 'keepsake';

function sortOf(kind: ItemKind): ItemSort {
  if (steadies(kind)) return 'steady';
  if (wards(kind)) return 'meter_ward';
  return kind === 'ward' || kind === 'second_wind' ? kind : 'keepsake';
}

/** How each sort of item works, in plain words, after the theme has said it in its own. */
function plainly(sort: ItemSort, t: ClientPack): string {
  switch (sort) {
    case 'steady':
      return `every ${ordinal(STEADY_EVERY)} ${t.lexicon.day.toLowerCase()}, it moves its bar a step back toward the middle`;
    case 'meter_ward':
      return 'when its bar reaches either end, it sets it back a step';
    case 'ward':
      return 'the first bar to reach either end is set back a step';
    case 'second_wind':
      return 'a choice that would leave a bar at its end is undone';
    case 'keepsake':
      return 'it does nothing more';
  }
}

/** What an item does: the theme's words, then how, plainly. */
const itemDoes = (i: ItemView, t: ClientPack): string => `${upperFirst(i.effect.trim().replace(/[.!?…]+$/, ''))}: ${plainly(sortOf(i.kind), t)}.`;

/** Where an item stands, in a few words: always at work; ready, or used (in the theme's words); or
 * part of the story. */
function itemState(i: ItemView, t: ClientPack): string {
  const sort = sortOf(i.kind);
  if (sort === 'steady') return '◆ always at work';
  if (sort === 'keepsake') return 'part of the story';
  return i.used ? `○ ${t.lexicon.item_used}` : '● ready';
}

/** The same as a sentence; one used is ready again for the next ruler. */
function itemStateSaid(i: ItemView, t: ClientPack): string {
  const sort = sortOf(i.kind);
  if (sort === 'steady') return 'It is always at work.';
  if (sort === 'keepsake') return 'It is part of the story.';
  const next = `the next ${t.lexicon.ruler.toLowerCase()}`;
  return i.used ? `${sentence(t.lexicon.item_used)} It is ready again for ${next}.` : `Ready. Once used, it is ready again for ${next}.`;
}

const isRare = (i: ItemView): boolean => (ITEM_TIERS.rare as readonly string[]).includes(i.kind);

/** An item's icon: that of the meter it looks after, or the theme's mark for an item. */
function itemIcon(i: ItemView, art: Art): readonly string[] {
  const meter = steadies(i.kind) ?? wards(i.kind);
  return meter ? art.meters[meter] : art.chrome.item;
}

function itemsPage(c: Chronicle, cursor: number, t: ClientPack): Page {
  const lex = t.lexicon;
  const items = c.items;
  const places = LIMITS.items;
  const at = clamp(cursor, 0, items.length - 1);
  const from = firstShown(items.length, at, places);
  const shown = items.slice(from, from + places);
  const rowY = (i: number) => PAGE_Y + i * ITEM_PITCH;
  const nameRoom = LIST_W - ITEM_X - 2 * PAD - width(POINTER);
  const full = items.length >= places;
  const detail: TextBox = { id: 6, name: 'detail', x: DETAIL_X, y: PAGE_Y, w: SCREEN_W - DETAIL_X, h: (full ? NOTE_Y - 4 : PAGE_Y + PAGE_H) - PAGE_Y, content: '', border: SCROLL };
  const [w, h] = roomIn(detail);
  const lines = linesIn(h);
  const item = items[at]!;
  const named = lineCount(fitLines(item.name, w, 2), w);
  // An empty place's mark where an icon would be, and its words where a name would start.
  const lead = spaces(ICON_X + (ICON[0] - width('□')) / 2 - PAD);
  const gap = spaces(ITEM_X + PAD + width(POINTER) - (ICON_X + (ICON[0] + width('□')) / 2), false);
  return {
    texts: [
      bannerBox(lex.items_heading, `${items.length} of ${places} held`),
      ...shown.map((it, i): TextBox => {
        const on = from + i === at;
        return {
          id: 2 + i, name: `item${i + 1}`, x: ITEM_X, y: rowY(i) + NAME_DOWN, w: LIST_W - ITEM_X, h: ROW_H,
          content: `${on ? POINTER : UNPOINTED}${fitLine(it.name, nameRoom)}`, level: on ? BRIGHT : SOFT,
        };
      }),
      ...Array.from({ length: places - shown.length }, (_, k): TextBox => {
        const i = shown.length + k;
        return { id: 2 + i, name: `place${i + 1}`, x: 0, y: rowY(i) + NAME_DOWN, w: LIST_W, h: ROW_H, content: `${lead}□${gap}${ROOM_FOR_MORE}`, level: FAINT };
      }),
      { ...detail, content: fitParts([[item.name, named], [itemDoes(item, t), lines - named - 1], [itemState(item, t), 1]], lines, w) },
      ...(full ? [{ id: 7, name: 'note', x: 0, y: NOTE_Y, w: SCREEN_W, h: ROW_H, content: fitLine(`The next ${lex.item.one} won takes the place of ${items[0]!.name}.`, ROOM), level: DIM }] : []),
      chronicleFoot([items.length > 1 ? '▲▼ choose' : null, 'Tap: open', 'Hold: contents']),
    ],
    images: shown.map((it, i): ImageBox => ({
      id: 9 + i, name: `icon${i + 1}`, x: ICON_X, y: rowY(i) + ICON_DOWN, w: ICON[0], h: ICON[1], picture: { kind: 'sprite', sprite: itemIcon(it, t.art), size: 'icon' },
    })),
  };
}

/** An item in full: its name in the banner (and that it is rare); its icon, large, in a column at
 * the left, and where it stands under it; and in a scroll the glasses move themselves, what it
 * does, where it stands, and its story. */
const BADGE = SPRITE_SIZE.badge;
const SIDE_W = 144;
const STATE_Y = PAGE_Y + BADGE[1] + 2;

function itemPage(i: ItemView, t: ClientPack): Page {
  const side = SIDE_W - 2 * PAD;
  const about = scrollBox(5, 'about', SIDE_W + 4, PAGE_Y, (w) => [itemDoes(i, t), itemStateSaid(i, t), ...(i.about ? [`“${i.about}”`] : [])].flatMap((p) => scrollLines(p, w)));
  return {
    texts: [
      bannerBox(i.name.toUpperCase(), isRare(i) ? 'rare' : ''),
      {
        id: 3, name: 'state', x: 0, y: STATE_Y, w: SIDE_W, h: FOOT_Y - 4 - STATE_Y, level: SOFT,
        content: fitLines(itemState(i, t), side, 2).split('\n').map((line) => centred(line, side)).join('\n'),
      },
      about.box,
      chronicleFoot([about.scrolls ? '▲▼ scroll' : null, `Tap: the ${t.lexicon.item.many}`, HOLD_BACK], false),
    ],
    images: [{ id: 2, name: 'icon', x: (SIDE_W - BADGE[0]) / 2, y: PAGE_Y, w: BADGE[0], h: BADGE[1], picture: { kind: 'sprite', sprite: itemIcon(i, t.art), size: 'badge' } }],
  };
}

/** What the realm remembers, the newest first, in a scroll. */
function factsPage(c: Chronicle, t: ClientPack): Page {
  const lex = t.lexicon;
  const facts = scrollBox(2, 'facts', 0, PAGE_Y, (w) => c.facts.flatMap((f) => scrollLines(`${BULLET}${f}`, w)));
  return {
    texts: [bannerBox(lex.facts_heading, `${c.facts.length}, newest first`), facts.box, chronicleFoot([facts.scrolls ? '▲▼ scroll' : null, TAP_CONTENTS, HOLD_BACK], false)],
    images: [],
  };
}

function sectionPage(c: Chronicle, section: ChronicleSection, page: number, full: boolean, t: ClientPack): Page {
  const more = sectionPages(c, section) > 1;
  switch (section) {
    case 'major':
      return c.major && page === 0 ? majorPage(c.major, t, more) : majorsDonePage(c, t, more);
    case 'stories':
      return storyPage(underWay(c)[page]!, t, more);
    case 'ended':
      return storyPage(ended(c)[page]!, t, more);
    case 'items':
      return full ? itemPage(c.items[page]!, t) : itemsPage(c, page, t);
    case 'facts':
      return factsPage(c, t);
  }
}

/** The chronicle where the screen is in it: a section's page, or its contents (which also say when
 * it is being read, could not be, or has nothing in it yet). */
export function chronicleScreen(v: ChronicleView, t: ClientPack): Screen {
  const c = v.error ? null : v.chronicle;
  const pages = c && v.section ? sectionPages(c, v.section) : 0;
  const page = clamp(v.page, 0, Math.max(pages - 1, 0));
  const shown = c && v.section && pages ? sectionPage(c, v.section, page, !!v.full, t) : contentsPage(c, v.error, v.row, t);
  return { ...shown, art: artOf(t) };
}
