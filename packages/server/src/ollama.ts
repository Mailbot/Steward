// The model, through Ollama's /api/chat: the request's two messages, the kind's JSON schema as the
// answer's format, streamed, with keep_alive so the model stays loaded between visitors. Every call
// goes through one keep-alive connection pool. A call with no token for the stall limit, or one the
// caller no longer wants, is cut off and counts as no answer, so the game falls back in seconds.
// Each call is reported as it went: time to the first token, total time, tokens written.

import { Agent as HttpAgent, request as httpRequest, type IncomingMessage } from 'node:http';
import { Agent as HttpsAgent, request as httpsRequest } from 'node:https';
import type { RequestKind, WriteRequest, Writer } from '@steward/engine';
import type { ModelCall } from './log.ts';

export interface OllamaOptions {
  /** Where Ollama listens ("http://127.0.0.1:11434"; the scheme may be left out). */
  host: string;
  model: string;
  /** How long a call may go without a token before it is cut off. */
  stallMs: number;
  /** How long Ollama keeps the model loaded after a call: a duration ("30m"), or seconds (-1: for good). */
  keepAlive?: string | number;
  /** The most tokens an answer may run to, by kind (defaultPredict for a kind not given). */
  numPredict?: Partial<Record<RequestKind, number>>;
  temperature?: number;
  /** A call that went wrong, in a line (not one the caller aborted). */
  log: (line: string) => void;
  /** Every call, as it went. */
  onCall?: (call: ModelCall) => void;
}

/** A model the server writes visitors with: Ollama's, or an OpenAI-style API's (openai.ts). */
export interface ModelWriter extends Writer {
  /** Closes its connections. */
  close(): void;
}

export type OllamaWriter = ModelWriter;

export const DEFAULT_STALL_MS = 15000;
export const DEFAULT_KEEP_ALIVE = '30m';
export const DEFAULT_NUM_PREDICT = 420;
/** A major story's outline is a whole plan in one answer: the theme books' own run to about 800
 * tokens, so it may run to more than twice a visitor's. */
export const DEFAULT_MAJOR_PREDICT = 1000;

/** The most tokens an answer of `kind` may run to when nothing says otherwise. */
export const defaultPredict = (kind: RequestKind): number => (kind === 'major' ? DEFAULT_MAJOR_PREDICT : DEFAULT_NUM_PREDICT);

/** The chat endpoint at `host`. Throws if `host` is not an address. */
export function chatUrl(host: string): URL {
  const base = /^[a-z][a-z0-9+.-]*:\/\//i.test(host) ? host : `http://${host}`;
  const url = new URL('api/chat', base.endsWith('/') ? base : `${base}/`);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`OLLAMA_HOST must be an http or https address, not ${host}`);
  return url;
}

/** One line of a streamed chat answer. */
interface Chunk {
  message?: { content?: unknown };
  done?: unknown;
  eval_count?: unknown;
  error?: unknown;
}

export function ollamaWriter(opts: OllamaOptions): OllamaWriter {
  const url = chatUrl(opts.host);
  const secure = url.protocol === 'https:';
  const agent = secure ? new HttpsAgent({ keepAlive: true }) : new HttpAgent({ keepAlive: true });
  const send = secure ? httpsRequest : httpRequest;
  return {
    write: (req, signal) => call(req, signal),
    close: () => agent.destroy(),
  };

  function call(req: WriteRequest, signal: AbortSignal): Promise<string | null> {
    if (signal.aborted) return Promise.resolve(null);
    const body = JSON.stringify({
      model: opts.model,
      stream: true,
      keep_alive: opts.keepAlive ?? DEFAULT_KEEP_ALIVE,
      format: req.schema,
      options: { temperature: opts.temperature ?? 0.9, num_predict: opts.numPredict?.[req.kind] ?? defaultPredict(req.kind) },
      messages: [
        { role: 'system', content: req.system },
        { role: 'user', content: req.user },
      ],
    });
    return new Promise((resolve) => {
      const started = Date.now();
      let first: number | null = null;
      let tokens: number | null = null;
      let text = '';
      let done = false;
      let settled = false;
      let stall: ReturnType<typeof setTimeout> | undefined;

      const finish = (answer: string | null, result: ModelCall['result'], problem?: string) => {
        if (settled) return;
        settled = true;
        clearTimeout(stall);
        signal.removeEventListener('abort', onAbort);
        if (answer === null) outgoing.destroy();
        if (problem) opts.log(problem);
        opts.onCall?.({ kind: req.kind, result, firstMs: first, totalMs: Date.now() - started, tokens });
        resolve(answer);
      };
      const onAbort = () => finish(null, 'aborted');
      const waitForToken = () => {
        clearTimeout(stall);
        stall = setTimeout(() => finish(null, 'stalled', `no word from the model for ${opts.stallMs} ms on a ${req.kind}`), opts.stallMs);
      };

      /** Takes one line of the stream; false once the answer is known to be no good. */
      const take = (line: string): boolean => {
        if (!line.trim() || done) return true;
        let chunk: Chunk;
        try {
          chunk = JSON.parse(line) as Chunk;
        } catch {
          finish(null, 'failed', `the model answered nonsense for a ${req.kind}: ${clip(line)}`);
          return false;
        }
        if (chunk.error !== undefined) {
          finish(null, 'failed', `the model said "${clip(String(chunk.error))}" for a ${req.kind}`);
          return false;
        }
        const piece = chunk.message?.content;
        if (typeof piece === 'string' && piece) {
          first ??= Date.now() - started;
          text += piece;
        }
        if (chunk.done === true) {
          done = true;
          if (typeof chunk.eval_count === 'number') tokens = chunk.eval_count;
        }
        return true;
      };

      const onResponse = (res: IncomingMessage) => {
        res.setEncoding('utf8');
        if (res.statusCode !== 200) {
          let said = '';
          res.on('data', (c: string) => (said = (said + c).slice(0, 400)));
          res.on('end', () => finish(null, 'failed', `the model said ${res.statusCode} for a ${req.kind}${said.trim() ? ` (${clip(said)})` : ''}`));
          return;
        }
        let buffer = '';
        res.on('data', (c: string) => {
          waitForToken();
          buffer += c;
          for (let nl = buffer.indexOf('\n'); nl >= 0 && !settled; nl = buffer.indexOf('\n')) {
            const line = buffer.slice(0, nl);
            buffer = buffer.slice(nl + 1);
            if (!take(line)) return;
          }
        });
        res.on('end', () => {
          if (settled || !take(buffer)) return;
          if (!done) finish(null, 'failed', `the model's answer for a ${req.kind} broke off`);
          else if (!text.trim()) finish(null, 'failed', `the model wrote nothing for a ${req.kind}`);
          else finish(text, 'answered');
        });
        res.on('error', (e) => finish(null, 'failed', `the model's answer for a ${req.kind} broke off (${e.message})`));
      };

      const outgoing = send(url, {
        method: 'POST',
        agent,
        headers: { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(body) },
      }, onResponse);
      outgoing.on('error', (e) => finish(null, 'failed', `the model didn't answer for a ${req.kind} (${e.message})`));
      signal.addEventListener('abort', onAbort, { once: true });
      waitForToken();
      outgoing.end(body);
    });
  }
}

/** A short single line of what the model said, for the log. */
function clip(s: string): string {
  const line = s.replace(/\s+/g, ' ').trim();
  return line.length > 160 ? `${line.slice(0, 160)}…` : line;
}
