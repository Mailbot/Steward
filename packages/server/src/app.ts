// The server as one handler, (Request) => Promise<Response>:
//
//   GET  /api/state?since=<rev>&wait=<s>  the reign now; with since, held until it changes (up to 30 s)
//   POST /api/decide {visitor, approve}    the choice, for the visitor named (any other changes nothing);
//                                          held until the visitor has been there the least time
//   POST /api/succession                   the next ruler (the realm carries on)
//   GET  /api/chronicle                    stories, items and what is remembered
//   GET  /api/themes                       the themes installed, which is active, which are broken and why
//   GET  /api/themes/<id>                  a theme's client pack, tagged with its hash
//   PUT  /api/theme {id}                   switch theme
//   PUT  /api/difficulty {level}           easy, normal or hard, from the next visitor (the realm keeps it)
//   POST /api/hook                         a Claude Code hook (work.ts): answered once there is an answer
//   POST /api/answer {announcement, choice} the answer to what a session needs from you, or "defer"
//   PUT  /api/court {session}              open a session's court: its theme's realm is played
//   POST /api/seen {session}               set aside a session's report, as seen
//   GET  /api/debug                        the latest model calls and decisions (the phone's debug panel)
//   POST /api/link                         Claude Code asks to connect (link.ts): a code, its secret, a page
//   POST /api/link/claim {code, secret}    the token, once the player has approved the code (202 until then)
//   POST /api/link/approve {code}          the player connects the Claude Code that showed the code
//   GET  /health                           always open (the image's health check)
//   GET  /...                              the glasses app's files, from the web root
//
// The link calls need no token, but approving one does. With a token set, every other /api call
// needs it: `Authorization: Bearer <token>`, `X-Steward-Token`, or `?token=`. A hosted server plays
// a game for each player instead, found from the token each call gives (a GameFinder); a call it
// turns away is told where to sign in for one. With a pause set, once no one has played for that
// long (anything but the page's automatic checks: a held request for the state, and the debug
// panel's), a held request is turned away at once as paused, so a page left open stops asking, and
// the server can rest; the player's next move carries on. The app's own files carry no secrets and
// are served to anyone. A body is 4 KB at most. When something fails the reply says so plainly;
// what went wrong goes to the log alone.

import { createHash, timingSafeEqual } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { realpath, stat } from 'node:fs/promises';
import { extname, join } from 'node:path';
import { Readable } from 'node:stream';
import { DIFFICULTIES, isDifficulty } from '@steward/engine';
import type { Game } from './game.ts';
import { CODE, LINK_MS, Links } from './link.ts';
import type { Logger } from './log.ts';
import { isInside } from './paths.ts';

export type Handler = (req: Request) => Promise<Response>;

/** The game a call plays, found from the token it gave (null if it gave none). Null back: the
 * token is not one this server knows. */
export type GameFinder = (token: string | null) => Promise<Game | null>;

export interface AppOptions {
  /** The game every caller plays, or how to find each caller's own. */
  game: Game | GameFinder;
  log: Logger;
  /** Needed by every /api call when set (with one game; a GameFinder checks tokens itself). */
  token?: string | null;
  /** Where a player can get a token (a hosted server's sign-in page), told with every refusal. */
  signIn?: string | null;
  /** How long no one may play before a held request for the state is turned away as paused, in
   * ms (0, the default: never). */
  pauseAfterMs?: number;
  /** Who may call the API from another origin. */
  corsOrigin?: string;
  /** The built app's folder, or null to serve the API alone. */
  webRoot?: string | null;
}

/** How many links one address may start in a window. */
export const LINKS_PER_WINDOW = 20;
export const LINKS_WINDOW_MS = 10 * 60_000;

/** A body is a few bytes; anything bigger is not one. */
export const MAX_BODY = 4096;
/** A hook's body can carry a whole file a tool wrote. */
export const MAX_HOOK_BODY = 2 * 1024 * 1024;
/** The longest a request for the state is held. */
export const MAX_WAIT_S = 30;

const THEME_ID = /^[a-z][a-z0-9-]*$/;
const PACK = /^\/api\/themes\/([^/]+)$/;
const FOREVER = 'public, max-age=31536000, immutable';

const TYPES: Readonly<Record<string, string>> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
};

function json(status: number, body: unknown, headers: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store', ...headers },
  });
}

const problem = (status: number, error: string, headers: Record<string, string> = {}) => json(status, { error }, headers);

/** How long to hold a request for the state, in seconds: `wait`, at most 30. Null if it is not a number. */
export function waitSeconds(raw: string | null): number | null {
  if (raw === null || raw === '') return 0;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? Math.min(n, MAX_WAIT_S) : null;
}

/** The rev a client last saw; undefined if it gave none, null if what it gave is not a rev. */
export function sinceRev(raw: string | null): number | null | undefined {
  if (raw === null) return undefined;
  return /^-?\d{1,16}$/.test(raw) ? Number(raw) : null;
}

/** Equal secrets, compared in a time that tells nothing about where they differ or how long they are. */
function sameSecret(given: string, wanted: string): boolean {
  const digest = (s: string) => createHash('sha256').update(s).digest();
  return timingSafeEqual(digest(given), digest(wanted));
}

function decoded(segment: string): string | null {
  try {
    return decodeURIComponent(segment);
  } catch {
    return null;
  }
}

/** The request's body as text; a reply instead if it is too big or not text. */
async function readBody(req: Request, max = MAX_BODY): Promise<string | Response> {
  const tooBig = () => problem(413, `a request is smaller than that (${max} bytes at most)`, { Connection: 'close' });
  if (Number(req.headers.get('content-length') ?? 0) > max) return tooBig();
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) return tooBig();
    chunks.push(value);
  }
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks));
  } catch {
    return problem(400, 'the body is not text');
  }
}

/** The request's body as a JSON object; a reply instead if it is not one. */
async function readObject(req: Request, max = MAX_BODY): Promise<Record<string, unknown> | Response> {
  const text = await readBody(req, max);
  if (text instanceof Response) return text;
  let v: unknown;
  try {
    v = JSON.parse(text);
  } catch {
    return problem(400, 'the body is not JSON');
  }
  if (typeof v !== 'object' || v === null || Array.isArray(v)) return problem(400, 'the body must be a JSON object');
  return v as Record<string, unknown>;
}

export function createApp(opts: AppOptions): Handler {
  const { log } = opts;
  const token = opts.token || null;
  const signIn = opts.signIn || null;
  const pauseAfterMs = opts.pauseAfterMs ?? 0;
  const cors = {
    'Access-Control-Allow-Origin': opts.corsOrigin ?? '*',
    'Access-Control-Allow-Methods': 'GET, POST, PUT, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type, Authorization, X-Steward-Token',
    'Access-Control-Max-Age': '600',
  };
  const files = opts.webRoot ? staticFiles(opts.webRoot) : null;

  const tokenOf = (req: Request, url: URL): string | null => {
    const auth = req.headers.get('authorization');
    return (auth?.startsWith('Bearer ') ? auth.slice(7).trim() : null) || req.headers.get('x-steward-token') || url.searchParams.get('token') || null;
  };

  /** The game a call plays; null if its token is wrong or missing. */
  const gameFor = async (req: Request, url: URL): Promise<Game | null> => {
    const given = tokenOf(req, url);
    if (typeof opts.game === 'function') return opts.game(given);
    return !token || (given !== null && sameSecret(given, token)) ? opts.game : null;
  };

  const refused = () => json(401, signIn ? { error: 'sign in to get your token', signIn } : { error: 'this server needs its token' });

  // Connecting Claude Code: the plugin starts a link and claims it; the player approves it on the
  // sign-in page. A server with no sign-in page needs no link when it has no token, and cannot
  // give its token away when it has one: it is set in the plugin's options.
  const links = new Links();
  /** When each address last started links, to limit them (a flood would push out others' links). */
  const started = new Map<string, number[]>();
  const tooMany = (req: Request): boolean => {
    const from = req.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'here';
    const now = Date.now();
    const recent = (started.get(from) ?? []).filter((t) => now - t < LINKS_WINDOW_MS);
    if (started.size > 10_000) started.clear();
    if (recent.length >= LINKS_PER_WINDOW) return true;
    started.set(from, [...recent, now]);
    return false;
  };

  async function link(req: Request, url: URL): Promise<Response> {
    const path = url.pathname;
    if (req.method !== 'POST') return problem(405, `${req.method} not allowed on ${path}`, { Allow: 'POST' });
    if (path === '/api/link') {
      if (!signIn) return token ? problem(403, "this server has a token: set it in the Steward plugin's options") : json(200, { open: true });
      if (tooMany(req)) return problem(429, 'too many links asked for from here; try again in a few minutes');
      const { code, secret } = links.start();
      return json(200, { code, secret, connect: `${signIn.replace(/\/+$/, '')}/?connect=${code}`, expiresIn: LINK_MS / 1000 });
    }
    const body = await readObject(req);
    if (body instanceof Response) return body;
    const code = typeof body.code === 'string' && CODE.test(body.code) ? body.code : null;
    if (!code) return problem(400, 'code: the code Claude Code showed, as ABCD-EFGH');
    if (path === '/api/link/claim') {
      if (typeof body.secret !== 'string' || !body.secret || body.secret.length > 64) return problem(400, 'secret: the secret the link was started with');
      const claimed = links.claim(code, body.secret);
      if (claimed === 'waiting') return json(202, { waiting: true });
      return claimed === 'gone' ? problem(410, 'no such link: it was claimed, or ran out of time') : json(200, claimed);
    }
    if (path === '/api/link/approve') {
      const given = tokenOf(req, url);
      if (!given || !(await gameFor(req, url))) return refused();
      return links.approve(code, given) ? json(200, { ok: true }) : problem(404, 'no such link waiting: start a new Claude Code session for a new one');
    }
    return problem(404, 'not found');
  }

  async function getState(req: Request, url: URL, game: Game): Promise<Response> {
    const since = sinceRev(url.searchParams.get('since'));
    const wait = waitSeconds(url.searchParams.get('wait'));
    if (since === null) return problem(400, 'since: the rev of the last state seen');
    if (wait === null) return problem(400, 'wait: seconds, 0 to 30');
    if (since !== undefined) await game.waitForChange(since, wait * 1000, req.signal);
    return json(200, game.state());
  }

  async function postDecide(req: Request, game: Game): Promise<Response> {
    const body = await readObject(req);
    if (body instanceof Response) return body;
    const { visitor, approve } = body;
    if (typeof approve !== 'boolean') return problem(400, 'approve: true or false');
    if (typeof visitor !== 'string' || !visitor || visitor.length > 64) return problem(400, 'visitor: the id of the visitor answered');
    return json(200, await game.decide(visitor, approve, req.signal));
  }

  async function postSuccession(req: Request, game: Game): Promise<Response> {
    const body = await readBody(req);
    if (body instanceof Response) return body;
    return json(200, await game.succeed());
  }

  async function putTheme(req: Request, game: Game): Promise<Response> {
    const body = await readObject(req);
    if (body instanceof Response) return body;
    if (typeof body.id !== 'string' || !THEME_ID.test(body.id)) return problem(400, 'id: the id of an installed theme');
    const r = await game.switchTheme(body.id);
    return r.ok ? json(200, r.state) : problem(r.status, r.error);
  }

  async function putDifficulty(req: Request, game: Game): Promise<Response> {
    const body = await readObject(req);
    if (body instanceof Response) return body;
    if (!isDifficulty(body.level)) return problem(400, `level: one of ${DIFFICULTIES.join(', ')}`);
    return json(200, await game.setDifficulty(body.level));
  }

  async function postHook(req: Request, game: Game): Promise<Response> {
    const body = await readObject(req, MAX_HOOK_BODY);
    if (body instanceof Response) return body;
    // A hook that only tells (the pasted settings send every tool to one) never holds a question:
    // the hook that waits for it sends it too.
    if (req.headers.get('x-steward-hook') === 'tell' && body.tool_name === 'AskUserQuestion') return json(200, {});
    return json(200, await game.hook(body, req.signal));
  }

  async function postAnswer(req: Request, game: Game): Promise<Response> {
    const body = await readObject(req);
    if (body instanceof Response) return body;
    const { announcement, choice } = body;
    if (typeof announcement !== 'string' || !announcement || announcement.length > 64) return problem(400, 'announcement: the id of what you are answering');
    if (choice !== 'defer' && !(Number.isInteger(choice) && (choice as number) >= 0)) return problem(400, 'choice: the place of the option chosen, or "defer"');
    const state = await game.answer(announcement, choice as number | 'defer');
    if (state === 'no such option') return problem(400, 'choice: there is no option at that place');
    return state === 'gone' ? problem(409, 'that has been answered already, or is no longer asked') : json(200, state);
  }

  async function postSeen(req: Request, game: Game): Promise<Response> {
    const body = await readObject(req);
    if (body instanceof Response) return body;
    if (typeof body.session !== 'string' || !body.session || body.session.length > 128) return problem(400, 'session: the id of a session');
    const state = await game.seen(body.session);
    return state ? json(200, state) : problem(404, `no report from session "${body.session}"`);
  }

  async function putCourt(req: Request, game: Game): Promise<Response> {
    const body = await readObject(req);
    if (body instanceof Response) return body;
    if (typeof body.session !== 'string' || !body.session || body.session.length > 128) return problem(400, 'session: the id of a session');
    const state = await game.openCourt(body.session);
    return state ? json(200, state) : problem(404, `no session "${body.session}"`);
  }

  function getPack(req: Request, url: URL, id: string, game: Game): Response {
    const pack = THEME_ID.test(id) ? game.pack(id) : null;
    if (!pack) return problem(404, `no pack for theme "${id}" (not installed, broken, or without its art)`);
    const tag = `"${pack.hash}"`;
    // Asked for by its hash, the pack at this address never changes; otherwise it is checked each time.
    const headers = { ETag: tag, 'Cache-Control': url.searchParams.get('hash') === pack.hash ? FOREVER : 'no-cache' };
    const seen = (req.headers.get('if-none-match') ?? '').split(',').map((t) => t.trim().replace(/^W\//, ''));
    if (seen.includes(tag)) return new Response(null, { status: 304, headers });
    return json(200, pack, headers);
  }

  async function api(req: Request, url: URL, game: Game): Promise<Response> {
    const path = url.pathname;
    const routes: Readonly<Record<string, Partial<Record<string, () => Promise<Response> | Response>>>> = {
      '/api/state': { GET: () => getState(req, url, game) },
      '/api/decide': { POST: () => postDecide(req, game) },
      '/api/succession': { POST: () => postSuccession(req, game) },
      '/api/chronicle': { GET: () => json(200, game.chronicle()) },
      '/api/themes': { GET: () => json(200, game.themes()) },
      '/api/theme': { PUT: () => putTheme(req, game) },
      '/api/difficulty': { PUT: () => putDifficulty(req, game) },
      '/api/debug': { GET: () => json(200, game.debug()) },
      '/api/hook': { POST: () => postHook(req, game) },
      '/api/answer': { POST: () => postAnswer(req, game) },
      '/api/court': { PUT: () => putCourt(req, game) },
      '/api/seen': { POST: () => postSeen(req, game) },
    };
    const pack = PACK.exec(path);
    const id = pack ? decoded(pack[1]!) : null;
    const route = pack ? (id === null ? undefined : { GET: () => getPack(req, url, id, game) }) : routes[path];
    if (!route) return problem(404, 'not found');
    const run = route[req.method];
    if (!run) return problem(405, `${req.method} not allowed on ${path}`, { Allow: Object.keys(route).join(', ') });
    return run();
  }

  async function handle(req: Request): Promise<Response> {
    const url = new URL(req.url);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Cache-Control': 'no-store' } });
    if (url.pathname === '/health') return json(200, { ok: true });
    if (url.pathname === '/api/link' || url.pathname.startsWith('/api/link/')) return link(req, url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) {
      const game = await gameFor(req, url);
      if (!game) return refused();
      // A hook is Claude Code, not a player: it neither plays nor watches.
      if (url.pathname === '/api/hook') return api(req, url, game);
      const held = url.pathname === '/api/state' && url.searchParams.has('since');
      if (held && pauseAfterMs > 0 && game.idleMs() >= pauseAfterMs) return json(409, { error: 'paused: no one has played for a while', paused: true });
      if (!held && url.pathname !== '/api/debug') game.touch();
      return api(req, url, game);
    }
    if (files && (req.method === 'GET' || req.method === 'HEAD')) {
      const found = await files(url, req.method);
      if (found) return found;
    }
    return problem(404, 'not found');
  }

  return async (req) => {
    let res: Response;
    try {
      res = await handle(req);
    } catch (e) {
      log.error(`${req.method} ${new URL(req.url).pathname} failed: ${e instanceof Error ? (e.stack ?? e.message) : String(e)}`);
      res = problem(500, 'something went wrong on the server; it has been logged');
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  };
}

/** The app's file at a request's path, if there is one: never outside the web root (symlinks
 * resolved first), never a dotfile. `/` is index.html. */
function staticFiles(root: string): (url: URL, method: string) => Promise<Response | null> {
  return async (url, method) => {
    const segments: string[] = [];
    for (const raw of url.pathname.split('/')) {
      if (!raw) continue;
      const s = decoded(raw);
      if (s === null || s.startsWith('.') || /[/\\:\0]/.test(s)) return null;
      segments.push(s);
    }
    if (!segments.length) segments.push('index.html');
    let file: string;
    try {
      const base = await realpath(root);
      file = await realpath(join(base, ...segments));
      if (!isInside(base, file) || !(await stat(file)).isFile()) return null;
    } catch {
      return null;
    }
    const rel = segments.join('/');
    const headers = {
      'Content-Type': TYPES[extname(rel).toLowerCase()] ?? 'application/octet-stream',
      // What the app's build names by its content never changes; the page is read afresh.
      'Cache-Control': rel.startsWith('assets/') ? FOREVER : 'no-cache',
      'X-Content-Type-Options': 'nosniff',
    };
    const body = method === 'HEAD' ? null : (Readable.toWeb(createReadStream(file)) as ReadableStream<Uint8Array>);
    return new Response(body, { status: 200, headers });
  };
}
