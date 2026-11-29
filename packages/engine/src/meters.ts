// The four meters. Their ids say what each stands for, and a theme gives each its title, so the ids
// never reach a prompt or a screen. Each runs 0 to 10 and starts at 5; a meter at either end
// finishes the reign, which stops a yes to everything, or a no to everything, from working.

export const METERS = ['wealth', 'people', 'power', 'magic'] as const;

export type MeterId = (typeof METERS)[number];
export type Meters = Record<MeterId, number>;
/** Which end a meter reached. */
export type Edge = 'empty' | 'full';

export const METER_MIN = 0;
export const METER_MAX = 10;
export const METER_START = 5;

export function isMeterId(x: unknown): x is MeterId {
  return typeof x === 'string' && (METERS as readonly string[]).includes(x);
}

export function startMeters(): Meters {
  return { wealth: METER_START, people: METER_START, power: METER_START, magic: METER_START };
}

export function clampMeter(v: number): number {
  return Math.min(METER_MAX, Math.max(METER_MIN, v));
}

/** The end a meter is at, if it is at one. */
export function edgeOf(v: number): Edge | null {
  if (v <= METER_MIN) return 'empty';
  if (v >= METER_MAX) return 'full';
  return null;
}
