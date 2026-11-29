// Where realms are kept: one JSON file per theme, <dir>/<id>.json, the write-ahead queue inside it.
// A save is written whole beside the file, then moved over it, so a crash mid-save leaves the last
// good one. Saves are asynchronous and coalesced: while one is being written, later ones wait, and
// only the newest of them is written next. A file that cannot be read back is set aside as
// <id>.json.bad, not lost, and a new realm starts.

import { mkdir, open, readFile, rename } from 'node:fs/promises';
import { join } from 'node:path';
import { memoryStore, newRealm, parseRealm, type Difficulty, type RealmState, type Store } from '@steward/engine';
import type { Logger } from './log.ts';

/** A store the server keeps realms in. */
export interface RealmStore extends Store {
  /** Moves what is kept under `key` aside as unreadable. Where it went, or null if nothing was there. */
  setAside(key: string): Promise<string | null>;
  /** Resolves once every save asked for so far has landed or failed. */
  flush(): Promise<void>;
}

/** The file operations the store uses; a test swaps one for one that fails. */
export interface StoreFs {
  readFile(path: string): Promise<string>;
  /** Writes `data` to `path`, and waits until it is on the disk. */
  writeFile(path: string, data: string): Promise<void>;
  rename(from: string, to: string): Promise<void>;
  mkdir(path: string): Promise<void>;
}

export const nodeFs: StoreFs = {
  readFile: (path) => readFile(path, 'utf8'),
  async writeFile(path, data) {
    const file = await open(path, 'w');
    try {
      await file.writeFile(data, 'utf8');
      await file.sync();
    } finally {
      await file.close();
    }
  },
  rename: (from, to) => rename(from, to),
  async mkdir(path) {
    await mkdir(path, { recursive: true });
  },
};

/** What a realm may be kept under: a theme id. Nothing else becomes a file name. */
const KEY = /^[a-z0-9][a-z0-9-]*$/;

const codeOf = (e: unknown): unknown => (e as { code?: unknown } | null)?.code;

interface Pending {
  /** The newest value not yet being written. */
  next: string | null;
  running: Promise<void> | null;
}

export class FileStore implements RealmStore {
  readonly dir: string;
  private readonly fs: StoreFs;
  private readonly pending = new Map<string, Pending>();
  private made: Promise<void> | null = null;

  constructor(dir: string, fs: StoreFs = nodeFs) {
    this.dir = dir;
    this.fs = fs;
  }

  /** The file a realm is kept in. Throws on a key that is not a theme id. */
  fileOf(key: string): string {
    if (!KEY.test(key)) throw new Error(`not a realm name: ${JSON.stringify(key)}`);
    return join(this.dir, `${key}.json`);
  }

  async load(key: string): Promise<string | null> {
    try {
      return await this.fs.readFile(this.fileOf(key));
    } catch (e) {
      if (codeOf(e) === 'ENOENT') return null;
      throw e;
    }
  }

  /** Resolves once `value`, or a newer value for `key`, is on disk; rejects if the newest could not be written. */
  save(key: string, value: string): Promise<void> {
    let file: string;
    try {
      file = this.fileOf(key);
    } catch (e) {
      return Promise.reject(e);
    }
    let p = this.pending.get(key);
    if (!p) {
      p = { next: null, running: null };
      this.pending.set(key, p);
    }
    p.next = value;
    p.running ??= this.drain(file, p);
    return p.running;
  }

  async setAside(key: string): Promise<string | null> {
    const file = this.fileOf(key);
    try {
      await this.fs.rename(file, `${file}.bad`);
      return `${file}.bad`;
    } catch (e) {
      if (codeOf(e) === 'ENOENT') return null;
      throw e;
    }
  }

  async flush(): Promise<void> {
    await Promise.allSettled([...this.pending.values()].map((p) => p.running));
  }

  private async drain(file: string, p: Pending): Promise<void> {
    let failure: unknown = null;
    try {
      await this.makeDir();
      while (p.next !== null) {
        const value = p.next;
        p.next = null;
        try {
          await this.fs.writeFile(`${file}.tmp`, value);
          await this.fs.rename(`${file}.tmp`, file);
          failure = null;
        } catch (e) {
          failure = e;
        }
      }
    } finally {
      p.running = null;
    }
    if (failure) throw failure;
  }

  private makeDir(): Promise<void> {
    this.made ??= this.fs.mkdir(this.dir).catch((e: unknown) => {
      this.made = null;
      throw e;
    });
    return this.made;
  }
}

/** A store that keeps realms in memory only: nothing survives a restart. */
export function memoryRealmStore(): RealmStore {
  const store = memoryStore();
  return {
    load: store.load,
    save: store.save,
    async setAside(key) {
      store.data.delete(key);
      return null;
    },
    flush: async () => {},
  };
}

/** The realm kept under `key`, at its own difficulty; a new one at `difficulty` if none is kept
 * yet, or if what is kept cannot be read (set aside first, and said so in the log). Throws if the
 * store itself cannot be read. */
export async function loadRealm(store: RealmStore, key: string, log: Logger, difficulty: Difficulty = 'normal'): Promise<RealmState> {
  const text = await store.load(key);
  if (text === null) return newRealm(difficulty);
  try {
    return parseRealm(text);
  } catch (e) {
    const where = await store.setAside(key);
    const why = e instanceof Error ? e.message : String(e);
    log.warn(`the realm "${key}" could not be read (${why}); a new one starts${where ? `, the old one kept as ${where}` : ''}`);
    return newRealm(difficulty);
  }
}
