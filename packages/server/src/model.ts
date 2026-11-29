// The model the settings name: Ollama, or an OpenAI-style API (OpenAI, Azure OpenAI and the like).

import type { Config } from './config.ts';
import type { ModelCall } from './log.ts';
import { ollamaWriter, type ModelWriter } from './ollama.ts';
import { openAiWriter } from './openai.ts';

export interface ModelHooks {
  /** A call that went wrong, in a line. */
  log: (line: string) => void;
  /** Every call, as it went. */
  onCall?: (call: ModelCall) => void;
}

type ModelConfig = Pick<Config, 'modelApi' | 'ollamaHost' | 'openAiBase' | 'openAiKey' | 'model' | 'stallMs' | 'numPredict' | 'keepAlive'>;

export function modelWriter(config: ModelConfig, hooks: ModelHooks): ModelWriter {
  if (config.modelApi === 'openai') {
    return openAiWriter({ base: config.openAiBase, key: config.openAiKey, model: config.model, stallMs: config.stallMs, maxTokens: config.numPredict, ...hooks });
  }
  return ollamaWriter({ host: config.ollamaHost, model: config.model, stallMs: config.stallMs, keepAlive: config.keepAlive, numPredict: config.numPredict, ...hooks });
}

/** Where the visitors are written, for the log: "llama3.2 at http://ollama:11434". */
export function modelText(config: ModelConfig): string {
  return config.modelApi === 'openai' ? `${config.model} at ${config.openAiBase}` : `${config.model} at ${config.ollamaHost}`;
}
