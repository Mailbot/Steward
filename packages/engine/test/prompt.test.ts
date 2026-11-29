// The prompts: the system message is the same for every call under a theme, every kind builds
// and asks only for its fields, a theme's own task template is used, and a slot left unfilled is
// an error rather than a stray brace.

import { describe, expect, it } from 'vitest';
import {
  SLOTS,
  buildRequest,
  fill,
  newRealm,
  seededRng,
  systemMessage,
  type PromptContext,
  type RealmState,
  type Story,
  type Theme,
  type VisitorKind,
} from '../src/index.ts';
import { stubTheme } from './helpers.ts';

const theme = stubTheme();

/** A realm with something to remember, an item held, a story under way and one told. */
function busyRealm(): RealmState {
  const s = newRealm();
  s.world.reign = 2;
  s.world.facts.push({ text: 'Bo owes ten zorps.', about: ['Bo'], tick: 1 });
  s.world.items.push({ name: 'Glorp of Bo', about: '', kind: 'ward', tick: 2 });
  const entry = (day: number) => ({ reign: 1, day, asked: `Bo asked: plea ${day}.`, approved: day % 2 === 0, outcome: `Outcome ${day}.` });
  s.world.stories.push(
    { id: 'sA', title: 'The Zorp', premise: 'A zorp is loose.', people: ['Bo'], entries: [1, 2, 3, 4, 5].map(entry), part: 3, touched: 5, resolved: false, ending: null },
    { id: 'sB', title: 'The Wobble', premise: 'It wobbles.', people: [], entries: [entry(6)], part: 2, touched: 6, resolved: false, ending: null },
    { id: 'sC', title: 'The Quibble', premise: 'Long done.', people: [], entries: [entry(1)], part: 4, touched: 1, resolved: true, ending: 'Done.' },
  );
  s.reign.meters.magic = 8;
  return s;
}

function context(kind: VisitorKind, s = busyRealm(), part?: number): PromptContext {
  const story = s.world.stories[0]! as Story;
  if (part) story.part = part;
  const withStory = kind === 'story' || kind === 'echo';
  return { world: s.world, reign: s.reign, story: withStory ? story : undefined, past: kind === 'echo' ? story.entries[0] : undefined, avoid: [] };
}

describe('the system message', () => {
  it('is byte-for-byte the same for every call under one theme', () => {
    const a = buildRequest(theme, 'petition', context('petition'), seededRng(1));
    const b = buildRequest(theme, 'petition', { ...context('petition', newRealm()), avoid: ['D01'] }, seededRng(2));
    const c = buildRequest(theme, 'news', context('news'), seededRng(3));
    expect(a.user).not.toBe(b.user);
    expect(b.system).toBe(a.system);
    expect(c.system).toBe(a.system);
    expect(a.system).toBe(systemMessage(theme));
  });

  it('holds the theme\'s setting and its words, and changes with the theme', () => {
    const sys = systemMessage(theme);
    expect(sys).toContain('You write for Blorp Quazz: a wobbly wubble of plonks.');
    expect(sys).toContain('Each snorb one visitor comes to the Plonk, before the zib');
    expect(sys).toContain('Fizz, Wub, Grax, Plim');
    expect(sys).toContain('Wubs blip in blips.');
    expect(systemMessage({ ...theme, name: 'Other' })).not.toBe(sys);
  });
});

describe('every kind of request', () => {
  const kinds: [VisitorKind, number | undefined, string[]][] = [
    ['petition', undefined, ['name', 'look', 'request', 'kind', 'ifApproved', 'ifRefused']],
    ['seed', undefined, ['name', 'look', 'request', 'kind', 'ifApproved', 'ifRefused', 'remember', 'title', 'premise', 'people']],
    ['story', 2, ['name', 'look', 'request', 'kind', 'ifApproved', 'ifRefused', 'remember']],
    ['story', 3, ['name', 'look', 'request', 'kind', 'ifApproved', 'ifRefused', 'remember']],
    ['story', 4, ['name', 'look', 'request', 'kind', 'ifApproved', 'ifRefused', 'remember', 'gift', 'giftName', 'giftAbout']],
    ['echo', undefined, ['name', 'look', 'request', 'kind', 'ifApproved', 'ifRefused', 'remember', 'gift']],
    ['news', undefined, ['name', 'request']],
  ];

  it('builds under the stub, filled, asking only for its own fields', () => {
    for (const [kind, part, required] of kinds) {
      const req = buildRequest(theme, kind, context(kind, busyRealm(), part), seededRng(5));
      expect(req.user, `${kind} ${part ?? ''}`).toMatch(/^WRITE: /);
      expect(`${req.system}\n${req.user}`).not.toMatch(/\{[a-z_]+\}/i);
      expect(req.schema.required, `${kind} ${part ?? ''}`).toEqual(required);
      // An echo may win an item, but need not name one.
      const optional = kind === 'echo' ? ['giftName', 'giftAbout'] : [];
      expect(Object.keys(req.schema.properties as object)).toEqual([...required, ...optional]);
    }
  });

  it('takes its enums from the theme', () => {
    const props = buildRequest(theme, 'story', context('story', busyRealm(), 4), seededRng(5)).schema.properties as Record<string, { enum?: string[] }>;
    expect(props.look?.enum).toEqual(['blib', 'blob', 'blub']);
    expect(props.kind?.enum).toEqual(SLOTS.map((s) => theme.dilemmas[s].token));
    // The model does not pick what an item does, so no kind of item is offered.
    expect(props.giftKind).toBeUndefined();
    expect(props.gift?.enum).toEqual(['approve', 'refuse']);
  });

  it('tells a climax and an echo what the item to be won does, in the theme\'s words', () => {
    const climax = buildRequest(theme, 'story', { ...context('story', busyRealm(), 4), gift: 'ward_power' }, seededRng(5)).user;
    expect(climax).toContain('One choice wins the Zibhat something (a glimmet, a glorp). What it does: wardo the graxes oncey.');
    const echo = buildRequest(theme, 'echo', { ...context('echo'), gift: 'second_wind' }, seededRng(5)).user;
    expect(echo).toContain('(what it does: unzib oopsy)');
    // With no kind picked, a keepsake.
    expect(buildRequest(theme, 'echo', context('echo'), seededRng(5)).user).toContain('(what it does: keepo)');
    expect(buildRequest(theme, 'petition', { ...context('petition'), gift: 'ward' }, seededRng(5)).user).not.toContain('what it does');
  });

  it('tells a petitioner nothing of the past, and a story\'s visitor all of it', () => {
    const alone = buildRequest(theme, 'petition', context('petition'), seededRng(1)).user;
    expect(alone).toContain('THE WUBBLE NOW: the 2nd zib. Fizz 5/10, Wub 5/10, Grax 5/10, Plim 8/10.');
    for (const absent of ['REMEMBERS', 'HOLDS', 'UNDER WAY', 'Bo owes']) expect(alone).not.toContain(absent);
    const told = buildRequest(theme, 'story', context('story'), seededRng(1)).user;
    expect(told).toContain('"The Zorp" (part 3 of 4): a hard choice with a real cost either way');
    expect(told).toContain('THE WUBBLE REMEMBERS:\n- Bo owes ten zorps.');
    expect(told).toContain('THE ZIBHAT HOLDS: Glorp of Bo.');
    expect(told).toContain('STORIES UNDER WAY: "The Wobble".');
    expect(told).toContain('THE STORY "The Zorp": A zorp is loose. People in it: Bo.');
    expect(told).toContain('- Zibdom 1, snorb 5: Bo asked: plea 5. The zib refused: Outcome 5.');
    expect(told).not.toContain('plea 1.');
    expect(buildRequest(theme, 'echo', context('echo'), seededRng(1)).user).toContain('LONG AGO: Zibdom 1, snorb 1: Bo asked: plea 1. The zib refused: Outcome 1. (part of "The Zorp")');
    expect(buildRequest(theme, 'seed', context('seed'), seededRng(1)).user).toContain('STORIES ALREADY TOLD (begin a different one): "The Quibble".');
  });

  it('offers a petitioner four things to ask for, none asked lately', () => {
    const avoid = ['D01', 'D02', 'D03', 'D04'] as const;
    const user = buildRequest(theme, 'petition', { ...context('petition'), avoid }, seededRng(9)).user;
    const line = user.split('\n').find((l) => l.startsWith('"kind"'))!;
    const offered = SLOTS.filter((s) => line.includes(`${theme.dilemmas[s].token} (`));
    expect(offered).toHaveLength(4);
    for (const s of avoid) expect(offered).not.toContain(s);
    expect(buildRequest(theme, 'news', context('news'), seededRng(9)).user).not.toContain('"kind"');
  });
});

describe('task templates', () => {
  it('a theme\'s own template replaces the engine\'s', () => {
    const own: Theme = { ...theme, prompt: { ...theme.prompt, tasks: { petition: 'zap {realm} for {office}, as {cast}.' } } };
    const user = buildRequest(own, 'petition', context('petition'), seededRng(2)).user;
    expect(user).toMatch(/^WRITE: zap the Wubble for the Zibhat, as a (snorkly wub|grax of graxes|plimmish blib)\.\n/);
  });

  it('a slot left unfilled is an error, never a stray brace', () => {
    expect(() => fill('a {b} c', {})).toThrow(/unknown slot \{b\}/);
    expect(() => fill('a {b} c', { b: undefined })).toThrow(/unfilled slot \{b\}/);
    expect(() => fill('a {b c', { b: 'x' })).toThrow(/stray brace/);
    expect(fill('{a}{a} {b}', { a: 1, b: 'two', c: 'unused' })).toBe('11 two');
    const broken: Theme = { ...theme, prompt: { ...theme.prompt, tasks: { petition: 'zap {title}' } } };
    expect(() => buildRequest(broken, 'petition', context('petition'), seededRng(2))).toThrow(/unknown slot \{title\}/);
  });
});
