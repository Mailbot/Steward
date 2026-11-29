// The leak test. Every prompt and every screen built under one theme holds no word of another, for
// each pair of the built-in themes and the stub of nonsense words, both ways. A theme's words are
// what it shows the player or tells the model about its setting, so a setting word left in the
// engine or the client turns up here as some other theme's word. The sources of the engine, the art
// and the client hold no setting word either.

import { readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CONTENTS, announcementScreen, arrivalScreen, chroniclePlaces, chronicleScreen, mainScreen, reactionScreen, reportScreen, sessionsScreen, type Hearing, type Screen } from '../../client/src/screens.ts';
import { clientPack, loadTheme, themeHash } from '../../server/src/themes.ts';
import {
  ITEM_KINDS,
  METERS,
  bookOutline,
  buildRequest,
  chapterRole,
  chronicleView,
  decide,
  fill,
  finaleVisitor,
  formatError,
  keystoneVisitor,
  newRealm,
  outlineRequest,
  seededRng,
  stateView,
  succeed,
  takeOutline,
  type Draft,
  type Last,
  type MajorStep,
  type RealmState,
  type SessionView,
  type State,
  type ClientPack,
  type Theme,
  type VisitorKind,
} from '../src/index.ts';
import { stubTheme, visitor as made } from './helpers.ts';

/** A visitor made to order, named in plain test text that no theme uses. */
const visitor = (over: Parameters<typeof made>[0] = {}) => made({ name: 'Wenna', ...over });

const THEMES_DIR = resolve(import.meta.dirname, '..', '..', '..', 'themes');

function load(dir: string): Theme {
  const r = loadTheme(dir);
  if (!r.theme) throw new Error(r.errors.map(formatError).join('\n'));
  return r.theme;
}

/** Every built-in theme, and the stub. */
const THEMES: Theme[] = [
  ...readdirSync(THEMES_DIR, { withFileTypes: true })
    .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
    .map((d) => load(join(THEMES_DIR, d.name))),
  stubTheme(),
];
const theme = (id: string): Theme => THEMES.find((t) => t.id === id)!;

/** Plain English that carries no setting. */
const COMMON = new Set(
  'the and for you not one who its are was has had all any out off new old own way few but can did get got him his her how may now our she too two use yes yet why let put see set say ago your with that this from have they them their there were been into over more some than then also each only very just like much many such here where which while would could should about after before every never other these those under what when will make made does done well something keeps four trade far sent long ask asked comes holds must name names keep went told win wins someone found first last leaves says below toward cost exactly problem start step called worth voice none already end order heart finish thing whose past touch because else most working asking waiting closed option asks choose answer answers tap hold open carry moved files changed read held takes ready work again always reach nothing leave used room rare pages once chosen down try heard listening left hearing'.split(' '),
);

/** Words for the game itself, which the engine's prompts and the screens use under every theme:
 * the major story's among them, the fields of its outline, and a meter's bar. */
const NEUTRAL = new Set(
  'story stories part begin begins approve approved refuse refused remembers people news climax next back later ends major chapter chapters finale outline brief opening epithet keystone relic serves costly won kind bar'.split(' '),
);

const words = (text: string): string[] => text.toLowerCase().match(/[a-z]+(?:_[a-z0-9]+)*/g)?.filter((w) => w.length >= 3) ?? [];

/** What a text shows: its {placeholders} name what fills them, and are not words anyone reads. */
const shown = (text: string): string => text.replace(/\{[A-Za-z_][A-Za-z0-9_]*\}/g, ' ');

function strings(v: unknown): string[] {
  if (typeof v === 'string') return [v];
  if (Array.isArray(v)) return v.flatMap(strings);
  if (typeof v === 'object' && v !== null) return Object.values(v).flatMap(strings);
  return [];
}

/** The words of these texts, a token's parts too ("salt_charter": salt_charter, salt, charter). */
const wordsOf = (texts: string[]): Set<string> => new Set(texts.map(shown).flatMap((s) => [...words(s), ...words(s.replace(/_/g, ' '))]));

/** A theme's words: everything it shows the player or tells the model about its setting. Left out
 * are its id and how a visitor is to be written (prompt.voice, any task templates), which are
 * instructions rather than setting. */
function vocabulary(t: Theme): Set<string> {
  const { world, herald, cast, hooks, gifts, not_people, fallback, epics } = t.prompt;
  return wordsOf(strings([t.name, t.lexicon, t.meters, t.items, t.looks, t.news_look, t.dilemmas, t.book_outcome, t.major_book, world, herald, cast, hooks, gifts, not_people, fallback, epics]));
}

/** The words of `from` that must not turn up under `into`: all of them but those `into` uses
 * itself, plain English and the game's own. */
function leakWords(from: Theme, into: Theme): Set<string> {
  const mine = wordsOf(strings({ ...into, art: null }));
  return new Set([...vocabulary(from)].filter((w) => !mine.has(w) && !COMMON.has(w) && !NEUTRAL.has(w)));
}

/** A realm under `theme` with everything a prompt or a screen can mention: facts, an item, stories
 * under way and ended, past reigns, a last decision. Every word in it is the theme's or plain test
 * text. */
function busyRealm(t: Theme): RealmState {
  let s = newRealm();
  const play = (over: Parameters<typeof visitor>[0], approve = true) => {
    s.reign.current = visitor({ id: `v${s.world.tick}`, look: t.looks[0]!, ...over });
    s = decide(s, approve, t).state;
  };
  play({ kind: 'seed', slot: 'D07', title: 'The Spoon', premise: 'A spoon hums in a drawer.', about: ['Wenna'], remember: 'Wenna owes a debt.' });
  play({ kind: 'seed', slot: 'D09', title: 'The Lamp', premise: 'A lamp glows blue.', about: ['Odo'] });
  const [bell] = s.world.stories;
  for (const part of [2, 3, 4]) play({ kind: 'story', slot: 'D11', storyId: bell!.id, part, gift: part === 4 ? 'approve' : 'none', giftName: part === 4 ? 'Blue Cup' : null, giftKind: 'ward' }, part !== 3);
  s = succeed(s, t);
  play({ slot: 'D01' });
  return s;
}

/** The busy realm with the theme's own major story under way: announced, its first chapter won by
 * its keystone under the 2nd ruler, a chapter story begun for the second, and one before it
 * completed. Every word in it is the theme's or plain test text. */
function majorRealm(t: Theme): RealmState {
  let s = takeOutline(busyRealm(t), bookOutline(t, newRealm().world), t);
  const next = (v: Draft & { id?: string }, approve = true) => {
    // From the middle each time, so no decision here ends the reign.
    s.reign.meters = { wealth: 5, people: 5, power: 5, magic: 5 };
    s.reign.current = { id: `v${s.world.tick}m`, ...v };
    s = decide(s, approve, t).state;
  };
  const herald = s.queue.ahead.herald!;
  delete s.queue.ahead.herald;
  next(herald);
  for (let i = 0; i < 2; i++) next(keystoneVisitor(t, s.world.major!), s.world.major!.outline.chapters[0]!.keystone.serves === 'approve');
  next(visitor({ kind: 'seed', look: t.looks[0]!, slot: 'D02', title: 'The Kettle', premise: 'A kettle whistles alone.', about: ['Quill'], major: chapterRole(s.world)! }));
  const m = s.world.major!.outline;
  s.world.majors.push({ title: m.title, epithet: m.epithet, ending: 'costly', reign: 1, tick: 0, book: m.book });
  return s;
}

/** Every request the model is sent under `t`: each kind of visitor, a story at each turn, and with
 * a major story under way, its outline, a chapter story at each turn, and news. */
function prompts(t: Theme): [string, string][] {
  const s = busyRealm(t);
  const lamp = s.world.stories.find((st) => !st.resolved)!;
  const bell = s.world.stories.find((st) => st.resolved)!;
  const at = (part: number) => ({ ...lamp, part });
  const m = majorRealm(t);
  const kettle = m.world.stories.find((st) => st.major)!;
  const chapter = (part: number) => ({ ...kettle, part });
  const cases: [string, VisitorKind, Parameters<typeof buildRequest>[2]][] = [
    ['chapter seed', 'seed', { world: m.world, reign: m.reign, avoid: [] }],
    ['chapter story part 2', 'story', { world: m.world, reign: m.reign, story: chapter(2), avoid: [] }],
    ['chapter story part 3', 'story', { world: m.world, reign: m.reign, story: chapter(3), avoid: [] }],
    ['chapter climax', 'story', { world: m.world, reign: m.reign, story: chapter(4), avoid: [] }],
    ['news of a major story', 'news', { world: m.world, reign: m.reign, avoid: [] }],
    ['petition', 'petition', { world: s.world, reign: s.reign, avoid: [] }],
    ['seed', 'seed', { world: s.world, reign: s.reign, avoid: [] }],
    ['story part 2', 'story', { world: s.world, reign: s.reign, story: at(2), avoid: [] }],
    ['story part 3', 'story', { world: s.world, reign: s.reign, story: at(3), avoid: [] }],
    ['climax', 'story', { world: s.world, reign: s.reign, story: at(4), avoid: [] }],
    ['echo', 'echo', { world: s.world, reign: s.reign, story: bell, past: bell.entries[0], avoid: [] }],
    ['news', 'news', { world: s.world, reign: s.reign, avoid: [] }],
    // What each kind of item does, as the model is told it.
    ...ITEM_KINDS.flatMap((gift): [string, VisitorKind, Parameters<typeof buildRequest>[2]][] => [
      [`climax winning ${gift}`, 'story', { world: s.world, reign: s.reign, story: at(4), avoid: [], gift }],
      [`echo winning ${gift}`, 'echo', { world: s.world, reign: s.reign, story: bell, past: bell.entries[0], avoid: [], gift }],
    ]),
  ];
  const text = (req: ReturnType<typeof buildRequest>) => `${req.system}\n${req.user}\n${JSON.stringify(req.schema)}`;
  return [
    ...cases.map(([label, kind, ctx]): [string, string] => [`prompt: ${label}`, text(buildRequest(t, kind, ctx, seededRng(11)))]),
    // Each of the theme's epics, offered for an outline.
    ...t.prompt.epics.map((_, i): [string, string] => [`prompt: outline ${i + 1}`, text(outlineRequest(t, { world: m.world, reign: m.reign }, () => (i + 0.5) / t.prompt.epics.length))]),
  ];
}

/** Every screen a client draws under `t`: each kind of visitor, no one yet, opening, out of reach,
 * each end of a reign; what came of an answer (approved, refused, an item won, a meter saved, a
 * choice turned back, a story begun and ended); and every page of the chronicle, each item in
 * full, with an item of every kind, each once-a-ruler one spent, and again with four held, none
 * spent. */
/** The sessions page; the main screen with the bubble from the open court's session at work, on
 * its plan, and done, and the report it opens; a Steward's report to court, its session known or
 * not; an announcement of each kind, open, on its list and with a response chosen, with its
 * Steward arriving first; and a question and a turn's end answered in your own words: offered,
 * listened for, written down or not, then chosen, open and on Confirm; under `t`, with plain test
 * words for the work. */
function workScreens(t: Theme, pack: ClientPack): [string, Screen][] {
  const session: SessionView = { id: 's1', project: 'spoons', title: 'Polish the spoons', theme: t.id, realm: t.name, office: t.lexicon.work.steward, face: ['#.', '.#'], status: 'working' as const, activity: 'polishing', steward: t.stewards[0]!, retired: false, at: 1, since: 1, plan: null, trail: [{ what: 'polishing', at: 1 }, { what: 'polishing the spoons', at: 1 }], report: null };
  const work = { sessions: [session, { ...session, id: 's2', retired: true, status: 'ended' as const }], court: 's1', announcement: null };
  const realm = busyRealm(t);
  realm.reign.current = visitor({ id: 'vW', look: t.looks[0]! });
  const played = stateView(realm, t, { id: t.id, hash: pack.hash }, 1);
  const report = { at: 1, took: 360_000, files: 3, summary: 'Polished the spoons.', points: ['Spoons polished.', 'One spoon bent.'], text: 'Polished the spoons.\n\n- Spoons polished.\n- One spoon bent.', seen: false };
  const court = (over: Partial<SessionView>): State => ({ ...played, work: { sessions: [{ ...session, ...over }], court: 's1', announcement: null } });
  const done = { ...session, status: 'waiting' as const, activity: '', report };
  const ask = (kind: 'question' | 'permission' | 'turn', options: string[]) => ({ id: 'a1', session: 's1', project: 'spoons', steward: session.steward, office: t.lexicon.work.steward, face: ['#.', '.#'], crest: ['##'], kind, label: 'Spoons', notes: options.map(() => 'Shiny'), heading: kind === 'turn' ? t.lexicon.work.report : kind === 'permission' ? t.lexicon.work.leave : t.lexicon.work.audience, text: 'Which spoon first?', options, blocking: kind !== 'turn', speak: false });
  const w = t.lexicon.work;
  const lengthy = { ...ask('question', ['Option one', 'Option two', 'Option four']), text: 'Which spoon first, the bent one or the other one? '.repeat(14) };
  const long = { ...done, report: { ...report, text: 'Polished the spoons, one by one, and then the next. '.repeat(40) } };
  // To be answered in your own words, with a microphone to hear them: a question, and a turn's end.
  const speaking = (kind: 'question' | 'turn') => ({ ...ask(kind, kind === 'turn' ? [w.carry, w.done] : ['Option one', 'Option two']), speak: true });
  const yours = (kind: 'question' | 'turn', over: Omit<Parameters<typeof announcementScreen>[0], 'announcement'>) => announcementScreen({ announcement: speaking(kind), mic: true, ...over }, pack);
  const spoken = 'Polish the bent spoon first';
  const hearings: Hearing[] = [{ stage: 'listening', seconds: 7, level: 0 }, { stage: 'listening', seconds: 8, level: 0.6 }, { stage: 'writing' }, { stage: 'failed', reason: 'nothing was heard' }];
  // A Steward's report to court, as the server brings it: from the session it names, or from one
  // not known (kept from before) or gone.
  const reported = (from: string, over: Partial<SessionView> = {}): State => {
    const r = structuredClone(realm);
    r.reign.current = visitor({ id: 'vR', kind: 'news', look: t.news_look, name: `${w.steward} ${session.steward}`, request: fill(w.news, { name: session.steward, steward: w.steward, activity: 'polishing' }), written: false, steward: from });
    return { ...stateView(r, t, { id: t.id, hash: pack.hash }, 1), work: { sessions: [{ ...session, ...over }], court: 's1', announcement: null } };
  };
  return [
    ['sessions', sessionsScreen({ work, cursor: 0 }, pack)],
    ['no sessions', sessionsScreen({ work: { sessions: [], court: null, announcement: null }, cursor: 0 }, pack)],
    ['sessions, the chronicle chosen', sessionsScreen({ work, cursor: 2 }, pack)],
    ['the bubble, at work', mainScreen({ state: court({}), error: null, now: 300_000 }, pack)],
    ['the bubble, on its plan', mainScreen({ state: court({ plan: { done: 2, total: 5, step: 'Polish the spoons' } }), error: null, now: 300_000 }, pack)],
    ['the bubble, waiting on you', mainScreen({ state: court({ status: 'waiting', activity: '' }), error: null, now: 300_000 }, pack)],
    ['the bubble, done', mainScreen({ state: court(done), error: null, now: 300_000 }, pack)],
    ['the report', reportScreen({ session: done, part: 0, now: 300_000 }, pack)],
    ["a Steward's report to court", mainScreen({ state: reported('s1'), error: null, now: 300_000 }, pack)],
    ["a Steward's report to court, its session not known", mainScreen({ state: reported(''), error: null, now: 300_000 }, pack)],
    ["a Steward's report to court, its session on its plan", mainScreen({ state: reported('s1', { plan: { done: 2, total: 5, step: 'Polish the spoons' } }), error: null, now: 300_000 }, pack)],
    ...[0, 1].map((part): [string, Screen] => [`a long report, part ${part + 1}`, reportScreen({ session: long, part, now: 300_000 }, pack)]),
    ['more sessions than rows', sessionsScreen({ work: { sessions: Array.from({ length: 7 }, (_, i) => ({ ...session, id: `s${i}`, at: i })), court: 's1', announcement: null }, cursor: 2 }, pack)],
    ['a long question, open', announcementScreen({ announcement: lengthy, cursor: 0, open: true }, pack)],
    ['a question, its list', announcementScreen({ announcement: ask('question', ['Option one', 'Option two']), cursor: 0 }, pack)],
    ['a question, a response on the cursor', announcementScreen({ announcement: ask('question', ['Option one', 'Option two']), cursor: 1 }, pack)],
    ['a question, a response chosen and open', announcementScreen({ announcement: ask('question', ['Option one', 'Option two']), cursor: 2, chosen: 1, open: true }, pack)],
    ['a question, its response chosen, on Confirm', announcementScreen({ announcement: ask('question', ['Option one', 'Option two']), cursor: 3, chosen: 1 }, pack)],
    ['a question, nothing chosen, on Confirm', announcementScreen({ announcement: ask('question', ['Option one', 'Option two']), cursor: 3 }, pack)],
    ['leave asked', announcementScreen({ announcement: ask('permission', [w.allow, w.deny]), cursor: 0, open: true }, pack)],
    ['leave asked, its list', announcementScreen({ announcement: ask('permission', [w.allow, w.deny]), cursor: 0 }, pack)],
    ['leave granted, on Confirm', announcementScreen({ announcement: ask('permission', [w.allow, w.deny]), cursor: 3, chosen: 0 }, pack)],
    ['a turn reported', announcementScreen({ announcement: ask('turn', [w.carry, w.done]), cursor: 0, open: true }, pack)],
    ['a turn reported, its list', announcementScreen({ announcement: { ...ask('turn', [w.carry, w.done]), notes: ['', w.ending] }, cursor: 2 }, pack)],
    ['a turn reported, the work done chosen and open', announcementScreen({ announcement: { ...ask('turn', [w.carry, w.done]), notes: ['', w.ending] }, cursor: 2, chosen: 1, open: true }, pack)],
    ['a turn reported, the work done chosen, on Confirm', announcementScreen({ announcement: { ...ask('turn', [w.carry, w.done]), notes: ['', w.ending] }, cursor: 3, chosen: 1 }, pack)],
    ['nothing to choose from', announcementScreen({ announcement: ask('question', []), cursor: 0 }, pack)],
    ...(['question', 'turn'] as const).flatMap((kind): [string, Screen][] => [
      [`a ${kind} to answer in your own words, the cursor on their row`, yours(kind, { cursor: 3 })],
      ...hearings.map((hearing, i): [string, Screen] => [`a ${kind}, your own words ${hearing.stage} (${i})`, yours(kind, { cursor: 3, hearing })]),
      [`a ${kind}, your own words chosen and open`, yours(kind, { cursor: 3, chosen: 2, open: true, spoken })],
      [`a ${kind}, your own words chosen, on their row`, yours(kind, { cursor: 3, chosen: 2, spoken })],
      [`a ${kind}, your own words chosen, on Confirm`, yours(kind, { cursor: 4, chosen: 2, spoken })],
      [`a ${kind}, another chosen, your own words on their row`, yours(kind, { cursor: 3, chosen: 0, spoken })],
    ]),
    ...(['question', 'permission', 'turn'] as const).map((kind): [string, Screen] => [`a Steward arriving: ${kind}`, arrivalScreen(ask(kind, ['Option one']), pack)]),
  ];
}

function screens(t: Theme): [string, string][] {
  const pack = clientPack(t, themeHash(t))!;
  const s = busyRealm(t);
  const lamp = s.world.stories.find((st) => !st.resolved)!;
  const bell = s.world.stories.find((st) => st.resolved)!;
  const view = (edit: (r: RealmState) => void = () => {}): State => {
    const r = structuredClone(s);
    edit(r);
    return stateView(r, t, { id: t.id, hash: pack.hash }, 1);
  };
  const before = (over: Parameters<typeof visitor>[0]) => view((r) => void (r.reign.current = visitor({ id: 'vS', look: t.looks[0]!, ...over })));
  const after = (last: Partial<Last>) => view((r) => void (r.reign.last = { ...r.reign.last!, visitor: 'vS', ...last }));
  const visitors: [string, State][] = [
    ['petition', before({})],
    ['seed', before({ kind: 'seed', title: 'The Kite', premise: 'A kite flies alone.' })],
    ['story part 2', before({ kind: 'story', storyId: lamp.id, part: 2 })],
    ['climax', before({ kind: 'story', storyId: lamp.id, part: 4 })],
    ['echo', before({ kind: 'echo', storyId: bell.id })],
    ['news', before({ kind: 'news', look: t.news_look })],
  ];
  const ends = METERS.flatMap((meter) => (['empty', 'full'] as const).map((edge): [string, State] => [`${meter} ${edge}`, view((r) => Object.assign(r.reign, { over: true, end: { meter, edge } }))]));
  const answered = (v: State, last: Partial<Last>) => reactionScreen({ visitor: v.visitor!, state: after(last) }, pack);
  const told = structuredClone(s);
  told.world.items = ITEM_KINDS.map((kind, i) => ({ name: `Thing ${i}`, about: 'Found.', kind, tick: i }));
  Object.assign(told.reign, { warded: true, wardedMeters: [...METERS], reprieved: true });
  const c = chronicleView(told, t);
  // As many items as are held, each once-a-ruler one unspent: the line on which goes next.
  const held = structuredClone(s);
  held.world.items = ITEM_KINDS.slice(-4).map((kind, i) => ({ name: `Thing ${i}`, about: 'Found.', kind, tick: i }));
  const full = chronicleView(held, t);
  const all: [string, Screen][] = [
    ...visitors.map(([label, v]): [string, Screen] => [label, mainScreen({ state: v, error: null }, pack)]),
    ['no one yet', mainScreen({ state: view(), error: null }, pack)],
    ['opening', mainScreen({ state: null, error: null }, pack)],
    ['out of reach', mainScreen({ state: view(), error: 'no connection' }, pack)],
    ...ends.map(([label, v]): [string, Screen] => [`over: ${label}`, mainScreen({ state: v, error: null }, pack)]),
    ['approved', answered(visitors[0]![1], { approved: true, outcome: 'It went well.' })],
    ['refused', answered(visitors[0]![1], { approved: false, outcome: 'It went badly.' })],
    ['an item won', answered(visitors[0]![1], { gift: 'Blue Cup' })],
    ['a meter saved', answered(visitors[0]![1], { saved: { item: 'Blue Cup', meter: 'power' } })],
    ['a choice turned back', answered(visitors[0]![1], { reprieved: { item: 'Blue Cup' } })],
    ['a story begun', answered(visitors[1]![1], { approved: true })],
    ['a story ended', answered(visitors[3]![1], { approved: false })],
    ...chroniclePlaces(c, pack).map((at): [string, Screen] => [`chronicle at ${JSON.stringify(at)}`, chronicleScreen({ chronicle: c, error: null, ...at }, pack)]),
    ...chroniclePlaces(full, pack).map((at): [string, Screen] => [`chronicle, four items held, at ${JSON.stringify(at)}`, chronicleScreen({ chronicle: full, error: null, ...at }, pack)]),
    ['chronicle, nothing told', chronicleScreen({ chronicle: chronicleView(newRealm(), t), error: null, ...CONTENTS }, pack)],
    ['chronicle opening', chronicleScreen({ chronicle: null, error: null, ...CONTENTS }, pack)],
    ['chronicle out of reach', chronicleScreen({ chronicle: null, error: 'no connection', ...CONTENTS }, pack)],
    ...majorScreens(t),
    ...workScreens(t, pack),
  ];
  return all.map(([label, screen]) => [`screen: ${label}`, screen.texts.map((b) => b.content).join('\n')]);
}

/** Every screen of the major story under `t`: each of its visitors (the herald's news, a chapter
 * story at each turn, a keystone, the finale), what came of a step (won, a chapter won, a
 * setback, the finale), a reign's end compared with those before, and its chronicle pages. */
function majorScreens(t: Theme): [string, Screen][] {
  const pack = clientPack(t, themeHash(t))!;
  const s = majorRealm(t);
  const kettle = s.world.stories.find((st) => st.major)!;
  const m = s.world.major!;
  const view = (edit: (r: RealmState) => void): State => {
    const r = structuredClone(s);
    edit(r);
    return stateView(r, t, { id: t.id, hash: pack.hash }, 1);
  };
  const before = (v: Draft) => view((r) => void (r.reign.current = { id: 'vM', ...v }));
  const heir = succeed(s, t).queue.ahead.herald!;
  const visitors: [string, State][] = [
    ['the herald', before(heir)],
    ['a chapter seed', before(visitor({ kind: 'seed', title: 'The Kite', premise: 'A kite flies alone.', look: t.looks[0]!, major: chapterRole(s.world)! }))],
    ['a chapter story part 2', before(visitor({ kind: 'story', storyId: kettle.id, part: 2, look: t.looks[0]! }))],
    ['a chapter climax', before(visitor({ kind: 'story', storyId: kettle.id, part: 4, look: t.looks[0]! }))],
    ['a keystone', before(keystoneVisitor(t, m))],
    ['the finale', before(finaleVisitor(m, 'ward'))],
  ];
  const at = { title: m.outline.title, chapter: m.outline.chapters[1]!.title, numeral: 2, won: 1, needed: 3 };
  const steps: [string, MajorStep, Partial<Last>][] = [
    ['a step won', { kind: 'step', ...at }, {}],
    ['a chapter won', { kind: 'won', ...at }, {}],
    ['a setback', { kind: 'setback', ...at }, { approved: false }],
    ['the finale', { kind: 'complete', title: m.outline.title, epithet: m.outline.epithet, ending: 'won' }, { gift: m.outline.relic.name, outcome: m.outline.finale.won }],
  ];
  const reacted = steps.map(([label, step, more], i): [string, Screen] => {
    const v = visitors[i + 2]![1];
    const state = view((r) => void (r.reign.last = { ...r.reign.last!, visitor: 'vM', major: step, ...more }));
    return [`what came of ${label}`, reactionScreen({ visitor: v.visitor!, state }, pack)];
  });
  const ended = (legacy: State['legacy']) => view((r) => Object.assign(r.reign, { over: true, end: { meter: 'wealth', edge: 'empty' }, legacy }));
  const legacies: [string, State][] = [
    ['furthest', ended({ kind: 'furthest', title: m.outline.title })],
    ['behind', ended({ kind: 'behind', reign: 2, chapter: m.outline.chapters[2]!.title })],
    ['behind, at the finale', ended({ kind: 'behind', reign: 2, chapter: null })],
  ];
  const c = chronicleView(s, t);
  return [
    ...visitors.map(([label, v]): [string, Screen] => [label, mainScreen({ state: v, error: null }, pack)]),
    ...reacted,
    ...legacies.map(([label, v]): [string, Screen] => [`over: ${label}`, mainScreen({ state: v, error: null }, pack)]),
    ...chroniclePlaces(c, pack).map((at): [string, Screen] => [`major chronicle at ${JSON.stringify(at)}`, chronicleScreen({ chronicle: c, error: null, ...at }, pack)]),
  ];
}

const built = new Map<string, [string, string][]>();
/** The prompts and screens built under `t`, built once. */
function everything(t: Theme): [string, string][] {
  if (!built.has(t.id)) built.set(t.id, [...prompts(t), ...screens(t)]);
  return built.get(t.id)!;
}

const PAIRS = THEMES.flatMap((from) => THEMES.filter((into) => into !== from).map((into) => [from.id, into.id] as const));

describe('the leak test', () => {
  it('covers the built-in fantasy and starship, and the stub', () => {
    expect(THEMES.map((t) => t.id)).toEqual(expect.arrayContaining(['fantasy', 'starship', 'stub']));
    expect(PAIRS.length).toBe(THEMES.length * (THEMES.length - 1));
  });

  it.each(PAIRS)('finds no %s word in any prompt or screen built under %s', (fromId, intoId) => {
    const banned = leakWords(theme(fromId), theme(intoId));
    expect(banned.size).toBeGreaterThan(50);
    const cases = everything(theme(intoId));
    expect(cases.length).toBeGreaterThan(30);
    const found = cases.flatMap(([label, text]) => words(text).filter((w) => banned.has(w)).map((w) => `${label}: ${w}`));
    expect(found).toEqual([]);
  });

  it('would catch a setting word left in the engine or the client', () => {
    const [fantasy, starship, stub] = ['fantasy', 'starship', 'stub'].map(theme) as [Theme, Theme, Theme];
    const missing = (from: Theme, into: Theme, list: string[]) => list.filter((w) => !leakWords(from, into).has(w));
    const kingdom = ['crown', 'throne', 'realm', 'ruler', 'reign', 'gold', 'army', 'wizard', 'salt_charter', 'herald', 'hall', 'treasure', 'goblins'];
    const ship = ['starship', 'credits', 'fleet', 'technology', 'sell_route', 'salvage', 'cycle', 'log', 'souvenir'];
    expect(missing(fantasy, stub, kingdom)).toEqual([]);
    expect(missing(fantasy, starship, kingdom)).toEqual([]);
    expect(missing(starship, stub, [...ship, 'captain', 'bridge', 'ship', 'crew'])).toEqual([]);
    expect(missing(starship, fantasy, ship)).toEqual([]);
  });

  it('finds no setting word in the sources of the engine, the art or the client', () => {
    const setting =
      /(?<![a-z])(king|kings|queen|crown|throne|kingdom|gold|army|wizard|coin|coins|ship|ships|starship|spaceship|captain|majesty|jester|treasury|credits|fleet|crew|admiral|galaxy|planet|alien)(?![a-z])/i;
    for (const pkg of ['engine', 'art', 'client']) {
      const src = join(import.meta.dirname, '..', '..', pkg, 'src');
      for (const f of readdirSync(src)) {
        const lines = readFileSync(join(src, f), 'utf8').split('\n');
        const found = lines.map((l, i) => [i + 1, l.match(setting)?.[0]] as const).filter(([, w]) => w);
        expect(found, `${pkg}/src/${f}`).toEqual([]);
      }
    }
  });
});
