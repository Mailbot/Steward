// Speech written down, so a question or the end of a turn can be answered in your own words. The
// glasses send raw PCM (signed 16-bit little-endian, 16 kHz, mono); it is wrapped as a WAV and sent
// to an OpenAI-style transcription API: OpenAI's own (https://api.openai.com/v1), a Whisper server
// that speaks the same, or Azure OpenAI's, by its deployment's address
// (https://<resource>.openai.azure.com/openai/deployments/<deployment>?api-version=2025-03-01-preview:
// Azure's /openai/v1 does not take speech). The audio is kept in memory only, for as long as the
// call takes. A call that fails, or takes longer than the timeout, throws, saying why.

/** Speech as the glasses send it: 16 kHz, mono, 16-bit samples. */
export const SPEECH_RATE = 16_000;
/** The most speech taken at once: 30 s. */
export const MAX_SPEECH_BYTES = 30 * SPEECH_RATE * 2;
/** The least: about 0.3 s, shorter than any word. */
export const MIN_SPEECH_BYTES = Math.round(0.3 * SPEECH_RATE) * 2;
/** How long the service may take to write speech down. */
export const TRANSCRIBE_TIMEOUT_MS = 30_000;
export const DEFAULT_TRANSCRIBE_MODEL = 'gpt-4o-mini-transcribe';

/** What writes speech down. */
export interface Transcriber {
  /** The words spoken in `wav`. Throws, saying why, if they cannot be had. */
  transcribe(wav: Uint8Array<ArrayBuffer>, signal?: AbortSignal): Promise<string>;
}

export interface TranscriberOptions {
  /** The API's address, up to its version: https://api.openai.com/v1; on Azure, the deployment's,
   * https://<resource>.openai.azure.com/openai/deployments/<deployment>?api-version=2025-03-01-preview. */
  url: string;
  /** Its key; null for a service that needs none. */
  key: string | null;
  /** The model (sent on Azure too, which goes by the deployment in the address instead). */
  model: string;
  /** The language spoken (ISO 639-1, such as en); null lets the service tell. */
  language?: string | null;
  timeoutMs?: number;
  fetch?: typeof fetch;
}

/** Seconds of speech in `bytes` of PCM, to one decimal place (for the log). */
export const speechSeconds = (bytes: number): number => Math.round((bytes / (SPEECH_RATE * 2)) * 10) / 10;

/** `pcm` (16-bit little-endian samples) as a WAV file: a 44-byte header, then the samples. */
export function wavOf(pcm: Uint8Array, rate = SPEECH_RATE, channels = 1): Uint8Array<ArrayBuffer> {
  const bits = 16;
  const block = channels * (bits / 8);
  const wav = new Uint8Array(44 + pcm.byteLength);
  const v = new DataView(wav.buffer);
  const tag = (at: number, s: string) => {
    for (let i = 0; i < 4; i++) v.setUint8(at + i, s.charCodeAt(i));
  };
  tag(0, 'RIFF');
  v.setUint32(4, 36 + pcm.byteLength, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  v.setUint32(16, 16, true);
  v.setUint16(20, 1, true); // PCM
  v.setUint16(22, channels, true);
  v.setUint32(24, rate, true);
  v.setUint32(28, rate * block, true);
  v.setUint16(32, block, true);
  v.setUint16(34, bits, true);
  tag(36, 'data');
  v.setUint32(40, pcm.byteLength, true);
  wav.set(pcm, 44);
  return wav;
}

/** The transcription endpoint under `base`: its path with /audio/transcriptions added, and its query
 * kept (Azure's deployment address carries its api-version there). Throws if `base` is not an http
 * or https address. */
export function transcriptionsUrl(base: string): URL {
  let url: URL;
  try {
    url = new URL(base);
  } catch {
    url = new URL('about:blank');
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new Error(`STEWARD_TRANSCRIBE_URL must be an http or https address, not ${base}`);
  url.pathname = `${url.pathname.replace(/\/+$/, '')}/audio/transcriptions`;
  return url;
}

export function openAiTranscriber(opts: TranscriberOptions): Transcriber {
  const url = transcriptionsUrl(opts.url);
  const send: typeof fetch = opts.fetch ?? ((input, init) => fetch(input, init));
  const timeoutMs = opts.timeoutMs ?? TRANSCRIBE_TIMEOUT_MS;
  const headers: Record<string, string> = {};
  if (opts.key) {
    headers.Authorization = `Bearer ${opts.key}`;
    if (url.hostname.endsWith('.azure.com')) headers['api-key'] = opts.key;
  }

  return {
    async transcribe(wav, signal) {
      const form = new FormData();
      form.append('file', new Blob([wav], { type: 'audio/wav' }), 'speech.wav');
      form.append('model', opts.model);
      if (opts.language) form.append('language', opts.language);
      const ctrl = new AbortController();
      let late = false;
      const timer = setTimeout(() => {
        late = true;
        ctrl.abort();
      }, timeoutMs);
      const stop = () => ctrl.abort();
      if (signal?.aborted) ctrl.abort();
      signal?.addEventListener('abort', stop, { once: true });
      try {
        const res = await send(url, { method: 'POST', headers, body: form, signal: ctrl.signal });
        const body = await res.text();
        if (!res.ok) throw new Answered(`the transcription service said ${res.status}${body.trim() ? ` (${clip(body)})` : ''}`);
        let text: unknown;
        try {
          text = (JSON.parse(body) as { text?: unknown }).text;
        } catch {
          throw new Answered(`the transcription service answered something that is not JSON: ${clip(body)}`);
        }
        if (typeof text !== 'string') throw new Answered('the transcription service answered with no text');
        return text.trim();
      } catch (e) {
        if (late) throw new Error(`the transcription service took longer than ${timeoutMs / 1000} s`);
        if (signal?.aborted) throw new Error('the speech was no longer wanted');
        if (e instanceof Answered) throw e;
        throw new Error(`the transcription service could not be reached (${e instanceof Error ? e.message : String(e)})`);
      } finally {
        clearTimeout(timer);
        signal?.removeEventListener('abort', stop);
      }
    },
  };
}

/** The service answered, but not with words. */
class Answered extends Error {}

/** A short single line of what the service said, for the log. */
function clip(s: string): string {
  const line = s.replace(/\s+/g, ' ').trim();
  return line.length > 160 ? `${line.slice(0, 160)}…` : line;
}
