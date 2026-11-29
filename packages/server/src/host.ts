// The handler (app.ts) on node:http. Requests are handled as they arrive, side by side, so a held
// request for the state never keeps another waiting; the game applies decisions one at a time
// itself. A request whose client has gone is told so through its signal, and nothing is sent.

import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import type { Handler } from './app.ts';
import type { Logger } from './log.ts';

export interface Host {
  port: number;
  server: Server;
  /** Stops taking requests and closes every connection once those under way are answered (or after `graceMs`). */
  close(graceMs?: number): Promise<void>;
}

export async function listen(handler: Handler, opts: { port: number; host?: string; log: Logger }): Promise<Host> {
  const server = createServer((req, res) => {
    void respond(handler, req, res, opts.log);
  });
  await new Promise<void>((done, fail) => {
    server.once('error', fail);
    server.listen(opts.port, opts.host, () => {
      server.off('error', fail);
      done();
    });
  });
  return {
    port: (server.address() as AddressInfo).port,
    server,
    close: (graceMs = 2000) =>
      new Promise<void>((done) => {
        const force = setTimeout(() => server.closeAllConnections(), graceMs);
        server.close(() => {
          clearTimeout(force);
          done();
        });
        server.closeIdleConnections();
      }),
  };
}

/** The request as the handler takes it. Throws on one it cannot be (a method fetch refuses). */
export function toRequest(req: IncomingMessage, signal: AbortSignal): Request {
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (Array.isArray(v)) for (const one of v) headers.append(k, one);
    else if (v !== undefined) headers.set(k, v);
  }
  const method = req.method ?? 'GET';
  const body = method === 'GET' || method === 'HEAD' ? null : (Readable.toWeb(req) as ReadableStream<Uint8Array>);
  return new Request(new URL(req.url ?? '/', 'http://localhost'), { method, headers, body, signal, duplex: 'half' } as RequestInit);
}

async function respond(handler: Handler, req: IncomingMessage, res: ServerResponse, log: Logger): Promise<void> {
  const gone = new AbortController();
  res.once('close', () => {
    if (!res.writableFinished) gone.abort();
  });
  let response: Response;
  try {
    response = await handler(toRequest(req, gone.signal));
  } catch (e) {
    // The handler answers its own failures; this is a request it could not be given at all.
    log.warn(`${req.method} ${req.url} refused: ${e instanceof Error ? e.message : String(e)}`);
    response = new Response(JSON.stringify({ error: 'a request this server cannot take' }), { status: 400, headers: { 'Content-Type': 'application/json' } });
  }
  if (gone.signal.aborted) {
    await response.body?.cancel().catch(() => {});
    return;
  }
  res.statusCode = response.status;
  for (const [k, v] of response.headers) res.setHeader(k, v);
  if (!response.body) {
    res.end();
    return;
  }
  try {
    await pipeline(Readable.fromWeb(response.body as Parameters<typeof Readable.fromWeb>[0]), res);
  } catch (e) {
    if (!gone.signal.aborted) log.warn(`${req.method} ${req.url}: the reply broke off (${e instanceof Error ? e.message : String(e)})`);
  }
}
