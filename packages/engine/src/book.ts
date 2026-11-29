// The theme's book: a petitioner for every dilemma slot, written by the theme's author. Used
// whenever the model is slow, wrong or missing, so the game always plays.

import { SLOTS, type SlotId } from './dilemmas.ts';
import { fill } from './fill.ts';
import { pickOne, type Rng } from './ports.ts';
import type { Theme } from './theme.ts';
import type { Queue, Visitor } from './world.ts';

/** A visitor before it is given its id (the queue numbers every visitor it takes in). */
export type Draft = Omit<Visitor, 'id'>;

/** `draft` with the queue's next id. Changes `queue`. */
export function numbered(queue: Queue, draft: Draft): Visitor {
  return { id: `v${queue.next++}`, ...draft };
}

export function rollSlot(rng: Rng): SlotId {
  return pickOne(rng, SLOTS);
}

/** The book's petitioner for `slot`. */
export function bookVisitor(theme: Theme, slot: SlotId): Draft {
  const { book, look } = theme.dilemmas[slot];
  return {
    kind: 'petition',
    name: book.name,
    look,
    request: book.plea,
    slot,
    ifApproved: fill(theme.book_outcome.approved, { name: book.name }),
    ifRefused: fill(theme.book_outcome.refused, { name: book.name }),
    remember: '',
    about: [],
    storyId: null,
    part: null,
    title: null,
    premise: null,
    gift: 'none',
    giftName: null,
    giftAbout: null,
    giftKind: null,
    written: false,
  };
}
