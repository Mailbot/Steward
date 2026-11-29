// The OpenAI-style writer, against a stand-in on a random port: a streamed answer is put together
// from its events, with the key sent the way the service takes it; the schema is sent in strict
// form, and the nulls that form allows are taken out of the answer; a stall is cut off within the
// limit, an abort stops the call, and a refusal, a content filter, nonsense or a stream that
// breaks off is no answer (said in the log). Then which model the settings name.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { WriteRequest } from '@steward/engine';
import { completionsUrl, memoryLogger, modelText, openAiWriter, readConfig, strictSchema, withoutNulls, type ModelCall, type OpenAiOptions } from '../src/index.ts';

interface FakeApi {
  base: string;
  bodies: Record<string, unknown>[];
  headers: IncomingMessage['headers'][];
}

const servers: Server[] = [];

/** A stand-in for the API that answers each call with `handle`. */
async function fakeApi(handle: (res: ServerResponse, req: IncomingMessage) => void, path = '/v1'): Promise<FakeApi> {
  const api: FakeApi = { base: '', bodies: [], headers: [] };
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c: string) => (body += c));
    req.on('end', () => {
      api.bodies.push(JSON.parse(body) as Record<string, unknown>);
      api.headers.push(req.headers);
      if (req.url !== `${path}/chat/completions`) {
        res.writeHead(404);
        res.end('{"error":{"message":"wrong path"}}');
        return;
      }
      handle(res, req);
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  api.base = `http://127.0.0.1:${(server.address() as AddressInfo).port}${path}`;
  return api;
}

afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    await new Promise((done) => s.close(done));
  }
});

const event = (o: unknown) => `data: ${JSON.stringify(o)}\n\n`;
const delta = (content: string, finish: string | null = null) => event({ choices: [{ index: 0, delta: { content }, finish_reason: finish }] });
const answer = JSON.stringify({ name: 'Tod', request: 'News!' });
const request: WriteRequest = { kind: 'news', system: 'the frame', user: 'the task', schema: { type: 'object', properties: { name: { type: 'string' }, request: { type: 'string' } }, required: ['name', 'request'] } };

/** A streamed answer: the text in pieces, its finish, the usage, then the end. */
function stream(res: ServerResponse, text = answer, tokens = 12): void {
  res.writeHead(200, { 'Content-Type': 'text/event-stream' });
  res.write(': keep-alive\n\n');
  res.write(delta(text.slice(0, 9)));
  res.write(delta(text.slice(9)));
  res.write(delta('', 'stop'));
  res.write(event({ choices: [], usage: { prompt_tokens: 300, completion_tokens: tokens } }));
  res.end('data: [DONE]\n\n');
}

function writer(base: string, more: Partial<OpenAiOptions> = {}) {
  const logged: string[] = [];
  const calls: ModelCall[] = [];
  const w = openAiWriter({ base, key: 'sk-test', model: 'gpt-4.1-mini', stallMs: 2000, log: (l) => logged.push(l), onCall: (c) => calls.push(c), ...more });
  return { w, logged, calls };
}

const signal = () => new AbortController().signal;

describe('the OpenAI-style writer', () => {
  it('puts a streamed answer together, asking for the kind\'s schema in strict form, with the key', async () => {
    const api = await fakeApi((res) => stream(res));
    const { w, logged, calls } = writer(api.base, { maxTokens: { news: 99 } });
    expect(await w.write(request, signal())).toBe(answer);
    expect(api.bodies[0]).toEqual({
      model: 'gpt-4.1-mini',
      stream: true,
      stream_options: { include_usage: true },
      temperature: 0.9,
      max_completion_tokens: 99,
      response_format: { type: 'json_schema', json_schema: { name: 'steward_news', strict: true, schema: strictSchema(request.schema) } },
      messages: [
        { role: 'system', content: 'the frame' },
        { role: 'user', content: 'the task' },
      ],
    });
    expect(api.headers[0]!.authorization).toBe('Bearer sk-test');
    expect(api.headers[0]!['api-key']).toBeUndefined();
    expect(logged).toEqual([]);
    expect(calls).toEqual([{ kind: 'news', result: 'answered', firstMs: expect.any(Number), totalMs: expect.any(Number), tokens: 12 }]);
    w.close();
  });

  it('sends no key when it has none', async () => {
    const api = await fakeApi((res) => stream(res));
    const { w } = writer(api.base, { key: null });
    expect(await w.write(request, signal())).toBe(answer);
    expect(api.headers[0]!.authorization).toBeUndefined();
    w.close();
  });

  it('takes out the nulls strict mode puts in place of a field left out', async () => {
    const text = JSON.stringify({ name: 'Ada', gift: 'none', giftName: null, giftAbout: null, people: [{ who: null, at: 'gate' }] });
    const api = await fakeApi((res) => stream(res, text));
    const { w } = writer(api.base);
    expect(JSON.parse((await w.write(request, signal()))!)).toEqual({ name: 'Ada', gift: 'none', people: [{ at: 'gate' }] });
    w.close();
  });

  it('cuts off a call that stops streaming, within the stall limit, and gives no answer', async () => {
    const api = await fakeApi((res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      res.write(delta('{"name":'));
    });
    const { w, logged, calls } = writer(api.base, { stallMs: 200 });
    const started = Date.now();
    expect(await w.write(request, signal())).toBeNull();
    expect(Date.now() - started).toBeLessThan(1500);
    expect(logged).toEqual(['no word from the model for 200 ms on a news']);
    expect(calls[0]).toMatchObject({ result: 'stalled', firstMs: expect.any(Number), tokens: null });
    w.close();
  });

  it('cuts off a call that never answers at all', async () => {
    const api = await fakeApi(() => {});
    const { w, logged, calls } = writer(api.base, { stallMs: 200 });
    expect(await w.write(request, signal())).toBeNull();
    expect(logged).toEqual(['no word from the model for 200 ms on a news']);
    expect(calls[0]).toMatchObject({ result: 'stalled', firstMs: null });
    w.close();
  });

  it('stops a call at once when the caller aborts it, saying nothing', async () => {
    const api = await fakeApi(() => {});
    const { w, logged, calls } = writer(api.base, { stallMs: 10000 });
    const ctrl = new AbortController();
    const started = Date.now();
    const pending = w.write(request, ctrl.signal);
    setTimeout(() => ctrl.abort(), 50);
    expect(await pending).toBeNull();
    expect(Date.now() - started).toBeLessThan(1000);
    expect(logged).toEqual([]);
    expect(calls[0]).toMatchObject({ result: 'aborted', firstMs: null });
    expect(await w.write(request, ctrl.signal)).toBeNull();
    w.close();
  });

  it('gives no answer for a refusal (a rate limit), saying what the service said', async () => {
    const api = await fakeApi((res) => {
      res.writeHead(429, { 'Content-Type': 'application/json' });
      res.end('{"error":{"message":"Rate limit reached"}}');
    });
    const { w, logged, calls } = writer(api.base);
    expect(await w.write(request, signal())).toBeNull();
    expect(logged).toEqual(['the model said 429 for a news ({"error":{"message":"Rate limit reached"}})']);
    expect(calls[0]).toMatchObject({ result: 'failed' });
    w.close();
  });

  it('gives no answer for nonsense, an error in the stream, the content filter, or a stream that breaks off', async () => {
    const replies = [
      (res: ServerResponse) => res.end('data: <html>a proxy page</html>\n\n'),
      (res: ServerResponse) => res.end(event({ error: { message: 'the server had an error' } })),
      (res: ServerResponse) => res.end(delta('{"name":"Tod"', 'content_filter') + 'data: [DONE]\n\n'),
      (res: ServerResponse) => res.end(delta('{"name":"Tod"')),
      (res: ServerResponse) => res.end(delta('', 'stop') + 'data: [DONE]\n\n'),
    ];
    let n = 0;
    const api = await fakeApi((res) => {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      replies[n++]!(res);
    });
    const { w, logged } = writer(api.base);
    for (let i = 0; i < replies.length; i++) expect(await w.write(request, signal())).toBeNull();
    expect(logged).toEqual([
      'the model answered nonsense for a news: <html>a proxy page</html>',
      'the model said "the server had an error" for a news',
      "the service's content filter stopped a news",
      "the model's answer for a news broke off",
      'the model wrote nothing for a news',
    ]);
    w.close();
  });

  it('gives no answer when nothing listens, saying so', async () => {
    const api = await fakeApi(() => {});
    await new Promise((done) => servers.pop()!.close(done));
    const { w, logged } = writer(api.base);
    expect(await w.write(request, signal())).toBeNull();
    expect(logged[0]).toMatch(/^the model didn't answer for a news \(/);
    w.close();
  });

  it('sends an Azure key both ways Azure takes it', async () => {
    const seen: (string | undefined)[] = [];
    const fake: typeof fetch = async (_input, init) => {
      const h = init?.headers as Record<string, string>;
      seen.push(h.Authorization, h['api-key']);
      return new Response('data: [DONE]\n\n', { status: 200 });
    };
    const { w } = writer('https://steward.openai.azure.com/openai/v1', { fetch: fake, key: 'az-key' });
    await w.write(request, signal());
    expect(seen).toEqual(['Bearer az-key', 'az-key']);
    w.close();
  });
});

describe('the strict schema', () => {
  it('closes every object, requires every field, and lets a field that was optional be null', () => {
    const schema = {
      type: 'object',
      properties: {
        gift: { type: 'string', enum: ['approve', 'refuse', 'none'] },
        giftName: { type: 'string' },
        look: { type: 'string', enum: ['a', 'b'] },
        chapters: { type: 'array', minItems: 5, maxItems: 5, items: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'] } },
      },
      required: ['gift', 'chapters'],
    };
    expect(strictSchema(schema)).toEqual({
      type: 'object',
      properties: {
        gift: { type: 'string', enum: ['approve', 'refuse', 'none'] },
        giftName: { type: ['string', 'null'] },
        look: { type: ['string', 'null'], enum: ['a', 'b', null] },
        chapters: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' } }, required: ['title'], additionalProperties: false } },
      },
      required: ['gift', 'giftName', 'look', 'chapters'],
      additionalProperties: false,
    });
  });

  it('leaves text that is not JSON as it is', () => {
    expect(withoutNulls('{"name": "To')).toBe('{"name": "To');
    expect(withoutNulls('{"a":null,"b":1}')).toBe('{"b":1}');
  });
});

describe('the API\'s address', () => {
  it('is the chat endpoint under the base given, http or https only', () => {
    expect(completionsUrl('https://api.openai.com/v1').href).toBe('https://api.openai.com/v1/chat/completions');
    expect(completionsUrl('https://steward.openai.azure.com/openai/v1/').href).toBe('https://steward.openai.azure.com/openai/v1/chat/completions');
    expect(() => completionsUrl('ftp://x/v1')).toThrow('OPENAI_BASE_URL must be an http or https address');
  });
});

describe('which model', () => {
  const read = (env: Record<string, string>) => {
    const log = memoryLogger();
    return { c: readConfig(env, { webRoot: '/app/web', log }), lines: log.lines };
  };

  it('is Ollama\'s llama3.2 unless the settings say otherwise', () => {
    const { c, lines } = read({});
    expect([c.modelApi, c.model, modelText(c)]).toEqual(['ollama', 'llama3.2', 'llama3.2 at http://127.0.0.1:11434']);
    expect(lines).toEqual([]);
  });

  it('is an OpenAI-style API\'s, gpt-4.1-mini unless named, at the address and with the key given', () => {
    const { c } = read({ STEWARD_MODEL_API: 'openai', OPENAI_BASE_URL: 'https://steward.openai.azure.com/openai/v1', OPENAI_API_KEY: 'k' });
    expect([c.modelApi, c.model, c.openAiKey, modelText(c)]).toEqual(['openai', 'gpt-4.1-mini', 'k', 'gpt-4.1-mini at https://steward.openai.azure.com/openai/v1']);
    expect(read({ STEWARD_MODEL_API: 'openai', STEWARD_MODEL: 'steward-writer' }).c.model).toBe('steward-writer');
    expect(read({ STEWARD_MODEL_API: 'openai' }).c.openAiBase).toBe('https://api.openai.com/v1');
  });

  it('falls back to Ollama, with a log line, for a service it does not know', () => {
    const { c, lines } = read({ STEWARD_MODEL_API: 'bard' });
    expect(c.modelApi).toBe('ollama');
    expect(lines).toEqual(['warn STEWARD_MODEL_API=bard is not one of ollama, openai; using ollama']);
  });
});
