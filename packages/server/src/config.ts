// The server's settings, from the environment. A blank setting counts as unset; one that is not
// what it should be is said in the log, and its default is used. The model is Ollama's, or an
// OpenAI-style API's (STEWARD_MODEL_API=openai, with OPENAI_BASE_URL and OPENAI_API_KEY). The last
// four are the knobs a measured run turns: petitions written ahead, the stall limit, tokens per
// answer by kind, and how long Ollama keeps the model loaded. Speech is written down only when
// STEWARD_TRANSCRIBE_URL is set: then a question or the end of a turn can be answered in your own
// words (voice.ts).

import { DIFFICULTIES, QUEUE_TARGET, REQUEST_KINDS, VISITOR_KINDS, isDifficulty, type Difficulty, type RequestKind } from '@steward/engine';
import { DEFAULT_THEME } from './game.ts';
import type { Logger } from './log.ts';
import { DEFAULT_KEEP_ALIVE, DEFAULT_MAJOR_PREDICT, DEFAULT_NUM_PREDICT, DEFAULT_STALL_MS, defaultPredict } from './ollama.ts';
import { DEFAULT_OPENAI_BASE, DEFAULT_OPENAI_MODEL } from './openai.ts';
import { DEFAULT_TRANSCRIBE_MODEL, transcriptionsUrl } from './voice.ts';

/** Which kind of service writes the visitors. */
export const MODEL_APIS = ['ollama', 'openai'] as const;
export type ModelApi = (typeof MODEL_APIS)[number];

/** The most tokens an answer may run to, for each kind: each kind of visitor, and `major`, a
 * major story's outline. */
export type NumPredict = Record<RequestKind, number>;

/** The service that writes speech down: an OpenAI-style API's address, up to its version (on Azure,
 * the deployment's address with its api-version), its key, the model, and the language spoken
 * (null: the service tells). */
export interface TranscribeSettings {
  url: string;
  key: string | null;
  model: string;
  language: string | null;
}

export interface Config {
  port: number;
  /** Ollama, or an OpenAI-style API. */
  modelApi: ModelApi;
  ollamaHost: string;
  /** The OpenAI-style API's address, up to its version, and its key. */
  openAiBase: string;
  openAiKey: string | null;
  /** The model: Ollama's name for it, or the API's (on Azure, the deployment's name). */
  model: string;
  /** Where realms are kept (under realms/); null: not kept. */
  data: string | null;
  /** The custom themes' folder. */
  customThemes: string;
  /** The theme to start on. */
  theme: string;
  /** The difficulty a new realm starts at. A realm already kept plays at its own. */
  difficulty: Difficulty;
  /** Needed by every API call; null: the API is open. */
  token: string | null;
  corsOrigin: string;
  webRoot: string;
  stallMs: number;
  /** Petitions to keep written ahead. */
  queue: number;
  numPredict: NumPredict;
  /** How long Ollama keeps the model loaded: a duration ("30m"), or seconds (-1: for good). */
  keepAlive: string | number;
  /** The least time a visitor is before the ruler before an answer is taken, in ms (0: at once). */
  minAnswerMs: number;
  /** How long no one may play before the page's automatic checks are paused, in ms (0: never). */
  pauseAfterMs: number;
  /** How often a petitioner echoes what your Steward is working on (0: never). */
  echo: number;
  /** Where speech is written down; null: it is not, and nothing is answered in spoken words. */
  transcribe: TranscribeSettings | null;
}

/** STEWARD_ECHO: how often a petitioner's concern echoes your Steward's work. */
export const ECHO_LEVELS = { off: 0, soft: 1 / 3, strong: 2 / 3 } as const;

export const DEFAULTS = {
  port: 8090,
  modelApi: 'ollama',
  ollamaHost: 'http://127.0.0.1:11434',
  openAiBase: DEFAULT_OPENAI_BASE,
  model: 'llama3.2',
  openAiModel: DEFAULT_OPENAI_MODEL,
  customThemes: '/data/themes',
  difficulty: 'normal',
  corsOrigin: '*',
  stallMs: DEFAULT_STALL_MS,
  queue: QUEUE_TARGET,
  numPredict: DEFAULT_NUM_PREDICT,
  majorPredict: DEFAULT_MAJOR_PREDICT,
  keepAlive: DEFAULT_KEEP_ALIVE,
  minAnswerMs: 0,
  pauseMinutes: 0,
  transcribeModel: DEFAULT_TRANSCRIBE_MODEL,
} as const;

/** The fewest and most tokens STEWARD_NUM_PREDICT may give a kind. */
export const NUM_PREDICT_RANGE = { min: 16, max: 4096 } as const;

/** Tokens per kind when STEWARD_NUM_PREDICT says nothing. */
export const defaultNumPredict = (): NumPredict => Object.fromEntries(REQUEST_KINDS.map((k) => [k, defaultPredict(k)])) as NumPredict;

/** STEWARD_NUM_PREDICT: `petition=160,news=80` sets those kinds; a number alone sets every kind of
 * visitor not named (`300`, or `300,news=80`); `major=1200` sets a major story's outline, which a
 * number alone leaves at its own default (an outline is longer than any visitor). The rest keep the
 * default. Null if any part is not one of those. */
export function parseNumPredict(raw: string): NumPredict | null {
  let rest: number = DEFAULTS.numPredict;
  const named: Partial<NumPredict> = {};
  for (const part of raw.split(',')) {
    if (!part.trim()) continue;
    const m = /^\s*(?:([a-z]+)\s*=\s*)?(\d+)\s*$/.exec(part);
    const n = Number(m?.[2]);
    if (!m || n < NUM_PREDICT_RANGE.min || n > NUM_PREDICT_RANGE.max) return null;
    const kind = m[1];
    if (kind === undefined) rest = n;
    else if ((REQUEST_KINDS as readonly string[]).includes(kind)) named[kind as RequestKind] = n;
    else return null;
  }
  return Object.fromEntries(REQUEST_KINDS.map((k) => [k, named[k] ?? (k === 'major' ? DEFAULTS.majorPredict : rest)])) as NumPredict;
}

/** Tokens per kind, as STEWARD_NUM_PREDICT would set them: "420 for every visitor, major=1000",
 * or "petition=160,seed=420,story=420,echo=420,news=80,major=1000". */
export function numPredictText(n: NumPredict): string {
  const counts = VISITOR_KINDS.map((k) => n[k]);
  const visitors = counts.every((c) => c === counts[0]) ? `${counts[0]} for every visitor, ` : VISITOR_KINDS.map((k) => `${k}=${n[k]},`).join('');
  return `${visitors}major=${n.major}`;
}

/** STEWARD_KEEP_ALIVE: a duration as Ollama reads one (`30m`, `2h`, `1h30m`, `90s`), or whole
 * seconds (`-1` keeps the model loaded for good, `0` unloads it after each call). Null if neither. */
export function parseKeepAlive(raw: string): string | number | null {
  if (/^-?\d+$/.test(raw)) return Number(raw);
  if (/^-?(\d+(\.\d+)?(ms|s|m|h))+$/.test(raw)) return raw;
  return null;
}

/** The settings in `env`. `webRoot` is the built app's folder when WEB_ROOT is unset. */
export function readConfig(env: Readonly<Record<string, string | undefined>>, opts: { webRoot: string; log: Logger }): Config {
  const set = (key: string): string | null => {
    const v = env[key]?.trim();
    return v ? v : null;
  };
  /** The setting read by `parse`; its default, said in the log, if `parse` cannot read it. */
  const read = <T>(key: string, parse: (v: string) => T | null, fallback: T, want: string, using: string = String(fallback)): T => {
    const v = set(key);
    if (v === null) return fallback;
    const p = parse(v);
    if (p !== null) return p;
    opts.log.warn(`${key}=${v} is not ${want}; using ${using}`);
    return fallback;
  };
  const whole = (key: string, fallback: number, min: number, max: number): number =>
    read(key, (v) => (Number.isInteger(Number(v)) && Number(v) >= min && Number(v) <= max ? Number(v) : null), fallback, `a whole number from ${min} to ${max}`);
  const { min, max } = NUM_PREDICT_RANGE;
  /** The transcription service, if its address is set (and is one). */
  const transcribe = (): TranscribeSettings | null => {
    if (set('STEWARD_TRANSCRIBE_URL') === null) {
      for (const key of ['STEWARD_TRANSCRIBE_KEY', 'STEWARD_TRANSCRIBE_MODEL', 'STEWARD_TRANSCRIBE_LANGUAGE']) {
        if (set(key) !== null) opts.log.warn(`${key} is set but STEWARD_TRANSCRIBE_URL is not, so voice is off`);
      }
      return null;
    }
    const url = read<string | null>('STEWARD_TRANSCRIBE_URL', (v) => (isWebAddress(v) ? v : null), null, 'an http or https address', 'none, so voice is off');
    if (url === null) return null;
    return {
      url,
      key: set('STEWARD_TRANSCRIBE_KEY'),
      model: set('STEWARD_TRANSCRIBE_MODEL') ?? DEFAULTS.transcribeModel,
      language: read<string | null>('STEWARD_TRANSCRIBE_LANGUAGE', (v) => (/^[a-z]{2,3}$/i.test(v) ? v.toLowerCase() : null), null, 'a language code such as en', 'none (the service tells)'),
    };
  };
  const modelApi = read<ModelApi>('STEWARD_MODEL_API', (v) => ((MODEL_APIS as readonly string[]).includes(v) ? (v as ModelApi) : null), DEFAULTS.modelApi, `one of ${MODEL_APIS.join(', ')}`);
  return {
    port: whole('PORT', DEFAULTS.port, 0, 65535),
    modelApi,
    ollamaHost: set('OLLAMA_HOST') ?? DEFAULTS.ollamaHost,
    openAiBase: set('OPENAI_BASE_URL') ?? DEFAULTS.openAiBase,
    openAiKey: set('OPENAI_API_KEY'),
    model: set('STEWARD_MODEL') ?? (modelApi === 'openai' ? DEFAULTS.openAiModel : DEFAULTS.model),
    data: set('STEWARD_DATA'),
    customThemes: set('STEWARD_THEMES') ?? DEFAULTS.customThemes,
    theme: set('STEWARD_THEME') ?? DEFAULT_THEME,
    difficulty: read<Difficulty>('STEWARD_DIFFICULTY', (v) => (isDifficulty(v) ? v : null), DEFAULTS.difficulty, `one of ${DIFFICULTIES.join(', ')}`),
    token: set('STEWARD_TOKEN'),
    corsOrigin: set('CORS_ORIGIN') ?? DEFAULTS.corsOrigin,
    webRoot: set('WEB_ROOT') ?? opts.webRoot,
    stallMs: whole('STEWARD_STALL_MS', DEFAULTS.stallMs, 100, 600000),
    queue: whole('STEWARD_QUEUE', DEFAULTS.queue, 1, 10),
    numPredict: read(
      'STEWARD_NUM_PREDICT',
      parseNumPredict,
      defaultNumPredict(),
      `<kind>=<tokens>, comma-separated (kinds ${REQUEST_KINDS.join(', ')}; ${min} to ${max} tokens; a number alone for every visitor)`,
      numPredictText(defaultNumPredict()),
    ),
    keepAlive: read('STEWARD_KEEP_ALIVE', parseKeepAlive, DEFAULTS.keepAlive as string | number, 'a duration such as 30m or 2h, or whole seconds (-1: for good)'),
    minAnswerMs: whole('STEWARD_MIN_ANSWER_MS', DEFAULTS.minAnswerMs, 0, 60000),
    pauseAfterMs: whole('STEWARD_PAUSE_MINUTES', DEFAULTS.pauseMinutes, 0, 1440) * 60000,
    echo: read('STEWARD_ECHO', (v) => (v in ECHO_LEVELS ? ECHO_LEVELS[v as keyof typeof ECHO_LEVELS] : null), ECHO_LEVELS.soft as number, `one of ${Object.keys(ECHO_LEVELS).join(', ')}`, 'soft'),
    transcribe: transcribe(),
  };
}

function isWebAddress(v: string): boolean {
  try {
    transcriptionsUrl(v);
    return true;
  } catch {
    return false;
  }
}
