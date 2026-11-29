// What the server says about itself: one plain line per event, problems to stderr. Also the lines
// that measure the game: each model call (time to its first token, its total time, the tokens it
// wrote) and each decision (how many visitors were written ahead, and whether the player was left
// waiting).

import type { RealmState, RequestKind } from '@steward/engine';

export interface Logger {
  info(line: string): void;
  warn(line: string): void;
  error(line: string): void;
}

export function consoleLogger(): Logger {
  return {
    info: (line) => process.stdout.write(`${line}\n`),
    warn: (line) => process.stderr.write(`${line}\n`),
    error: (line) => process.stderr.write(`${line}\n`),
  };
}

/** A logger that keeps its lines, each led by its level (tests). */
export function memoryLogger(): Logger & { lines: string[] } {
  const lines: string[] = [];
  return {
    lines,
    info: (line) => lines.push(`info ${line}`),
    warn: (line) => lines.push(`warn ${line}`),
    error: (line) => lines.push(`error ${line}`),
  };
}

/** One model call, as it went. */
export interface ModelCall {
  kind: RequestKind;
  /** answered: an answer came back whole; stalled: no token in time; aborted: no longer wanted;
   * failed: an error, a refusal or nonsense. */
  result: 'answered' | 'stalled' | 'aborted' | 'failed';
  /** From the request to the first token; null if none came. */
  firstMs: number | null;
  totalMs: number;
  /** Tokens the model says it wrote; null if it did not say. */
  tokens: number | null;
}

/** "model petition answered: first token 412 ms, total 3120 ms, 86 tokens". */
export function modelLine(c: ModelCall): string {
  const first = c.firstMs === null ? 'no token' : `first token ${c.firstMs} ms`;
  const tokens = c.tokens === null ? '' : `, ${c.tokens} tokens`;
  return `model ${c.kind} ${c.result}: ${first}, total ${c.totalMs} ms${tokens}`;
}

/** Visitors written ahead: petitioners queued, and the others (story parts, news, ...). */
export function queueDepth(state: RealmState): { petitions: number; ahead: number } {
  return { petitions: state.queue.petitions.length, ahead: Object.keys(state.queue.ahead).length };
}

/** "decision v12 approved; queue 3 (2 petitions, 1 ahead); waiting: no". */
export function decisionLine(d: { visitor: string; approved: boolean | null; state: RealmState; waiting: boolean }): string {
  const { petitions, ahead } = queueDepth(d.state);
  const what = d.approved === null ? 'carried on' : d.approved ? 'approved' : 'refused';
  return `decision ${d.visitor} ${what}; queue ${petitions + ahead} (${petitions} petitions, ${ahead} ahead); waiting: ${d.waiting ? 'yes' : 'no'}`;
}
