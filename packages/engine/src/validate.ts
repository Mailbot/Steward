// Checks a theme pack, already parsed from its two files, against the contract in theme.ts. Every
// problem is reported, each naming its file and key, so an author fixes them in one pass. A pack
// with any error is refused whole. A `rules` block is refused too: every theme plays the same numbers.

import { SLOTS, isSlotId, type SlotId } from './dilemmas.ts';
import { placeholders } from './fill.ts';
import { METERS } from './meters.ts';
import { LIMITS, type Outline, type OutlineVisitor } from './world.ts';
import {
  ART_SIZES,
  CROWD_MAX,
  GLYPHS,
  GLYPH_SIZES,
  LEXICON_SLOTS,
  MOODS,
  NUMERALS,
  PLACES,
  PORTRAIT_EXTRAS,
  POSES,
  SCENE_IDS,
  SITUATIONS,
  TASK_KINDS,
  TASK_SLOTS,
  THINGS,
  type Art,
  type Grid,
  type SceneLine,
  type Theme,
} from './theme.ts';

export type ThemeFile = 'theme.yaml' | 'art.yaml';

export interface ThemeError {
  file: ThemeFile;
  /** Where in the file, dotted ("lexicon.waiting.who"); '' for the file itself. */
  key: string;
  message: string;
}

/** A pack as read from its folder: each file parsed, or undefined if it was not there. */
export interface ThemeFiles {
  theme: unknown;
  art?: unknown;
}

export interface CheckResult {
  /** The pack, if it has no errors. */
  theme: Theme | null;
  errors: ThemeError[];
}

/** "art.yaml: portraits.elder: is 15 x 16; portraits sprites are 16 x 16 (width x height)". */
export function formatError(e: ThemeError): string {
  return e.key ? `${e.file}: ${e.key}: ${e.message}` : `${e.file}: ${e.message}`;
}

/** Checks a pack. With `text: true`, only theme.yaml is checked and art.yaml may be absent. */
export function checkTheme(files: ThemeFiles, opts: { text?: boolean } = {}): CheckResult {
  const errors: ThemeError[] = [];
  const words = checkWords(new Report('theme.yaml', errors), files.theme);
  let art: Art | null = null;
  if (!opts.text) {
    const a = new Report('art.yaml', errors);
    if (files.art === undefined) a.add('', 'missing: a theme needs its art.yaml');
    else art = checkArt(a, files.art, words?.looks ?? looksOf(files.theme));
  }
  if (errors.length || !words) return { theme: null, errors };
  return { theme: { ...words, art }, errors };
}

/** The looks a theme.yaml lists, even a broken one, so its art can still be checked against them. */
function looksOf(raw: unknown): string[] {
  const looks = (raw as { looks?: unknown } | null)?.looks;
  return Array.isArray(looks) ? looks.filter((l): l is string => typeof l === 'string') : [];
}

class Report {
  readonly file: ThemeFile;
  readonly errors: ThemeError[];

  constructor(file: ThemeFile, errors: ThemeError[]) {
    this.file = file;
    this.errors = errors;
  }

  add(key: string, message: string): void {
    this.errors.push({ file: this.file, key, message });
  }

  /** `v` as a mapping, or null (reported) if it is not one. */
  map(v: unknown, key: string): Record<string, unknown> | null {
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) return v as Record<string, unknown>;
    this.add(key, v === undefined ? 'missing' : 'must be a mapping of keys');
    return null;
  }

  /** Text at `key`: present, not empty, and using only the placeholders in `slots`. */
  text(v: unknown, key: string, slots: readonly string[] = []): string | null {
    const problem = textProblem(v, slots);
    if (problem) {
      this.add(key, problem);
      return null;
    }
    return v as string;
  }

  /** A list of texts at `key`, at least `min` long. */
  texts(v: unknown, key: string, min: number): string[] | null {
    if (!Array.isArray(v)) {
      this.add(key, v === undefined ? 'missing' : 'must be a list');
      return null;
    }
    if (v.length < min) {
      this.add(key, `needs at least ${min}`);
      return null;
    }
    const out = v.map((x, i) => this.text(x, `${key}.${i}`));
    return out.every((x): x is string => x !== null) ? out : null;
  }

  /** Reports every key of `o` that is not in `known`. */
  unknown(o: Record<string, unknown>, known: readonly string[], prefix: string, why = 'unknown key'): void {
    for (const k of Object.keys(o)) if (!known.includes(k)) this.add(join(prefix, k), why);
  }
}

function textProblem(v: unknown, slots: readonly string[]): string | null {
  if (v === undefined || v === null) return 'missing';
  if (typeof v !== 'string') return 'must be text';
  if (!v.trim()) return 'must not be empty';
  let used: string[];
  try {
    used = placeholders(v);
  } catch {
    return 'a brace that opens no placeholder (placeholders are written {name})';
  }
  const unknown = used.find((p) => !slots.includes(p));
  if (unknown === undefined) return null;
  const allowed = slots.length ? `it may use ${slots.map((s) => `{${s}}`).join(', ')}` : 'it takes none';
  return `unknown placeholder {${unknown}} (${allowed})`;
}

const join = (prefix: string, key: string) => (prefix ? `${prefix}.${key}` : key);
const ID = /^[a-z][a-z0-9-]*$/;
const TOKEN = /^[a-z][a-z0-9_]*$/;

// ---------- theme.yaml ----------

const TOP_KEYS = ['id', 'name', 'version', 'lexicon', 'meters', 'items', 'looks', 'news_look', 'dilemmas', 'book_outcome', 'major_book', 'stewards', 'prompt'];

/** The fewest epic ideas a theme may offer for major stories. */
export const MIN_EPICS = 8;
/** The fewest names a theme may offer for its Stewards. */
export const MIN_STEWARDS = 4;

type Words = Omit<Theme, 'art'>;

function checkWords(r: Report, raw: unknown): Words | null {
  const top = r.map(raw, '');
  if (!top) return null;
  if ('rules' in top) r.add('rules', 'themes cannot change the numbers: every theme plays the same rules');
  r.unknown(top, [...TOP_KEYS, 'rules'], '');
  const id = r.text(top.id, 'id');
  if (id && !ID.test(id)) r.add('id', 'must be lower-case letters, digits and dashes, starting with a letter');
  const name = r.text(top.name, 'name');
  const version = top.version;
  if (typeof version !== 'number' || !Number.isInteger(version) || version < 1) r.add('version', 'must be a whole number, 1 or more');
  const looks = checkLooks(r, top.looks);
  const lexicon = checkLexicon(r, top.lexicon);
  const meters = checkMeters(r, top.meters);
  const items = checkItems(r, top.items);
  const dilemmas = checkDilemmas(r, top.dilemmas, looks ?? []);
  const bookOutcome = checkOutcomes(r, top.book_outcome, 'book_outcome');
  const majorBook = checkMajorBook(r, top.major_book, looks ?? [], tokensOf(top.dilemmas));
  const prompt = checkPrompt(r, top.prompt);
  const stewards = checkStewards(r, top.stewards);
  const newsLook = r.text(top.news_look, 'news_look');
  if (newsLook && looks && !looks.includes(newsLook)) r.add('news_look', `"${newsLook}" is not one of the looks`);
  if (!id || !name || typeof version !== 'number' || !looks || !newsLook || !lexicon || !meters || !items || !dilemmas || !bookOutcome || !majorBook || !prompt || !stewards) return null;
  return { id, name, version, lexicon, meters, items, looks, news_look: newsLook, dilemmas, book_outcome: bookOutcome, major_book: majorBook, stewards, prompt };
}

function checkLexicon(r: Report, raw: unknown): Words['lexicon'] | null {
  const lex = r.map(raw, 'lexicon');
  if (!lex) return null;
  const before = r.errors.length;
  const paths = Object.keys(LEXICON_SLOTS);
  for (const path of paths) r.text(lookUp(lex, path), `lexicon.${path}`, LEXICON_SLOTS[path]);
  if (!(NUMERALS as readonly unknown[]).includes(lex.rulers_numeral)) r.add('lexicon.rulers_numeral', `must be one of ${NUMERALS.join(', ')}`);
  const groups = new Set(paths.filter((p) => p.includes('.')).map((p) => p.split('.')[0]!));
  for (const [k, v] of Object.entries(lex)) {
    if (k === 'rulers_numeral') continue;
    if (!groups.has(k)) {
      if (!paths.includes(k)) r.add(`lexicon.${k}`, 'unknown key');
    } else if (typeof v === 'object' && v !== null) {
      for (const child of Object.keys(v)) if (!paths.includes(`${k}.${child}`)) r.add(`lexicon.${k}.${child}`, 'unknown key');
    }
  }
  return r.errors.length === before ? (lex as unknown as Words['lexicon']) : null;
}

function lookUp(o: Record<string, unknown>, path: string): unknown {
  let v: unknown = o;
  for (const k of path.split('.')) v = typeof v === 'object' && v !== null ? (v as Record<string, unknown>)[k] : undefined;
  return v;
}

function checkMeters(r: Report, raw: unknown): Words['meters'] | null {
  const meters = r.map(raw, 'meters');
  if (!meters) return null;
  const before = r.errors.length;
  r.unknown(meters, METERS, 'meters', 'unknown meter: every theme has exactly wealth, people, power and magic');
  const labels: string[] = [];
  for (const m of METERS) {
    const words = r.map(meters[m], `meters.${m}`);
    if (!words) continue;
    r.unknown(words, ['label', 'noun', 'empty', 'full'], `meters.${m}`);
    const label = r.text(words.label, `meters.${m}.label`);
    if (label) labels.push(label.trim().toLowerCase());
    for (const k of ['noun', 'empty', 'full']) r.text(words[k], `meters.${m}.${k}`);
  }
  if (new Set(labels).size !== labels.length) r.add('meters', 'each meter needs a label of its own');
  return r.errors.length === before ? (meters as unknown as Words['meters']) : null;
}

/** What each item kind is said to do, and the placeholders each may use. */
const ITEM_SLOTS: Readonly<Record<keyof Words['items'], readonly string[]>> = {
  steady: ['meter'],
  meter_ward: ['meter'],
  ward: [],
  second_wind: [],
  keepsake: [],
};

function checkItems(r: Report, raw: unknown): Words['items'] | null {
  const items = r.map(raw, 'items');
  if (!items) return null;
  const before = r.errors.length;
  r.unknown(items, Object.keys(ITEM_SLOTS), 'items');
  for (const [k, slots] of Object.entries(ITEM_SLOTS)) r.text(items[k], `items.${k}`, slots);
  return r.errors.length === before ? (items as unknown as Words['items']) : null;
}

/** Names for the Stewards: a few, each once, short enough for a line on the glasses. */
function checkStewards(r: Report, raw: unknown): string[] | null {
  const names = r.texts(raw, 'stewards', MIN_STEWARDS);
  if (!names) return null;
  const before = r.errors.length;
  names.forEach((n, i) => {
    if (n.length > 24) r.add(`stewards.${i}`, `"${n}" is longer than 24 characters`);
  });
  if (new Set(names).size !== names.length) r.add('stewards', 'each name must appear once');
  return r.errors.length === before ? names : null;
}

function checkLooks(r: Report, raw: unknown): string[] | null {
  const looks = r.texts(raw, 'looks', 1);
  if (!looks) return null;
  const before = r.errors.length;
  looks.forEach((l, i) => {
    if (!TOKEN.test(l)) r.add(`looks.${i}`, `"${l}" must be lower-case letters, digits and underscores`);
    if ((PORTRAIT_EXTRAS as readonly string[]).includes(l)) r.add(`looks.${i}`, `"${l}" is a portrait every theme has; pick another name`);
  });
  if (new Set(looks).size !== looks.length) r.add('looks', 'each look must appear once');
  return r.errors.length === before ? looks : null;
}

function checkDilemmas(r: Report, raw: unknown, looks: readonly string[]): Words['dilemmas'] | null {
  const all = r.map(raw, 'dilemmas');
  if (!all) return null;
  const before = r.errors.length;
  r.unknown(all, SLOTS, 'dilemmas', 'unknown slot: every theme has exactly D01 to D12');
  const tokens = new Map<string, string>();
  for (const slot of SLOTS) {
    const key = `dilemmas.${slot}`;
    const d = r.map(all[slot], key);
    if (!d) continue;
    r.unknown(d, ['token', 'ask', 'look', 'book'], key);
    const token = r.text(d.token, `${key}.token`);
    if (token && !TOKEN.test(token)) r.add(`${key}.token`, 'must be lower-case letters, digits and underscores');
    if (token && tokens.has(token)) r.add(`${key}.token`, `"${token}" is ${tokens.get(token)}'s token too`);
    if (token) tokens.set(token, slot);
    r.text(d.ask, `${key}.ask`);
    const look = r.text(d.look, `${key}.look`);
    if (look && !looks.includes(look)) r.add(`${key}.look`, `"${look}" is not one of the looks`);
    const book = r.map(d.book, `${key}.book`);
    if (!book) continue;
    r.unknown(book, ['name', 'plea'], `${key}.book`);
    r.text(book.name, `${key}.book.name`);
    r.text(book.plea, `${key}.book.plea`);
  }
  return r.errors.length === before ? (all as unknown as Words['dilemmas']) : null;
}

function checkOutcomes(r: Report, raw: unknown, key: string): { approved: string; refused: string } | null {
  const o = r.map(raw, key);
  if (!o) return null;
  r.unknown(o, ['approved', 'refused'], key);
  const approved = r.text(o.approved, `${key}.approved`, ['name']);
  const refused = r.text(o.refused, `${key}.refused`, ['name']);
  return approved && refused ? { approved, refused } : null;
}

function checkPrompt(r: Report, raw: unknown): Words['prompt'] | null {
  const p = r.map(raw, 'prompt');
  if (!p) return null;
  const before = r.errors.length;
  r.unknown(p, ['world', 'voice', 'herald', 'cast', 'hooks', 'gifts', 'not_people', 'fallback', 'tasks', 'epics'], 'prompt');
  for (const k of ['world', 'voice', 'herald', 'hooks', 'gifts']) r.text(p[k], `prompt.${k}`);
  r.texts(p.cast, 'prompt.cast', 1);
  r.texts(p.not_people, 'prompt.not_people', 0);
  r.texts(p.epics, 'prompt.epics', MIN_EPICS);
  const fallback = checkOutcomes(r, p.fallback, 'prompt.fallback');
  const tasks = p.tasks === undefined ? {} : checkTasks(r, p.tasks);
  if (r.errors.length !== before || !fallback || !tasks) return null;
  return { ...(p as unknown as Words['prompt']), fallback, tasks };
}

function checkTasks(r: Report, raw: unknown): Words['prompt']['tasks'] | null {
  const t = r.map(raw, 'prompt.tasks');
  if (!t) return null;
  r.unknown(t, TASK_KINDS, 'prompt.tasks', `unknown task (the tasks are ${TASK_KINDS.join(', ')})`);
  const tasks: Words['prompt']['tasks'] = {};
  for (const kind of TASK_KINDS) {
    if (t[kind] === undefined) continue;
    const text = r.text(t[kind], `prompt.tasks.${kind}`, TASK_SLOTS[kind]);
    if (text) tasks[kind] = text;
  }
  return tasks;
}

/** Each dilemma's token, from a theme.yaml even a broken one, so a major story's kinds can be read. */
function tokensOf(raw: unknown): Map<string, SlotId> {
  const all = (typeof raw === 'object' && raw !== null ? raw : {}) as Record<string, { token?: unknown } | undefined>;
  const out = new Map<string, SlotId>();
  for (const slot of SLOTS) {
    const token = all[slot]?.token;
    if (typeof token === 'string') out.set(token, slot);
  }
  return out;
}

/** The theme's own major stories: one or more, each a whole outline with an id of its own. */
function checkMajorBook(r: Report, raw: unknown, looks: readonly string[], tokens: ReadonlyMap<string, SlotId>): Outline[] | null {
  if (!Array.isArray(raw)) {
    r.add('major_book', raw === undefined ? 'missing' : 'must be a list');
    return null;
  }
  if (!raw.length) {
    r.add('major_book', 'needs at least 1');
    return null;
  }
  const before = r.errors.length;
  const ids = new Set<string>();
  const out = raw.map((o, i) => checkOutline(r, o, `major_book.${i}`, looks, tokens, ids));
  return r.errors.length === before ? (out as Outline[]) : null;
}

function checkOutline(r: Report, raw: unknown, key: string, looks: readonly string[], tokens: ReadonlyMap<string, SlotId>, ids: Set<string>): Outline | null {
  const o = r.map(raw, key);
  if (!o) return null;
  const before = r.errors.length;
  r.unknown(o, ['id', 'title', 'premise', 'opening', 'epithet', 'chapters', 'finale', 'relic'], key);
  const id = r.text(o.id, `${key}.id`);
  if (id && !ID.test(id)) r.add(`${key}.id`, 'must be lower-case letters, digits and dashes, starting with a letter');
  if (id && ids.has(id)) r.add(`${key}.id`, `"${id}" is another major story's id too`);
  if (id) ids.add(id);
  const [title, premise, opening, epithet] = (['title', 'premise', 'opening', 'epithet'] as const).map((k) => r.text(o[k], `${key}.${k}`));
  let chapters: (Outline['chapters'][number] | null)[] = [];
  if (!Array.isArray(o.chapters)) r.add(`${key}.chapters`, o.chapters === undefined ? 'missing' : 'must be a list');
  else if (o.chapters.length !== LIMITS.chapters) r.add(`${key}.chapters`, `needs exactly ${LIMITS.chapters} chapters, not ${o.chapters.length}`);
  else {
    chapters = o.chapters.map((c: unknown, i: number) => {
      const at = `${key}.chapters.${i}`;
      const ch = r.map(c, at);
      if (!ch) return null;
      r.unknown(ch, ['title', 'brief', 'keystone'], at);
      const t = r.text(ch.title, `${at}.title`);
      const brief = r.text(ch.brief, `${at}.brief`);
      const keystone = outlineVisitor(r, ch.keystone, `${at}.keystone`, looks, tokens, []);
      return t && brief && keystone ? { title: t, brief, keystone } : null;
    });
  }
  const finale = outlineVisitor(r, o.finale, `${key}.finale`, looks, tokens, ['won', 'costly']);
  const relic = r.map(o.relic, `${key}.relic`);
  if (relic) r.unknown(relic, ['name', 'about'], `${key}.relic`);
  const relicName = relic && r.text(relic.name, `${key}.relic.name`);
  const relicAbout = relic && r.text(relic.about, `${key}.relic.about`);
  if (r.errors.length !== before || !id || !title || !premise || !opening || !epithet || !finale || !relicName || !relicAbout) return null;
  return {
    book: id,
    title,
    premise,
    opening,
    epithet,
    chapters: chapters as Outline['chapters'],
    finale: finale as unknown as Outline['finale'],
    relic: { name: relicName, about: relicAbout },
  };
}

/** A keystone or the finale: a name, a look of the theme's, a request, what they ask for (a slot,
 * D01 to D12, or a dilemma's token), which choice serves, and any `extra` texts. */
function outlineVisitor(r: Report, raw: unknown, key: string, looks: readonly string[], tokens: ReadonlyMap<string, SlotId>, extra: readonly string[]): (OutlineVisitor & Record<string, string>) | null {
  const o = r.map(raw, key);
  if (!o) return null;
  const before = r.errors.length;
  r.unknown(o, ['name', 'look', 'request', 'kind', 'serves', ...extra], key);
  const name = r.text(o.name, `${key}.name`);
  const request = r.text(o.request, `${key}.request`);
  const look = r.text(o.look, `${key}.look`);
  if (look && !looks.includes(look)) r.add(`${key}.look`, `"${look}" is not one of the looks`);
  const kind = r.text(o.kind, `${key}.kind`);
  const slot = kind === null ? null : isSlotId(kind) ? kind : (tokens.get(kind) ?? null);
  if (kind !== null && !slot) r.add(`${key}.kind`, `"${kind}" is neither a slot (D01 to D12) nor a dilemma's token`);
  const serves = o.serves;
  if (serves !== 'approve' && serves !== 'refuse') r.add(`${key}.serves`, serves === undefined ? 'missing' : 'must be approve or refuse');
  const more = Object.fromEntries(extra.map((k) => [k, r.text(o[k], `${key}.${k}`)]));
  if (r.errors.length !== before || !name || !request || !look || !slot || (serves !== 'approve' && serves !== 'refuse')) return null;
  return { name, look, request, slot, serves, ...(more as Record<string, string>) };
}

// ---------- art.yaml ----------

const GROUPS =['portraits', 'meters', 'chrome', 'figure', 'thing', 'place', 'glyph', 'scenes'];

function checkArt(r: Report, raw: unknown, looks: readonly string[]): Art | null {
  const art = r.map(raw, '');
  if (!art) return null;
  const before = r.errors.length;
  r.unknown(art, GROUPS, '', 'unknown group');
  const portraits = sprites(r, art.portraits, 'portraits', [...looks, ...PORTRAIT_EXTRAS], ART_SIZES.portraits);
  const meters = sprites(r, art.meters, 'meters', METERS, ART_SIZES.meters);
  const chrome = sprites(r, art.chrome, 'chrome', ['emblem', 'item'], ART_SIZES.chrome);
  const figure = sprites(r, art.figure, 'figure', POSES, ART_SIZES.figure);
  const thing = sprites(r, art.thing, 'thing', THINGS, ART_SIZES.thing);
  const place = sprites(r, art.place, 'place', PLACES, ART_SIZES.place);
  const glyph = art.glyph === undefined ? {} : glyphs(r, art.glyph);
  const scenes = art.scenes === undefined ? {} : checkScenes(r, art.scenes);
  if (r.errors.length !== before) return null;
  return { portraits, meters, chrome, figure, thing, place, glyph, scenes } as unknown as Art;
}

/** A group of sprites: every name in `names` present, none other, each of the group's size. */
function sprites(r: Report, raw: unknown, group: keyof typeof ART_SIZES, names: readonly string[], size: { w: number; h: number; exact: boolean }): Record<string, Grid> {
  const out: Record<string, Grid> = {};
  const o = r.map(raw, group);
  if (!o) return out;
  r.unknown(o, names, group, group === 'portraits' ? 'no look by that name' : 'unknown sprite');
  for (const name of names) {
    const key = `${group}.${name}`;
    if (o[name] === undefined) {
      const isLook = group === 'portraits' && !(PORTRAIT_EXTRAS as readonly string[]).includes(name);
      r.add(key, isLook ? `missing: the look "${name}" has no portrait` : 'missing');
      continue;
    }
    const g = grid(r, o[name], key);
    if (g && fits(r, g, key, size, group)) out[name] = g;
  }
  return out;
}

function glyphs(r: Report, raw: unknown): Partial<Record<string, Grid>> {
  const out: Partial<Record<string, Grid>> = {};
  const o = r.map(raw, 'glyph');
  if (!o) return out;
  r.unknown(o, GLYPHS, 'glyph', `unknown glyph (the glyphs are ${GLYPHS.join(', ')})`);
  for (const name of GLYPHS) {
    if (o[name] === undefined) continue;
    const key = `glyph.${name}`;
    const g = grid(r, o[name], key);
    const [w, h] = GLYPH_SIZES[name];
    if (g && fits(r, g, key, { w, h, exact: false }, 'glyph')) out[name] = g;
  }
  return out;
}

/** A sprite's rows, from a block of text or a list of rows; null (reported) if it is not a grid. */
function grid(r: Report, v: unknown, key: string): Grid | null {
  const raw = typeof v === 'string' ? v.replace(/\r/g, '').split('\n') : v;
  if (!Array.isArray(raw) || raw.some((row) => typeof row !== 'string')) {
    r.add(key, 'must be rows of # and .');
    return null;
  }
  const rows = [...(raw as string[])];
  while (rows.length && rows[rows.length - 1] === '') rows.pop();
  let problem: string | null = null;
  if (!rows.length) problem = 'is empty';
  else if (rows.some((row) => !/^[#.]+$/.test(row))) problem = 'rows may hold only # (lit) and . (dark)';
  else if (new Set(rows.map((row) => row.length)).size > 1) problem = 'rows must all be the same width';
  if (problem) {
    r.add(key, problem);
    return null;
  }
  return rows;
}

function fits(r: Report, g: Grid, key: string, size: { w: number; h: number; exact: boolean }, group: string): boolean {
  const gw = g[0]?.length ?? 0;
  const gh = g.length;
  const ok = size.exact ? gw === size.w && gh === size.h : gw <= size.w && gh <= size.h;
  if (!ok) r.add(key, `is ${gw} x ${gh}; ${group} sprites are ${size.exact ? '' : 'at most '}${size.w} x ${size.h} (width x height)`);
  return ok;
}

function checkScenes(r: Report, raw: unknown): Partial<Record<string, SceneLine[]>> {
  const out: Partial<Record<string, SceneLine[]>> = {};
  const o = r.map(raw, 'scenes');
  if (!o) return out;
  r.unknown(o, SCENE_IDS, 'scenes', `unknown scene (the scenes are ${SCENE_IDS.join(', ')})`);
  for (const id of SCENE_IDS) {
    const lines = o[id];
    if (lines === undefined) continue;
    if (!Array.isArray(lines) || !lines.length) {
      r.add(`scenes.${id}`, 'must be a list of one or more lines');
      continue;
    }
    const ok = lines.map((line, i) => sceneLine(r, line, `scenes.${id}.${i}`));
    if (ok.every(Boolean)) out[id] = lines as SceneLine[];
  }
  return out;
}

const LINE_FIELDS: Readonly<Record<string, readonly string[]>> = { situation: SITUATIONS, pose: POSES, thing: THINGS, place: PLACES, mood: MOODS };

function sceneLine(r: Report, raw: unknown, key: string): boolean {
  const line = r.map(raw, key);
  if (!line) return false;
  const before = r.errors.length;
  r.unknown(line, [...Object.keys(LINE_FIELDS), 'count', 'broken'], key);
  if (line.situation === undefined) r.add(`${key}.situation`, 'missing');
  for (const [field, allowed] of Object.entries(LINE_FIELDS)) {
    const v = line[field];
    if (v !== undefined && !allowed.includes(v as string)) r.add(`${key}.${field}`, `must be one of ${allowed.join(', ')}`);
  }
  const count = line.count;
  if (count !== undefined && (typeof count !== 'number' || !Number.isInteger(count) || count < 1 || count > CROWD_MAX)) {
    r.add(`${key}.count`, `must be a whole number from 1 to ${CROWD_MAX}`);
  }
  if (line.broken !== undefined && typeof line.broken !== 'boolean') r.add(`${key}.broken`, 'must be true or false');
  return r.errors.length === before;
}
