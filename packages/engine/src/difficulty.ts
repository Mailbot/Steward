// Difficulty: which requests the hall sends, given the trouble the realm is in. At normal every
// kind of request is as likely as any other. Easy leans toward requests whose answers ease the
// realm's trouble; hard toward requests where the answers make it worse. What an answer does never
// changes, only which request comes. It leans when a petitioner is picked from those written
// ahead, when the book's petitioner is drawn, and in the kinds of request the model is offered for
// a petitioner, a new story or a story's next part. Echoes and a major story's own visitors come
// as they were written. The numbers were set with `steward balance`.

import { DILEMMAS, SLOTS, type Effect, type SlotId } from './dilemmas.ts';
import { METERS, METER_MAX, METER_MIN, METER_START, type Meters } from './meters.ts';
import { randomInt, type Rng } from './ports.ts';

export const DIFFICULTIES = ['easy', 'normal', 'hard'] as const;
export type Difficulty = (typeof DIFFICULTIES)[number];

export function isDifficulty(x: unknown): x is Difficulty {
  return typeof x === 'string' && (DIFFICULTIES as readonly string[]).includes(x);
}

/** How hard each difficulty leans: toward relief above 0, toward trouble below. */
export const LEAN: Readonly<Record<Difficulty, number>> = { easy: 1, normal: 0, hard: -2 };
/** Relief counts up to this much either way, so even hard never all but forces a reign's end. */
const RELIEF_CAP = 12;
/** Relief worth a factor of e in how likely a request is, at a lean of 1. */
const RELIEF_SCALE = 4;
/** What a meter at an edge adds to the trouble, beyond its distance from the middle. */
const EDGE = 25;

/** The trouble the meters are in: how far each is from the middle, squared, and more at an edge. */
export function trouble(m: Meters): number {
  return METERS.reduce((sum, k) => sum + (m[k] - METER_START) ** 2 + (m[k] <= METER_MIN || m[k] >= METER_MAX ? EDGE : 0), 0);
}

function after(m: Meters, effect: Effect): Meters {
  const out = { ...m };
  for (const [k, d] of Object.entries(effect) as [keyof Meters, number][]) out[k] = Math.min(METER_MAX, Math.max(METER_MIN, out[k] + d));
  return out;
}

/** How much answering a petitioner in `slot` eases the trouble the meters are in, below 0 when it
 * makes it worse: half what the better answer does, half what the two do on average. The better
 * answer is what a careful ruler finds; the average is what a ruler who guesses gets. */
export function relief(slot: SlotId, m: Meters): number {
  const now = trouble(m);
  const { approve, refuse } = DILEMMAS[slot];
  const [a, b] = [trouble(after(m, approve)), trouble(after(m, refuse))];
  return now - (Math.min(a, b) + (a + b) / 2) / 2;
}

/** How likely a petitioner in `slot` is to come, against one with no relief either way. */
export function leanWeight(slot: SlotId, m: Meters, difficulty: Difficulty): number {
  const lean = LEAN[difficulty];
  if (!lean) return 1;
  const r = Math.max(-RELIEF_CAP, Math.min(RELIEF_CAP, relief(slot, m)));
  return Math.exp((lean * r) / RELIEF_SCALE);
}

/** The index of one of `slots`, each as likely as its weight. */
function weighted(rng: Rng, slots: readonly SlotId[], m: Meters, difficulty: Difficulty): number {
  const w = slots.map((s) => leanWeight(s, m, difficulty));
  let x = rng() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < w.length; i++) {
    x -= w[i]!;
    if (x < 0) return i;
  }
  return w.length - 1;
}

/** A slot for the book's petitioner. At normal, any slot at even odds. */
export function leanSlot(rng: Rng, m: Meters, difficulty: Difficulty): SlotId {
  if (!LEAN[difficulty]) return SLOTS[randomInt(rng, SLOTS.length)]!;
  return SLOTS[weighted(rng, SLOTS, m, difficulty)]!;
}

/** Which of the petitioners written ahead comes next, by index. At normal, the first. */
export function leanNext(rng: Rng, slots: readonly SlotId[], m: Meters, difficulty: Difficulty): number {
  if (!LEAN[difficulty] || slots.length < 2) return 0;
  return weighted(rng, slots, m, difficulty);
}

/** `n` of `slots` to offer the model, leaning as the difficulty does; null at normal (the caller
 * shuffles, as it always has). */
export function leanOffer(rng: Rng, slots: readonly SlotId[], n: number, m: Meters, difficulty: Difficulty): SlotId[] | null {
  if (!LEAN[difficulty]) return null;
  const left = [...slots];
  const out: SlotId[] = [];
  while (out.length < n && left.length) out.push(left.splice(weighted(rng, left, m, difficulty), 1)[0]!);
  return out;
}
