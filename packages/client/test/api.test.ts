// The server's API from the client: a long-poll's parameters and its longer time limit, the
// visitor named on a decision, a session's answer (an option, or your own words, written down
// first from what was said), its court and its report set aside, the token, a pack fetched once by
// its hash, and every failure said in words the glasses can show.

import { describe, expect, it } from 'vitest';
import { Paused, TokenNeeded, httpApi, signInOf } from '../src/api.ts';
import { FANTASY, chronicle, state } from './helpers.ts';

interface Asked {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: unknown;
  cache: RequestCache | undefined;
}

/** A fetch that answers each request with `answer(request)` (a Response, or a delay then one). */
function fakeFetch(answer: (a: Asked, signal: AbortSignal) => Response | Promise<Response>) {
  const asked: Asked[] = [];
  const fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const a: Asked = {
      url: String(input),
      method: init.method ?? 'GET',
      headers: init.headers as Record<string, string>,
      body: typeof init.body === 'string' ? JSON.parse(init.body) : init.body,
      cache: init.cache,
    };
    asked.push(a);
    return answer(a, init.signal!);
  }) as typeof globalThis.fetch;
  return { asked, fetch };
}

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
/** Answers after `ms`, unless the request is aborted first. */
const later = (ms: number, res: () => Response) => (_a: Asked, signal: AbortSignal) =>
  new Promise<Response>((resolve, reject) => {
    const t = setTimeout(() => resolve(res()), ms);
    signal.addEventListener('abort', () => {
      clearTimeout(t);
      reject(new DOMException('aborted', 'AbortError'));
    });
  });

describe('the API', () => {
  it('asks for the state, or holds the request from a rev, giving it the time it is held on top', async () => {
    const { asked, fetch } = fakeFetch(later(60, () => json(state())));
    const api = httpApi('http://10.0.0.5:8090/', null, { fetch, timeoutMs: 20 });
    await expect(api.state()).rejects.toThrow('no answer in time');
    expect((await api.state({ since: 99, wait: 0.2 })).rev).toBe(100);
    expect(asked.map((a) => a.url)).toEqual(['http://10.0.0.5:8090/api/state', 'http://10.0.0.5:8090/api/state?since=99&wait=0.2']);
    expect(asked[1]!.cache).toBe('no-store');
  });

  it('names the visitor a decision answers, and sends the token', async () => {
    const { asked, fetch } = fakeFetch(() => json(state()));
    const api = httpApi('http://host:8090', 's3cret', { fetch });
    await api.decide('v7', false);
    expect(asked[0]).toMatchObject({
      url: 'http://host:8090/api/decide',
      method: 'POST',
      body: { visitor: 'v7', approve: false },
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer s3cret' },
    });
    await api.succeed();
    await api.switchTheme('stub');
    await api.themes();
    await api.setDifficulty('hard');
    expect(asked.slice(1).map((a) => [a.method, a.url.replace('http://host:8090', ''), a.body])).toEqual([
      ['POST', '/api/succession', {}],
      ['PUT', '/api/theme', { id: 'stub' }],
      ['GET', '/api/themes', undefined],
      ['PUT', '/api/difficulty', { level: 'hard' }],
    ]);
    // No token, no Authorization; this page's own server when none is set.
    const own = fakeFetch(() => json(chronicle()));
    await httpApi('', null, { fetch: own.fetch }).chronicle();
    expect(own.asked[0]).toMatchObject({ url: '/api/chronicle', headers: {} });
  });

  it('answers a session by an option\'s place, or leaves it to the keyboard, opens a session\'s court and sets its report aside, with the token', async () => {
    const { asked, fetch } = fakeFetch(() => json(state()));
    const api = httpApi('http://host:8090', 's3cret', { fetch });
    await api.answer('a1', 2);
    await api.answer('a1', 'defer');
    await api.openCourt('s1');
    await api.seen('s1');
    expect(asked.map((a) => [a.method, a.url.replace('http://host:8090', ''), a.body])).toEqual([
      ['POST', '/api/answer', { announcement: 'a1', choice: 2 }],
      ['POST', '/api/answer', { announcement: 'a1', choice: 'defer' }],
      ['PUT', '/api/court', { session: 's1' }],
      ['POST', '/api/seen', { session: 's1' }],
    ]);
    expect(asked.every((a) => a.headers.Authorization === 'Bearer s3cret')).toBe(true);
    // None to set aside: the server's words for it.
    const none = fakeFetch(() => json({ error: 'no report from session "s1"' }, 404));
    await expect(httpApi('', null, { fetch: none.fetch }).seen('s1')).rejects.toThrow('no report from session "s1"');
  });

  it('sends what was said to be written down as raw sound, with the token, and answers a session in your own words', async () => {
    const { asked, fetch } = fakeFetch((a) => (a.url.endsWith('/api/voice') ? json({ text: 'Use SQLite' }) : json(state())));
    const api = httpApi('http://host:8090', 's3cret', { fetch });
    const pcm = new Uint8Array(3200).fill(7);
    expect(await api.voice(pcm)).toBe('Use SQLite');
    await api.answerText('a1', 'Use SQLite');
    expect(asked.map((a) => [a.method, a.url.replace('http://host:8090', ''), a.headers])).toEqual([
      ['POST', '/api/voice', { 'Content-Type': 'audio/L16', Authorization: 'Bearer s3cret' }],
      ['POST', '/api/answer', { 'Content-Type': 'application/json', Authorization: 'Bearer s3cret' }],
    ]);
    expect(asked[0]!.body).toBe(pcm);
    expect(asked[1]!.body).toEqual({ announcement: 'a1', text: 'Use SQLite' });
  });

  it('says why what was said was not written down: the server\'s words, or plain ones when it gives none', async () => {
    const said = async (answer: () => Response | Promise<Response>) => {
      const { fetch } = fakeFetch(answer);
      return httpApi('', 'x', { fetch }).voice(new Uint8Array(2)).then((text) => `heard: ${text}`, (e: Error) => e.message);
    };
    expect(await said(() => json({ error: 'voice is off on this server' }, 503))).toBe('voice is off on this server');
    expect(await said(() => json({ error: 'the speech could not be written down' }, 502))).toBe('the speech could not be written down');
    expect(await said(() => new Response('', { status: 503 }))).toBe('speaking is off on the server');
    expect(await said(() => new Response('', { status: 502 }))).toBe('it could not be written down');
    expect(await said(() => new Response('', { status: 400 }))).toBe('too little was heard');
    expect(await said(() => new Response('Payload Too Large', { status: 413 }))).toBe('that was too long to send');
    expect(await said(() => json({ words: 'Use SQLite' }))).toBe('the server answered nonsense');
    expect(await said(() => json({ text: '' }))).toBe('heard: ');
    expect(await said(() => Promise.reject(new TypeError('Failed to fetch')))).toBe('no connection');
    // Plain words of its own only for writing down what was said.
    const other = fakeFetch(() => new Response('', { status: 503 }));
    await expect(httpApi('', null, { fetch: other.fetch }).answerText('a1', 'Use SQLite')).rejects.toThrow('the server said 503');
  });

  it('fetches a theme\'s pack once for each hash, and again after one fails', async () => {
    let fail = true;
    const { asked, fetch } = fakeFetch((a) => (fail ? json({ error: 'busy' }, 503) : json(a.url.includes('hash=old') ? { ...FANTASY, hash: 'new' } : FANTASY)));
    const api = httpApi('', null, { fetch });
    await expect(api.pack('fantasy', FANTASY.hash)).rejects.toThrow('busy');
    fail = false;
    const p = await api.pack('fantasy', FANTASY.hash);
    expect(p.lexicon.title).toBe('CROOKED CROWN');
    expect(await api.pack('fantasy', FANTASY.hash)).toBe(p);
    expect(asked.map((a) => a.url)).toEqual([`/api/themes/fantasy?hash=${FANTASY.hash}`, `/api/themes/fantasy?hash=${FANTASY.hash}`]);
    expect(asked[1]!.cache).toBe('default');
    // Changed since it was asked for: kept by its new hash as well.
    await api.pack('fantasy', 'old');
    await api.pack('fantasy', 'new');
    expect(asked).toHaveLength(3);
  });

  it('refuses a pack that is not one', async () => {
    const { fetch } = fakeFetch(() => json({ id: 'fantasy', hash: 'x' }));
    await expect(httpApi('', null, { fetch }).pack('fantasy', 'x')).rejects.toThrow('the server sent no pack for theme "fantasy"');
  });

  it('says why a call failed, in words the glasses can show', async () => {
    const said = async (answer: (a: Asked, s: AbortSignal) => Response | Promise<Response>) => {
      const { fetch } = fakeFetch(answer);
      return httpApi('', 'x', { fetch, timeoutMs: 50 }).state().then(() => 'answered', (e: Error) => e.message);
    };
    expect(await said(() => json({ error: 'this server needs its token' }, 401))).toBe("That token didn't work: check it in the settings");
    expect(await said(() => json({ error: 'something went wrong on the server; it has been logged' }, 500))).toBe('something went wrong on the server; it has been logged');
    expect(await said(() => new Response('nope', { status: 404 }))).toBe('the server said 404');
    expect(await said(() => new Response('<html>', { status: 200 }))).toBe('the server answered nonsense');
    expect(await said(() => Promise.reject(new TypeError('Failed to fetch')))).toBe('no connection');
    expect(await said(later(500, () => json(state())))).toBe('no answer in time');
  });

  it('says where to sign in for a token, when a hosted server turns a call away and says where', async () => {
    const { fetch } = fakeFetch(() => json({ error: 'sign in to get your token', signIn: 'https://sign-in.example/start' }, 401));
    const failed = await httpApi('', null, { fetch }).state().catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(TokenNeeded);
    expect((failed as TokenNeeded).message).toBe('Sign in to play: your token is on the sign-in page');
    expect((failed as TokenNeeded).signIn).toBe('https://sign-in.example/start');
    expect((failed as TokenNeeded).given).toBe(false);
    // A token sent and turned away: it's the token that's wrong, and signing in again mends it.
    const wrong = await httpApi('', 'old', { fetch }).state().catch((e: unknown) => e);
    expect(wrong).toMatchObject({ given: true, message: "That token didn't work: sign in again for a new one" });
  });

  it('asks where to sign in without a token, and makes do without an answer', async () => {
    const asked: string[] = [];
    const answer = (body: unknown, status = 200) => (async (url: RequestInfo | URL) => {
      asked.push(String(url));
      return new Response(JSON.stringify(body), { status });
    }) as typeof fetch;
    expect(await signInOf('https://game.example/', answer({ signIn: 'https://sign-in.example' }))).toBe('https://sign-in.example');
    expect(asked).toEqual(['https://game.example/api/about']);
    expect(await signInOf('', answer({ signIn: null }))).toBeNull();
    expect(await signInOf('', answer({ error: 'not found' }, 404))).toBeNull();
    expect(await signInOf('', (() => Promise.reject(new TypeError('Failed to fetch'))) as typeof fetch)).toBeNull();
  });

  it('tells a held request turned away as paused from one that failed', async () => {
    const { fetch } = fakeFetch(() => json({ error: 'paused: no one has played for a while', paused: true }, 409));
    await expect(httpApi('', null, { fetch }).state({ since: 1, wait: 25 })).rejects.toBeInstanceOf(Paused);
    const other = fakeFetch(() => json({ error: 'busy' }, 409));
    await expect(httpApi('', null, { fetch: other.fetch }).state()).rejects.toThrow('busy');
  });

  it('stops a held request when asked to, saying so', async () => {
    const { fetch } = fakeFetch(later(5000, () => json(state())));
    const stop = new AbortController();
    const held = httpApi('', null, { fetch }).state({ since: 100, wait: 25 }, stop.signal);
    stop.abort();
    await expect(held).rejects.toThrow('stopped');
  });
});
