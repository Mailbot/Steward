// Theme packs on disk: the built-in ones shipped beside the server, and custom ones from a mounted
// folder, one folder per theme named by its id. Each folder's two files are read as plain YAML data
// (nothing in a theme can run) and checked by the engine. A pack with any error is listed as
// broken, with its reasons, and never played. A folder, or a file in it, that resolves outside its
// root is refused unread. A good pack is known by a hash of its content, and its client pack (the
// words and art a client draws with) is cached by that hash.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { YAMLError, parse } from 'yaml';
import {
  checkTheme,
  formatError,
  type CheckResult,
  type ClientPack,
  type Theme,
  type ThemeError,
  type ThemeFile,
  type ThemeFiles,
  type ThemeInfo,
} from '@steward/engine';
import type { Logger } from './log.ts';
import { isInside, isWithin } from './paths.ts';

/** The largest theme file read. A pack is a few kilobytes of words and grids. */
const MAX_FILE = 1 << 20;
/** What a theme folder may be called: its id. */
const ID = /^[a-z][a-z0-9-]*$/;
/** Ids kept for other files beside the realms (the sessions are kept as work.json). */
const RESERVED = ['work'];
const FILES: readonly ThemeFile[] = ['theme.yaml', 'art.yaml'];

// ---------- one folder ----------

/** Parsed files of the theme in `dir`, and anything that kept a file from being read. */
export function readThemeFiles(dir: string): { files: ThemeFiles; errors: ThemeError[] } {
  const errors: ThemeError[] = [];
  const read = (file: ThemeFile): unknown => {
    const path = join(dir, file);
    if (!existsSync(path)) return undefined;
    try {
      if (statSync(path).size > MAX_FILE) throw new Error(`larger than ${MAX_FILE >> 10} KB`);
      return parse(readFileSync(path, 'utf8'), { uniqueKeys: true, maxAliasCount: 100 });
    } catch (e) {
      const why = (e instanceof Error ? e.message : String(e)).split('\n')[0];
      if (!(e instanceof YAMLError)) {
        errors.push({ file, key: '', message: `cannot be read (${why})` });
      } else {
        const where = e.linePos ? `line ${e.linePos[0].line}, column ${e.linePos[0].col}: ` : '';
        errors.push({ file, key: '', message: `does not parse as YAML (${where}${why})` });
      }
      return null;
    }
  };
  const theme = read('theme.yaml');
  if (theme === undefined) errors.push({ file: 'theme.yaml', key: '', message: `missing: no theme.yaml in ${dir}` });
  return { files: { theme, art: read('art.yaml') }, errors };
}

/** The theme in `dir`, checked. With `text: true`, art.yaml is not needed and not read. */
export function loadTheme(dir: string, opts: { text?: boolean } = {}): CheckResult {
  const { files, errors } = readThemeFiles(dir);
  if (errors.length) return { theme: null, errors };
  return checkTheme(opts.text ? { theme: files.theme } : files, opts);
}

/** A good pack's content hash: the same files give the same hash. */
export function themeHash(theme: Theme): string {
  return createHash('sha256').update(JSON.stringify(theme)).digest('hex').slice(0, 16);
}

/** What a client needs to draw a theme; null while the theme has no art. */
export function clientPack(theme: Theme, hash: string): ClientPack | null {
  if (!theme.art) return null;
  const { id, name, lexicon, meters, items, looks, news_look, art } = theme;
  return { id, name, hash, lexicon, meters, items, looks, news_look, art };
}

// ---------- the library ----------

export interface ThemeEntry {
  /** Its folder's name, which must be its id. */
  id: string;
  /** The name it gives itself, if it can be read; else its id. */
  name: string;
  dir: string;
  builtIn: boolean;
  /** The checked pack; null when it is broken. */
  theme: Theme | null;
  hash: string | null;
  /** Why it was refused, each naming its file and key; empty when it loads. */
  errors: string[];
}

/** An entry that can be played. */
export type GoodEntry = ThemeEntry & { theme: Theme; hash: string };

export const isGood = (e: ThemeEntry | undefined): e is GoodEntry => !!e?.theme && !!e.hash;

export interface LibraryOptions {
  /** The built-in themes' folder. */
  builtIn: string;
  /** The custom themes' folder; null for none. A folder that is not there holds none. */
  custom: string | null;
  log?: Logger;
}

/** Why a theme was refused, in a line short enough for a picker. */
export function brokenReason(errors: readonly string[]): string {
  const shown = errors.slice(0, 3).join('; ');
  return errors.length > 3 ? `${shown} (and ${errors.length - 3} more)` : shown;
}

export function themeInfo(e: ThemeEntry): ThemeInfo {
  return { id: e.id, name: e.name, hash: e.hash, builtIn: e.builtIn, broken: e.theme ? null : brokenReason(e.errors) };
}

/** Every theme in both folders: built-in first, each folder's in name order. */
export function scanThemes(opts: LibraryOptions): ThemeEntry[] {
  const builtIn = scanRoot(opts.builtIn, true, opts);
  const custom = opts.custom ? scanRoot(opts.custom, false, opts) : [];
  for (const c of custom) {
    if (builtIn.some((b) => b.id === c.id)) refuse(c, 'a built-in theme has this id: give the folder (and the theme\'s id) another name');
  }
  return [...builtIn, ...custom];
}

/** The themes installed, read afresh by `scan` (a new custom folder shows up without a restart). */
export class ThemeLibrary {
  private readonly opts: LibraryOptions;
  private list: ThemeEntry[] = [];

  constructor(opts: LibraryOptions) {
    this.opts = opts;
  }

  scan(): ThemeEntry[] {
    this.list = scanThemes(this.opts);
    return this.list;
  }

  /** As of the last scan. */
  get entries(): readonly ThemeEntry[] {
    return this.list;
  }

  find(id: string): ThemeEntry | undefined {
    return this.list.find((e) => e.id === id);
  }
}

function refuse(e: ThemeEntry, why: string): void {
  e.theme = null;
  e.hash = null;
  e.errors = [why];
}

function scanRoot(root: string, builtIn: boolean, opts: LibraryOptions): ThemeEntry[] {
  let real: string;
  let names: string[];
  try {
    real = realpathSync(root);
    names = readdirSync(real, { withFileTypes: true })
      .filter((d) => !d.name.startsWith('.') && (d.isDirectory() || d.isSymbolicLink()))
      .map((d) => d.name)
      .sort();
  } catch (e) {
    if ((e as { code?: unknown }).code !== 'ENOENT') opts.log?.warn(`themes in ${root} cannot be read (${(e as Error).message})`);
    return [];
  }
  return names.map((name) => readEntry(real, name, builtIn));
}

function readEntry(root: string, name: string, builtIn: boolean): ThemeEntry {
  const entry: ThemeEntry = { id: name, name, dir: join(root, name), builtIn, theme: null, hash: null, errors: [] };
  const fail = (...errors: string[]): ThemeEntry => ({ ...entry, errors });
  if (!ID.test(name)) return fail('the folder\'s name must be the theme\'s id: lower-case letters, digits and dashes');
  if (RESERVED.includes(name)) return fail(`"${name}" is kept for the game's own files: give the theme another name`);
  let dir: string;
  try {
    dir = realpathSync(entry.dir);
    if (!isInside(root, dir)) return fail('resolves outside the themes folder; not read');
    if (!statSync(dir).isDirectory()) return fail('is not a folder');
    for (const file of FILES) {
      const path = join(dir, file);
      if (existsSync(path) && !isWithin(dir, realpathSync(path))) return fail(`${file}: resolves outside its folder; not read`);
    }
  } catch (e) {
    return fail(`cannot be read (${(e as Error).message})`);
  }
  const { files, errors } = readThemeFiles(dir);
  const raw = files.theme as { name?: unknown } | null | undefined;
  if (typeof raw?.name === 'string' && raw.name.trim()) entry.name = raw.name;
  if (errors.length) return fail(...errors.map(formatError));
  const r = checkTheme(files);
  if (!r.theme) return fail(...r.errors.map(formatError));
  if (r.theme.id !== name) return fail(`theme.yaml: id: is "${r.theme.id}", but the folder is "${name}"`);
  return { ...entry, dir, theme: r.theme, hash: themeHash(r.theme) };
}
