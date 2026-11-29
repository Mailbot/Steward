// The Ollama writer, against a stand-in on a random port: a streamed answer is put together, a
// stall is cut off within the limit, an abort stops the call, a refusal or nonsense is no answer
// (said in the log), and calls share one connection.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import type { WriteRequest } from '@steward/engine';
import { chatUrl, ollamaWriter, type ModelCall, type OllamaOptions } from '../src/index.ts';

interface FakeModel {
  host: string;
  bodies: Record<string, unknown>[];
  connections: number;
}

const servers: Server[] = [];

/** A stand-in for Ollama that answers each call with `handle`. */
async function fakeModel(handle: (res: ServerResponse, req: IncomingMessage) => void): Promise<FakeModel> {
  const model: FakeModel = { host: '', bodies: [], connections: 0 };
  const server = createServer((req, res) => {
    let body = '';
    req.setEncoding('utf8');
    req.on('data', (c: string) => (body += c));
    req.on('end', () => {
      model.bodies.push(JSON.parse(body) as Record<string, unknown>);
      handle(res, req);
    });
  });
  server.on('connection', () => model.connections++);
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  servers.push(server);
  model.host = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return model;
}

afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    await new Promise((done) => s.close(done));
  }
});

const line = (o: unknown) => `${JSON.stringify(o)}\n`;
const answer = JSON.stringify({ name: 'Tod', request: 'News!' });
const request: WriteRequest = { kind: 'news', system: 'the frame', user: 'the task', schema: { type: 'object', required: ['name', 'request'] } };

/** A streamed answer: the text in pieces, then the closing line with the token count. */
function stream(res: ServerResponse, text = answer, tokens = 12): void {
  res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
  res.write(line({ message: { role: 'assistant', content: text.slice(0, 9) }, done: false }));
  res.write(line({ message: { role: 'assistant', content: text.slice(9) }, done: false }));
  res.end(line({ message: { role: 'assistant', content: '' }, done: true, eval_count: tokens }));
}

function writer(host: string, more: Partial<OllamaOptions> = {}) {
  const logged: string[] = [];
  const calls: ModelCall[] = [];
  const w = ollamaWriter({ host, model: 'llama3.2', stallMs: 2000, log: (l) => logged.push(l), onCall: (c) => calls.push(c), ...more });
  return { w, logged, calls };
}

const signal = () => new AbortController().signal;

describe('the Ollama writer', () => {
  it('puts a streamed answer together, asking for the kind\'s schema, streamed, the model kept loaded', async () => {
    const model = await fakeModel((res) => stream(res));
    const { w, logged, calls } = writer(model.host, { keepAlive: '5m', numPredict: { petition: 7, news: 99 } });
    expect(await w.write(request, signal())).toBe(answer);
    expect(model.bodies[0]).toEqual({
      model: 'llama3.2',
      stream: true,
      keep_alive: '5m',
      format: request.schema,
      options: { temperature: 0.9, num_predict: 99 },
      messages: [
        { role: 'system', content: 'the frame' },
        { role: 'user', content: 'the task' },
      ],
    });
    expect(logged).toEqual([]);
    expect(calls).toEqual([{ kind: 'news', result: 'answered', firstMs: expect.any(Number), totalMs: expect.any(Number), tokens: 12 }]);
    w.close();
  });

  it('cuts off a call that stops streaming, within the stall limit, and gives no answer', async () => {
    const model = await fakeModel((res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      res.write(line({ message: { content: '{"name":' }, done: false }));
    });
    const { w, logged, calls } = writer(model.host, { stallMs: 200 });
    const started = Date.now();
    expect(await w.write(request, signal())).toBeNull();
    expect(Date.now() - started).toBeLessThan(1500);
    expect(logged).toEqual(['no word from the model for 200 ms on a news']);
    expect(calls[0]).toMatchObject({ result: 'stalled', firstMs: expect.any(Number), tokens: null });
    w.close();
  });

  it('stops a call at once when the caller aborts it, saying nothing', async () => {
    const model = await fakeModel(() => {});
    const { w, logged, calls } = writer(model.host, { stallMs: 10000 });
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

  it('gives no answer for a refusal, saying what the model said', async () => {
    const model = await fakeModel((res) => {
      res.writeHead(404, { 'Content-Type': 'application/json' });
      res.end('{"error":"model \\"llama3.2\\" not found, try pulling it first"}');
    });
    const { w, logged, calls } = writer(model.host);
    expect(await w.write(request, signal())).toBeNull();
    expect(logged).toEqual(['the model said 404 for a news ({"error":"model \\"llama3.2\\" not found, try pulling it first"})']);
    expect(calls[0]).toMatchObject({ result: 'failed' });
    w.close();
  });

  it('gives no answer for nonsense, an error in the stream, or a stream that breaks off', async () => {
    const replies = [
      (res: ServerResponse) => res.end('<html>a proxy page</html>\n'),
      (res: ServerResponse) => res.end(line({ error: 'out of memory' })),
      (res: ServerResponse) => res.end(line({ message: { content: '{"name":"Tod"' }, done: false })),
      (res: ServerResponse) => res.end(line({ message: { content: '' }, done: true })),
    ];
    let n = 0;
    const model = await fakeModel((res) => {
      res.writeHead(200);
      replies[n++]!(res);
    });
    const { w, logged } = writer(model.host);
    for (let i = 0; i < replies.length; i++) expect(await w.write(request, signal())).toBeNull();
    expect(logged).toEqual([
      'the model answered nonsense for a news: <html>a proxy page</html>',
      'the model said "out of memory" for a news',
      "the model's answer for a news broke off",
      'the model wrote nothing for a news',
    ]);
    w.close();
  });

  it('gives no answer when nothing listens, saying so', async () => {
    const model = await fakeModel(() => {});
    const port = new URL(model.host).port;
    await new Promise((done) => servers.pop()!.close(done));
    const { w, logged } = writer(`127.0.0.1:${port}`);
    expect(await w.write(request, signal())).toBeNull();
    expect(logged[0]).toMatch(/^the model didn't answer for a news \(.*ECONNREFUSED.*\)$/);
    w.close();
  });

  it('keeps one connection for calls one after another', async () => {
    const model = await fakeModel((res) => stream(res));
    const { w } = writer(model.host);
    expect(await w.write(request, signal())).toBe(answer);
    expect(await w.write({ ...request, kind: 'petition' }, signal())).toBe(answer);
    expect(model.bodies).toHaveLength(2);
    expect(model.connections).toBe(1);
    w.close();
  });
});

describe('the model\'s address', () => {
  it('takes a host with or without its scheme, and refuses anything else', () => {
    expect(chatUrl('http://ollama:11434').href).toBe('http://ollama:11434/api/chat');
    expect(chatUrl('127.0.0.1:11434/').href).toBe('http://127.0.0.1:11434/api/chat');
    expect(chatUrl('https://models.lan/ollama').href).toBe('https://models.lan/ollama/api/chat');
    expect(() => chatUrl('ftp://ollama')).toThrow('OLLAMA_HOST must be an http or https address');
  });
});
