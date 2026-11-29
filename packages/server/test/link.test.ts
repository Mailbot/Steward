// Connecting Claude Code without copying a token: a link is started with no token, approved by the
// player with theirs, and claimed once with its secret; it runs out after a quarter of an hour. A
// server with no sign-in page needs no link when it has no token, and will not give its token away.

import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { seededRng } from '@steward/engine';
import { CODE, FileStore, Game, LINKS_PER_WINDOW, LINK_MS, Links, MAX_LINKS, ThemeLibrary, createApp, listen, memoryLogger, type Host } from '../src/index.ts';
import { ScriptWriter } from '../../engine/test/helpers.ts';
import { THEMES_DIR, cleanUp, tempDir } from './helpers.ts';

describe('a link', () => {
  it('is claimed with its secret once it is approved, and then is gone', () => {
    const links = new Links();
    const { code, secret } = links.start();
    expect(code).toMatch(CODE);
    expect(links.claim(code, secret)).toBe('waiting');
    expect(links.claim(code, 'not-the-secret')).toBe('gone');
    expect(links.approve(code, 'tok')).toBe(true);
    expect(links.approve(code, 'another')).toBe(false);
    expect(links.claim(code, secret)).toEqual({ token: 'tok' });
    expect(links.claim(code, secret)).toBe('gone');
    expect(links.approve('BBBB-BBBB', 'tok')).toBe(false);
  });

  it('runs out of time, and the oldest make way past the most kept', () => {
    let now = 0;
    const links = new Links(() => now);
    const first = links.start();
    now = LINK_MS;
    expect(links.approve(first.code, 'tok')).toBe(false);
    expect(links.claim(first.code, first.secret)).toBe('gone');
    const all = Array.from({ length: MAX_LINKS + 1 }, () => links.start());
    expect(links.claim(all[0]!.code, all[0]!.secret)).toBe('gone');
    expect(links.claim(all[1]!.code, all[1]!.secret)).toBe('waiting');
  });
});

const running: { game: Game; host: Host }[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) {
    await r.game.close();
    await r.host.close(100);
  }
  cleanUp();
});

async function serve(kind: 'cloud' | 'open' | 'token') {
  const library = new ThemeLibrary({ builtIn: THEMES_DIR, custom: null });
  library.scan();
  const log = memoryLogger();
  const game = await Game.start({ library, store: new FileStore(join(tempDir('link'), 'realms')), writer: new ScriptWriter(() => null), log, rng: seededRng(1) }, 'fantasy');
  const app =
    kind === 'cloud'
      ? createApp({ game: async (t) => (t === 'player-token' ? game : null), signIn: 'https://sign-in.example/', log, webRoot: null })
      : createApp({ game, token: kind === 'token' ? 'server-token' : null, log, webRoot: null });
  const host = await listen(app, { port: 0, host: '127.0.0.1', log });
  running.push({ game, host });
  const call = async (path: string, body: unknown, token: string | null = null) => {
    const res = await fetch(`http://127.0.0.1:${host.port}${path}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: JSON.stringify(body),
    });
    return { status: res.status, json: (await res.json()) as any };
  };
  return { call };
}

describe('connecting Claude Code', () => {
  it('to the cloud: a code and the sign-in page to approve it on, then the token for the secret', async () => {
    const { call } = await serve('cloud');
    const started = await call('/api/link', {});
    expect(started.status).toBe(200);
    const { code, secret, connect, expiresIn } = started.json;
    expect(connect).toBe(`https://sign-in.example/?connect=${code}`);
    expect(expiresIn).toBe(LINK_MS / 1000);
    expect((await call('/api/link/claim', { code, secret })).status).toBe(202);
    // Only a player can approve it, with a token the server knows.
    expect((await call('/api/link/approve', { code })).status).toBe(401);
    expect((await call('/api/link/approve', { code }, 'someone-else')).status).toBe(401);
    expect((await call('/api/link/approve', { code }, 'player-token')).json).toEqual({ ok: true });
    expect((await call('/api/link/claim', { code, secret: 'wrong' })).status).toBe(410);
    expect((await call('/api/link/claim', { code, secret })).json).toEqual({ token: 'player-token' });
    expect((await call('/api/link/claim', { code, secret })).status).toBe(410);
    expect((await call('/api/link/approve', { code }, 'player-token')).status).toBe(404);
    expect((await call('/api/link/claim', { code: 'not a code', secret })).status).toBe(400);
  });

  it('starts only so many links from one address in a while', async () => {
    const { call } = await serve('cloud');
    for (let i = 0; i < LINKS_PER_WINDOW; i++) expect((await call('/api/link', {})).status).toBe(200);
    expect((await call('/api/link', {})).status).toBe(429);
  });

  it('to a server of your own: nothing to do with no token, and its token never given away', async () => {
    expect((await (await serve('open')).call('/api/link', {})).json).toEqual({ open: true });
    const refused = await (await serve('token')).call('/api/link', {});
    expect(refused.status).toBe(403);
    expect(refused.json.error).toMatch(/plugin's options/);
  });
});
