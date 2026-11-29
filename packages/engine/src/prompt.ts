// The model's request, in layers with one owner each. The system message is the engine's frame
// filled with the theme's setting: the same for every call under one theme, so the model can reuse
// its reading of it. The user message is the task (the engine's template for the kind, filled with
// the theme's words, or the theme's own template), the options on offer, and the realm now. An
// item to be won is the engine's pick: the model is told what it does, and names it to fit. A
// chapter story's visitors are told the major story and the chapter they serve, and news what is
// under way; a petitioner is told none of it. A major story's outline is one request of its own.
// Nothing here names a setting: every setting word is a slot the theme fills.

import { leanOffer } from './difficulty.ts';
import { SLOTS, type SlotId } from './dilemmas.ts';
import { capitalise, fill, ordinal, placeholders } from './fill.ts';
import { chapterNow, storyChapter, underWay } from './major.ts';
import { METERS, METER_MAX } from './meters.ts';
import { pickOne, shuffled, type Rng, type WriteRequest } from './ports.ts';
import { outlineSchema, schemaFor } from './schema.ts';
import { itemText, type TaskKind, type Theme } from './theme.ts';
import { LIMITS, openStories, relevant, type Entry, type ItemKind, type Reign, type Story, type VisitorKind, type World } from './world.ts';

/** The frame and the setting: what the game is, the theme's world and words, the rules of an answer. */
export const FRAME = [
  'You write for {name}: {world}',
  'Each {day} one visitor comes to {seat}, before the {ruler}, who approves or refuses their request. Keep names, places and events consistent with what {realm} remembers.',
  '{voice}',
  'The {ruler} keeps four meters: {labels}. A meter at 0 or {max} ends a {reign}.',
  '',
  'Write only the fields asked for, as one JSON object.',
  '"request": what they ask, in their own voice, one sentence (never write a kind\'s id in it).',
  '"ifApproved" and "ifRefused": what comes of that choice, one short sentence each (under 20 words).',
  '"remember": one short fact worth remembering later (a name, a debt, a place, a promise), or "".',
  'Reply with JSON only.',
].join('\n');

/** The engine's task for each kind. A theme may replace any of them (prompt.tasks), using the
 * placeholders theme.ts lists for it. */
export const TASKS: Readonly<Record<TaskKind, string>> = {
  petition:
    'a new visitor with a request of their own ("name": a memorable name, with a trade or a title; "request": what they ask, in a single sentence of their own). ' +
    "It may touch on what {realm} remembers, but needn't. The visitor is {cast}.",
  seed:
    'a visitor whose request begins a new story that will unfold over several visits: {hooks}. ' +
    '"title": the story\'s short name; "premise": one sentence of what it\'s about; "people": the people and places in it (up to 4). The visitor is {cast}.',
  story: 'the next visitor in "{title}" (part {part} of {parts}): {turn}. The request must be new: not one already made in this story.',
  climax:
    'the visitor for the CLIMAX of "{title}": the stakes are highest, and it ends whatever the {ruler} chooses, so "ifApproved" and "ifRefused" each end the story, differently. ' +
    'One choice wins {office} something ({gifts}). What it does: {effect}. Set "gift" to "approve" or "refuse", name it to fit what it does in "giftName", and say what it is in "giftAbout" (one sentence).',
  echo:
    'someone who comes back because of that decision long ago: its consequences have grown. Their request follows from it. ' +
    'If one choice would win {office} something (what it does: {effect}), set "gift" to "approve" or "refuse", name it to fit what it does in "giftName" and say what it is in "giftAbout"; else "gift": "none".',
  news:
    "{herald}'s news, no request: something that has happened in {realm}, often because of the {ruler}'s past decisions or a story under way " +
    '("name": who brings or sent the news; "request": the news, two sentences at most).',
};

/** How a story's middle parts turn: the second a twist, the third a harder choice. */
const TURNS = {
  twist: 'a twist or complication that follows from what happened',
  cost: 'a hard choice with a real cost either way, the stakes rising',
};

/** What a chapter story's visitor is told besides its task: what it is part of, and (at the
 * climax) which choice serves the chapter. */
const CHAPTER_TASKS = {
  seed: 'This new story belongs to chapter {n} of the major story below: begin it from that chapter\'s brief.',
  story: 'This story belongs to chapter {n} of the major story below: keep to that chapter\'s brief.',
  serves: 'Set "serves" to the choice that moves chapter {n} on: "approve" or "refuse". The other choice sets it back.',
};

/** The task for a major story's outline. Every field is said in turn, in the order the answer
 * gives them, so a small model knows what each one is for. */
export const OUTLINE_TASK = [
  'the outline of a major story: one long story told over many {day}s, in {chapters} chapters and a finale. Start from this idea: {epic}.',
  '"title": its name, a few words. "premise": one sentence: what is at stake for {realm}. "opening": one sentence {herald} says when it begins: the first sign of it.',
  '"chapters": exactly {chapters}, in order. Each chapter is one step toward the finale, follows from the one before, and is harder than the last. Each has "title" (a few words), "brief" (one sentence: the problem the chapter is about) and "keystone": the visitor at the heart of the chapter, with "name", "look", "request" (what they ask, in their own voice, one sentence), "kind" (what they ask for) and "serves" ("approve" if approving them moves the major story on, "refuse" if refusing does).',
  '"finale": the last visitor, who settles what the premise set up: "name", "look", "request", "kind", "serves", "won" (one sentence: how it ends when the {ruler} makes the choice that serves it) and "costly" (one sentence: how it ends, at a cost, after the other choice).',
  '"epithet": what the {ruler}s who finish it will be called, a few words. "relic": what it leaves {office}: "name" and "about" (one sentence).',
].join('\n');

/** What a request is written from. */
export interface PromptContext {
  world: World;
  reign: Reign;
  /** The story this is the next part of (story), or the one an echo returns to. */
  story?: Story;
  /** The decision an echo returns to. */
  past?: Entry;
  /** Slots asked for lately: a petitioner is offered others. */
  avoid: readonly SlotId[];
  /** The kind of item a climax or an echo may win, as the engine picked it (a keepsake if none
   * was). */
  gift?: ItemKind;
  /** What your Steward is working on, in plain words, for a petitioner's concern to echo softly. */
  work?: string;
}

/** How a petitioner is told of the Steward's work: to let it show in their own concern, never by
 * name, so the game hints at the work without leaving its world. */
export const ECHO_TASK =
  "ECHO SOFTLY: elsewhere, the {steward} is at work on this: {work}. Let this visitor's concern quietly rhyme with that work, in {realm}'s own terms and things. Never name it, or anything from it.";

type Words = Record<'name' | 'ruler' | 'realm' | 'seat' | 'office' | 'day' | 'reign' | 'herald' | 'hooks' | 'gifts', string>;

/** The theme's words every template may use. */
function words(theme: Theme): Words {
  const lex = theme.lexicon;
  return {
    name: theme.name,
    ruler: lex.ruler.toLowerCase(),
    realm: lex.realm,
    seat: lex.seat,
    office: lex.office,
    day: lex.day.toLowerCase(),
    reign: lex.reign,
    herald: theme.prompt.herald,
    hooks: theme.prompt.hooks,
    gifts: theme.prompt.gifts,
  };
}

/** The system message: identical for every call under one theme. */
export function systemMessage(theme: Theme): string {
  const labels = METERS.map((m) => theme.meters[m].label).join(', ');
  return fill(FRAME, { ...words(theme), world: theme.prompt.world, voice: theme.prompt.voice, labels, max: METER_MAX });
}

/** Which template a kind of request uses: a story's last part has its own. */
export function taskKind(kind: VisitorKind, story?: Story): TaskKind {
  return kind === 'story' && (story?.part ?? 0) >= LIMITS.parts ? 'climax' : kind;
}

/** The task, filled: the theme's own template for the kind if it has one, else the engine's. A
 * climax or an echo says what `gift`, the item to be won, does. */
export function taskText(theme: Theme, kind: VisitorKind, story: Story | undefined, rng: Rng, gift: ItemKind = 'keepsake'): string {
  const task = taskKind(kind, story);
  const template = theme.prompt.tasks[task] ?? TASKS[task];
  const slots: Record<string, string | number> = { ...words(theme) };
  if (placeholders(template).includes('cast')) slots.cast = pickOne(rng, theme.prompt.cast);
  if (task === 'climax' || task === 'echo') slots.effect = itemText(theme, gift);
  if (story) {
    slots.title = story.title;
    slots.part = story.part;
    slots.parts = LIMITS.parts;
    slots.turn = story.part === 2 ? TURNS.twist : TURNS.cost;
  }
  return fill(template, slots);
}

/** What may be asked for and how the visitor may look. A petitioner or a story's first visitor is
 * offered four, none of them asked for lately; a story's later visitors anything that fits. */
function optionsText(theme: Theme, kind: VisitorKind, avoid: readonly SlotId[], rng: Rng, world: World, reign: Reign): string[] {
  if (kind === 'news') return [];
  const fresh = SLOTS.filter((s) => !avoid.includes(s));
  const pool = fresh.length >= 4 ? fresh : SLOTS;
  // Away from normal, a petitioner's kinds, a new story's and a story's next part's lean as the
  // difficulty does: four of them, as a petitioner is always offered.
  const leaning = kind === 'petition' || kind === 'seed' || kind === 'story' ? leanOffer(rng, kind === 'story' ? SLOTS : pool, 4, reign.meters, world.difficulty) : null;
  const offer = leaning ?? (kind === 'petition' || kind === 'seed' ? shuffled(rng, pool).slice(0, 4) : SLOTS);
  const kinds = offer.map((s) => `${theme.dilemmas[s].token} (${theme.dilemmas[s].ask})`).join('; ');
  return [`"kind" is what the request asks for, one of: ${kinds}.`, `"look" is how the visitor looks, one of: ${theme.looks.join(', ')}.`];
}

function entryText(theme: Theme, e: Entry): string {
  const w = words(theme);
  return `${capitalise(w.reign)} ${e.reign}, ${w.day} ${e.day}: ${e.asked} The ${w.ruler} ${e.approved ? 'approved' : 'refused'}: ${e.outcome}`;
}

/** The chapter (0 to 4) a request serves: a new story's while a chapter is under way, a chapter
 * story's own; null for every other request. */
function chapterOf(kind: VisitorKind, ctx: PromptContext): number | null {
  if (kind === 'seed') return chapterNow(ctx.world);
  return kind === 'story' ? storyChapter(ctx.world, ctx.story) : null;
}

/** The realm now. A petitioner stands alone: no memories, so petitions don't keep circling one
 * theme; everyone else is told what the realm remembers that bears on them. A chapter story's
 * visitor is told the major story and its chapter, and news what is under way. */
function stateText(theme: Theme, kind: VisitorKind, ctx: PromptContext, chapter: number | null): string[] {
  const { world, reign, story, past } = ctx;
  const w = words(theme);
  const realm = theme.lexicon.realm.toUpperCase();
  const meters = METERS.map((m) => `${theme.meters[m].label} ${reign.meters[m]}/${METER_MAX}`).join(', ');
  const lines = [`${realm} NOW: the ${ordinal(world.reign)} ${w.ruler}. ${meters}.`];
  const alone = kind === 'petition';
  const major = underWay(world);
  const ch = chapter === null ? undefined : major?.outline.chapters[chapter];
  const keys = [...(story ? [...story.people, story.title] : []), ...(major && ch ? [major.outline.title, ch.title] : [])];
  const facts = alone ? [] : relevant(world, keys);
  if (facts.length) lines.push(`${realm} REMEMBERS:`, ...facts.map((f) => `- ${f.text}`));
  if (!alone && world.items.length) lines.push(`${theme.lexicon.office.toUpperCase()} HOLDS: ${world.items.map((i) => i.name).join(', ')}.`);
  const told = world.stories.filter((s) => s.resolved).map((s) => `"${s.title}"`);
  if (kind === 'seed' && told.length) lines.push(`STORIES ALREADY TOLD (begin a different one): ${told.join(', ')}.`);
  const open = alone ? [] : openStories(world).filter((s) => s.id !== story?.id);
  if (open.length) lines.push(`STORIES UNDER WAY: ${open.map((s) => `"${s.title}"`).join(', ')}.`);
  if (major && kind === 'news') {
    const now = major.outline.chapters[major.chapter];
    lines.push(`MAJOR STORY UNDER WAY: "${major.outline.title}", ${now ? `at chapter ${major.chapter + 1} of ${LIMITS.chapters}, "${now.title}"` : 'at its finale'}.`);
  }
  if (major && ch && chapter !== null) {
    lines.push('', `THE MAJOR STORY "${major.outline.title}": ${major.outline.premise}`, `CHAPTER ${chapter + 1} OF ${LIMITS.chapters}, "${ch.title}": ${ch.brief}`);
  }
  if (story && kind === 'story') {
    lines.push('', `THE STORY "${story.title}": ${story.premise} People in it: ${story.people.join(', ')}.`, 'So far:');
    lines.push(...story.entries.slice(-4).map((e) => `- ${entryText(theme, e)}`));
  }
  if (past && kind === 'echo') lines.push('', `LONG AGO: ${entryText(theme, past)}${story ? ` (part of "${story.title}")` : ''}`);
  return lines;
}

/** The whole request for a visitor of `kind`. */
export function buildRequest(theme: Theme, kind: VisitorKind, ctx: PromptContext, rng: Rng): WriteRequest {
  const options = optionsText(theme, kind, ctx.avoid, rng, ctx.world, ctx.reign);
  const task = taskText(theme, kind, ctx.story, rng, ctx.gift);
  const climax = taskKind(kind, ctx.story) === 'climax';
  const chapter = chapterOf(kind, ctx);
  const n = (chapter ?? 0) + 1;
  const told = chapter === null ? [] : [fill(kind === 'seed' ? CHAPTER_TASKS.seed : CHAPTER_TASKS.story, { n }), ...(climax ? [fill(CHAPTER_TASKS.serves, { n })] : [])];
  const echo = kind === 'petition' && ctx.work ? [fill(ECHO_TASK, { steward: theme.lexicon.work.steward, work: ctx.work, realm: theme.lexicon.realm })] : [];
  const user = [`WRITE: ${task}`, ...told, ...echo, ...options, '', ...stateText(theme, kind, ctx, chapter)].join('\n');
  return { kind, system: systemMessage(theme), user, schema: schemaFor(theme, kind, climax, climax && chapter !== null) };
}

/** How many of the newest things remembered an outline is told. */
const OUTLINE_FACTS = 3;

/** The request for a major story's outline: one idea from the theme's epics, every kind and look,
 * a little of what the realm remembers, and the major stories already told. */
export function outlineRequest(theme: Theme, ctx: { world: World; reign: Reign }, rng: Rng): WriteRequest {
  const { world } = ctx;
  const w = words(theme);
  const task = fill(OUTLINE_TASK, { ...w, chapters: LIMITS.chapters, epic: pickOne(rng, theme.prompt.epics) });
  const kinds = SLOTS.map((s) => `${theme.dilemmas[s].token} (${theme.dilemmas[s].ask})`).join('; ');
  const options = [`"kind" is what a visitor asks for, one of: ${kinds}.`, `"look" is how a visitor looks, one of: ${theme.looks.join(', ')}.`];
  const realm = theme.lexicon.realm.toUpperCase();
  const lines = [`${realm} NOW: the ${ordinal(world.reign)} ${w.ruler}.`];
  const facts = relevant(world, [], OUTLINE_FACTS);
  if (facts.length) lines.push(`${realm} REMEMBERS:`, ...facts.map((f) => `- ${f.text}`));
  const told = world.majors.map((d) => `"${d.title}"`);
  if (told.length) lines.push(`MAJOR STORIES ALREADY TOLD (begin a different one): ${told.join(', ')}.`);
  const user = [`WRITE: ${task}`, ...options, '', ...lines].join('\n');
  return { kind: 'major', system: systemMessage(theme), user, schema: outlineSchema(theme) };
}
