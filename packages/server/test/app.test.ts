// The server over real HTTP, with a scripted model: the token (three ways) and the open health
// check, CORS, a choice checked (400, 413, 405), a late answer that changes nothing, the held
// request for the state, succession and the chronicle, the themes and their packs, a switch and
// back (the stub's, and the built-in fantasy and starship), the difficulty (set, refused, behind
// the token, and kept by each theme's realm), a game for each player found from its token, the least
// time before an answer, a pause once no one has played for a while, a restart that carries on with
// the queue, a failure answered plainly, the app's files with nothing outside them, and the debug
// entries (the latest model calls and decisions, behind the token).

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { request, type IncomingHttpHeaders } from 'node:http';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { parseRealm, seededRng, type Difficulty } from '@steward/engine';
import {
  DEBUG_KEEP,
  DebugRing,
  FileStore,
  Game,
  MAX_WAIT_S,
  ThemeLibrary,
  chooseTheme,
  createApp,
  listen,
  memoryLogger,
  nodeFs,
  readConfig,
  scanThemes,
  waitSeconds,
  type Host,
  type StoreFs,
} from '../src/index.ts';
import { ScriptWriter } from '../../engine/test/helpers.ts';
import { THEMES_DIR, cleanUp, linkDir, stubCopy, tempDir } from './helpers.ts';

const TOKEN = 's3cret';
const AUTH = { Authorization: `Bearer ${TOKEN}` };
const petition = JSON.stringify({ name: 'Tod', look: 'blib', request: 'Rain, please.', kind: 'nim_nom', ifApproved: 'It rains.', ifRefused: 'It does not.' });

/** A folder holding two built-in themes (stub, other), a broken custom one, and an app's files
 * beside things that must never be served. */
function workspace(): string {
  const dir = tempDir('app');
  stubCopy(join(dir, 'themes'), 'stub');
  stubCopy(join(dir, 'themes'), 'other', (t) => t.replace('name: Blorp Quazz', 'name: Other Quazz'));
  stubCopy(join(dir, 'custom'), 'broken', (t) => t.replace(/ {2}approve: Yarp\r?\n/, ''));
  const web = join(dir, 'web');
  mkdirSync(join(web, 'assets'), { recursive: true });
  writeFileSync(join(web, 'index.html'), '<!doctype html><title>Steward</title>');
  writeFileSync(join(web, 'assets', 'app-1234.js'), 'console.log("app")');
  writeFileSync(join(web, '.env'), 'STEWARD_TOKEN=hidden');
  writeFileSync(join(dir, 'secret.txt'), 'not for you');
  mkdirSync(join(dir, 'outside'));
  writeFileSync(join(dir, 'outside', 'secret.txt'), 'not for you');
  linkDir(join(dir, 'outside'), join(web, 'linked'));
  return dir;
}

interface Running {
  port: number;
  game: Game;
  host: Host;
  log: ReturnType<typeof memoryLogger>;
  writer: ScriptWriter;
  dir: string;
  debug: DebugRing | null;
}

const running: Running[] = [];

interface StartOptions {
  dir?: string;
  /** The built-in themes' folder (the workspace's stub and other by default), and the theme played first. */
  builtIn?: string;
  theme?: string;
  /** The model; the default never has an answer, so every visitor is the book's. */
  writer?: ScriptWriter;
  token?: string | null;
  corsOrigin?: string;
  fs?: StoreFs;
  /** Wait until nothing is being written before the first request. */
  settle?: boolean;
  /** Where decisions are kept for /api/debug; null: nowhere. */
  debug?: DebugRing | null;
  /** The difficulty a new realm starts at (the server's default by default). */
  difficulty?: Difficulty;
  /** The least time a visitor is before the ruler before an answer is taken. */
  minAnswerMs?: number;
  /** How long no one may play before held requests for the state are turned away as paused. */
  pauseAfterMs?: number;
}

async function start(o: StartOptions = {}): Promise<Running> {
  const dir = o.dir ?? workspace();
  const library = new ThemeLibrary({ builtIn: o.builtIn ?? join(dir, 'themes'), custom: join(dir, 'custom') });
  library.scan();
  const writer = o.writer ?? new ScriptWriter(() => null);
  const log = memoryLogger();
  const store = new FileStore(join(dir, 'data', 'realms'), o.fs);
  const debug = o.debug === undefined ? new DebugRing() : o.debug;
  const game = await Game.start({ library, store, writer, log, rng: seededRng(1), debug: debug ?? undefined, difficulty: o.difficulty, minAnswerMs: o.minAnswerMs }, o.theme ?? 'stub');
  if (o.settle ?? true) await game.idle();
  const app = createApp({ game, log, token: o.token === undefined ? TOKEN : o.token, corsOrigin: o.corsOrigin, webRoot: join(dir, 'web'), pauseAfterMs: o.pauseAfterMs });
  const host = await listen(app, { port: 0, host: '127.0.0.1', log });
  const r = { port: host.port, game, host, log, writer, dir, debug };
  running.push(r);
  return r;
}

async function stop(r: Running): Promise<void> {
  running.splice(running.indexOf(r), 1);
  await r.game.close();
  await r.host.close(100);
}

afterEach(async () => {
  for (const r of [...running]) await stop(r);
  cleanUp();
});

interface Reply {
  status: number;
  headers: IncomingHttpHeaders;
  text: string;
  json: any;
  ms: number;
}

/** One request, its path sent exactly as given (no client tidies it first). */
function call(port: number, method: string, path: string, o: { headers?: Record<string, string>; body?: string } = {}): Promise<Reply> {
  const started = Date.now();
  return new Promise((resolve, reject) => {
    const headers: Record<string, string | number> = { ...o.headers };
    if (o.body !== undefined) Object.assign(headers, { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(o.body) });
    const req = request({ host: '127.0.0.1', port, method, path, headers, agent: false }, (res) => {
      let text = '';
      res.setEncoding('utf8');
      res.on('data', (c: string) => (text += c));
      res.on('end', () => {
        let json: unknown = null;
        try {
          json = JSON.parse(text);
        } catch {}
        resolve({ status: res.statusCode ?? 0, headers: res.headers, text, json, ms: Date.now() - started });
      });
    });
    req.on('error', reject);
    req.end(o.body);
  });
}

const api = (r: Running, method: string, path: string, body?: unknown) =>
  call(r.port, method, path, { headers: AUTH, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) });

describe('the token', () => {
  it('is needed by the API, given any of three ways; /health is always open', async () => {
    const r = await start();
    expect(await call(r.port, 'GET', '/health')).toMatchObject({ status: 200, json: { ok: true } });
    expect(await call(r.port, 'GET', '/api/state')).toMatchObject({ status: 401, json: { error: 'this server needs its token' } });
    expect((await call(r.port, 'GET', '/api/state', { headers: { Authorization: 'Bearer wrong' } })).status).toBe(401);
    expect((await call(r.port, 'GET', '/api/state', { headers: { Authorization: `Bearer ${TOKEN}x` } })).status).toBe(401);
    expect((await call(r.port, 'GET', '/api/state', { headers: AUTH })).status).toBe(200);
    expect((await call(r.port, 'GET', '/api/state', { headers: { 'X-Steward-Token': TOKEN } })).status).toBe(200);
    expect((await call(r.port, 'GET', `/api/state?token=${TOKEN}`)).status).toBe(200);
    expect((await call(r.port, 'GET', '/api/nowhere')).status).toBe(401);
    expect((await api(r, 'GET', '/api/nowhere')).status).toBe(404);
  });

  it('is not needed to ask where to sign in for one', async () => {
    const r = await start();
    expect(await call(r.port, 'GET', '/api/about')).toMatchObject({ status: 200, json: { signIn: null } });
    expect((await call(r.port, 'POST', '/api/about')).status).toBe(405);
  });

  it('is not asked for when none is set', async () => {
    const r = await start({ token: null });
    expect((await call(r.port, 'GET', '/api/state')).status).toBe(200);
  });
});

describe('a game for each player', () => {
  it('is found from the token each call gives; a call turned away is told where to sign in', async () => {
    const dir = workspace();
    const library = new ThemeLibrary({ builtIn: join(dir, 'themes'), custom: null });
    library.scan();
    const log = memoryLogger();
    const games = new Map<string, Game>();
    for (const player of ['ann', 'bob']) {
      const store = new FileStore(join(dir, 'players', player));
      games.set(player, await Game.start({ library, store, writer: new ScriptWriter(() => null), log, rng: seededRng(1) }, 'stub'));
    }
    const asked: (string | null)[] = [];
    const app = createApp({
      game: async (token) => {
        asked.push(token);
        return games.get(token ?? '') ?? null;
      },
      log,
      signIn: 'https://sign-in.example',
      webRoot: null,
    });
    const host = await listen(app, { port: 0, host: '127.0.0.1', log });
    try {
      for (const g of games.values()) await g.idle();
      const ann = { Authorization: 'Bearer ann' };
      const bob = { 'X-Steward-Token': 'bob' };
      const before = (await call(host.port, 'GET', '/api/state', { headers: ann })).json;
      const bobBefore = games.get('bob')!.state();
      const decided = await call(host.port, 'POST', '/api/decide', { headers: ann, body: JSON.stringify({ visitor: before.visitor.id, approve: true }) });
      expect(decided.status).toBe(200);
      // Ann's answer moved Ann's game alone.
      expect(decided.json.day).toBe(before.day + 1);
      expect(games.get('bob')!.state()).toEqual(bobBefore);
      expect((await call(host.port, 'GET', '/api/chronicle', { headers: bob })).status).toBe(200);
      expect(await call(host.port, 'GET', '/api/state')).toMatchObject({ status: 401, json: { error: 'sign in to get your token', signIn: 'https://sign-in.example' } });
      expect((await call(host.port, 'GET', '/api/state', { headers: { Authorization: 'Bearer eve' } })).status).toBe(401);
      expect((await call(host.port, 'GET', '/health')).status).toBe(200);
      expect(await call(host.port, 'GET', '/api/about')).toMatchObject({ status: 200, json: { signIn: 'https://sign-in.example' } });
      expect(asked).toEqual(['ann', 'ann', 'bob', null, 'eve']);
    } finally {
      for (const g of games.values()) await g.close();
      await host.close(100);
    }
  });
});

describe('CORS', () => {
  it('answers a preflight with 204 and its headers, and every reply carries the origin', async () => {
    const r = await start({ corsOrigin: 'https://app.example' });
    const pre = await call(r.port, 'OPTIONS', '/api/decide', { headers: { Origin: 'https://app.example', 'Access-Control-Request-Method': 'POST' } });
    expect(pre.status).toBe(204);
    expect(pre.text).toBe('');
    expect(pre.headers['access-control-allow-origin']).toBe('https://app.example');
    expect(pre.headers['access-control-allow-headers']).toBe('Content-Type, Authorization, X-Steward-Token');
    expect(pre.headers['access-control-allow-methods']).toBe('GET, POST, PUT, OPTIONS');
    expect(pre.headers['access-control-max-age']).toBe('600');
    const refused = await call(r.port, 'GET', '/api/state');
    expect(refused.headers['access-control-allow-origin']).toBe('https://app.example');
  });
});

describe('a decision', () => {
  it('is made on a state with every field, and a visitor before the ruler', async () => {
    const r = await start();
    const { status, json: s, headers } = await api(r, 'GET', '/api/state');
    expect(status).toBe(200);
    expect(headers['content-type']).toBe('application/json');
    expect(headers['cache-control']).toBe('no-store');
    expect(Object.keys(s)).toEqual(['rev', 'theme', 'difficulty', 'reign', 'day', 'best', 'max', 'meters', 'over', 'end', 'waiting', 'visitor', 'last', 'items', 'legacy', 'work']);
    expect(Object.keys(s.visitor)).toEqual(['id', 'kind', 'name', 'request', 'look', 'written', 'story', 'stakes', 'approve', 'refuse', 'major', 'steward']);
    expect(Object.keys(s.meters)).toEqual(['wealth', 'people', 'power', 'magic']);
    expect(s).toMatchObject({ theme: { id: 'stub' }, difficulty: 'normal', reign: 1, day: 1, waiting: false, visitor: { written: false } });
  });

  it('is checked: anything but true or false, no visitor, not JSON, too big or the wrong method is refused', async () => {
    const r = await start();
    const before = (await api(r, 'GET', '/api/state')).json;
    const id = before.visitor.id as string;
    expect(await api(r, 'POST', '/api/decide', { visitor: id, approve: 'yes' })).toMatchObject({ status: 400, json: { error: 'approve: true or false' } });
    expect(await api(r, 'POST', '/api/decide', { approve: true })).toMatchObject({ status: 400, json: { error: 'visitor: the id of the visitor answered' } });
    expect(await api(r, 'POST', '/api/decide', 'approve')).toMatchObject({ status: 400, json: { error: 'the body is not JSON' } });
    expect((await api(r, 'POST', '/api/decide', '[true]')).status).toBe(400);
    const big = await api(r, 'POST', '/api/decide', { visitor: id, approve: true, pad: 'x'.repeat(5000) });
    expect(big.status).toBe(413);
    expect(big.headers.connection).toBe('close');
    expect(await api(r, 'GET', '/api/decide')).toMatchObject({ status: 405, json: { error: 'GET not allowed on /api/decide' } });
    expect((await api(r, 'HEAD', '/api/state')).status).toBe(405);
    expect((await api(r, 'GET', '/api/state')).json).toEqual(before);
  });

  it('approved, brings the next day and says what came of it', async () => {
    const r = await start();
    const before = (await api(r, 'GET', '/api/state')).json;
    const { status, json: s } = await api(r, 'POST', '/api/decide', { visitor: before.visitor.id, approve: true });
    expect(status).toBe(200);
    expect(s.day === 2 || s.over).toBe(true);
    expect(s.rev).toBeGreaterThan(before.rev);
    expect(s.last).toMatchObject({ visitor: before.visitor.id, approved: true, effect: expect.any(Object) });
    expect(r.log.lines).toContainEqual(expect.stringMatching(new RegExp(`^info decision ${before.visitor.id} approved; queue \\d+ \\(\\d+ petitions, \\d+ ahead\\); waiting: (yes|no)$`)));
  });

  it('for a visitor already gone changes nothing, and the state now comes back', async () => {
    const r = await start();
    const first = (await api(r, 'GET', '/api/state')).json;
    await api(r, 'POST', '/api/decide', { visitor: first.visitor.id, approve: false });
    await r.game.idle();
    const after = (await api(r, 'GET', '/api/state')).json;
    expect(after.visitor.id).not.toBe(first.visitor.id);
    const late = await api(r, 'POST', '/api/decide', { visitor: first.visitor.id, approve: true });
    expect(late.status).toBe(200);
    expect(late.json).toEqual(after);
    expect((await api(r, 'POST', '/api/decide', { visitor: 'v999', approve: true })).json).toEqual(after);
  });

  it('is under /api alone', async () => {
    const r = await start();
    for (const path of ['/state', '/decide', '/succession', '/chronicle', '/themes']) {
      expect((await api(r, 'GET', path)).status).toBe(404);
    }
  });
});

describe('the least time before an answer', () => {
  it('holds an answer sent sooner until the visitor has been there that long, then takes it', async () => {
    const r = await start({ minAnswerMs: 400 });
    const first = (await api(r, 'GET', '/api/state')).json;
    // The visitor came when the game started; most of the time is still to wait.
    const answered = await api(r, 'POST', '/api/decide', { visitor: first.visitor.id, approve: true });
    expect(answered.status).toBe(200);
    expect(answered.json.day === 2 || answered.json.over).toBe(true);
    expect(answered.ms).toBeGreaterThanOrEqual(150);
    // The next visitor has only just come: answering them at once waits the whole time.
    const next = answered.json.visitor;
    if (!next || answered.json.over) return;
    const again = await api(r, 'POST', '/api/decide', { visitor: next.id, approve: false });
    expect(again.ms).toBeGreaterThanOrEqual(350);
    expect(again.json.day === 3 || again.json.over).toBe(true);
  });

  it('takes an answer at once once the visitor has been there that long', async () => {
    const r = await start({ minAnswerMs: 100 });
    const first = (await api(r, 'GET', '/api/state')).json;
    await new Promise((done) => setTimeout(done, 150));
    const answered = await api(r, 'POST', '/api/decide', { visitor: first.visitor.id, approve: true });
    expect(answered.ms).toBeLessThan(100);
  });

  it('drops an answer whose caller gives up while it waits, and holds no answer to anyone else', async () => {
    const r = await start({ minAnswerMs: 5000 });
    const before = r.game.state();
    const ctrl = new AbortController();
    const held = r.game.decide(before.visitor!.id, true, ctrl.signal);
    ctrl.abort();
    expect((await held).day).toBe(1);
    expect(r.game.state().rev).toBe(before.rev);
    const started = Date.now();
    await r.game.decide('someone-else', true);
    expect(Date.now() - started).toBeLessThan(500);
  });
});

describe('a pause', () => {
  it('turns a held request away at once once no one has played for a while; playing again carries on', async () => {
    const r = await start({ pauseAfterMs: 200 });
    const s = (await api(r, 'GET', '/api/state')).json;
    expect((await api(r, 'GET', `/api/state?since=${s.rev}&wait=0`)).status).toBe(200);
    await new Promise((done) => setTimeout(done, 250));
    // The debug panel's checks are not playing either.
    expect((await api(r, 'GET', '/api/debug')).status).toBe(200);
    const paused = await api(r, 'GET', `/api/state?since=${s.rev}&wait=5`);
    expect(paused).toMatchObject({ status: 409, json: { error: 'paused: no one has played for a while', paused: true } });
    expect(paused.ms).toBeLessThan(1000);
    // An answer is playing: held requests are taken again.
    const answered = await api(r, 'POST', '/api/decide', { visitor: s.visitor.id, approve: true });
    expect(answered.status).toBe(200);
    expect((await api(r, 'GET', `/api/state?since=${answered.json.rev}&wait=0`)).status).toBe(200);
  });

  it('is woken by a look at the state, and never comes when none is set', async () => {
    const r = await start({ pauseAfterMs: 100 });
    const s = (await api(r, 'GET', '/api/state')).json;
    await new Promise((done) => setTimeout(done, 150));
    expect((await api(r, 'GET', `/api/state?since=${s.rev}&wait=0`)).status).toBe(409);
    expect((await api(r, 'GET', '/api/state')).status).toBe(200);
    expect((await api(r, 'GET', `/api/state?since=${s.rev}&wait=0`)).status).toBe(200);
    const never = await start();
    const t = (await api(never, 'GET', '/api/state')).json;
    await new Promise((done) => setTimeout(done, 150));
    expect((await api(never, 'GET', `/api/state?since=${t.rev}&wait=0`)).status).toBe(200);
  });
});

describe('a held request for the state', () => {
  it('comes back as soon as the state changes, and never keeps a decision waiting', async () => {
    const r = await start();
    const s = (await api(r, 'GET', '/api/state')).json;
    const held = api(r, 'GET', `/api/state?since=${s.rev}&wait=10`);
    await new Promise((done) => setTimeout(done, 200));
    const decided = await api(r, 'POST', '/api/decide', { visitor: s.visitor.id, approve: true });
    expect(decided.ms).toBeLessThan(1000);
    const back = await held;
    expect(back.status).toBe(200);
    expect(back.ms).toBeLessThan(3000);
    expect(back.json.rev).not.toBe(s.rev);
    expect(back.json.day).toBe(decided.json.day);
  });

  it('comes back when its wait runs out with nothing changed; without since it is not held', async () => {
    const r = await start();
    const s = (await api(r, 'GET', '/api/state')).json;
    const quiet = await api(r, 'GET', `/api/state?since=${s.rev}&wait=1`);
    expect(quiet.ms).toBeGreaterThanOrEqual(900);
    expect(quiet.ms).toBeLessThan(3000);
    expect(quiet.json).toEqual(s);
    expect((await api(r, 'GET', `/api/state?since=${s.rev - 1}&wait=10`)).ms).toBeLessThan(1000);
    expect((await api(r, 'GET', '/api/state?wait=10')).ms).toBeLessThan(1000);
    expect((await api(r, 'GET', '/api/state?since=soon')).status).toBe(400);
    expect((await api(r, 'GET', `/api/state?since=${s.rev}&wait=-1`)).status).toBe(400);
    expect([waitSeconds('999'), waitSeconds('2.5'), waitSeconds(null), waitSeconds('x')]).toEqual([MAX_WAIT_S, 2.5, 0, null]);
    expect(MAX_WAIT_S).toBe(30);
  });
});

describe('succession and the chronicle', () => {
  it('bring the next ruler, and remember the one who stepped down', async () => {
    const r = await start();
    expect((await api(r, 'POST', '/api/succession', {})).json).toMatchObject({ reign: 2, day: 1 });
    const { status, json: c } = await api(r, 'GET', '/api/chronicle');
    expect(status).toBe(200);
    expect(Object.keys(c)).toEqual(['reign', 'best', 'stories', 'items', 'facts', 'major', 'majors']);
    expect(c.facts).toEqual(['Zib 1st plippo, 1 snorbs.']);
    // No major story is under way on the first day, and none is completed.
    expect([c.major, c.majors]).toEqual([null, []]);
  });

  it('tell the major story once the herald has announced it, and the chapter a visitor serves', async () => {
    // No model: the stub's own major story is told after two outlines come to nothing.
    const r = await start({ writer: new ScriptWriter(() => null), settle: true });
    let s = (await api(r, 'GET', '/api/state')).json;
    for (let i = 0; i < 30 && s.visitor?.kind !== 'news'; i++) {
      s = s.over ? (await api(r, 'POST', '/api/succession', {})).json : (await api(r, 'POST', '/api/decide', { visitor: s.visitor.id, approve: i % 2 === 0 })).json;
      await r.game.idle();
      s = (await api(r, 'GET', '/api/state')).json;
    }
    expect(s.visitor).toMatchObject({ kind: 'news', request: 'The plonks hummo lowly. Majoro The Big Zorp startup.', major: null });
    expect((await api(r, 'GET', '/api/chronicle')).json.major).toBeNull();
    await api(r, 'POST', '/api/decide', { visitor: s.visitor.id, approve: true });
    await r.game.idle();
    const c = (await api(r, 'GET', '/api/chronicle')).json;
    expect(c.major).toMatchObject({ title: 'The Big Zorp', chapter: 0, won: 0, needed: 2, best: null });
    expect(c.major.chapters.map((ch: { title: string; by: number | null }) => [ch.title, ch.by])).toEqual(['Zorp Ono', 'Zorp Duo', 'Zorp Trio', 'Zorp Quado', 'Zorp Cinco'].map((t) => [t, null]));
    // With no model, a new story for the chapter cannot be written: its keystone comes next.
    let next = (await api(r, 'GET', '/api/state')).json;
    for (let i = 0; i < 3 && !next.visitor?.major; i++) {
      next = next.over ? (await api(r, 'POST', '/api/succession', {})).json : (await api(r, 'POST', '/api/decide', { visitor: next.visitor.id, approve: true })).json;
      await r.game.idle();
      next = (await api(r, 'GET', '/api/state')).json;
    }
    expect(next.visitor).toMatchObject({ name: 'Ono Bliv', stakes: 'high', major: { title: 'The Big Zorp', chapter: { numeral: 1, title: 'Zorp Ono' } } });
  });
});

describe('themes', () => {
  it('are listed, the active one and the broken with why; a pack is served by its hash', async () => {
    const r = await start();
    const { json: list } = await api(r, 'GET', '/api/themes');
    expect(list.active).toBe('stub');
    expect(list.themes.map((t: { id: string; broken: string | null }) => [t.id, t.broken])).toEqual([
      ['other', null],
      ['stub', null],
      ['broken', 'theme.yaml: lexicon.approve: missing'],
    ]);
    const hash = (await api(r, 'GET', '/api/state')).json.theme.hash;
    const pack = await api(r, 'GET', '/api/themes/stub');
    expect(pack.status).toBe(200);
    expect(pack.json).toMatchObject({ id: 'stub', hash, lexicon: { title: 'BLORP QUAZZ' } });
    expect(pack.headers.etag).toBe(`"${hash}"`);
    expect(pack.headers['cache-control']).toBe('no-cache');
    const same = await call(r.port, 'GET', '/api/themes/stub', { headers: { ...AUTH, 'If-None-Match': `"${hash}"` } });
    expect(same.status).toBe(304);
    expect(same.text).toBe('');
    expect((await api(r, 'GET', `/api/themes/stub?hash=${hash}`)).headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect((await api(r, 'GET', '/api/themes/other')).json.name).toBe('Other Quazz');
    for (const id of ['broken', 'nowhere', '..%2fstub']) expect((await api(r, 'GET', `/api/themes/${id}`)).status).toBe(404);
  });

  it('switched and back, each realm is as it was left: the call in flight aborted, the queue kept', async () => {
    // Petitions are written and the queue fills; news never is, so it is always being asked for.
    const writer = new ScriptWriter((req) => (req.kind === 'petition' ? petition : req.kind === 'news' ? undefined : null));
    const r = await start({ writer, settle: false });
    await vi.waitFor(() => expect(writer.kinds()).toContain('news'));
    const first = (await api(r, 'GET', '/api/state')).json;
    const kept = (await api(r, 'POST', '/api/decide', { visitor: first.visitor.id, approve: true })).json;
    const news = writer.signals[writer.kinds().indexOf('news')]!;
    expect(news.aborted).toBe(false);

    const away = await api(r, 'PUT', '/api/theme', { id: 'other' });
    expect(away.status).toBe(200);
    expect(away.json).toMatchObject({ theme: { id: 'other' }, reign: 1, day: 1 });
    expect(away.json.rev).not.toBe(kept.rev);
    expect(news.aborted).toBe(true);
    const saved = parseRealm(readFileSync(join(r.dir, 'data', 'realms', 'stub.json'), 'utf8'));
    expect(saved.reign.current?.id).toBe(kept.visitor.id);
    expect(saved.queue.petitions.length).toBeGreaterThan(0);
    expect(r.log.lines).toContain('info theme "stub" -> "other"');

    const back = (await api(r, 'PUT', '/api/theme', { id: 'stub' })).json;
    expect(back).toMatchObject({ theme: kept.theme, day: kept.day, meters: kept.meters, visitor: kept.visitor, last: kept.last });
    expect((await api(r, 'PUT', '/api/theme', { id: 'stub' })).json.theme).toEqual(kept.theme);
    // The next visitor is the first of the queue kept when the theme was switched away.
    const next = (await api(r, 'POST', '/api/decide', { visitor: back.visitor.id, approve: false })).json;
    expect(next.visitor.id).toBe(saved.queue.petitions[0]!.id);
  });

  it('switched from the fantasy to the starship and back, finds the fantasy realm as it was left', async () => {
    const r = await start({ builtIn: THEMES_DIR, theme: 'fantasy' });
    let s = (await api(r, 'GET', '/api/state')).json;
    expect(s.theme.id).toBe('fantasy');
    for (const approve of [true, false]) {
      await api(r, 'POST', '/api/decide', { visitor: s.visitor.id, approve });
      await r.game.idle();
      s = (await api(r, 'GET', '/api/state')).json;
    }
    const kept = s;
    const told = (await api(r, 'GET', '/api/chronicle')).json;
    expect(kept.day).toBe(3);

    const away = (await api(r, 'PUT', '/api/theme', { id: 'starship' })).json;
    expect(away).toMatchObject({ theme: { id: 'starship' }, reign: 1, day: 1 });
    expect(away.theme.hash).not.toBe(kept.theme.hash);
    await r.game.idle();
    const ship = (await api(r, 'GET', '/api/state')).json;
    const pack = (await api(r, 'GET', '/api/themes/starship')).json;
    expect(pack).toMatchObject({ id: 'starship', name: 'Tiny Bridge', hash: away.theme.hash, lexicon: { title: 'TINY BRIDGE', ruler: 'Captain' } });
    // A visitor from the starship's own book, in one of its looks.
    expect(ship.visitor).toMatchObject({ written: false });
    expect(pack.looks).toContain(ship.visitor.look);
    await api(r, 'POST', '/api/decide', { visitor: ship.visitor.id, approve: true });

    const back = (await api(r, 'PUT', '/api/theme', { id: 'fantasy' })).json;
    expect(back).toMatchObject({ theme: kept.theme, reign: kept.reign, day: kept.day, best: kept.best, meters: kept.meters, visitor: kept.visitor, last: kept.last, items: kept.items });
    expect((await api(r, 'GET', '/api/chronicle')).json).toEqual(told);
    // The starship's realm was kept in turn, a decision on.
    expect((await api(r, 'PUT', '/api/theme', { id: 'starship' })).json).toMatchObject({ theme: away.theme, reign: 1, day: 2 });
    for (const id of ['fantasy', 'starship']) expect(existsSync(join(r.dir, 'data', 'realms', `${id}.json`)), id).toBe(true);
  });

  it('cannot be switched to when not installed, broken, or not named', async () => {
    const r = await start();
    expect(await api(r, 'PUT', '/api/theme', { id: 'nowhere' })).toMatchObject({ status: 404, json: { error: 'no theme "nowhere" is installed' } });
    expect(await api(r, 'PUT', '/api/theme', { id: 'broken' })).toMatchObject({ status: 409, json: { error: 'theme "broken" is broken: theme.yaml: lexicon.approve: missing' } });
    expect((await api(r, 'PUT', '/api/theme', { id: '../stub' })).status).toBe(400);
    expect((await api(r, 'POST', '/api/theme', { id: 'other' })).status).toBe(405);
    expect((await api(r, 'GET', '/api/state')).json.theme.id).toBe('stub');
  });
});

describe('the difficulty', () => {
  it('is set from the next visitor on, kept with the realm and said in the log; the same again changes nothing', async () => {
    const r = await start();
    const before = (await api(r, 'GET', '/api/state')).json;
    expect(before.difficulty).toBe('normal');
    const set = await api(r, 'PUT', '/api/difficulty', { level: 'easy' });
    expect(set.status).toBe(200);
    // Whoever is before the ruler stays.
    expect(set.json).toMatchObject({ difficulty: 'easy', day: before.day, meters: before.meters, visitor: before.visitor });
    expect(set.json.rev).not.toBe(before.rev);
    expect((await api(r, 'GET', '/api/state')).json).toEqual(set.json);
    expect(r.log.lines).toContain('info difficulty "normal" -> "easy" (theme "stub")');
    expect((await api(r, 'PUT', '/api/difficulty', { level: 'easy' })).json).toEqual(set.json);
    expect(r.log.lines.filter((l) => l.startsWith('info difficulty'))).toHaveLength(1);
    await vi.waitFor(() => expect(parseRealm(readFileSync(join(r.dir, 'data', 'realms', 'stub.json'), 'utf8')).world.difficulty).toBe('easy'));
    // The debug entries say the difficulty each decision was made at.
    await api(r, 'POST', '/api/decide', { visitor: before.visitor.id, approve: true });
    expect((await api(r, 'GET', '/api/debug')).json.decisions.map((d: { difficulty: string }) => d.difficulty)).toEqual(['easy']);
  });

  it('is refused when the level is not easy, normal or hard, the body is not JSON, or the method is not PUT', async () => {
    const r = await start();
    const before = (await api(r, 'GET', '/api/state')).json;
    for (const body of [{ level: 'extreme' }, { level: 'Easy' }, { level: 2 }, { id: 'easy' }, {}]) {
      expect(await api(r, 'PUT', '/api/difficulty', body)).toMatchObject({ status: 400, json: { error: 'level: one of easy, normal, hard' } });
    }
    expect(await api(r, 'PUT', '/api/difficulty', 'easy')).toMatchObject({ status: 400, json: { error: 'the body is not JSON' } });
    expect((await api(r, 'PUT', '/api/difficulty', '["easy"]')).status).toBe(400);
    expect(await api(r, 'POST', '/api/difficulty', { level: 'easy' })).toMatchObject({ status: 405, json: { error: 'POST not allowed on /api/difficulty' } });
    expect((await api(r, 'GET', '/api/difficulty')).status).toBe(405);
    expect((await api(r, 'GET', '/api/state')).json).toEqual(before);
  });

  it('needs the token when one is set', async () => {
    const r = await start();
    const body = JSON.stringify({ level: 'hard' });
    expect(await call(r.port, 'PUT', '/api/difficulty', { body })).toMatchObject({ status: 401, json: { error: 'this server needs its token' } });
    expect((await call(r.port, 'PUT', '/api/difficulty', { body, headers: { Authorization: 'Bearer wrong' } })).status).toBe(401);
    expect((await api(r, 'GET', '/api/state')).json.difficulty).toBe('normal');
    expect((await call(r.port, 'PUT', '/api/difficulty', { body, headers: { 'X-Steward-Token': TOKEN } })).json.difficulty).toBe('hard');
  });

  it('of a new realm is the server\'s; a realm already kept, each theme\'s, plays at its own', async () => {
    const dir = workspace();
    const a = await start({ dir });
    await api(a, 'PUT', '/api/difficulty', { level: 'easy' });
    await stop(a);
    // Started again at hard: the stub's realm was kept at easy, and the other theme's is new.
    const b = await start({ dir, difficulty: 'hard' });
    expect((await api(b, 'GET', '/api/state')).json.difficulty).toBe('easy');
    expect((await api(b, 'PUT', '/api/theme', { id: 'other' })).json.difficulty).toBe('hard');
    expect((await api(b, 'PUT', '/api/difficulty', { level: 'normal' })).json.difficulty).toBe('normal');
    expect(b.log.lines).toContain('info difficulty "hard" -> "normal" (theme "other")');
    expect((await api(b, 'PUT', '/api/theme', { id: 'stub' })).json.difficulty).toBe('easy');
    expect((await api(b, 'PUT', '/api/theme', { id: 'other' })).json.difficulty).toBe('normal');
  });
});

describe('a restart', () => {
  it('carries on: the realm and its queue kept, a written visitor there at once', async () => {
    const dir = workspace();
    const a = await start({ dir, writer: new ScriptWriter((req) => (req.kind === 'petition' ? petition : null)) });
    const s = (await api(a, 'GET', '/api/state')).json;
    const before = (await api(a, 'POST', '/api/decide', { visitor: s.visitor.id, approve: true })).json;
    expect(before.visitor.written).toBe(true);
    await stop(a);

    // The model never answers now: every visitor seen is one written before the restart.
    const b = await start({ dir, writer: new ScriptWriter(() => undefined), settle: false });
    const after = (await api(b, 'GET', '/api/state')).json;
    expect(after).toMatchObject({ day: before.day, meters: before.meters, waiting: false, visitor: before.visitor });
    const next = (await api(b, 'POST', '/api/decide', { visitor: after.visitor.id, approve: false })).json;
    expect(next.waiting).toBe(false);
    expect(next.visitor).toMatchObject({ written: true, name: 'Tod' });
    expect(next.visitor.id).not.toBe(after.visitor.id);
  });
});

describe('a failure', () => {
  it('is answered plainly, the detail in the log alone, and the game plays on', async () => {
    const fs: StoreFs = {
      ...nodeFs,
      readFile: async (path) => {
        if (path.endsWith('other.json')) throw Object.assign(new Error('the disk is on fire at sector 7'), { code: 'EIO' });
        return nodeFs.readFile(path);
      },
    };
    const r = await start({ fs });
    const failed = await api(r, 'PUT', '/api/theme', { id: 'other' });
    expect(failed.status).toBe(500);
    expect(failed.json).toEqual({ error: 'something went wrong on the server; it has been logged' });
    expect(failed.text).not.toMatch(/disk|sector|Error|at /);
    expect(failed.headers['access-control-allow-origin']).toBe('*');
    expect(r.log.lines).toContainEqual(expect.stringMatching(/^error PUT \/api\/theme failed: Error: the disk is on fire at sector 7\n/));
    expect((await api(r, 'GET', '/api/state')).json.theme.id).toBe('stub');
  });
});

describe('the debug entries', () => {
  it('need the token, and are the latest model calls and decisions, newest first, ten of each', async () => {
    const r = await start();
    expect((await call(r.port, 'GET', '/api/debug')).status).toBe(401);
    const empty = await api(r, 'GET', '/api/debug');
    expect(empty).toMatchObject({ status: 200, json: { calls: [], decisions: [] } });
    expect(empty.headers['cache-control']).toBe('no-store');

    // Twelve model calls, as the writer reports them; then a decision.
    for (let i = 0; i < 12; i++) r.debug!.call({ kind: i % 2 ? 'news' : 'petition', result: i === 11 ? 'stalled' : 'answered', firstMs: i === 11 ? null : 100 + i, totalMs: 1000 + i, tokens: i === 11 ? null : 80 });
    const before = (await api(r, 'GET', '/api/state')).json;
    await api(r, 'POST', '/api/decide', { visitor: before.visitor.id, approve: true });
    await api(r, 'POST', '/api/decide', { visitor: 'v999', approve: false }); // gone: not a decision

    const { json } = await api(r, 'GET', '/api/debug');
    expect(json.calls).toHaveLength(DEBUG_KEEP);
    expect(json.calls.map((c: { totalMs: number }) => c.totalMs)).toEqual([1011, 1010, 1009, 1008, 1007, 1006, 1005, 1004, 1003, 1002]);
    expect(json.calls[0]).toEqual({ at: expect.any(Number), kind: 'news', result: 'stalled', firstMs: null, totalMs: 1011, tokens: null });
    expect(json.decisions).toEqual([{ at: expect.any(Number), visitor: before.visitor.id, approved: true, petitions: 2, ahead: 0, waiting: false, difficulty: 'normal' }]);
    expect(json.decisions[0].at).toBeGreaterThanOrEqual(json.calls[0].at);
    // The same decision the log tells of.
    expect(r.log.lines).toContain(`info decision ${before.visitor.id} approved; queue 2 (2 petitions, 0 ahead); waiting: no`);
    expect((await api(r, 'POST', '/api/debug', {})).status).toBe(405);
  });

  it('are empty when nothing keeps them', async () => {
    const r = await start({ debug: null });
    const before = (await api(r, 'GET', '/api/state')).json;
    await api(r, 'POST', '/api/decide', { visitor: before.visitor.id, approve: false });
    expect((await api(r, 'GET', '/api/debug')).json).toEqual({ calls: [], decisions: [] });
  });
});

describe('the app\'s files', () => {
  it('are served: the page read afresh, built assets cached for good', async () => {
    const r = await start();
    const page = await call(r.port, 'GET', '/');
    expect(page).toMatchObject({ status: 200, text: '<!doctype html><title>Steward</title>' });
    expect(page.headers['content-type']).toBe('text/html; charset=utf-8');
    expect(page.headers['cache-control']).toBe('no-cache');
    expect(page.headers['x-content-type-options']).toBe('nosniff');
    const script = await call(r.port, 'GET', '/assets/app-1234.js');
    expect(script).toMatchObject({ status: 200, text: 'console.log("app")' });
    expect(script.headers['content-type']).toBe('text/javascript; charset=utf-8');
    expect(script.headers['cache-control']).toBe('public, max-age=31536000, immutable');
    expect(await call(r.port, 'HEAD', '/index.html')).toMatchObject({ status: 200, text: '' });
    expect((await call(r.port, 'POST', '/index.html')).status).toBe(404);
  });

  it('are nothing outside the web root: dotfiles, a way up and links out are refused', async () => {
    const r = await start();
    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/assets/..%2f..%2fsecret.txt', '/assets/..%5c..%5csecret.txt', '/.env', '/%2eenv', '/linked/secret.txt', '/assets', '/missing.html', '/%ZZ']) {
      const res = await call(r.port, 'GET', path);
      expect([path, res.status]).toEqual([path, 404]);
      expect(res.text).not.toMatch(/not for you|hidden/);
    }
  });
});

describe('starting', () => {
  it('on a theme that is not there, or broken, says why and plays the default or another that loads', () => {
    const log = memoryLogger();
    const real = scanThemes({ builtIn: THEMES_DIR, custom: null });
    expect(chooseTheme(real, 'nowhere', log).id).toBe('fantasy');
    const dir = workspace();
    const local = scanThemes({ builtIn: join(dir, 'themes'), custom: join(dir, 'custom') });
    expect(chooseTheme(local, 'other', log).id).toBe('other');
    expect(chooseTheme(local, 'broken', log).id).toBe('other');
    expect(log.lines).toEqual([
      'warn theme "nowhere" is not installed; starting on "fantasy"',
      'warn theme "broken" is broken (theme.yaml: lexicon.approve: missing); starting on "other"',
    ]);
    expect(() => chooseTheme([], 'fantasy', log)).toThrow('no theme can be played (none installed)');
  });

  it('reads its settings: blank is unset, and a bad number falls back to its default', () => {
    const log = memoryLogger();
    const c = readConfig({ PORT: 'eighty', STEWARD_TOKEN: '  ', STEWARD_THEME: 'starship', STEWARD_STALL_MS: '2500', STEWARD_DATA: '/data' }, { webRoot: '/app/web', log });
    expect(c).toEqual({
      port: 8090,
      modelApi: 'ollama',
      ollamaHost: 'http://127.0.0.1:11434',
      openAiBase: 'https://api.openai.com/v1',
      openAiKey: null,
      model: 'llama3.2',
      data: '/data',
      customThemes: '/data/themes',
      theme: 'starship',
      difficulty: 'normal',
      token: null,
      corsOrigin: '*',
      webRoot: '/app/web',
      stallMs: 2500,
      queue: 3,
      numPredict: { petition: 420, seed: 420, story: 420, echo: 420, news: 420, major: 1000 },
      keepAlive: '30m',
      minAnswerMs: 0,
      pauseAfterMs: 0,
      echo: 1 / 3,
      transcribe: null,
    });
    expect(log.lines).toEqual(['warn PORT=eighty is not a whole number from 0 to 65535; using 8090']);
  });
});
