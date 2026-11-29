// The rules, as pure functions over plain data: what a choice does to the meters, with the stakes
// raised for a story's later parts, echoes, and a major story's keystones and finale; what
// steadying items, the wards and second wind do; when a reign ends; and which kind of item a
// climax, an echo or a relic is. Every number here is fixed for every theme.

import { DILEMMAS, type Effect } from './dilemmas.ts';
import { METERS, METER_MAX, METER_MIN, METER_START, clampMeter, edgeOf, type Edge, type MeterId, type Meters } from './meters.ts';
import { pickOne, type Rng } from './ports.ts';
import { ITEM_TIERS, isChoice, isClimax, steadies, wards, type Item, type ItemKind, type Visitor } from './world.ts';

/** The most a single choice moves one meter, whatever the stakes: a meter at 5 survives it. */
export const MAX_STEP = 4;
/** Steadying items act on every day (counted across reigns) that is a multiple of this. */
export const STEADY_EVERY = 6;
/** How often a climax, and an echo, gives a rare item rather than a common one. */
export const RARE_ODDS = { climax: 0.15, echo: 0.3 } as const;

/** How much more is at stake than a petition, in halves: a story's parts 3 and 4, an echo, and a
 * major story's keystones and finale, half as much again. */
export function stakes(v: Visitor): number {
  if (v.major?.as === 'keystone' || v.major?.as === 'finale') return 3;
  if (v.kind === 'story') return (v.part ?? 1) >= 3 ? 3 : 2;
  return v.kind === 'echo' ? 3 : 2;
}

/** How the stakes show: 'climax' for a story's last part and a major story's finale, 'high' for
 * the rest above a petition. */
export function stakesLabel(v: Visitor): 'high' | 'climax' | null {
  if (stakes(v) <= 2) return null;
  return isClimax(v) || v.major?.as === 'finale' ? 'climax' : 'high';
}

/** A change scaled by the stakes, rounded away from zero, at most MAX_STEP either way. */
export function scaled(d: number, halves: number): number {
  return Math.sign(d) * Math.min(Math.floor((Math.abs(d) * halves + 1) / 2), MAX_STEP);
}

/** What answering `v` does to the meters, before items. News has no choice and does nothing. */
export function choiceEffect(v: Visitor, approve: boolean): Effect {
  if (!isChoice(v)) return {};
  const base = approve ? DILEMMAS[v.slot].approve : DILEMMAS[v.slot].refuse;
  const out: Effect = {};
  for (const [m, d] of Object.entries(base) as [MeterId, number][]) out[m] = scaled(d, stakes(v));
  return out;
}

/** On a steadying day, each steadying item moves its meter a step back toward the middle (after
 * what the choice did). */
export function steadyEffect(effect: Effect, meters: Meters, items: readonly Item[], tick: number): Effect {
  if (tick % STEADY_EVERY !== 0) return effect;
  const out: Effect = { ...effect };
  for (const item of items) {
    const m = steadies(item.kind);
    if (!m) continue;
    const v = meters[m] + (out[m] ?? 0);
    if (v !== METER_START) out[m] = (out[m] ?? 0) + (v < METER_START ? 1 : -1);
  }
  return out;
}

/** `effect` without the meters it leaves where they were. */
export function withoutZeros(effect: Effect): Effect {
  return Object.fromEntries(Object.entries(effect).filter(([, d]) => d !== 0)) as Effect;
}

export function applyEffect(meters: Meters, effect: Effect): Meters {
  const out = { ...meters };
  for (const [m, d] of Object.entries(effect) as [MeterId, number][]) out[m] += d;
  return out;
}

/** A meter at an edge, set back a step from it: to 1, or to 9. */
const backFromEdge = (v: number): number => (v <= METER_MIN ? METER_MIN + 1 : METER_MAX - 1);

/** A meter a ward kept from its edge, and the item that did. */
export interface MeterSave {
  item: string;
  meter: MeterId;
}

/** A meter ward keeps its own meter from either edge, once a reign: back to 1, or to 9. Each
 * meter's ward has a charge of its own; `used` lists the meters whose ward has been used. */
export function applyMeterWards(meters: Meters, items: readonly Item[], used: readonly MeterId[]): { meters: Meters; used: MeterId[]; saved: MeterSave[] } {
  const out = { ...meters };
  const now = [...used];
  const saved: MeterSave[] = [];
  for (const m of METERS) {
    const ward = items.find((i) => wards(i.kind) === m);
    if (!ward || now.includes(m) || edgeOf(out[m]) === null) continue;
    out[m] = backFromEdge(out[m]);
    now.push(m);
    saved.push({ item: ward.name, meter: m });
  }
  return { meters: out, used: now, saved };
}

/** A ward keeps one meter from its edge, once a reign: back to 1, or to 9. */
export function applyWard(meters: Meters, items: readonly Item[], warded: boolean): { meters: Meters; warded: boolean; saved: MeterSave | null } {
  const ward = items.find((i) => i.kind === 'ward');
  if (warded || !ward) return { meters, warded, saved: null };
  const m = METERS.find((id) => edgeOf(meters[id]) !== null);
  if (!m) return { meters, warded, saved: null };
  const out = { ...meters, [m]: backFromEdge(meters[m]) };
  return { meters: out, warded: true, saved: { item: ward.name, meter: m } };
}

/** Second wind turns back a choice that would end the reign, once a reign: the meters stay as
 * they were before it (`before`). */
export function applySecondWind(meters: Meters, before: Meters, items: readonly Item[], reprieved: boolean): { meters: Meters; reprieved: boolean; by: { item: string } | null } {
  const wind = items.find((i) => i.kind === 'second_wind');
  if (reprieved || !wind || !METERS.some((m) => edgeOf(meters[m]) !== null)) return { meters, reprieved, by: null };
  return { meters: { ...before }, reprieved: true, by: { item: wind.name } };
}

/** How the reign ends, if a meter reached an edge (the last such meter, in meter order), and the
 * meters clamped to their range. */
export function reignEnd(meters: Meters): { end: { meter: MeterId; edge: Edge } | null; meters: Meters } {
  let end: { meter: MeterId; edge: Edge } | null = null;
  const out = { ...meters };
  for (const m of METERS) {
    const edge = edgeOf(out[m]);
    if (edge) end = { meter: m, edge };
    out[m] = clampMeter(out[m]);
  }
  return { end, meters: out };
}

/** The kind of item a climax or an echo gives: a rare kind at RARE_ODDS, else a common one; a
 * major story's relic is always rare. Never a kind in `held`, unless every kind of that tier is
 * (then one of the other tier, then a keepsake). */
export function pickItemKind(held: readonly ItemKind[], source: keyof typeof RARE_ODDS | 'relic', rng: Rng): ItemKind {
  const rare = source === 'relic' || rng() < RARE_ODDS[source];
  for (const tier of rare ? [ITEM_TIERS.rare, ITEM_TIERS.common] : [ITEM_TIERS.common, ITEM_TIERS.rare]) {
    const free = tier.filter((k) => !held.includes(k));
    if (free.length) return pickOne(rng, free);
  }
  return 'keepsake';
}
