// The model, through an OpenAI-style chat API: OpenAI's own, Azure OpenAI's (its /openai/v1 API),
// or any service that speaks the same. The request's two messages, the kind's JSON schema as the
// answer's format (in strict form, see strictSchema), streamed. As with Ollama, a call with no word
// for the stall limit, or one the caller no longer wants, is cut off and counts as no answer, so
// the game falls back in seconds; so does one the service turns down (a rate limit, its content
// filter). Each call is reported as it went.

import type { JsonSchema, RequestKind, WriteRequest } from '@steward/engine';
import type { ModelCall } from './log.ts';
import { defaultPredict, type ModelWriter } from './ollama.ts';

export interface OpenAiOptions {
  /** The API's address, up to its version: https://api.openai.com/v1, or on Azure
   * https://<resource>.openai.azure.com/openai/v1. */
  base: string;
  /** Its key; null for a service that needs none. */
  key: string | null;
  /** The model; on Azure, the deployment's name. */
  model: string;
  /** How long a call may go without a word before it is cut off. */
  stallMs: number;
  /** The most tokens an answer may run to, by kind (defaultPredict for a kind not given). */
  maxTokens?: Partial<Record<RequestKind, number>>;
  temperature?: number;
  /** A call that went wrong, in a line (not one the caller aborted). */
  log: (line: string) => void;
  /** Every call, as it went. */
  onCall?: (call: ModelCall) => void;
  fetch?: typeof fetch;
}

export const DEFAULT_OPENAI_BASE = 'https://api.openai.com/v1';
export const DEFAULT_OPENAI_MODEL = 'gpt-4.1-mini';

/** The chat endpoint under `base`. Throws if `base` is not an http or https address. */
export function completionsUrl(base: string): URL {
  const url = new URL('chat/completions', base.endsWith('/') ? base : `${base}/`);
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`OPENAI_BASE_URL must be an http or https address, not ${base}`);
  return url;
}

/** `schema` as strict mode takes one: every object closed to other fields and every field
 * required, a field that was optional allowed to be null instead; the array bounds left to the
 * prompt and the parser. */
export function strictSchema(schema: JsonSchema): JsonSchema {
  const s: Record<string, unknown> = { ...schema };
  delete s.minItems;
  delete s.maxItems;
  if (s.items && typeof s.items === 'object') s.items = strictSchema(s.items as JsonSchema);
  if (s.type === 'object' && s.properties && typeof s.properties === 'object') {
    const props = s.properties as Record<string, JsonSchema>;
    const required = new Set(Array.isArray(s.required) ? (s.required as string[]) : []);
    s.properties = Object.fromEntries(Object.entries(props).map(([k, p]) => [k, required.has(k) ? strictSchema(p) : nullable(strictSchema(p))]));
    s.required = Object.keys(props);
    s.additionalProperties = false;
  }
  return s as JsonSchema;
}

function nullable(p: JsonSchema): JsonSchema {
  const s: Record<string, unknown> = { ...p, type: [p.type, 'null'] };
  if (Array.isArray(p.enum)) s.enum = [...(p.enum as unknown[]), null];
  return s as JsonSchema;
}

/** The answer without the nulls strict mode puts in place of a field left out, so it reads as
 * Ollama's would. Text that is not JSON is left as it is, for the parser to turn down. */
export function withoutNulls(text: string): string {
  const drop = (v: unknown): unknown => {
    if (Array.isArray(v)) return v.map(drop);
    if (!v || typeof v !== 'object') return v;
    return Object.fromEntries(Object.entries(v).filter(([, x]) => x !== null).map(([k, x]) => [k, drop(x)]));
  };
  try {
    return JSON.stringify(drop(JSON.parse(text)));
  } catch {
    return text;
  }
}

/** One event of a streamed answer. */
interface Chunk {
  choices?: { delta?: { content?: unknown }; finish_reason?: unknown }[];
  usage?: { completion_tokens?: unknown } | null;
  error?: { message?: unknown } | unknown;
}

export function openAiWriter(opts: OpenAiOptions): ModelWriter {
  const url = completionsUrl(opts.base);
  const send: typeof fetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (opts.key) {
    headers.Authorization = `Bearer ${opts.key}`;
    if (url.hostname.endsWith('.azure.com')) headers['api-key'] = opts.key;
  }
  const live = new Set<AbortController>();
  return {
    write: (req, signal) => call(req, signal),
    close: () => {
      for (const c of live) c.abort();
    },
  };

  async function call(req: WriteRequest, signal: AbortSignal): Promise<string | null> {
    if (signal.aborted) return null;
    const ctrl = new AbortController();
    live.add(ctrl);
    const started = Date.now();
    let first: number | null = null;
    let tokens: number | null = null;
    let cut: 'stalled' | 'aborted' | null = null;
    let stall: ReturnType<typeof setTimeout> | undefined;
    const stop = (why: 'stalled' | 'aborted') => {
      cut ??= why;
      ctrl.abort();
    };
    const onAbort = () => stop('aborted');
    const waitForWord = () => {
      clearTimeout(stall);
      stall = setTimeout(() => stop('stalled'), opts.stallMs);
    };
    let reported = false;
    const report = (answer: string | null, result: ModelCall['result'], problem?: string): string | null => {
      if (reported) return null;
      reported = true;
      if (problem) opts.log(problem);
      opts.onCall?.({ kind: req.kind, result, firstMs: first, totalMs: Date.now() - started, tokens });
      return answer;
    };
    signal.addEventListener('abort', onAbort, { once: true });
    waitForWord();
    try {
      const res = await send(url, {
        method: 'POST',
        headers,
        signal: ctrl.signal,
        body: JSON.stringify({
          model: opts.model,
          stream: true,
          stream_options: { include_usage: true },
          temperature: opts.temperature ?? 0.9,
          max_completion_tokens: opts.maxTokens?.[req.kind] ?? defaultPredict(req.kind),
          response_format: { type: 'json_schema', json_schema: { name: `steward_${req.kind}`, strict: true, schema: strictSchema(req.schema) } },
          messages: [
            { role: 'system', content: req.system },
            { role: 'user', content: req.user },
          ],
        }),
      });
      if (!res.ok) {
        const said = (await res.text().catch(() => '')).slice(0, 400);
        return report(null, 'failed', `the model said ${res.status} for a ${req.kind}${said.trim() ? ` (${clip(said)})` : ''}`);
      }
      if (!res.body) return report(null, 'failed', `the model sent nothing for a ${req.kind}`);
      let text = '';
      let finish: string | null = null;
      let ended = false;
      let buffer = '';
      const decoder = new TextDecoder();
      /** Takes one line of the stream; a problem to report once the answer is known to be no good. */
      const take = (line: string): string | null => {
        if (!line.startsWith('data:')) return null;
        const data = line.slice(5).trim();
        if (data === '[DONE]') {
          ended = true;
          return null;
        }
        let chunk: Chunk;
        try {
          chunk = JSON.parse(data) as Chunk;
        } catch {
          return `the model answered nonsense for a ${req.kind}: ${clip(data)}`;
        }
        if (chunk.error) {
          const m = (chunk.error as { message?: unknown }).message;
          return `the model said "${clip(typeof m === 'string' ? m : JSON.stringify(chunk.error))}" for a ${req.kind}`;
        }
        const choice = chunk.choices?.[0];
        const piece = choice?.delta?.content;
        if (typeof piece === 'string' && piece) {
          first ??= Date.now() - started;
          text += piece;
        }
        if (typeof choice?.finish_reason === 'string') finish = choice.finish_reason;
        if (typeof chunk.usage?.completion_tokens === 'number') tokens = chunk.usage.completion_tokens;
        return null;
      };
      let problem: string | null = null;
      read: for await (const bytes of res.body as AsyncIterable<Uint8Array>) {
        waitForWord();
        buffer += decoder.decode(bytes, { stream: true });
        for (let nl = buffer.indexOf('\n'); nl >= 0; nl = buffer.indexOf('\n')) {
          problem = take(buffer.slice(0, nl).trim());
          buffer = buffer.slice(nl + 1);
          if (problem) break read;
        }
      }
      problem ??= take(buffer.trim());
      if (problem) return report(null, 'failed', problem);
      if (finish === 'content_filter') return report(null, 'failed', `the service's content filter stopped a ${req.kind}`);
      if (!ended && finish === null) return report(null, 'failed', `the model's answer for a ${req.kind} broke off`);
      if (!text.trim()) return report(null, 'failed', `the model wrote nothing for a ${req.kind}`);
      return report(withoutNulls(text), 'answered');
    } catch (e) {
      if (cut === 'stalled') return report(null, 'stalled', `no word from the model for ${opts.stallMs} ms on a ${req.kind}`);
      if (cut === 'aborted') return report(null, 'aborted');
      return report(null, 'failed', `the model didn't answer for a ${req.kind} (${e instanceof Error ? e.message : String(e)})`);
    } finally {
      clearTimeout(stall);
      signal.removeEventListener('abort', onAbort);
      live.delete(ctrl);
    }
  }
}

/** A short single line of what the model said, for the log. */
function clip(s: string): string {
  const line = s.replace(/\s+/g, ' ').trim();
  return line.length > 160 ? `${line.slice(0, 160)}…` : line;
}
