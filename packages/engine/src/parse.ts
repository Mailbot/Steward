// The model's answer, checked. The model writes words and the engine decides everything else, so
// anything wrong falls back: each field is clipped to its length; a dilemma token leaked into prose
// is written out as what it asks; instruction text echoed back is refused; an unknown kind or look
// is replaced by the engine's pick; the theme's not_people are kept out of a story's people; and
// an answer with no name or no request is no visitor at all (the book's petitioner is used). An
// item won is of the kind the engine picked for the request, whatever the answer says. A major
// story's outline is checked the same way, and is no outline at all unless it has its title, its
// five chapters and its finale whole.

import { SLOTS, type SlotId } from './dilemmas.ts';
import type { Draft } from './book.ts';
import { rollSlot } from './book.ts';
import { fill } from './fill.ts';
import type { Rng } from './ports.ts';
import type { Theme } from './theme.ts';
import { LIMITS, type Gift, type ItemKind, type Outline, type OutlineVisitor, type Serves, type Story, type VisitorKind } from './world.ts';

/** The longest each field may be, in characters (people: how many, each at most `person`). An
 * outline's fields: its title as a story's, the epithet as an item's name, a chapter's brief as a
 * premise, a keystone as a visitor, the endings as outcomes, the relic as an item. */
export const LENGTHS = {
  name: 44,
  request: 240,
  outcome: 150,
  remember: 140,
  title: 40,
  premise: 200,
  person: 40,
  people: 4,
  giftName: 40,
  giftAbout: 120,
  opening: 200,
  epithet: 40,
} as const;

/** Phrases from the engine's own task templates: an answer that repeats one is not a visitor. Nor
 * is one that writes the answer's own field names into the plea. */
const ECHOED = /memorable name, with a|a single sentence of their own|what they ask, in their own|\b(if ?approved|if ?refused|gift ?name|gift ?about)\s*:/i;

const words = (s: string) => new Set(s.toLowerCase().match(/[\p{L}\p{N}']+/gu) ?? []);

/** Whether two pleas say much the same: most of their words shared. */
export function samePlea(a: string, b: string): boolean {
  const x = words(a);
  const y = words(b);
  if (!x.size || !y.size) return false;
  let shared = 0;
  for (const w of x) if (y.has(w)) shared++;
  return shared / (x.size + y.size - shared) >= 0.75;
}

/** At most `max` characters, whitespace tidied, cut at a word and marked "…" if it had to be. */
export function clip(v: unknown, max: number): string {
  const s = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : '';
  if (s.length <= max) return s;
  const cut = s.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > Math.floor(max / 2) ? cut.slice(0, space) : cut).replace(/[,;:]$/, '')}…`;
}

const escape = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Any of the theme's dilemma tokens in `text` ("a tax on the token_here"), written out as what it asks. */
export function unleak(theme: Theme, text: string): string {
  let out = text;
  for (const slot of SLOTS) {
    const { token, ask } = theme.dilemmas[slot];
    out = out.replace(new RegExp(`\\b${escape(token)}\\b`, 'g'), ask);
  }
  return out;
}

/** The slot a token names, if it names one. */
export function slotOf(theme: Theme, token: unknown): SlotId | null {
  return SLOTS.find((s) => theme.dilemmas[s].token === token) ?? null;
}

/** A matcher for the theme's not_people, with or without "the". */
function notPeople(theme: Theme): (p: string) => boolean {
  const names = theme.prompt.not_people.map(escape);
  if (!names.length) return () => false;
  const re = new RegExp(`^(the )?(${names.join('|')})$`, 'i');
  return (p) => re.test(p);
}

/** The model's answer to a request of `kind`, checked; null if it is no visitor. `story`: the
 * story the request was for (the next part's, or the one an echo returns to); `gift`: the kind of
 * item the request said may be won. */
export function parseAnswer(raw: string, kind: VisitorKind, theme: Theme, rng: Rng, story?: Story, gift: ItemKind = 'keepsake'): Draft | null {
  const j = jsonIn(raw);
  if (!j) return null;
  const name = clip(j.name, LENGTHS.name);
  const request = clip(unleak(theme, clip(j.request, LENGTHS.request * 2)), LENGTHS.request);
  if (!name || !request || ECHOED.test(`${name} ${request}`)) return null;
  // A story's next part that only asks again what an earlier part asked is no new part.
  if (story?.entries.some((e) => samePlea(e.asked.replace(/^.*? asked: /, ''), request))) return null;
  const slot = slotOf(theme, j.kind) ?? rollSlot(rng);
  const look = kind === 'news' ? theme.news_look : theme.looks.includes(j.look as string) ? (j.look as string) : theme.dilemmas[slot].look;
  const outcome = (v: unknown, fallback: string) => clip(unleak(theme, clip(v, LENGTHS.outcome * 2)), LENGTHS.outcome) || fill(fallback, { name });
  const ifApproved = kind === 'news' ? '' : outcome(j.ifApproved, theme.prompt.fallback.approved);
  const ifRefused = kind === 'news' ? '' : outcome(j.ifRefused, theme.prompt.fallback.refused);
  const title = clip(j.title, LENGTHS.title);
  const premise = clip(j.premise, LENGTHS.premise);
  // A story with no name or premise is only a petition.
  const k: VisitorKind = kind === 'seed' && (!title || !premise) ? 'petition' : kind;
  const climax = k === 'story' && (story?.part ?? 0) >= LIMITS.parts;
  const winner = giftOf(j, k, climax);
  const isOut = notPeople(theme);
  const people = (Array.isArray(j.people) ? j.people : [])
    .map((p) => clip(p, LENGTHS.person))
    .filter((p) => p && !isOut(p) && p.toLowerCase() !== title.toLowerCase())
    .slice(0, LENGTHS.people);
  const won = winner !== 'none';
  return {
    kind: k,
    name,
    look,
    request,
    slot,
    ifApproved,
    ifRefused,
    remember: k === 'petition' ? '' : clip(unleak(theme, clip(j.remember, LENGTHS.remember * 2)), LENGTHS.remember),
    about: k === 'seed' ? (people.length ? people : [name]) : [name, ...(story?.people ?? [])],
    storyId: story?.id ?? null,
    part: k === 'story' ? (story?.part ?? null) : null,
    title: k === 'seed' ? title : null,
    premise: k === 'seed' ? unleak(theme, premise) : null,
    gift: winner,
    giftName: won ? clip(j.giftName, LENGTHS.giftName) : null,
    giftAbout: won ? clip(unleak(theme, clip(j.giftAbout, LENGTHS.giftAbout * 2)), LENGTHS.giftAbout) : null,
    giftKind: won ? gift : null,
    written: true,
    // A chapter story's climax says which choice serves the chapter; approving, if it did not.
    ...(climax && story?.major ? { serves: servesOf(j.serves) } : {}),
  };
}

const servesOf = (v: unknown): Serves => (v === 'refuse' ? 'refuse' : 'approve');

/** Phrases from the outline's task: an outline that repeats one is not an outline. */
const OUTLINE_ECHOED = /a few words|one sentence|what they ask, in their own|the first sign of it|the visitor at the heart/i;

/** The model's outline for a major story, checked; null if it is none: not exactly five chapters,
 * or a title, a chapter's title or brief, a keystone's or the finale's name or request, an ending,
 * the epithet or the relic's name missing, or the task echoed back. A look or kind it does not
 * know is the engine's pick; a choice that serves, if it names none, is approving. */
export function parseOutline(raw: string, theme: Theme, rng: Rng): Outline | null {
  const j = jsonIn(raw);
  if (!j || !Array.isArray(j.chapters) || j.chapters.length !== LIMITS.chapters) return null;
  const prose = (v: unknown, max: number) => clip(unleak(theme, clip(v, max * 2)), max);
  const visitor = (v: unknown): OutlineVisitor | null => {
    const o = objectIn(v);
    const name = clip(o.name, LENGTHS.name);
    const request = prose(o.request, LENGTHS.request);
    if (!name || !request) return null;
    const slot = slotOf(theme, o.kind) ?? rollSlot(rng);
    const look = theme.looks.includes(o.look as string) ? (o.look as string) : theme.dilemmas[slot].look;
    return { name, look, request, slot, serves: servesOf(o.serves) };
  };
  const chapters = j.chapters.map((c) => {
    const o = objectIn(c);
    const keystone = visitor(o.keystone);
    const title = clip(o.title, LENGTHS.title);
    const brief = prose(o.brief, LENGTHS.premise);
    return keystone && title && brief ? { title, brief, keystone } : null;
  });
  const f = objectIn(j.finale);
  const finale = visitor(f);
  const won = prose(f.won, LENGTHS.outcome);
  const costly = prose(f.costly, LENGTHS.outcome);
  const relic = objectIn(j.relic);
  const outline = {
    book: null,
    title: clip(j.title, LENGTHS.title),
    premise: prose(j.premise, LENGTHS.premise),
    opening: prose(j.opening, LENGTHS.opening),
    epithet: clip(j.epithet, LENGTHS.epithet),
    relic: { name: clip(relic.name, LENGTHS.giftName), about: prose(relic.about, LENGTHS.giftAbout) },
  };
  if (!outline.title || !outline.premise || !outline.opening || !outline.epithet || !outline.relic.name || !finale || !won || !costly) return null;
  if (!chapters.every((c): c is Outline['chapters'][number] => c !== null)) return null;
  const all: Outline = { ...outline, chapters, finale: { ...finale, won, costly } };
  return OUTLINE_ECHOED.test(JSON.stringify(all)) ? null : all;
}

/** `v` if it is an object, else an empty one. */
function objectIn(v: unknown): Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v) ? (v as Record<string, unknown>) : {};
}

/** Which choice wins an item. Only a story's climax or an echo can win one, and a climax always
 * does: if the model left it out, approving wins it. No name, no item. */
function giftOf(j: Record<string, unknown>, kind: VisitorKind, climax: boolean): Gift {
  if (!climax && kind !== 'echo') return 'none';
  if (!clip(j.giftName, LENGTHS.giftName)) return 'none';
  if (j.gift === 'approve' || j.gift === 'refuse') return j.gift;
  return climax ? 'approve' : 'none';
}

/** The JSON object in the model's answer (from its first '{' to its last '}'), or null. */
function jsonIn(raw: string): Record<string, unknown> | null {
  const m = /\{[\s\S]*\}/.exec(raw);
  if (!m) return null;
  try {
    const j: unknown = JSON.parse(m[0]);
    return typeof j === 'object' && j !== null && !Array.isArray(j) ? (j as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}
