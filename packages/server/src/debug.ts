// The latest model calls and decisions, for GET /api/debug and the phone page's debug panel: a
// few of each, newest first, kept in memory only. The log has every one; this is what is recent.
// Each decision says the difficulty it was made at, so a change of difficulty shows among them.

import type { DebugEntries, DecisionEntry, ModelCallEntry } from '@steward/engine';
import type { ModelCall } from './log.ts';

/** How many of each are kept. */
export const DEBUG_KEEP = 10;

export class DebugRing {
  private readonly keep: number;
  private readonly now: () => number;
  private readonly calls: ModelCallEntry[] = [];
  private readonly decisions: DecisionEntry[] = [];

  constructor(opts: { keep?: number; now?: () => number } = {}) {
    this.keep = opts.keep ?? DEBUG_KEEP;
    this.now = opts.now ?? Date.now;
  }

  call(c: ModelCall): void {
    this.push(this.calls, { at: this.now(), ...c });
  }

  decision(d: Omit<DecisionEntry, 'at'>): void {
    this.push(this.decisions, { at: this.now(), ...d });
  }

  /** What is kept, newest first. */
  entries(): DebugEntries {
    return { calls: [...this.calls], decisions: [...this.decisions] };
  }

  private push<T>(list: T[], entry: T): void {
    list.unshift(entry);
    list.splice(this.keep);
  }
}
