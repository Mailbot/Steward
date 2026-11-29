// Theme conformance, for every theme in themes/ and the stub: the pack loads whole; a request for
// every kind of visitor builds under it, every slot filled, asking only for that kind's fields with
// the theme's own enums, and a climax or an echo saying what each kind of item does; an outline is
// asked for from each of its epics, and its own major story plays through with every line filled;
// and every scene line it shows composes inside the 48 x 17 stage with nothing cut off. A new theme
// folder is checked by being there.

import { existsSync, readdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { allSceneLines, compose } from '../../art/src/index.ts';
import { loadTheme } from '../../server/src/themes.ts';
import {
  ITEM_KINDS,
  LIMITS,
  SCENE_H,
  SCENE_IDS,
  SCENE_W,
  SLOTS,
  buildRequest,
  decide,
  finaleVisitor,
  formatError,
  itemText,
  keystoneVisitor,
  newRealm,
  outlineRequest,
  seededRng,
  succeed,
  systemMessage,
  takeOutline,
  type Draft,
  type PromptContext,
  type RealmState,
  type Story,
  type Theme,
  type VisitorKind,
} from '../src/index.ts';
import { STUB_DIR } from './helpers.ts';

const THEMES_DIR = resolve(import.meta.dirname, '..', '..', '..', 'themes');
const FOLDERS = readdirSync(THEMES_DIR, { withFileTypes: true })
  .filter((d) => d.isDirectory() && !d.name.startsWith('.'))
  .map((d) => [d.name, join(THEMES_DIR, d.name)] as const);
const PACKS: (readonly [string, string])[] = [...FOLDERS, ['stub', STUB_DIR]];

function load(dir: string): Theme {
  const r = loadTheme(dir);
  if (!r.theme) throw new Error(r.errors.map(formatError).join('\n'));
  return r.theme;
}

/** A realm with a fact, an item, a story at its third part and one long told. */
function realm(): RealmState {
  const s = newRealm();
  s.world.reign = 2;
  s.world.facts.push({ text: 'Someone owes a debt.', about: ['Someone'], tick: 1 });
  s.world.items.push({ name: 'A keepsake', about: '', kind: 'keepsake', tick: 2 });
  const entry = (day: number) => ({ reign: 1, day, asked: `Someone asked: plea ${day}.`, approved: day % 2 === 0, outcome: `Outcome ${day}.` });
  s.world.stories.push(
    { id: 'sA', title: 'The Debt', premise: 'A debt is owed.', people: ['Someone'], entries: [1, 2].map(entry), part: 3, touched: 2, resolved: false, ending: null },
    { id: 'sB', title: 'The Old One', premise: 'Long done.', people: [], entries: [entry(1)], part: 4, touched: 1, resolved: true, ending: 'Done.' },
  );
  return s;
}

const KINDS: [VisitorKind, number | undefined][] = [['petition', undefined], ['seed', undefined], ['story', 2], ['story', 3], ['story', LIMITS.parts], ['echo', undefined], ['news', undefined]];

function context(kind: VisitorKind, part: number | undefined): PromptContext {
  const s = realm();
  const story = s.world.stories[0]! as Story;
  if (part) story.part = part;
  const withStory = kind === 'story' || kind === 'echo';
  return { world: s.world, reign: s.reign, story: withStory ? story : undefined, past: kind === 'echo' ? story.entries[0] : undefined, avoid: [] };
}

describe('every theme', () => {
  it('is found: the built-in fantasy, and the stub', () => {
    expect(FOLDERS.map(([id]) => id)).toContain('fantasy');
    expect(PACKS.length).toBeGreaterThanOrEqual(2);
  });

  describe.each(PACKS)('%s', (id, dir) => {
    it('loads whole, text and art, under its folder\'s id', () => {
      const r = loadTheme(dir);
      expect(r.errors.map(formatError)).toEqual([]);
      expect(r.theme!.id).toBe(id);
      expect(r.theme!.art).not.toBeNull();
    });

    it('builds a request for every kind of visitor, every slot filled, with its own enums', () => {
      const theme = load(dir);
      for (const [kind, part] of KINDS) {
        for (const seed of [1, 2, 3]) {
          const req = buildRequest(theme, kind, context(kind, part), seededRng(seed));
          const what = `${kind} ${part ?? ''} (seed ${seed})`;
          expect(req.system, what).toBe(systemMessage(theme));
          expect(req.user, what).toMatch(/^WRITE: /);
          expect(`${req.system}\n${req.user}`, what).not.toMatch(/\{[A-Za-z_][A-Za-z0-9_]*\}/);
          const props = req.schema.properties as Record<string, { enum?: string[] }>;
          if (props.look) expect(props.look.enum, what).toEqual(theme.looks);
          if (props.kind) expect(props.kind.enum, what).toEqual(SLOTS.map((s) => theme.dilemmas[s].token));
          // What an item does is the engine's pick: the model only names it.
          expect(props.giftKind, what).toBeUndefined();
        }
      }
    });

    it('tells the model, at a climax and on an echo, what each kind of item to be won does', () => {
      const theme = load(dir);
      for (const [kind, part] of [['story', LIMITS.parts], ['echo', undefined]] as const) {
        for (const gift of ITEM_KINDS) {
          const req = buildRequest(theme, kind, { ...context(kind, part), gift }, seededRng(1));
          const what = `${kind} winning ${gift}`;
          expect(req.user, what).toContain(itemText(theme, gift));
          expect(req.user, what).not.toMatch(/\{[A-Za-z_][A-Za-z0-9_]*\}/);
        }
      }
    });

    it('builds an outline request from each of its epics, and a chapter story\'s requests, every slot filled, with its own enums', () => {
      const theme = load(dir);
      const s = realm();
      theme.prompt.epics.forEach((epic, i) => {
        const req = outlineRequest(theme, { world: s.world, reign: s.reign }, () => (i + 0.5) / theme.prompt.epics.length);
        expect(req.user, epic).toContain(epic);
        expect(`${req.system}\n${req.user}`, epic).not.toMatch(/\{[A-Za-z_][A-Za-z0-9_]*\}/);
        const keystone = (req.schema.properties as any).chapters.items.properties.keystone.properties;
        expect(keystone.look.enum).toEqual(theme.looks);
        expect(keystone.kind.enum).toEqual(SLOTS.map((slot) => theme.dilemmas[slot].token));
      });
      // Its own major story under way, and a story serving its first chapter.
      const m = takeOutline(takeOutline(s, null, theme), null, theme);
      m.world.major!.begun = 1;
      const story = { ...m.world.stories[0]!, major: { id: m.world.major!.id, chapter: 0 } };
      for (const [kind, part] of [['seed', undefined], ['story', 2], ['story', 3], ['story', LIMITS.parts], ['news', undefined]] as const) {
        const req = buildRequest(theme, kind, { world: m.world, reign: m.reign, story: kind === 'story' ? { ...story, part: part! } : undefined, avoid: [] }, seededRng(1));
        expect(`${req.system}\n${req.user}`, `${kind} ${part ?? ''}`).not.toMatch(/\{[A-Za-z_][A-Za-z0-9_]*\}/);
        expect(req.user, `${kind} ${part ?? ''}`).toContain(m.world.major!.outline.title);
      }
    });

    it('plays its own major story through: the herald, every keystone, a new ruler, the finale, each line filled', () => {
      const theme = load(dir);
      let s = takeOutline(takeOutline(newRealm(), null, theme), null, theme);
      const answer = (v: Draft, serve: boolean) => {
        s.reign.meters = { wealth: 5, people: 5, power: 5, magic: 5 };
        s.reign.current = { id: `v${s.world.tick}`, ...v };
        s = decide(s, serve === (v.serves === 'approve'), theme).state;
      };
      answer(s.queue.ahead.herald!, true);
      delete s.queue.ahead.herald;
      const book = theme.major_book[0]!;
      for (let c = 0; c < LIMITS.chapters; c++) {
        // A setback, then the two steps that win the chapter.
        answer(keystoneVisitor(theme, s.world.major!), false);
        answer(keystoneVisitor(theme, s.world.major!), true);
        answer(keystoneVisitor(theme, s.world.major!), true);
        expect(s.world.facts.some((f) => f.text.includes(book.chapters[c]!.title)), `chapter ${c + 1}`).toBe(true);
        if (c === 2) {
          s = succeed(s, theme);
          expect(s.queue.ahead.herald!.request).toContain(book.chapters[3]!.title);
          delete s.queue.ahead.herald;
        }
      }
      expect(s.world.major!.chapter).toBe(LIMITS.chapters);
      answer(finaleVisitor(s.world.major!, 'ward'), true);
      expect(s.reign.last!.outcome).toBe(book.finale.won);
      expect(s.world.majors).toEqual([{ title: book.title, epithet: book.epithet, ending: 'won', reign: 2, tick: s.world.tick, book: book.book }]);
      expect(s.world.items.at(-1)).toMatchObject({ name: book.relic.name, kind: 'ward' });
      expect(s.world.facts.at(-1)!.text).toContain(book.epithet);
    });

    it('composes every scene line it shows inside the 48 x 17 stage, nothing cut off', () => {
      const art = load(dir).art!;
      const lines = allSceneLines(art);
      expect(new Set(lines.map(([scene]) => scene))).toEqual(new Set(SCENE_IDS));
      for (const [scene, line] of lines) {
        const { sprite, clipped } = compose(line, art);
        const what = `${scene}: ${JSON.stringify(line)}`;
        expect(sprite, what).toHaveLength(SCENE_H);
        for (const row of sprite) expect(row, what).toHaveLength(SCENE_W);
        expect(clipped, what).toBe(0);
      }
    });
  });

  it.each(FOLDERS)('%s keeps its contact sheet beside it', (_id, dir) => {
    expect(existsSync(join(dir, 'sheet.png'))).toBe(true);
  });
});
