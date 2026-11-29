// A theme switch from end to end: the real server on the built-in themes (and a broken custom one),
// the client's HTTP API, and the game on the glasses. The picker offers what the server has; a
// switch asked from it draws the game in the new theme's words, each pack fetched once; a switch
// made from another phone is noticed through the state's theme hash; a broken theme is refused
// with its reason, and the game carries on in the theme it was. The difficulty too: asked from its
// picker, kept by each theme's realm, and a change made from another phone noticed.

import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seededRng, type Writer } from '@steward/engine';
import { Game as ServerGame, ThemeLibrary, createApp, listen, memoryLogger, memoryRealmStore, type Host } from '@steward/server';
import { THEMES_DIR, cleanUp, stubCopy, tempDir } from '../../server/test/helpers.ts';
import { httpApi } from '../src/api.ts';
import { Game, type Display } from '../src/game.ts';
import type { Screen } from '../src/screens.ts';
import { themeChoices } from '../src/settings.ts';
import { FANTASY, STARSHIP } from './helpers.ts';

const TOKEN = 'switch-token';
/** No model: every visitor comes from the theme's book. */
const noModel: Writer = { write: async () => null };

interface Served {
  base: string;
  server: ServerGame;
  host: Host;
}

const served: Served[] = [];
const playing: Game[] = [];

/** The server on the built-in themes and a custom folder holding a broken copy of the stub. */
async function serve(): Promise<Served> {
  const custom = join(tempDir('switch'), 'custom');
  stubCopy(custom, 'broken', (t) => t.replace(/ {2}approve: Yarp\r?\n/, ''));
  const log = memoryLogger();
  const library = new ThemeLibrary({ builtIn: THEMES_DIR, custom });
  library.scan();
  const server = await ServerGame.start({ library, store: memoryRealmStore(), writer: noModel, log, rng: seededRng(1) }, 'fantasy');
  await server.idle();
  const host = await listen(createApp({ game: server, log, token: TOKEN, webRoot: null }), { port: 0, host: '127.0.0.1', log });
  const s = { base: `http://127.0.0.1:${host.port}`, server, host };
  served.push(s);
  return s;
}

class Glasses implements Display {
  screens: Screen[] = [];
  show(s: Screen): void {
    this.screens.push(s);
  }
  /** A box's words now, its lines run together. */
  text(name: string): string {
    return (this.screens.at(-1)?.texts.find((t) => t.name === name)?.content ?? '').replace(/\n/g, ' ');
  }
}

/** A phone playing the server at `base`: its game, what its glasses show, the packs it took up
 * and the pack requests it sent. */
function phone(base: string) {
  const glasses = new Glasses();
  const packs: string[] = [];
  const fetched: string[] = [];
  const counting: typeof fetch = (input, init) => {
    const path = String(input).slice(base.length);
    if (path.startsWith('/api/themes/')) fetched.push(path.split('?')[0]!);
    return fetch(input, init);
  };
  const game = new Game(httpApi(base, TOKEN, { fetch: counting }), [glasses], { onTheme: (p) => packs.push(p.id) });
  playing.push(game);
  return { game, glasses, packs, fetched };
}

afterEach(async () => {
  // Out of sight first, so no request is still held when the server goes.
  for (const game of playing.splice(0)) await game.act('back');
  for (const s of served.splice(0)) {
    await s.server.close();
    await s.host.close(100);
  }
  cleanUp();
});

describe('the theme picker', () => {
  it('offers the server\'s themes by name, the one in play picked, a broken one unavailable with its reason', async () => {
    const { base } = await serve();
    const { game } = phone(base);
    await game.start();
    const choices = themeChoices(await game.themes());
    expect(choices.map((c) => [c.id, c.label, c.available, c.active])).toEqual([
      ['ashen', 'The Ashen Throne', true, false],
      ['crawl', 'Dungeon Crawler World', true, false],
      ['fantasy', 'The Crooked Crown', true, true],
      ['neon', 'Neon District', true, false],
      ['starship', 'Tiny Bridge', true, false],
      ['broken', 'Blorp Quazz (unavailable)', false, false],
    ]);
    expect(choices[5]!.note).toBe('Blorp Quazz is unavailable: theme.yaml: lexicon.approve: missing');
  });
});

describe('a switch', () => {
  it('asked from the picker draws the game in the new theme\'s words, and back, each pack fetched once', async () => {
    const { base, server } = await serve();
    const { game, glasses, packs, fetched } = phone(base);
    await game.start();
    expect(glasses.text('head')).toMatch(/^CROOKED CROWN · Ruler I · Day 1/);
    expect(glasses.screens.at(-1)!.art?.hash).toBe(FANTASY.hash);

    await game.switchTheme('starship');
    expect(server.themeId).toBe('starship');
    expect(glasses.text('head')).toMatch(/^TINY BRIDGE · Captain I · Cycle 1/);
    // A new realm: its first visitor, from the book, comes in through the held request.
    await vi.waitFor(() => expect(glasses.text('choices')).toMatch(/^▲ Approve · (credits|crew|fleet|technology)/));
    expect(glasses.screens.at(-1)!.art?.hash).toBe(STARSHIP.hash);
    expect(themeChoices(await game.themes()).filter((c) => c.active).map((c) => c.id)).toEqual(['starship']);

    await game.switchTheme('fantasy');
    expect(glasses.text('head')).toMatch(/^CROOKED CROWN/);
    expect(packs).toEqual(['fantasy', 'starship', 'fantasy']);
    // The fantasy's pack was kept by its hash: taken up again, not fetched again.
    expect(fetched).toEqual(['/api/themes/fantasy', '/api/themes/starship']);
  });

  it('made from another phone is noticed through the state\'s theme hash, and drawn at once', async () => {
    const { base } = await serve();
    const { game, glasses, packs } = phone(base);
    await game.start();
    await httpApi(base, TOKEN).switchTheme('starship');
    await vi.waitFor(() => expect(glasses.text('head')).toMatch(/^TINY BRIDGE/));
    expect(packs).toEqual(['fantasy', 'starship']);
    expect(game.theme?.hash).toBe(STARSHIP.hash);
    expect(game.error).toBeNull();
  });

  it('to a broken theme, or one not installed, is refused with the reason; a tap carries on as it was', async () => {
    const { base, server } = await serve();
    const { game, glasses } = phone(base);
    await game.start();
    await game.switchTheme('broken');
    expect(game.error).toBe('theme "broken" is broken: theme.yaml: lexicon.approve: missing');
    expect(glasses.text('plea')).toContain('theme "broken" is broken: theme.yaml: lexicon.approve: missing');
    await game.switchTheme('nowhere');
    expect(game.error).toBe('no theme "nowhere" is installed');
    expect(server.themeId).toBe('fantasy');
    await game.act('tap');
    expect(game.error).toBeNull();
    expect(glasses.text('head')).toMatch(/^CROOKED CROWN/);
    expect(game.theme?.hash).toBe(FANTASY.hash);
  });
});

describe('the difficulty', () => {
  it('asked from the picker is played from then on; each theme keeps its own, and a change from another phone is noticed', async () => {
    const { base, server } = await serve();
    const { game } = phone(base);
    await game.start();
    expect(game.state?.difficulty).toBe('normal');

    await game.setDifficulty('hard');
    expect(game.state?.difficulty).toBe('hard');
    expect(server.state().difficulty).toBe('hard');

    // The starship's realm is new, at the server's own difficulty; the fantasy's kept its own.
    await game.switchTheme('starship');
    expect(game.state?.difficulty).toBe('normal');
    await game.switchTheme('fantasy');
    expect(game.state?.difficulty).toBe('hard');

    await httpApi(base, TOKEN).setDifficulty('easy');
    await vi.waitFor(() => expect(game.state?.difficulty).toBe('easy'));
    expect(game.error).toBeNull();
  });
});
