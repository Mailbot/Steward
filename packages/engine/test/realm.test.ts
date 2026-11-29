// The realm: the reducer is pure and replays exactly; a story is begun, carried on and ended with
// an item won, petitioners between its parts; the realm outlasts a ruler and a restart.

import { describe, expect, it } from 'vitest';
import {
  METERS,
  Scheduler,
  applyEffect,
  buildRequest,
  choiceEffect,
  decide,
  itemText,
  newRealm,
  parseRealm,
  seededRng,
  succeed,
  type RealmState,
  type Visitor,
  type WriteRequest,
} from '../src/index.ts';
import { ManualClock, ScriptWriter, realmWith, stubTheme, visitor } from './helpers.ts';

const theme = stubTheme();

function deepFreeze<T>(o: T): T {
  if (typeof o === 'object' && o !== null) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

describe('the reducer', () => {
  it('is pure: the same state and choice give the same result, and the state is not changed', () => {
    const s = deepFreeze(realmWith(visitor({ slot: 'D05', remember: 'A thing to keep.' }), (s) => (s.world.tick = 3)));
    const a = decide(s, true, theme);
    const b = decide(s, true, theme);
    expect(a).toEqual(b);
    expect(a.state).not.toBe(s);
    expect(s.reign.current).not.toBeNull();
    expect(a.events[0]).toEqual({ type: 'decided', visitor: 'v1', approved: true, effect: { power: 2, wealth: -2, magic: -1 } });
  });

  it('replays: the same decisions from the same start end in the same realm', () => {
    const play = () => {
      let s = newRealm();
      for (const [i, slot] of (['D01', 'D04', 'D09', 'D12', 'D02'] as const).entries()) {
        s.reign.current = visitor({ id: `v${i}`, slot, remember: `Day ${i} kept.` });
        s = decide(s, i % 2 === 0, theme).state;
      }
      return s;
    };
    expect(play()).toEqual(play());
    expect(play().world.facts.map((f) => f.text)).toEqual(['Day 0 kept.', 'Day 1 kept.', 'Day 2 kept.', 'Day 3 kept.', 'Day 4 kept.']);
  });

  it('begins a story from a seed and ends it at its climax, remembering how', () => {
    const seed = visitor({ kind: 'seed', slot: 'D05', title: 'The Drowned Bell', premise: 'A bell rings under the lake.', about: ['Ansel'] });
    let s = decide(realmWith(seed), true, theme).state;
    const story = s.world.stories[0]!;
    expect(story).toMatchObject({ title: 'The Drowned Bell', part: 2, resolved: false, people: ['Ansel'] });
    s.reign.current = visitor({ id: 'v2', kind: 'story', slot: 'D07', storyId: story.id, part: 4, gift: 'approve', giftName: 'Chalice', giftKind: 'steady_magic' });
    s.queue.ahead[`story:${story.id}`] = visitor({ id: 'v3', kind: 'story', storyId: story.id, part: 3 });
    const d = decide(s, true, theme);
    s = d.state;
    expect(s.world.stories[0]).toMatchObject({ resolved: true, ending: 'It went well.' });
    expect(s.world.items).toEqual([{ name: 'Chalice', about: '', kind: 'steady_magic', tick: 2 }]);
    expect(s.queue.ahead).toEqual({});
    expect(d.events.map((e) => e.type)).toEqual(['decided', 'story-ended', 'won']);
  });
});

describe('succession', () => {
  it('keeps the stories, items and facts, and starts the reign afresh', () => {
    const waiting = visitor({ id: 'v8' });
    const s = realmWith(waiting, (s) => {
      s.world.tick = 9;
      s.world.items.push({ name: 'Lamp', about: '', kind: 'keepsake', tick: 1 });
      s.world.stories.push({ id: 'sA', title: 'T', premise: 'p', people: [], entries: [], part: 2, touched: 3, resolved: false, ending: null });
      s.reign.day = 7;
      s.reign.meters.power = 2;
      s.reign.warded = true;
      s.reign.wardedMeters = ['wealth', 'magic'];
      s.reign.reprieved = true;
      s.queue.petitions.push(visitor({ id: 'v9' }));
    });
    const next = succeed(s, theme);
    expect(next.world.reign).toBe(2);
    expect(next.world.tick).toBe(9);
    expect(next.world.stories).toEqual(s.world.stories);
    expect(next.world.items).toEqual(s.world.items);
    expect(next.world.facts.at(-1)!.text).toBe('Zib 1st plippo, 7 snorbs.');
    // Every once-a-ruler charge is there again for the next ruler.
    expect(next.reign).toMatchObject({ day: 1, over: false, warded: false, wardedMeters: [], reprieved: false, current: null, meters: { wealth: 5, people: 5, power: 5, magic: 5 } });
    expect(next.queue.petitions.map((p) => p.id)).toEqual(['v8', 'v9']);
  });

  it('after a reign that ended, adds no fact of stepping down', () => {
    const over = decide(realmWith(visitor({ slot: 'D01' }), (s) => (s.reign.meters.people = 1)), false, theme).state;
    const facts = over.world.facts.length;
    expect(succeed(over, theme).world.facts).toHaveLength(facts);
  });
});

/** A model that tells one story, scene by scene, with petitioners and news between. */
function storyteller(): ScriptWriter {
  const answer = (req: WriteRequest): object => {
    const base = { look: 'blib', kind: 'nim_nom', ifApproved: 'It rains.', ifRefused: 'It does not.' };
    switch (req.kind) {
      case 'seed':
        return { ...base, name: 'Brother Ansel', request: 'The bell in the lake rings at night.', ifApproved: 'Divers go down.', ifRefused: 'The bell rings on.', remember: 'The lake bell rang.', title: 'The Drowned Bell', premise: 'A bell rings beneath the lake.', people: ['Ansel', 'the lake'] };
      case 'story': {
        const climax = /CLIMAX/.test(req.user);
        const part = climax ? 4 : Number(/part (\d) of/.exec(req.user)?.[1]);
        const won = climax ? { gift: 'approve', giftName: 'Moonwell Chalice', giftAbout: 'Raised from the lake.' } : {};
        return { ...base, name: 'Diver Meg', request: `Part ${part}.`, ifApproved: `Part ${part}, approved.`, ifRefused: `Part ${part}, refused.`, remember: '', ...won };
      }
      case 'news':
        return { name: 'Pip', request: 'The harvest is in.' };
      case 'echo':
        return { ...base, name: 'Old Meg', request: 'You remember me?', remember: '', gift: 'none' };
      default:
        return { ...base, name: 'Tod', request: 'Rain, please.' };
    }
  };
  return new ScriptWriter((req) => JSON.stringify(answer(req)));
}

/** Approves every story's visitor; otherwise takes whichever choice keeps the meters nearest the middle. */
function steward(v: Visitor, s: RealmState): boolean {
  if (v.kind !== 'petition' && v.kind !== 'echo') return true;
  const spread = (approve: boolean) => Math.max(...METERS.map((m) => Math.abs(applyEffect(s.reign.meters, choiceEffect(v, approve))[m] - 5)));
  return spread(true) <= spread(false);
}

describe('a story, from its first visitor to its climax', () => {
  it('runs as the scripted model tells it, with the same stories, items and facts every time', async () => {
    const run = async () => {
      const writer = storyteller();
      const clock = new ManualClock();
      const sch = new Scheduler({ theme, writer, clock, rng: seededRng(4), state: newRealm() });
      sch.start();
      const kinds: string[] = [];
      for (let d = 0; d < 200 && !sch.state.world.stories.some((s) => s.resolved); d++) {
        await sch.idle();
        const s = sch.state;
        if (s.reign.over) sch.succeed();
        else if (!s.reign.current) clock.advance(8000);
        else {
          kinds.push(s.reign.current.kind);
          sch.decide(steward(s.reign.current, s));
        }
      }
      await sch.idle();
      sch.stop();
      return { state: sch.state, kinds, asked: writer.kinds(), climax: writer.asked.find((r) => /CLIMAX/.test(r.user)) };
    };
    const { state, kinds, asked, climax } = await run();
    const bell = state.world.stories.find((s) => s.resolved)!;
    expect(bell, `kinds: ${kinds.join(' ')}`).toBeDefined();
    expect(bell.entries).toHaveLength(4);
    expect(bell.entries.at(-1)!.outcome).toBe('Part 4, approved.');
    expect(bell.ending).toBe('Part 4, approved.');
    // The chalice is of the kind the engine picked for the climax, as the model was told it.
    const chalice = state.world.items.find((i) => i.name === 'Moonwell Chalice')!;
    expect(chalice).toBeDefined();
    expect(climax?.user).toContain(`What it does: ${itemText(theme, chalice.kind)}.`);
    expect(state.world.facts.some((f) => f.text === '"The Drowned Bell" finno: Part 4, approved.')).toBe(true);
    expect(state.world.facts.some((f) => f.text === 'The lake bell rang.')).toBe(true);
    expect(kinds).toContain('petition');
    expect(asked.indexOf('story')).toBeGreaterThan(asked.indexOf('seed'));
    // The same seed and the same script: the same realm.
    expect((await run()).state).toEqual(state);

    // What the model is told next carries the story so far and what is held.
    const prompt = buildRequest(theme, 'story', { world: state.world, reign: state.reign, story: bell, avoid: [] }, seededRng(1)).user;
    expect(prompt).toContain('THE STORY "The Drowned Bell"');
    expect(prompt).toContain('Part 3, approved.');
    expect(prompt).toContain('THE ZIBHAT HOLDS: Moonwell Chalice');
  });
});

describe('a restart', () => {
  it('reads the realm back the same, and the reign under way carries on with its visitor', () => {
    const s = realmWith(visitor({ id: 'v4' }), (s) => {
      s.reign.day = 7;
      s.reign.meters = { wealth: 2, people: 8, power: 5, magic: 5 };
      s.queue.petitions.push(visitor({ id: 'v5' }));
      s.queue.next = 6;
    });
    const back = parseRealm(JSON.stringify(s));
    expect(back).toEqual(s);
    const sch = new Scheduler({ theme, writer: new ScriptWriter(() => undefined), clock: new ManualClock(), rng: seededRng(1), state: back });
    sch.start();
    expect(sch.waiting).toBe(false);
    expect(sch.state.reign).toMatchObject({ day: 7, meters: { wealth: 2, people: 8 }, current: { id: 'v4' } });
    sch.stop();
  });
});
