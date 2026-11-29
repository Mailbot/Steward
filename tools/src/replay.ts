// steward replay: plays a recorded Claude Code session into a Steward server, its hooks sent as
// Claude Code sends them, at the pace they came (or faster). A hook that waits for an answer (a
// question, or leave to use a tool) waits here too, and what came back is printed, so the whole
// thing can be seen with no Claude Code at all: on the glasses, in the simulator, or in a browser.
// Each run's sessions are new ones (their ids end in the run's own tag), so playing it again gives
// new Stewards, and the ones from the run before move on.
//
// A recording is a JSON list of { "at": ms from the start, "hook": { ...what Claude Code sent } }.
// tools/replay/bakery.json is one: two sessions in two projects, a question, leave to install
// packages, and the end of a turn.

import { readFileSync } from 'node:fs';
import type { Output } from './check.ts';

export const REPLAY_USAGE = 'steward replay <file> [--server <url>] [--token <token>] [--speed <n>]';

export interface Step {
  at: number;
  hook: Record<string, unknown>;
}

/** The steps of a recording, in order. Throws on one that is not a recording. */
export function readRecording(text: string): Step[] {
  const raw = JSON.parse(text) as unknown;
  if (!Array.isArray(raw)) throw new Error('a recording is a list of steps');
  return raw
    .map((s, i) => {
      const step = s as Partial<Step>;
      if (typeof step.at !== 'number' || !step.hook || typeof step.hook !== 'object') throw new Error(`step ${i + 1}: needs "at" (ms) and "hook"`);
      return { at: step.at, hook: step.hook };
    })
    .sort((a, b) => a.at - b.at);
}

/** What a step is, in a line for the terminal. */
export function stepLine(hook: Record<string, unknown>): string {
  const event = String(hook.hook_event_name ?? '?');
  const session = String(hook.session_id ?? '?');
  const tool = typeof hook.tool_name === 'string' ? ` ${hook.tool_name}` : '';
  const prompt = typeof hook.prompt === 'string' ? `: ${hook.prompt.slice(0, 60)}` : '';
  return `${session} ${event}${tool}${prompt}`;
}

export interface ReplayOptions {
  server: string;
  token: string | null;
  /** How many times faster than recorded. */
  speed: number;
  /** Ends each session id, so this run's sessions are its own. None: the ids as recorded. */
  run?: string;
  fetch?: typeof fetch;
  sleep?: (ms: number) => Promise<void>;
}

/** Sends each step when its time comes, one after another, as Claude Code would: a step that waits
 * for an answer holds the ones after it. */
export async function replay(steps: readonly Step[], opts: ReplayOptions, out: Output): Promise<void> {
  const send = opts.fetch ?? ((input, init) => fetch(input, init));
  const sleep = opts.sleep ?? ((ms: number) => new Promise<void>((r) => setTimeout(r, ms)));
  const url = `${opts.server.replace(/\/+$/, '')}/api/hook`;
  let clock = 0;
  for (const step of steps) {
    const wait = (step.at - clock) / opts.speed;
    if (wait > 0) await sleep(wait);
    clock = step.at;
    out.log(stepLine(step.hook));
    const res = await send(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(opts.token ? { Authorization: `Bearer ${opts.token}` } : {}) },
      body: JSON.stringify(opts.run && typeof step.hook.session_id === 'string' ? { ...step.hook, session_id: `${step.hook.session_id}-${opts.run}` } : step.hook),
    });
    const answer = (await res.json().catch(() => null)) as Record<string, unknown> | null;
    if (!res.ok) throw new Error(`the server said ${res.status}: ${JSON.stringify(answer)}`);
    if (answer && Object.keys(answer).length) out.log(`  answered: ${JSON.stringify(answer.hookSpecificOutput ?? answer)}`);
  }
}

export async function replayCommand(args: readonly string[], out: Output): Promise<number> {
  const file = args.find((a, i) => !a.startsWith('--') && !args[i - 1]?.startsWith('--'));
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  if (!file) {
    out.error(`usage: ${REPLAY_USAGE}`);
    return 2;
  }
  const speed = Number(flag('--speed') ?? 1);
  if (!(speed > 0)) {
    out.error('--speed: how many times faster, more than 0');
    return 2;
  }
  let steps: Step[];
  try {
    steps = readRecording(readFileSync(file, 'utf8'));
  } catch (e) {
    out.error(`${file}: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
  const server = flag('--server') ?? process.env.STEWARD_SERVER ?? 'http://127.0.0.1:8090';
  const token = flag('--token') ?? process.env.STEWARD_TOKEN ?? null;
  out.log(`replaying ${steps.length} steps from ${file} into ${server}${speed === 1 ? '' : `, ${speed} times faster`}`);
  try {
    await replay(steps, { server, token, speed, run: Date.now().toString(36) }, out);
  } catch (e) {
    out.error(`replay stopped: ${e instanceof Error ? e.message : String(e)}`);
    return 1;
  }
  out.log('done');
  return 0;
}
