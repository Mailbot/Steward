// The twelve dilemma slots and what each choice does to the meters. The same for every theme: a
// theme words each slot (the token the model sees, what it asks, how its petitioner looks, its book
// entry) but never changes a number. Each effect lists its meters in the order they matter most.

import { METERS, type MeterId } from './meters.ts';

export const SLOTS = ['D01', 'D02', 'D03', 'D04', 'D05', 'D06', 'D07', 'D08', 'D09', 'D10', 'D11', 'D12'] as const;

export type SlotId = (typeof SLOTS)[number];
/** How much a choice moves each meter it touches. */
export type Effect = Partial<Record<MeterId, number>>;

export interface Dilemma {
  approve: Effect;
  refuse: Effect;
}

export const DILEMMAS: Readonly<Record<SlotId, Dilemma>> = {
  // Spend to mend something everyone uses: good for defence, and liked.
  D01: { approve: { wealth: -2, power: 2, people: 1 }, refuse: { people: -1, wealth: 1 } },
  // Sell a right that should not be sold: money now, grumbling, and a little lost wonder.
  D02: { approve: { wealth: 3, people: -1, magic: -1 }, refuse: { wealth: -1, people: 1 } },
  // Mercy for someone the law caught: loved for it, a little less feared.
  D03: { approve: { people: 3, power: -2 }, refuse: { people: -2, power: 1 } },
  // Pay for learning open to all: dear, and the arcane (or the science) grows.
  D04: { approve: { wealth: -3, magic: 2, people: 1 }, refuse: { magic: -1, wealth: 1 } },
  // Fortify at the cost of something old and strange.
  D05: { approve: { power: 2, wealth: -2, magic: -1 }, refuse: { power: -2, magic: 1 } },
  // A grand public show: dear, but people and soldiers love it.
  D06: { approve: { people: 2, wealth: -2, power: 1 }, refuse: { wealth: 1, people: -1, power: -1 } },
  // Ban something uncanny: popular and thrifty, and the uncanny withers.
  D07: { approve: { magic: -2, wealth: 1, people: 1 }, refuse: { people: -1, magic: 1 } },
  // Debase the money: wealth now, and everyone paid in it suffers.
  D08: { approve: { wealth: 2, people: -1, power: -1 }, refuse: { wealth: -2, people: 1 } },
  // Let healers work: dear, kind and a little uncanny.
  D09: { approve: { wealth: -2, people: 1, magic: 1 }, refuse: { wealth: 1, people: -1, magic: -1 } },
  // A dangerous experiment: a great surge of the uncanny, and fear.
  D10: { approve: { magic: 3, people: -1, power: -1 }, refuse: { magic: -2, power: 1 } },
  // Melt something precious and strange into weapons.
  D11: { approve: { power: 2, magic: -2, wealth: 1 }, refuse: { power: -1, magic: 1 } },
  // Feed the needy from the soldiers' stores.
  D12: { approve: { people: 3, power: -2, wealth: -1 }, refuse: { people: -3, power: 1 } },
};

export function isSlotId(x: unknown): x is SlotId {
  return typeof x === 'string' && (SLOTS as readonly string[]).includes(x);
}

/** The meters an effect touches, in meter order (what a choice shows: which, never by how much). */
export function touches(effect: Effect): MeterId[] {
  return METERS.filter((m) => effect[m] !== undefined && effect[m] !== 0);
}
