// The engine's four ports: the model (Writer), storage (Store), time (Clock) and randomness (Rng).
// The engine reaches nothing else, so the same code runs on a server and inside a phone's web view.
// Also here, as plain code: a seeded RNG, its helpers, and an in-memory store.

import type { RequestKind } from './world.ts';

/** A JSON schema, as the model's structured output takes it. */
export type JsonSchema = { [key: string]: unknown };

/** One model call: a chat of two messages, and the shape the answer must take. */
export interface WriteRequest {
  kind: RequestKind;
  /** The same for every call under one theme, so the model can reuse its reading of it. */
  system: string;
  user: string;
  schema: JsonSchema;
}

/** The model. Null: no answer (down, too slow, or aborted through `signal`). */
export interface Writer {
  write(req: WriteRequest, signal: AbortSignal): Promise<string | null>;
}

/** Somewhere to keep the realm. Null from `load`: nothing kept under that key. */
export interface Store {
  load(key: string): Promise<string | null>;
  save(key: string, value: string): Promise<void>;
}

/** Time. `after` runs `f` once, `ms` from now, and returns what cancels it. */
export interface Clock {
  now(): number;
  after(ms: number, f: () => void): () => void;
}

/** A number in [0, 1), like Math.random, but seeded wherever a run must repeat. */
export type Rng = () => number;

/** mulberry32: small, fast, and the same numbers for the same seed everywhere. */
export function seededRng(seed: number): Rng {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A whole number in [0, n). */
export function randomInt(rng: Rng, n: number): number {
  return Math.min(n - 1, Math.floor(rng() * n));
}

/** One of `list`, at random. */
export function pickOne<T>(rng: Rng, list: readonly T[]): T {
  const v = list[randomInt(rng, list.length)];
  if (v === undefined) throw new Error('pickOne: nothing to pick from');
  return v;
}

/** A shuffled copy of `list`. */
export function shuffled<T>(rng: Rng, list: readonly T[]): T[] {
  const out = [...list];
  for (let i = out.length - 1; i > 0; i--) {
    const j = randomInt(rng, i + 1);
    [out[i], out[j]] = [out[j] as T, out[i] as T];
  }
  return out;
}

/** A store that keeps everything in memory (tests, and a game nobody needs to keep). */
export function memoryStore(initial: Record<string, string> = {}): Store & { data: Map<string, string> } {
  const data = new Map(Object.entries(initial));
  return {
    data,
    load: async (key) => data.get(key) ?? null,
    save: async (key, value) => {
      data.set(key, value);
    },
  };
}
