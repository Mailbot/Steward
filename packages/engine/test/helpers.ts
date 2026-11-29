// What the engine's tests share: a clock moved by hand, a model that answers from a script, a
// visitor made to order, the stub theme of nonsense words, and its major story under way.

import { join } from 'node:path';
import { formatError, newRealm, type Clock, type Major, type Outline, type RealmState, type Theme, type Visitor, type WriteRequest, type Writer } from '../src/index.ts';
import { loadTheme } from '../../server/src/themes.ts';

export const STUB_DIR = join(import.meta.dirname, 'fixtures', 'stub');

let stub: Theme | null = null;

/** The stub theme, text and art. */
export function stubTheme(): Theme {
  if (stub) return stub;
  const r = loadTheme(STUB_DIR);
  if (!r.theme) throw new Error(`the stub theme does not load:\n${r.errors.map(formatError).join('\n')}`);
  stub = r.theme;
  return stub;
}

/** A clock that moves only when told to, running each timer as its time comes. */
export class ManualClock implements Clock {
  private t = 0;
  private seq = 0;
  private timers: { at: number; seq: number; f: () => void }[] = [];

  now(): number {
    return this.t;
  }

  after(ms: number, f: () => void): () => void {
    const timer = { at: this.t + ms, seq: this.seq++, f };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((x) => x !== timer);
    };
  }

  advance(ms: number): void {
    const end = this.t + ms;
    for (;;) {
      const due = this.timers.filter((x) => x.at <= end).sort((a, b) => a.at - b.at || a.seq - b.seq)[0];
      if (!due) break;
      this.timers = this.timers.filter((x) => x !== due);
      this.t = due.at;
      due.f();
    }
    this.t = end;
  }

  get pending(): number {
    return this.timers.length;
  }
}

/** A model that answers from `script`: a string is the answer, null no answer, and undefined
 * never answers at all (until the call is aborted, when it gives null). */
export class ScriptWriter implements Writer {
  readonly asked: WriteRequest[] = [];
  readonly signals: AbortSignal[] = [];
  private readonly script: (req: WriteRequest, n: number) => string | null | undefined;

  constructor(script: (req: WriteRequest, n: number) => string | null | undefined) {
    this.script = script;
  }

  write(req: WriteRequest, signal: AbortSignal): Promise<string | null> {
    this.asked.push(req);
    this.signals.push(signal);
    const answer = this.script(req, this.asked.length);
    if (answer !== undefined) return Promise.resolve(answer);
    return new Promise((resolve) => signal.addEventListener('abort', () => resolve(null), { once: true }));
  }

  kinds(): string[] {
    return this.asked.map((r) => r.kind);
  }
}

/** A visitor with every field set, changed by `over`. */
export function visitor(over: Partial<Visitor> = {}): Visitor {
  return {
    id: 'v1',
    kind: 'petition',
    name: 'Ansel',
    look: 'blib',
    request: 'A plea.',
    slot: 'D01',
    ifApproved: 'It went well.',
    ifRefused: 'It went badly.',
    remember: '',
    about: [],
    storyId: null,
    part: null,
    title: null,
    premise: null,
    gift: 'none',
    giftName: null,
    giftAbout: null,
    giftKind: null,
    written: true,
    ...over,
  };
}

/** A new realm with `v` before the ruler, changed by `edit`. */
export function realmWith(v: Visitor | null, edit: (s: RealmState) => void = () => {}): RealmState {
  const s = newRealm();
  s.reign.current = v;
  edit(s);
  return s;
}

/** Lets pending promise callbacks run. */
export async function flush(): Promise<void> {
  for (let i = 0; i < 10; i++) await Promise.resolve();
}

/** The stub's own major story, "The Big Zorp": its keystones serve approve, refuse, approve,
 * approve, refuse; its finale approve. */
export function outline(): Outline {
  return structuredClone(stubTheme().major_book[0]!);
}

/** A new realm on day 1 with the stub's major story announced that day, changed by `over`, and the
 * realm by `edit`. */
export function realmWithMajor(over: Partial<Major> = {}, edit: (s: RealmState) => void = () => {}): RealmState {
  const s = newRealm();
  s.world.tick = 1;
  s.world.major = { id: 'm1', outline: outline(), begun: 1, chapter: 0, won: 0, setbacks: 0, winners: [], reached: [{ reign: 1, chapter: 1 }], lastStory: 1, lastWon: 1, ...over };
  edit(s);
  return s;
}

/** An outline as the model writes one, in the stub's words, changed by `over`. */
export function outlineAnswer(over: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    title: 'The Long Zorp',
    premise: 'A zorp az long az the Wubble.',
    opening: 'The plonks hummo.',
    chapters: [1, 2, 3, 4, 5].map((n) => ({ title: `Zorp ${n}`, brief: `the zorp grows ${n}`, keystone: { name: `Keyo ${n}`, look: 'blob', request: `Zib, plea ${n}!`, kind: 'quib_quab', serves: n % 2 ? 'approve' : 'refuse' } })),
    finale: { name: 'Fino', look: 'blub', request: 'Zib, the end?', kind: 'nim_nom', serves: 'refuse', won: 'Clean endo.', costly: 'Costly endo.' },
    epithet: 'the Long Zorpers',
    relic: { name: 'Zorp Shell', about: 'A shell of the long zorp.' },
    ...over,
  };
}
