// Steward's server: the game, its themes and the glasses app, on one port.
//   node packages/server/src/main.ts     (from the source)
//   node server.mjs                      (the bundle, as the image runs it)
//
// Env: PORT (8090), OLLAMA_HOST (http://127.0.0.1:11434), STEWARD_MODEL (llama3.2; gpt-4.1-mini
// with STEWARD_MODEL_API=openai, which writes through OPENAI_BASE_URL with OPENAI_API_KEY),
// STEWARD_DATA (where realms are kept; unset: not kept), STEWARD_THEMES (custom themes;
// /data/themes), STEWARD_THEME (the theme to start on; fantasy), STEWARD_DIFFICULTY (easy, normal
// or hard, for a new realm; one already kept plays at its own; normal), STEWARD_TOKEN (needed by
// every API call when set), CORS_ORIGIN (*), WEB_ROOT (the built glasses app), and the knobs a
// measured run turns: STEWARD_STALL_MS (how long a model call may go without a token; 15000),
// STEWARD_QUEUE (petitions written ahead; 3), STEWARD_NUM_PREDICT (tokens per answer,
// `petition=160,news=80`; 420 each, and 1000 for a major story's outline, `major=`) and
// STEWARD_KEEP_ALIVE (how long Ollama keeps the model loaded; 30m), STEWARD_MIN_ANSWER_MS (the
// least time a visitor is before the ruler before an answer is taken; 0) and STEWARD_PAUSE_MINUTES
// (how long no one may play before a page's automatic checks are paused; 0, never). Speech is
// written down, so sessions can be answered in your own words, only with STEWARD_TRANSCRIBE_URL
// (an OpenAI-style API, with STEWARD_TRANSCRIBE_KEY, STEWARD_TRANSCRIBE_MODEL, gpt-4o-mini-transcribe,
// and STEWARD_TRANSCRIBE_LANGUAGE). See config.ts.
//
// `--health` asks a running server whether it is well, and exits 0 if so (the image's health
// check: it has no shell or curl).

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createApp } from './app.ts';
import { numPredictText, readConfig } from './config.ts';
import { DebugRing } from './debug.ts';
import { Game, chooseTheme } from './game.ts';
import { listen } from './host.ts';
import { consoleLogger, modelLine } from './log.ts';
import { modelText, modelWriter } from './model.ts';
import { FileStore, memoryRealmStore } from './store.ts';
import { ThemeLibrary } from './themes.ts';
import { openAiTranscriber } from './voice.ts';

const here = import.meta.dirname;
/** The repository, from the source (src/) or from the bundle (dist/). */
const repo = resolve(here, '..', '..', '..');
/** The built-in themes: beside the bundle in the image, else the repository's. */
const BUILT_IN = [join(here, 'themes'), join(repo, 'themes')].find((dir) => existsSync(dir)) ?? join(repo, 'themes');

async function healthy(port: number): Promise<boolean> {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/health`, { signal: AbortSignal.timeout(3000) });
    await res.body?.cancel();
    return res.status === 200;
  } catch {
    return false;
  }
}

async function main(args: readonly string[]): Promise<void> {
  const log = consoleLogger();
  const config = readConfig(process.env, { webRoot: join(repo, 'packages', 'client', 'dist'), log });
  if (args.includes('--health')) {
    process.exitCode = (await healthy(config.port)) ? 0 : 1;
    return;
  }

  const library = new ThemeLibrary({ builtIn: BUILT_IN, custom: config.customThemes, log });
  const entries = library.scan();
  for (const e of entries) if (!e.theme) log.warn(`theme "${e.id}" (${e.dir}) is broken:\n  ${e.errors.join('\n  ')}`);
  const start = chooseTheme(entries, config.theme, log);

  const store = config.data ? new FileStore(join(config.data, 'realms')) : memoryRealmStore();
  const debug = new DebugRing();
  const writer = modelWriter(config, {
    log: (line) => log.warn(line),
    onCall: (call) => {
      log.info(modelLine(call));
      debug.call(call);
    },
  });
  const transcriber = config.transcribe ? openAiTranscriber(config.transcribe) : null;
  const game = await Game.start({ library, store, writer, log, debug, target: config.queue, difficulty: config.difficulty, minAnswerMs: config.minAnswerMs, echo: config.echo, transcriber }, start.id);
  const webRoot = existsSync(join(config.webRoot, 'index.html')) ? config.webRoot : null;
  const host = await listen(createApp({ game, log, token: config.token, corsOrigin: config.corsOrigin, webRoot, pauseAfterMs: config.pauseAfterMs }), { port: config.port, log });

  const good = entries.filter((e) => e.theme).length;
  log.info(
    [
      `Steward on :${host.port}`,
      `  theme "${start.id}" (${start.name}) at difficulty ${game.state().difficulty}; ${good} of ${entries.length} themes load (built-in ${BUILT_IN}, custom ${config.customThemes})`,
      `  visitors written by ${modelText(config)} (unreachable: the theme's book, after a moment)`,
      `  ${config.queue} petitions written ahead; stall limit ${config.stallMs} ms; tokens ${numPredictText(config.numPredict)}; ${config.modelApi === 'ollama' ? `model kept loaded ${config.keepAlive}; ` : ''}a new realm at difficulty ${config.difficulty}`,
      `  realms ${config.data ? `kept in ${join(config.data, 'realms')}` : 'not kept (set STEWARD_DATA)'}`,
      `  speech ${config.transcribe ? `written down by ${config.transcribe.model} at ${config.transcribe.url}${config.transcribe.language ? ` (${config.transcribe.language})` : ''}` : 'not written down (set STEWARD_TRANSCRIBE_URL to answer sessions in your own words)'}`,
      `  the glasses app ${webRoot ? `served from ${webRoot}` : `not built (${join(config.webRoot, 'index.html')} missing): the API alone`}`,
      `  the API ${config.token ? 'needs STEWARD_TOKEN' : 'is open to anyone who can reach it'}${config.minAnswerMs ? `; an answer is taken ${config.minAnswerMs} ms after its visitor comes, at the soonest` : ''}${config.pauseAfterMs ? `; paused after ${config.pauseAfterMs / 60000} minutes with no one playing` : ''}`,
    ].join('\n'),
  );

  // Stopped (docker stop sends SIGTERM): held requests are answered, the realm saved, then out.
  let stopping = false;
  const stop = (signal: string) => {
    if (stopping) process.exit(1);
    stopping = true;
    log.info(`${signal}: stopping`);
    const late = setTimeout(() => {
      log.error('stopping took too long; leaving now');
      process.exit(1);
    }, 10000);
    late.unref();
    game
      .close()
      .then(() => host.close())
      .then(() => {
        writer.close();
        process.exit(0);
      })
      .catch((e: unknown) => {
        log.error(`stopping failed: ${e instanceof Error ? e.message : String(e)}`);
        process.exit(1);
      });
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
}

main(process.argv.slice(2)).catch((e: unknown) => {
  process.stderr.write(`steward: ${e instanceof Error ? e.message : String(e)}\n`);
  process.exitCode = 1;
});
