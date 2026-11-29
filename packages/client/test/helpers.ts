// What the client's tests share: theme packs as the server sends them (every built-in theme, the
// fantasy, the starship, the ashen, the crawl and the neon, and the stub of nonsense words), and a
// state, a visitor, an item, a chronicle, a session, its report and what a session asks made to
// order, in the wire's shapes.

import { join, resolve } from 'node:path';
import {
  formatError,
  itemText,
  type AnnouncementView,
  type Chronicle,
  type ClientPack,
  type ItemKind,
  type ItemView,
  type LastView,
  type ReportView,
  type SessionView,
  type State,
  type VisitorView,
} from '@steward/engine';
import { clientPack, loadTheme, themeHash } from '@steward/server';

const ROOT = resolve(import.meta.dirname, '..', '..', '..');

function pack(dir: string): ClientPack {
  const r = loadTheme(dir);
  if (!r.theme) throw new Error(`the theme in ${dir} does not load:\n${r.errors.map(formatError).join('\n')}`);
  const p = clientPack(r.theme, themeHash(r.theme));
  if (!p) throw new Error(`the theme in ${dir} has no art`);
  return p;
}

export const FANTASY = pack(join(ROOT, 'themes', 'fantasy'));
export const STARSHIP = pack(join(ROOT, 'themes', 'starship'));
export const ASHEN = pack(join(ROOT, 'themes', 'ashen'));
export const CRAWL = pack(join(ROOT, 'themes', 'crawl'));
export const NEON = pack(join(ROOT, 'themes', 'neon'));
export const STUB = pack(join(ROOT, 'packages', 'engine', 'test', 'fixtures', 'stub'));
export const PACKS = [FANTASY, STARSHIP, ASHEN, CRAWL, NEON, STUB] as const;

export const LONG = 'Majesty, '.padEnd(900, 'the river spirits demand a festival of lanterns, and the fishermen beg you not to anger them, ');

export function visitor(over: Partial<VisitorView> = {}): VisitorView {
  return {
    id: 'v7',
    kind: 'petition',
    name: 'Baroness Aria Moonwhisper',
    request: 'Majesty, let the alchemists wake the clay giant under the keep: it could carry stone for the new walls all winter.',
    look: 'wizard',
    written: true,
    story: null,
    stakes: null,
    approve: ['wealth', 'magic'],
    refuse: ['people'],
    major: null,
    steward: null,
    ...over,
  };
}

/** What the last decision did, changed by `over`. */
export function last(over: Partial<LastView> = {}): LastView {
  return { visitor: 'v6', effect: { wealth: -1, magic: 2 }, outcome: 'The granaries swell and the people cheer.', approved: true, gift: null, saved: null, reprieved: null, major: null, ...over };
}

/** An item held, as the server tells it under `theme`: what it does in that theme's words. */
export function item(kind: ItemKind, over: Partial<ItemView> = {}, theme: ClientPack = FANTASY): ItemView {
  return { name: 'Amulet of the Deep', about: "Raised from the drowned bell's tower.", kind, effect: itemText(theme, kind), used: false, ...over };
}

/** The state under the fantasy theme (or `theme`), changed by `over`. */
export function state(over: Partial<State> = {}, theme: ClientPack = FANTASY): State {
  return {
    rev: 100,
    theme: { id: theme.id, hash: theme.hash },
    difficulty: 'normal',
    reign: 3,
    day: 12,
    best: 30,
    max: 10,
    meters: { wealth: 2, people: 6, power: 5, magic: 9 },
    over: false,
    end: null,
    waiting: false,
    visitor: visitor({ look: theme.looks.includes('wizard') ? 'wizard' : theme.looks[0]! }),
    last: last(),
    items: [item('ward', {}, theme)],
    legacy: null,
    work: { sessions: [], court: null, announcement: null },
    ...over,
  };
}

/** A Steward's face, and their realm's crest, as the server sends them: the fantasy's elder and emblem. */
export const FACE = [...FANTASY.art.portraits.elder!];
export const CREST = [...FANTASY.art.chrome.emblem];

/** A session at work, changed by `over`. */
export function session(over: Partial<SessionView> = {}): SessionView {
  return {
    id: 's1',
    project: 'notes-app',
    title: 'Fix the sign-up form',
    theme: 'fantasy',
    realm: '',
    status: 'working',
    activity: 'running the tests',
    steward: 'Aldric',
    office: 'Steward',
    face: FACE,
    retired: false,
    since: 0,
    plan: null,
    trail: [],
    report: null,
    at: 1000,
    ...over,
  };
}

/** What a session reported on finishing, unseen, changed by `over`: at 10 minutes in, after 6. */
export function report(over: Partial<ReportView> = {}): ReportView {
  return {
    at: 600_000,
    took: 360_000,
    files: 3,
    summary: 'The sign-up form checks email addresses.',
    points: ['Added 4 tests for it; all 58 pass.', 'Asks you: should a bad address block sign-up?'],
    text: 'The sign-up form checks email addresses.\n\n- Added 4 tests for it; all 58 pass.\n- Asks you: should a bad address block sign-up?',
    seen: false,
    ...over,
  };
}

/** What a session asks of you, changed by `over`: a question with a label and three options, the
 * second with a note, which it waits on. */
export function announcement(over: Partial<AnnouncementView> = {}): AnnouncementView {
  return {
    id: 'a1',
    session: 's1',
    project: 'notes-app',
    steward: 'Aldric',
    office: 'Steward',
    face: FACE,
    crest: CREST,
    kind: 'question',
    heading: 'THE STEWARD SEEKS AN AUDIENCE',
    label: 'Cache',
    text: 'Which database should the cache use?',
    options: ['Redis', 'SQLite', 'Keep it in memory'],
    notes: ['', 'One file, nothing else to run', ''],
    blocking: true,
    speak: false,
    ...over,
  };
}

/** The chronicle under the fantasy theme (or `theme`), changed by `over`. */
export function chronicle(over: Partial<Chronicle> = {}, theme: ClientPack = FANTASY): Chronicle {
  return {
    reign: 3,
    best: 30,
    stories: [
      {
        title: 'The Drowned Bell',
        premise: 'A bell rings beneath the lake at night, and the fishermen will not sail.',
        people: ['Brother Ansel', 'the lake'],
        part: 2,
        of: 4,
        resolved: false,
        ending: null,
        entries: [
          { reign: 2, day: 4, asked: 'Brother Ansel asked: send divers.', approved: true, outcome: 'Divers went down and came back pale.' },
          { reign: 3, day: 2, asked: 'Diver Meg asked: more rope.', approved: false, outcome: 'Meg went down anyway, with half the rope.' },
        ],
      },
      {
        title: 'The Glass Orchard',
        premise: "Trees of glass grow overnight on the king's road.",
        people: ['Old Meg'],
        part: 4,
        of: 4,
        resolved: true,
        ending: 'The orchard was sold to the glaziers, and the road reopened.',
        entries: [{ reign: 1, day: 9, asked: 'Old Meg asked: let it grow.', approved: false, outcome: 'The orchard was sold to the glaziers.' }],
      },
    ],
    items: [item('steady_magic', { name: 'Moonwell Chalice', about: 'Raised from the lake.' }, theme)],
    facts: ['The lake bell rang.', 'The 2nd ruler stepped down after 14 days.', LONG],
    major: null,
    majors: [],
    ...over,
  };
}

/** Lets pending promise callbacks and timers at 0 run. */
export async function flush(): Promise<void> {
  for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0));
}
