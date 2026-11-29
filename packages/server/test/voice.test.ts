// Answering in your own words, the server's part: speech wrapped as a WAV, written down by an
// OpenAI-style API (the key sent the way the service takes it, a failure or a slow answer said
// plainly), the settings that turn it on, and POST /api/voice: off until a transcriber is given,
// 30 s at most, not empty, behind the token, limited per server, and logged by its length alone.

import { afterEach, describe, expect, it } from 'vitest';
import { seededRng } from '@steward/engine';
import {
  Game,
  MAX_SPEECH_BYTES,
  MIN_SPEECH_BYTES,
  ThemeLibrary,
  createApp,
  memoryLogger,
  memoryRealmStore,
  openAiTranscriber,
  readConfig,
  transcriptionsUrl,
  wavOf,
  type Transcriber,
} from '../src/index.ts';
import { ScriptWriter } from '../../engine/test/helpers.ts';
import { THEMES_DIR } from './helpers.ts';

const TOKEN = 'voice-token';
const games: Game[] = [];

afterEach(async () => {
  for (const g of games.splice(0)) await g.close();
});

const ascii = (bytes: Uint8Array, at: number) => String.fromCharCode(...bytes.subarray(at, at + 4));

describe('speech as a WAV', () => {
  it('is the samples after a 44-byte header for 16 kHz, mono, 16-bit PCM', () => {
    const pcm = new Uint8Array([1, 0, 2, 0, 3, 0, 4, 0]);
    const wav = wavOf(pcm);
    const v = new DataView(wav.buffer);
    expect(wav.byteLength).toBe(52);
    expect([ascii(wav, 0), ascii(wav, 8), ascii(wav, 12), ascii(wav, 36)]).toEqual(['RIFF', 'WAVE', 'fmt ', 'data']);
    expect({
      riff: v.getUint32(4, true),
      fmt: v.getUint32(16, true),
      format: v.getUint16(20, true),
      channels: v.getUint16(22, true),
      rate: v.getUint32(24, true),
      byteRate: v.getUint32(28, true),
      block: v.getUint16(32, true),
      bits: v.getUint16(34, true),
      data: v.getUint32(40, true),
    }).toEqual({ riff: 44, fmt: 16, format: 1, channels: 1, rate: 16000, byteRate: 32000, block: 2, bits: 16, data: 8 });
    expect([...wav.subarray(44)]).toEqual([...pcm]);
  });

  it('is taken from 0.3 s to 30 s long', () => {
    expect([MIN_SPEECH_BYTES, MAX_SPEECH_BYTES]).toEqual([9600, 960000]);
  });
});

/** A stand-in for fetch that keeps each call and answers it with `reply`. */
function fakeFetch(reply: (init: RequestInit) => Response | Promise<Response>) {
  const calls: { url: string; init: RequestInit }[] = [];
  const fetch = (async (input: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(input), init: init! });
    return reply(init!);
  }) as typeof globalThis.fetch;
  return { calls, fetch };
}

const said = (text: string) => new Response(JSON.stringify({ text, usage: { seconds: 1 } }), { status: 200, headers: { 'Content-Type': 'application/json' } });

describe('the transcriber', () => {
  it('sends the WAV and the model as a form, with the key as a bearer token, and gives back the words', async () => {
    const f = fakeFetch(() => said('  Use a page per meal.  '));
    const t = openAiTranscriber({ url: 'https://api.openai.com/v1', key: 'sk-test', model: 'gpt-4o-mini-transcribe', language: 'en', fetch: f.fetch });
    const wav = wavOf(new Uint8Array(32));
    expect(await t.transcribe(wav)).toBe('Use a page per meal.');
    const [{ url, init }] = f.calls as [{ url: string; init: RequestInit }];
    expect([url, init.method]).toEqual(['https://api.openai.com/v1/audio/transcriptions', 'POST']);
    expect(init.headers).toEqual({ Authorization: 'Bearer sk-test' });
    const form = init.body as FormData;
    expect([form.get('model'), form.get('language')]).toEqual(['gpt-4o-mini-transcribe', 'en']);
    const file = form.get('file') as File;
    expect([file.name, file.type]).toEqual(['speech.wav', 'audio/wav']);
    expect(new Uint8Array(await file.arrayBuffer())).toEqual(wav);
  });

  it('sends the key as api-key too to Azure, at the deployment\'s address with its query kept', async () => {
    const f = fakeFetch(() => said('Hello'));
    const url = 'https://steward.openai.azure.com/openai/deployments/gpt-4o-mini-transcribe?api-version=2025-03-01-preview';
    await openAiTranscriber({ url, key: 'k', model: 'gpt-4o-mini-transcribe', fetch: f.fetch }).transcribe(wavOf(new Uint8Array(2)));
    expect(f.calls[0]!.url).toBe('https://steward.openai.azure.com/openai/deployments/gpt-4o-mini-transcribe/audio/transcriptions?api-version=2025-03-01-preview');
    expect(f.calls[0]!.init.headers).toEqual({ Authorization: 'Bearer k', 'api-key': 'k' });
    expect((f.calls[0]!.init.body as FormData).get('language')).toBeNull();
  });

  it('sends no key to a service that needs none', async () => {
    const f = fakeFetch(() => said('Hello'));
    await openAiTranscriber({ url: 'http://whisper.lan:8000/v1/', key: null, model: 'whisper-small', fetch: f.fetch }).transcribe(wavOf(new Uint8Array(2)));
    expect(f.calls[0]!.url).toBe('http://whisper.lan:8000/v1/audio/transcriptions');
    expect(f.calls[0]!.init.headers).toEqual({});
  });

  it('builds its address from the one given: one slash, the query kept, http or https only', () => {
    expect(transcriptionsUrl('https://api.openai.com/v1').href).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect(transcriptionsUrl('https://api.openai.com/v1//').href).toBe('https://api.openai.com/v1/audio/transcriptions');
    expect(transcriptionsUrl('https://r.openai.azure.com/openai/deployments/d?api-version=2025-03-01-preview').href).toBe('https://r.openai.azure.com/openai/deployments/d/audio/transcriptions?api-version=2025-03-01-preview');
    expect(() => transcriptionsUrl('ftp://x/v1')).toThrow('STEWARD_TRANSCRIBE_URL must be an http or https address');
    expect(() => transcriptionsUrl('not an address')).toThrow('STEWARD_TRANSCRIBE_URL must be an http or https address');
  });

  it('says plainly when the service turns it down, answers nonsense, or cannot be reached', async () => {
    const wav = wavOf(new Uint8Array(2));
    const turned = fakeFetch(() => new Response('{"error":{"code":"DeploymentNotFound"}}', { status: 404 }));
    await expect(openAiTranscriber({ url: 'https://api.openai.com/v1', key: 'k', model: 'm', fetch: turned.fetch }).transcribe(wav)).rejects.toThrow('the transcription service said 404 ({"error":{"code":"DeploymentNotFound"}})');
    const nonsense = fakeFetch(() => new Response('<html>', { status: 200 }));
    await expect(openAiTranscriber({ url: 'https://api.openai.com/v1', key: 'k', model: 'm', fetch: nonsense.fetch }).transcribe(wav)).rejects.toThrow('the transcription service answered something that is not JSON: <html>');
    const wordless = fakeFetch(() => new Response('{"usage":{}}', { status: 200 }));
    await expect(openAiTranscriber({ url: 'https://api.openai.com/v1', key: 'k', model: 'm', fetch: wordless.fetch }).transcribe(wav)).rejects.toThrow('the transcription service answered with no text');
    const unreachable = fakeFetch(() => Promise.reject(new TypeError('fetch failed')));
    await expect(openAiTranscriber({ url: 'https://api.openai.com/v1', key: 'k', model: 'm', fetch: unreachable.fetch }).transcribe(wav)).rejects.toThrow('the transcription service could not be reached (fetch failed)');
  });

  it('gives up on a service that takes too long', async () => {
    const hung = fakeFetch((init) => new Promise((_, fail) => init.signal!.addEventListener('abort', () => fail(new DOMException('aborted', 'AbortError')))));
    const t = openAiTranscriber({ url: 'https://api.openai.com/v1', key: 'k', model: 'm', timeoutMs: 50, fetch: hung.fetch });
    const started = Date.now();
    await expect(t.transcribe(wavOf(new Uint8Array(2)))).rejects.toThrow('the transcription service took longer than 0.05 s');
    expect(Date.now() - started).toBeLessThan(2000);
  });
});

describe('the settings', () => {
  const read = (env: Record<string, string>) => {
    const log = memoryLogger();
    return { transcribe: readConfig(env, { webRoot: '/app/web', log }).transcribe, lines: log.lines };
  };

  it('leave voice off unless the address is set', () => {
    expect(read({})).toEqual({ transcribe: null, lines: [] });
    expect(read({ STEWARD_TRANSCRIBE_URL: '  ' })).toEqual({ transcribe: null, lines: [] });
    expect(read({ STEWARD_TRANSCRIBE_KEY: 'k' })).toEqual({ transcribe: null, lines: ['warn STEWARD_TRANSCRIBE_KEY is set but STEWARD_TRANSCRIBE_URL is not, so voice is off'] });
  });

  it('turn it on with the address, gpt-4o-mini-transcribe unless another model is named', () => {
    expect(read({ STEWARD_TRANSCRIBE_URL: 'https://api.openai.com/v1' })).toEqual({ transcribe: { url: 'https://api.openai.com/v1', key: null, model: 'gpt-4o-mini-transcribe', language: null }, lines: [] });
    const azure = 'https://steward.openai.azure.com/openai/deployments/hear?api-version=2025-03-01-preview';
    expect(read({ STEWARD_TRANSCRIBE_URL: azure, STEWARD_TRANSCRIBE_KEY: 'k', STEWARD_TRANSCRIBE_MODEL: 'hear', STEWARD_TRANSCRIBE_LANGUAGE: 'EN' })).toEqual({
      transcribe: { url: azure, key: 'k', model: 'hear', language: 'en' },
      lines: [],
    });
  });

  it('say in the log what they cannot read', () => {
    expect(read({ STEWARD_TRANSCRIBE_URL: 'ftp://x' })).toEqual({ transcribe: null, lines: ['warn STEWARD_TRANSCRIBE_URL=ftp://x is not an http or https address; using none, so voice is off'] });
    expect(read({ STEWARD_TRANSCRIBE_URL: 'https://api.openai.com/v1', STEWARD_TRANSCRIBE_LANGUAGE: 'English' })).toEqual({
      transcribe: { url: 'https://api.openai.com/v1', key: null, model: 'gpt-4o-mini-transcribe', language: null },
      lines: ['warn STEWARD_TRANSCRIBE_LANGUAGE=English is not a language code such as en; using none (the service tells)'],
    });
  });
});

/** A game with `transcriber`, and its app, called in-process. */
async function serve(o: { transcriber?: Transcriber | null; voicePerWindow?: number } = {}) {
  const library = new ThemeLibrary({ builtIn: THEMES_DIR, custom: null });
  library.scan();
  const log = memoryLogger();
  const game = await Game.start({ library, store: memoryRealmStore(), writer: new ScriptWriter(() => null), log, rng: seededRng(1), transcriber: o.transcriber }, 'fantasy');
  games.push(game);
  const app = createApp({ game, log, token: TOKEN, webRoot: null, voicePerWindow: o.voicePerWindow });
  const send = async (method: string, body?: Uint8Array, headers: Record<string, string> = {}) => {
    const res = await app(new Request('http://localhost/api/voice', { method, headers: { Authorization: `Bearer ${TOKEN}`, ...(body ? { 'Content-Type': 'audio/L16' } : {}), ...headers }, body }));
    return { status: res.status, headers: res.headers, json: (await res.json()) as any };
  };
  /** `bytes` of speech (silence), sent as the glasses send it. */
  const speak = (bytes: number, headers: Record<string, string> = {}) => send('POST', new Uint8Array(bytes), headers);
  return { log, send, speak };
}

/** A transcriber that keeps what it is sent, and says `words` (or fails, saying why). */
function ear(words: string | Error = '  Now add a footer  ') {
  const heard: Uint8Array[] = [];
  const transcriber: Transcriber = {
    transcribe: async (wav) => {
      heard.push(wav);
      if (words instanceof Error) throw words;
      return words;
    },
  };
  return { heard, transcriber };
}

describe('POST /api/voice', () => {
  it('is off without a transcriber, and says so to anyone who asks', async () => {
    const t = await serve();
    expect((await t.send('GET')).json).toEqual({ on: false });
    expect(await t.speak(16000)).toMatchObject({ status: 503, json: { error: 'voice is off' } });
  });

  it('writes speech down, wrapped as a WAV, and logs only how long it was', async () => {
    const e = ear();
    const t = await serve({ transcriber: e.transcriber });
    expect((await t.send('GET')).json).toEqual({ on: true });
    expect(await t.speak(16000)).toMatchObject({ status: 200, json: { text: 'Now add a footer' } });
    expect(e.heard[0]!.byteLength).toBe(16044);
    expect(ascii(e.heard[0]!, 0)).toBe('RIFF');
    // Whole samples only, and application/octet-stream will do.
    expect((await t.speak(16001, { 'Content-Type': 'application/octet-stream' })).status).toBe(200);
    expect(e.heard[1]!.byteLength).toBe(16044);
    expect(t.log.lines.filter((l) => l.includes('voice'))).toEqual([expect.stringMatching(/^info voice: 0\.5 s of speech written down in \d+ ms$/), expect.stringMatching(/^info voice: 0\.5 s/)]);
    expect(t.log.lines.join('\n')).not.toContain('footer');
  });

  it('takes 30 s at most, and refuses no speech, too little, or anything that is not PCM', async () => {
    const e = ear();
    const t = await serve({ transcriber: e.transcriber });
    expect((await t.speak(MAX_SPEECH_BYTES)).status).toBe(200);
    expect(await t.speak(MAX_SPEECH_BYTES + 2)).toMatchObject({ status: 413, json: { error: 'speech is 30 s at most (960000 bytes)' } });
    expect((await t.speak(MAX_SPEECH_BYTES + 2, { 'Content-Length': String(MAX_SPEECH_BYTES + 2) })).status).toBe(413);
    expect(await t.speak(0)).toMatchObject({ status: 400, json: { error: 'no speech: the body is empty' } });
    expect((await t.send('POST')).status).toBe(400);
    expect(await t.speak(MIN_SPEECH_BYTES - 2)).toMatchObject({ status: 400, json: { error: 'too little speech to write down (0.3 s at least)' } });
    expect((await t.speak(16000, { 'Content-Type': 'application/json' })).status).toBe(415);
    expect(e.heard).toHaveLength(1);
  });

  it('says plainly when the speech could not be written down, the reason in the log alone', async () => {
    const t = await serve({ transcriber: ear(new Error('the transcription service said 401 (bad key)')).transcriber });
    expect(await t.speak(32000)).toMatchObject({ status: 502, json: { error: 'the speech could not be written down; try again' } });
    expect(t.log.lines).toContain('warn voice: 1 s of speech could not be written down (the transcription service said 401 (bad key))');
  });

  it('writes down only so much in a while, for the whole server', async () => {
    const e = ear();
    const t = await serve({ transcriber: e.transcriber, voicePerWindow: 2 });
    expect((await t.speak(16000)).status).toBe(200);
    expect((await t.speak(16000)).status).toBe(200);
    const third = await t.speak(16000);
    expect(third).toMatchObject({ status: 429, json: { error: 'too much speech written down lately; try again in a few minutes' } });
    expect(Number(third.headers.get('retry-after'))).toBeGreaterThan(500);
    expect(e.heard).toHaveLength(2);
  });

  it('needs the token', async () => {
    const e = ear();
    const t = await serve({ transcriber: e.transcriber });
    expect((await t.speak(16000, { Authorization: '' })).status).toBe(401);
    expect((await t.send('GET', undefined, { Authorization: 'Bearer wrong' })).status).toBe(401);
    expect(e.heard).toHaveLength(0);
  });
});
