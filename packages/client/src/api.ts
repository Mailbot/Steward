// The server (packages/server): the state, decisions, answers to your sessions (an option, or your
// own words, spoken and written down by the server first), their courts and their reports, the
// chronicle, the themes, the difficulty and the debug panel's entries. Every call times out, and
// says why it failed in words the glasses can show. A request for the state may be held at the server (a long-poll) until its rev changes
// or `wait` seconds pass. Theme packs are kept by their hash: a pack is fetched once. A call turned
// away for its token says so, and where to sign in for one when the server says. A held request
// turned away because no one has played for a while is a Paused.

import type { Chronicle, ClientPack, DebugEntries, Difficulty, State, ThemeList } from '@steward/engine';

export interface StewardApi {
  /** The state now; with `hold`, held until its rev is no longer `since`, or `wait` seconds pass. */
  state(hold?: { since: number; wait: number }, signal?: AbortSignal): Promise<State>;
  /** The choice, for the visitor it answers. */
  decide(visitor: string, approve: boolean): Promise<State>;
  /** The next ruler. */
  succeed(): Promise<State>;
  /** Answers what a session needs from you: an option, by its place, or 'defer' to answer at the
   * keyboard instead. */
  answer(announcement: string, choice: number | 'defer'): Promise<State>;
  /** Answers what a session needs from you in your own words. */
  answerText(announcement: string, text: string): Promise<State>;
  /** What was said, written down: raw PCM, 16 kHz mono, signed 16-bit little-endian, 30 s at most. */
  voice(pcm: Uint8Array<ArrayBuffer>): Promise<string>;
  /** Opens a session's court: the server plays its theme's realm. */
  openCourt(session: string): Promise<State>;
  /** Sets aside what a session reported when it finished, as seen. */
  seen(session: string): Promise<State>;
  chronicle(): Promise<Chronicle>;
  themes(): Promise<ThemeList>;
  /** A theme's pack, as it was when it had this hash. */
  pack(id: string, hash: string): Promise<ClientPack>;
  switchTheme(id: string): Promise<State>;
  /** The difficulty, from the next visitor the server picks. */
  setDifficulty(level: Difficulty): Promise<State>;
  /** The latest model calls and decisions, for the debug panel. */
  debug(): Promise<DebugEntries>;
}

/** The server turned a call away for its token: missing, or (`given`) wrong. A hosted server says
 * where to sign in for one. Its message is for the glasses, which can't follow a link: the page
 * shows the way in. */
export class TokenNeeded extends Error {
  readonly signIn: string | null;
  readonly given: boolean;

  constructor(signIn: string | null, given = false) {
    super(
      given
        ? signIn ? "That token didn't work: sign in again for a new one" : "That token didn't work: check it in the settings"
        : signIn ? 'Sign in to play: your token is on the sign-in page' : 'This server needs its token: put it in the settings',
    );
    this.name = 'TokenNeeded';
    this.signIn = signIn;
    this.given = given;
  }
}

/** Where the server at `base` sends a player to sign in for a token; null if it has no sign-in
 * page, or can't be asked. */
export async function signInOf(base: string, send: typeof fetch = fetch): Promise<string | null> {
  try {
    const res = await send(`${base.replace(/\/+$/, '')}/api/about`, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
    const said = (await res.json()) as { signIn?: unknown };
    return res.ok && typeof said.signIn === 'string' ? said.signIn : null;
  } catch {
    return null;
  }
}

/** The server paused the automatic checks: no one has played for a while. The next move carries on. */
export class Paused extends Error {
  constructor() {
    super('paused while no one plays');
    this.name = 'Paused';
  }
}

export interface HttpOptions {
  /** How long a call may take, beyond any time it asks the server to hold it. */
  timeoutMs?: number;
  fetch?: typeof fetch;
}

interface CallOptions {
  body?: unknown;
  /** Bytes sent as they are, of their own type, in place of a body of JSON. */
  raw?: { type: string; bytes: Uint8Array<ArrayBuffer> };
  /** Time the server is asked to hold the call, or takes over it. */
  holdMs?: number;
  signal?: AbortSignal;
  cache?: RequestCache;
  /** What to say of a status turned away with no words of the server's. */
  unsaid?: Partial<Record<number, string>>;
}

/** How long the server may take to write down what was said, on top of a call's usual time. */
const VOICE_MS = 45_000;
/** Why what was said was not written down, when the server does not say. */
const VOICE_UNSAID: Partial<Record<number, string>> = {
  400: 'too little was heard',
  413: 'that was too long to send',
  502: 'it could not be written down',
  503: 'speaking is off on the server',
};

/** The server at `base` (e.g. http://192.168.1.20:8090; '' for this page's own). */
export function httpApi(base: string, token: string | null, opts: HttpOptions = {}): StewardApi {
  const timeoutMs = opts.timeoutMs ?? 15000;
  const send = opts.fetch ?? ((input: RequestInfo | URL, init?: RequestInit) => fetch(input, init));
  const root = base.replace(/\/+$/, '');
  const packs = new Map<string, Promise<ClientPack>>();

  async function call<T>(method: 'GET' | 'POST' | 'PUT', path: string, o: CallOptions = {}): Promise<T> {
    const ctrl = new AbortController();
    const stop = () => ctrl.abort();
    o.signal?.addEventListener('abort', stop, { once: true });
    let late = false;
    const timer = setTimeout(() => {
      late = true;
      ctrl.abort();
    }, timeoutMs + (o.holdMs ?? 0));
    let res: Response;
    let json: unknown;
    try {
      res = await send(root + path, {
        method,
        headers: {
          ...(o.raw ? { 'Content-Type': o.raw.type } : o.body === undefined ? {} : { 'Content-Type': 'application/json' }),
          ...(token ? { Authorization: `Bearer ${token}` } : {}),
        },
        body: o.raw ? o.raw.bytes : o.body === undefined ? undefined : JSON.stringify(o.body),
        signal: ctrl.signal,
        cache: o.cache ?? 'no-store',
      });
      json = await res.json().catch(() => null);
    } catch (e) {
      throw new Error(late ? 'no answer in time' : o.signal?.aborted ? 'stopped' : 'no connection', { cause: e });
    } finally {
      clearTimeout(timer);
      o.signal?.removeEventListener('abort', stop);
    }
    if (late) throw new Error('no answer in time');
    if (res.status === 401) {
      const signIn = (json as { signIn?: unknown } | null)?.signIn;
      throw new TokenNeeded(typeof signIn === 'string' ? signIn : null, !!token);
    }
    if (res.status === 409 && (json as { paused?: unknown } | null)?.paused === true) throw new Paused();
    const said = (json as { error?: unknown } | null)?.error;
    if (!res.ok) throw new Error(typeof said === 'string' ? said : (o.unsaid?.[res.status] ?? `the server said ${res.status}`));
    if (!json || typeof json !== 'object') throw new Error('the server answered nonsense');
    return json as T;
  }

  function pack(id: string, hash: string): Promise<ClientPack> {
    const known = packs.get(hash);
    if (known) return known;
    const made = call<ClientPack>('GET', `/api/themes/${encodeURIComponent(id)}?hash=${encodeURIComponent(hash)}`, { cache: 'default' }).then((p) => {
      if (typeof p.hash !== 'string' || !p.lexicon || !p.art || !p.meters) throw new Error(`the server sent no pack for theme "${id}"`);
      // Changed since: kept by the hash it has now, too.
      if (p.hash !== hash) packs.set(p.hash, made);
      return p;
    });
    packs.set(hash, made);
    made.catch(() => packs.delete(hash));
    return made;
  }

  return {
    state: (hold, signal) =>
      hold
        ? call('GET', `/api/state?since=${hold.since}&wait=${hold.wait}`, { holdMs: hold.wait * 1000, signal })
        : call('GET', '/api/state', { signal }),
    decide: (visitor, approve) => call('POST', '/api/decide', { body: { visitor, approve } }),
    succeed: () => call('POST', '/api/succession', { body: {} }),
    answer: (announcement, choice) => call('POST', '/api/answer', { body: { announcement, choice } }),
    answerText: (announcement, text) => call('POST', '/api/answer', { body: { announcement, text } }),
    voice: async (pcm) => {
      const said = await call<{ text?: unknown }>('POST', '/api/voice', { raw: { type: 'audio/L16', bytes: pcm }, holdMs: VOICE_MS, unsaid: VOICE_UNSAID });
      if (typeof said.text !== 'string') throw new Error('the server answered nonsense');
      return said.text;
    },
    openCourt: (session) => call('PUT', '/api/court', { body: { session } }),
    seen: (session) => call('POST', '/api/seen', { body: { session } }),
    chronicle: () => call('GET', '/api/chronicle'),
    themes: () => call('GET', '/api/themes'),
    pack,
    switchTheme: (id) => call('PUT', '/api/theme', { body: { id } }),
    setDifficulty: (level) => call('PUT', '/api/difficulty', { body: { level } }),
    debug: () => call('GET', '/api/debug'),
  };
}
