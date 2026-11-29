// How long a major story takes: the real scheduler, a model that answers every request at once
// (an outline, the chapters' stories, petitioners, news), and a player who always makes the choice
// that serves the major story and otherwise keeps the meters nearest the middle, reign after reign,
// until it completes. Pinned as the balance test pins reign length (tools/test/simulate.test.ts).
//
// The bands were set from the run after the balance pass, seeds 1 to 8,
// counting from the herald's announcement:
//
//   seed    1   2   3   4   5   6   7   8     median
//   days   87 103  93  91  94 102 101 100     94  (the design's estimate: 80 to 120)
//   rulers  6   5   6   3   4   1   4   5      4  (the design's estimate: 5 to 8; reigns are longer now)
//
// With no model at all, the theme's own major story is told and carried by its keystones alone:
// 50 or 51 days, two keystones a chapter, 5 to 9 rulers.

import { describe, expect, it } from 'vitest';
import { METERS, SLOTS, Scheduler, applyEffect, choiceEffect, newRealm, seededRng, type RealmState, type Visitor, type WriteRequest } from '../src/index.ts';
import { ManualClock, ScriptWriter, stubTheme } from './helpers.ts';

const theme = stubTheme();
const tokens = SLOTS.map((s) => theme.dilemmas[s].token);

/** A model that answers every request at once, asking for each kind of thing in turn. */
function instantWriter(): ScriptWriter {
  let n = 0;
  return new ScriptWriter((req: WriteRequest) => {
    n++;
    const base = { name: `Bo ${n}`, look: 'blib', request: `Plea ${n}.`, kind: tokens[n % tokens.length], ifApproved: 'Yes.', ifRefused: 'No.', remember: '' };
    switch (req.kind) {
      case 'major':
        return JSON.stringify({
          title: 'The Long Zorp',
          premise: 'A zorp az long az the Wubble.',
          opening: 'The plonks hummo.',
          chapters: [1, 2, 3, 4, 5].map((c) => ({ title: `Zorp ${c}`, brief: 'zorps', keystone: { name: `Keyo ${c}`, look: 'blob', request: 'Zib!', kind: tokens[c], serves: c % 2 ? 'approve' : 'refuse' } })),
          finale: { name: 'Fino', look: 'blub', request: 'Zib, the end?', kind: tokens[9], serves: 'approve', won: 'Clean endo.', costly: 'Costly endo.' },
          epithet: 'the Long Zorpers',
          relic: { name: 'Zorp Shell', about: 'A shell.' },
        });
      case 'seed':
        return JSON.stringify({ ...base, title: `Snoz ${n}`, premise: 'A snoz.', people: [`Po ${n}`] });
      case 'story':
        return JSON.stringify({ ...base, gift: 'approve', giftName: `Cup ${n}`, giftAbout: 'A cup.', serves: n % 2 ? 'approve' : 'refuse' });
      case 'echo':
        return JSON.stringify({ ...base, gift: 'none' });
      case 'news':
        return JSON.stringify({ name: 'Pip', request: 'It rained.' });
      default:
        return JSON.stringify(base);
    }
  });
}

/** Serves the major story when a choice can; otherwise keeps the meters nearest the middle. */
function serving(v: Visitor, s: RealmState): boolean {
  if (v.serves) return v.serves === 'approve';
  const spread = (approve: boolean) => Math.max(...METERS.map((m) => Math.abs(applyEffect(s.reign.meters, choiceEffect(v, approve))[m] - 5)));
  return spread(true) <= spread(false);
}

interface Run {
  /** Days from the herald's announcement to the finale, and the rulers who carried it. */
  days: number;
  rulers: number;
  begun: number;
  keystones: number;
  chapterStories: number;
  ending: string;
  title: string;
}

/** Plays from a new realm until the first major story completes. */
async function playToTheEnd(seed: number, writer: ScriptWriter): Promise<Run> {
  const clock = new ManualClock();
  const sch = new Scheduler({ theme, writer, clock, rng: seededRng(seed), state: newRealm() });
  sch.start();
  let begun = -1;
  let beganUnder = 0;
  let keystones = 0;
  let chapterStories = 0;
  for (let i = 0; i < 5000 && !sch.state.world.majors.length; i++) {
    await sch.idle();
    const s = sch.state;
    if (s.reign.over) sch.succeed();
    else if (!s.reign.current) clock.advance(8000);
    else {
      if (s.reign.current.major?.as === 'keystone') keystones++;
      const d = sch.decide(serving(s.reign.current, s));
      for (const e of d.events) {
        if (e.type === 'major-begun') [begun, beganUnder] = [d.state.world.tick, d.state.world.reign];
        if (e.type === 'story-begun' && d.state.world.stories.find((st) => st.id === e.story)?.major) chapterStories++;
      }
    }
  }
  await sch.idle();
  sch.stop();
  const done = sch.state.world.majors[0];
  if (!done) throw new Error(`seed ${seed}: no major story completed`);
  return { days: done.tick - begun, rulers: done.reign - beganUnder + 1, begun, keystones, chapterStories, ending: done.ending, title: done.title };
}

const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[Math.floor((xs.length - 1) / 2)]!;
const SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];

describe('a major story\'s pace', () => {
  it('takes about 80 to 110 days and 1 to 8 rulers for a player who always serves it, with a model that keeps up', async () => {
    const runs = await Promise.all(SEEDS.map((seed) => playToTheEnd(seed, instantWriter())));
    const what = runs.map((r, i) => `seed ${SEEDS[i]}: ${r.days} days, ${r.rulers} rulers`).join('; ');
    for (const r of runs) {
      expect(r.title, what).toBe('The Long Zorp');
      expect(r.begun, what).toBe(5);
      expect(r.days, what).toBeGreaterThanOrEqual(80);
      expect(r.days, what).toBeLessThanOrEqual(110);
      expect(r.rulers, what).toBeGreaterThanOrEqual(1);
      expect(r.rulers, what).toBeLessThanOrEqual(8);
      // Served throughout, it ends cleanly; mostly by chapter stories, the keystones covering gaps.
      expect(r.ending, what).toBe('won');
      expect(r.chapterStories, what).toBeGreaterThan(r.keystones);
    }
    const days = median(runs.map((r) => r.days));
    expect(days, what).toBeGreaterThanOrEqual(90);
    expect(days, what).toBeLessThanOrEqual(98);
    expect(median(runs.map((r) => r.rulers)), what).toBe(4);
  });

  it('with no model at all, tells the theme\'s own and carries it to the end by its keystones', async () => {
    const runs = await Promise.all(SEEDS.map((seed) => playToTheEnd(seed, new ScriptWriter(() => null))));
    const what = runs.map((r, i) => `seed ${SEEDS[i]}: ${r.days} days, ${r.rulers} rulers, ${r.keystones} keystones`).join('; ');
    for (const r of runs) {
      // Two outlines that came to nothing (days 3 and 4), then the book's, heard the day after.
      expect(r.title, what).toBe('The Big Zorp');
      expect(r.begun, what).toBe(6);
      expect(r.keystones, what).toBe(10);
      expect(r.chapterStories, what).toBe(0);
      expect(r.days, what).toBeGreaterThanOrEqual(45);
      expect(r.days, what).toBeLessThanOrEqual(55);
      expect(r.rulers, what).toBeGreaterThanOrEqual(3);
      expect(r.rulers, what).toBeLessThanOrEqual(10);
      expect(r.ending, what).toBe('won');
    }
  });
});
