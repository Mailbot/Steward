// The realm as a pure reducer: a decision in, the next state and what happened out. No timers and
// no promises, so it can be tested and replayed exactly. What a choice does is decided here, in a
// fixed order: the choice, steadying items, then the rescues (each meter's own ward, the ward,
// second wind), then whether the reign is over. What it does to the major story is major.ts's.
// Who comes next is the scheduler's (scheduler.ts). The input state is never changed.

import type { Effect } from './dilemmas.ts';
import { fill, ordinal } from './fill.ts';
import { beginMajor, completeMajor, inherit, joinChapter, legacyOf, stepChapter, storyChapter, type MajorEvent } from './major.ts';
import type { Edge, MeterId } from './meters.ts';
import { applyEffect, applyMeterWards, applySecondWind, applyWard, choiceEffect, reignEnd, steadyEffect, withoutZeros } from './rules.ts';
import { endText, type Theme } from './theme.ts';
import {
  addFact,
  addItem,
  cloneRealm,
  findStory,
  isChoice,
  isClimax,
  newReign,
  trimEnded,
  type Entry,
  type MajorStep,
  type Queue,
  type RealmState,
  type Story,
  type Visitor,
} from './world.ts';

export type RealmEvent =
  | { type: 'decided'; visitor: string; approved: boolean | null; effect: Effect }
  | { type: 'saved'; item: string; meter: MeterId }
  | { type: 'reprieved'; item: string }
  | { type: 'won'; item: string }
  | { type: 'story-begun'; story: string; title: string }
  | { type: 'story-ended'; story: string; title: string }
  | { type: 'reign-ended'; meter: MeterId; edge: Edge; days: number }
  | MajorEvent;

export interface Decision {
  state: RealmState;
  events: RealmEvent[];
}

/** What remembered facts about the line of rulers are said to be about. */
const RULERS = ['rulers'];

/** The ruler's choice on the visitor before them (news: `approve` only carries on). With no
 * visitor, or the reign over, nothing happens. */
export function decide(state: RealmState, approve: boolean, theme: Theme): Decision {
  const v = state.reign.current;
  if (!v || state.reign.over) return { state, events: [] };
  const s = cloneRealm(state);
  const { world, reign } = s;
  world.tick++;
  if (isChoice(v)) reign.recent = [...reign.recent, v.slot].slice(-4);
  const before = reign.meters;
  const effect = withoutZeros(steadyEffect(choiceEffect(v, approve), before, world.items, world.tick));
  const own = applyMeterWards(applyEffect(before, effect), world.items, reign.wardedMeters);
  const ward = applyWard(own.meters, world.items, reign.warded);
  const wind = applySecondWind(ward.meters, before, world.items, reign.reprieved);
  reign.wardedMeters = own.used;
  reign.warded = ward.warded;
  reign.reprieved = wind.reprieved;
  const saves = ward.saved ? [...own.saved, ward.saved] : own.saved;
  const events: RealmEvent[] = [{ type: 'decided', visitor: v.id, approved: isChoice(v) ? approve : null, effect }];
  for (const saved of saves) events.push({ type: 'saved', ...saved });
  if (wind.by) events.push({ type: 'reprieved', ...wind.by });
  const { outcome, gift, major } = record(s, v, approve, theme, events);
  const { end, meters } = reignEnd(wind.meters);
  reign.meters = meters;
  reign.current = null;
  reign.last = {
    visitor: v.id,
    effect,
    outcome: isChoice(v) ? outcome : null,
    approved: isChoice(v) ? approve : null,
    gift,
    saved: saves[0] ?? null,
    reprieved: wind.by,
    major,
  };
  if (!end) {
    reign.day++;
    return { state: s, events };
  }
  reign.over = true;
  reign.end = end;
  reign.legacy = legacyOf(world);
  world.best = Math.max(world.best, reign.day);
  addFact(world, fill(theme.lexicon.facts.reigned, { nth: ordinal(world.reign), days: reign.day, end: endText(theme, end) }), RULERS);
  events.push({ type: 'reign-ended', ...end, days: reign.day });
  return { state: s, events };
}

/** What is remembered of a decision: a story begun, carried on or ended; what came of an old
 * decision; a step on the major story; the fact the model thought worth keeping; an item won.
 * Changes `s`. */
function record(s: RealmState, v: Visitor, approve: boolean, theme: Theme, events: RealmEvent[]): { outcome: string; gift: string | null; major: MajorStep | null } {
  const { world, reign, queue } = s;
  const outcome = isChoice(v) ? (approve ? v.ifApproved : v.ifRefused) : '';
  const entry: Entry = { reign: world.reign, day: reign.day, asked: `${v.name} asked: ${v.request}`, approved: approve, outcome };
  const serves = approve === ((v.serves ?? 'approve') === 'approve');
  let major: MajorStep | null = null;
  let gift: string | null = null;
  switch (v.kind) {
    case 'seed': {
      const id = `s${world.tick}r${world.reign}`;
      const title = v.title ?? v.name;
      const story: Story = { id, title, premise: v.premise ?? '', people: [...v.about], entries: [entry], part: 2, touched: world.tick, resolved: false, ending: null };
      joinChapter(world, story, v.major);
      world.stories.push(story);
      world.lastSeed = world.tick;
      events.push({ type: 'story-begun', story: id, title });
      break;
    }
    case 'story': {
      const story = findStory(world, v.storyId);
      if (story && !story.resolved) {
        story.entries.push(entry);
        story.touched = world.tick;
        if (isClimax(v)) {
          // A chapter story's climax is a step on the chapter it serves now.
          if (storyChapter(world, story) !== null) major = stepChapter(s, serves, theme, events);
          story.resolved = true;
          story.ending = outcome;
          addFact(world, fill(theme.lexicon.facts.ended, { title: story.title, outcome }), story.people);
          events.push({ type: 'story-ended', story: story.id, title: story.title });
        } else {
          story.part++;
        }
      }
      delete queue.ahead[`story:${v.storyId}`];
      break;
    }
    case 'echo':
      addFact(world, outcome, v.about);
      break;
    case 'news':
      world.lastNews = world.tick;
      if (v.major?.as === 'begins') beginMajor(s, v.major, events);
      break;
    case 'petition':
      if (v.major?.as === 'keystone' && world.major?.id === v.major.id) {
        // A keystone counts as a chapter story of its own, begun and ended today.
        major = stepChapter(s, serves, theme, events);
        world.lastSeed = world.tick;
        if (world.major) world.major.lastStory = world.tick;
      } else if (v.major?.as === 'finale') {
        const done = completeMajor(s, v, approve, theme, events);
        if (done) {
          major = done.step;
          gift = done.relic;
          events.push({ type: 'won', item: gift });
        }
      }
      break;
  }
  if (v.remember) addFact(world, v.remember, v.about);
  if (v.gift === (approve ? 'approve' : 'refuse') && v.giftName) {
    addItem(world, { name: v.giftName, about: v.giftAbout ?? '', kind: v.giftKind ?? 'keepsake', tick: world.tick });
    gift = v.giftName;
    events.push({ type: 'won', item: gift });
  }
  trimEnded(world);
  return { outcome, gift, major };
}

/** The next ruler: the realm carries on, with everything already written. A reign not over is a
 * ruler stepping down (remembered as `why` when given: the work they saw done), and the visitor
 * still waiting on them waits on the next. With a major story under way, the herald tells the new
 * ruler where it was left. */
export function succeed(state: RealmState, theme: Theme, why?: (nth: string, days: number) => string): RealmState {
  const s = cloneRealm(state);
  const { world, reign, queue } = s;
  if (!reign.over) {
    const nth = ordinal(world.reign);
    addFact(world, why ? why(nth, reign.day) : fill(theme.lexicon.facts.stepped_down, { nth, days: reign.day }), RULERS);
  }
  if (reign.current) requeue(queue, reign.current);
  world.reign++;
  s.reign = newReign();
  queue.failed = {};
  inherit(s, world.reign - 1, theme);
  return s;
}

/** A visitor nobody answered, put back at the front of the queue. Changes `queue`. */
function requeue(queue: Queue, v: Visitor): void {
  const own = v.major && v.major.as !== 'chapter' ? (v.major.as === 'begins' || v.major.as === 'inherited' ? 'herald' : v.major.as) : null;
  if (own) queue.ahead[own] ??= v;
  else if (v.steward !== undefined) queue.ahead.steward ??= v;
  else if (v.kind === 'petition') queue.petitions.unshift(v);
  else queue.ahead[v.kind === 'story' ? `story:${v.storyId}` : v.kind] ??= v;
}
