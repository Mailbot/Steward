// steward play --theme <id>: the game in a terminal, against the model at OLLAMA_HOST, so a
// theme's prompts can be tried without the glasses. With no model reachable it plays on with the
// theme's book. No call waits longer than the stall limit for a token, so it never hangs. It reads
// the server's settings (STEWARD_MODEL, STEWARD_STALL_MS, STEWARD_QUEUE, STEWARD_NUM_PREDICT,
// STEWARD_KEEP_ALIVE) the same way the server does. The major story shows as it does on the
// glasses: the herald's news, the chapter on its visitors, each step won or set back, the finale,
// and at a reign's end how it compares with those before.
//
//   a: approve, r: refuse (either carries on after news), n: the next ruler once a reign is over,
//   c: the chronicle, q: quit. With --auto <n> it answers n visitors itself, at random, and stops;
//   --pace <ms> waits that long before each of those answers, as a player reading would. With
//   --timings it prints the server's line for each model call and each decision, and at the end
//   the medians for each kind and how long the player waited.

import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { createInterface } from 'node:readline/promises';
import {
  LIMITS,
  METERS,
  REQUEST_KINDS,
  Scheduler,
  chronicleView,
  endText,
  fill,
  formatError,
  newRealm,
  numeral,
  ordinal,
  seededRng,
  stateView,
  type Legacy,
  type MajorStep,
  type MeterId,
  type RealmState,
  type RequestKind,
  type Rng,
  type Theme,
  type Visitor,
  type VisitorView,
  type WriteReport,
} from '@steward/engine';
import { decisionLine, loadTheme, modelLine, ollamaWriter, readConfig, systemClock, type ModelCall } from '@steward/server';

export const PLAY_USAGE = 'steward play [--theme <id or dir>] [--model <name>] [--auto <n>] [--pace <ms>] [--seed <n>] [--timings]';

/** The built-in themes, beside the tools. */
export const THEMES_DIR = resolve(import.meta.dirname, '..', '..', 'themes');

export interface PlayOptions {
  theme: string;
  host: string;
  model: string;
  stallMs: number;
  /** Petitions to keep written ahead (the engine's target when unset). */
  queue?: number;
  /** The most tokens an answer may run to, by kind. */
  numPredict?: Partial<Record<RequestKind, number>>;
  keepAlive?: string | number;
  /** Answer this many visitors at random, then stop. */
  auto?: number;
  /** In auto, how long to wait before each answer. */
  paceMs?: number;
  /** Print each model call and decision as the server logs them, and a summary at the end. */
  timings?: boolean;
  seed?: number;
}

export interface PlayIo {
  out(line: string): void;
  /** The player's next key; absent in --auto. */
  ask?(prompt: string): Promise<string>;
}

export interface PlaySummary {
  decisions: number;
  reigns: number;
  /** Visitors the model wrote, and those from the book, among those answered. */
  written: number;
  book: number;
  writes: WriteReport[];
  /** Every model call, as it went. */
  calls: ModelCall[];
  /** How long the player waited each time no one was before the ruler, in ms. */
  waits: number[];
}

/** The theme named by `name`: a folder, or the id of a built-in theme. */
export function findTheme(name: string): Theme {
  const dir = existsSync(join(name, 'theme.yaml')) ? name : join(THEMES_DIR, name);
  const r = loadTheme(dir, { text: true });
  if (!r.theme) throw new Error(`the theme in ${dir} does not load:\n${r.errors.map(formatError).join('\n')}`);
  return r.theme;
}

/** Plays until the player quits, or `auto` visitors are answered. */
export async function play(opts: PlayOptions, io: PlayIo): Promise<PlaySummary> {
  const theme = findTheme(opts.theme);
  const rng = seededRng(opts.seed ?? Date.now());
  const summary: PlaySummary = { decisions: 0, reigns: 1, written: 0, book: 0, writes: [], calls: [], waits: [] };
  let warned = false;
  const writer = ollamaWriter({
    host: opts.host,
    model: opts.model,
    stallMs: opts.stallMs,
    keepAlive: opts.keepAlive,
    numPredict: opts.numPredict,
    log: (line) => {
      if (warned) return;
      warned = true;
      io.out(`(${line}: playing on with the book)`);
    },
    onCall: (call) => {
      summary.calls.push(call);
      if (opts.timings) io.out(modelLine(call));
    },
  });
  let changed: () => void = () => {};
  const sch = new Scheduler({ theme, writer, clock: systemClock, rng, state: newRealm(), target: opts.queue, onChange: () => changed(), onWrite: (r) => summary.writes.push(r) });
  const arrival = () => new Promise<void>((done) => (changed = done));
  const auto = opts.auto === undefined ? null : { pace: opts.paceMs ?? 0 };
  let waitedFrom: number | null = null;
  sch.start();
  try {
    while (opts.auto === undefined || summary.decisions < opts.auto) {
      if (sch.waiting) {
        if (waitedFrom === null) {
          waitedFrom = Date.now();
          io.out(`${theme.lexicon.waiting.who}. ${theme.lexicon.waiting.text}`);
        }
        await arrival();
        continue;
      }
      if (waitedFrom !== null) summary.waits.push(Date.now() - waitedFrom);
      waitedFrom = null;
      const key = await turn(theme, sch, io, auto, rng);
      if (key === 'q') break;
      if (key === 'n' && sch.state.reign.over) {
        sch.succeed();
        summary.reigns++;
      } else if (key === 'c') {
        showChronicle(theme, sch, io);
      } else if ((key === 'a' || key === 'r') && sch.state.reign.current) {
        const v = sch.state.reign.current;
        const d = sch.decide(key === 'a', v.id);
        summary.decisions++;
        if (v.written) summary.written++;
        else summary.book++;
        showOutcome(theme, sch, v, io);
        const first = d.events[0];
        const approved = first?.type === 'decided' ? first.approved : key === 'a';
        if (opts.timings) io.out(decisionLine({ visitor: v.id, approved, state: sch.state, waiting: sch.waiting }));
      }
    }
  } finally {
    sch.stop();
    writer.close();
  }
  return summary;
}

/** Shows the reign now and returns the player's key: the player's own, or with `auto` one picked at
 * random after its pause. */
async function turn(theme: Theme, sch: Scheduler, io: PlayIo, auto: { pace: number } | null, rng: Rng): Promise<string> {
  const lex = theme.lexicon;
  const s = stateView(sch.state, theme, { id: theme.id, hash: '' }, 0);
  io.out('');
  io.out([`${lex.title}`, `${lex.ruler} ${numeral(s.reign, lex.rulers_numeral)}`, `${lex.day} ${s.day}`, ...(s.best ? [`${lex.best} ${s.best}`] : [])].join(' · '));
  io.out(METERS.map((m) => `${theme.meters[m].label} ${s.meters[m]}`).join('   '));
  if (s.over && s.end) {
    for (const line of overLines(theme, sch.state)) io.out(line);
    io.out(`  [n] ${lex.next}   [c] ${lex.chronicle}   [q] quit`);
    return auto ? 'n' : ask(io);
  }
  const v = sch.state.reign.current!;
  const tag = storyTag(theme, sch, v, s.visitor!);
  io.out(`${tag ? `${tag}: ` : ''}${v.name} (${v.look})${v.written ? '' : ' [book]'}`);
  io.out(v.kind === 'news' ? v.request : `“${v.request}”`);
  const labels = (ms: readonly MeterId[]) => (ms.length ? ` · ${ms.map((m) => theme.meters[m].label.toLowerCase()).join(', ')}` : '');
  const view = s.visitor!;
  io.out(v.kind === 'news' ? `  [a] ${lex.carry}   [c] ${lex.chronicle}   [q] quit` : `  [a] ${lex.approve}${labels(view.approve)}   [r] ${lex.refuse}${labels(view.refuse)}   [c] ${lex.chronicle}   [q] quit`);
  if (!auto) return ask(io);
  if (auto.pace > 0) await new Promise((done) => setTimeout(done, auto.pace));
  return rng() < 0.5 ? 'a' : 'r';
}

const median = (xs: readonly number[]): number => {
  const s = [...xs].sort((a, b) => a - b);
  const mid = s.length >> 1;
  return s.length % 2 ? s[mid]! : Math.round((s[mid - 1]! + s[mid]!) / 2);
};

/** For each kind called: how the calls went, and the medians of those answered (first token, total,
 * tokens); then how often, and how long, the player waited. */
export function timingSummary(calls: readonly ModelCall[], waits: readonly number[]): string[] {
  const lines: string[] = [];
  for (const kind of REQUEST_KINDS) {
    const of = calls.filter((c) => c.kind === kind);
    if (!of.length) continue;
    const results = (['answered', 'stalled', 'aborted', 'failed'] as const).flatMap((r) => {
      const n = of.filter((c) => c.result === r).length;
      return n ? [`${n} ${r}`] : [];
    });
    const answered = of.filter((c) => c.result === 'answered');
    const firsts = answered.flatMap((c) => (c.firstMs === null ? [] : [c.firstMs]));
    const tokens = answered.flatMap((c) => (c.tokens === null ? [] : [c.tokens]));
    const medians = answered.length
      ? `; median first token ${firsts.length ? `${median(firsts)} ms` : 'none'}, total ${median(answered.map((c) => c.totalMs))} ms${tokens.length ? `, ${median(tokens)} tokens` : ''}`
      : '';
    lines.push(`${kind}: ${of.length} ${of.length === 1 ? 'call' : 'calls'} (${results.join(', ')})${medians}`);
  }
  lines.push(waits.length ? `waited ${waits.length} ${waits.length === 1 ? 'time' : 'times'}: median ${median(waits)} ms, longest ${Math.max(...waits)} ms` : 'never waited');
  return lines;
}

async function ask(io: PlayIo): Promise<string> {
  return ((await io.ask?.('> ')) ?? 'q').trim().toLowerCase().charAt(0) || '?';
}

/** How a reign that ended compares with those before it on the major story. */
function legacyText(theme: Theme, l: Legacy | null): string | null {
  if (!l) return null;
  const words = theme.lexicon.major;
  return l.kind === 'furthest' ? fill(words.furthest, { title: l.title }) : fill(words.behind, { nth: ordinal(l.reign), chapter: l.chapter ?? words.last });
}

/** A reign that is over: how it ended, and how it compares with those before on the major story. */
export function overLines(theme: Theme, state: RealmState): string[] {
  const lex = theme.lexicon;
  const s = stateView(state, theme, { id: theme.id, hash: '' }, 0);
  const legacy = legacyText(theme, s.legacy);
  return [`${lex.over.tag} ${lex.over.who}`, fill(lex.over.text, { end: s.end ? endText(theme, s.end) : '', nth: ordinal(s.reign), days: s.day }).trim(), ...(legacy ? [legacy] : [])];
}

/** What an answer did to the major story. */
function stepText(theme: Theme, step: MajorStep): string {
  const lex = theme.lexicon;
  if (step.kind === 'complete') return `◆ ${fill(lex.major.complete, { title: step.title, epithet: step.epithet })}`;
  const n = numeral(step.numeral, lex.rulers_numeral);
  if (step.kind === 'won') return `◆ ${fill(lex.major.won, { title: step.title, numeral: n, chapter: step.chapter })}`;
  if (step.kind === 'setback') return `${fill(lex.major.setback, { title: step.title, chapter: step.chapter })} (${step.won}/${step.needed})`;
  return fill(lex.major.chapter_now, { numeral: n, chapter: step.chapter, won: step.won, needed: step.needed });
}

function storyTag(theme: Theme, sch: Scheduler, v: Visitor, view: VisitorView): string | null {
  const lex = theme.lexicon;
  if (v.kind === 'news') return lex.news_tag;
  if (view.major) {
    const title = view.major.title.toUpperCase();
    const at = view.major.chapter;
    return at ? fill(lex.major.story, { title, numeral: numeral(at.numeral, lex.rulers_numeral), chapter: at.title.toUpperCase() }) : fill(lex.major.finale, { title });
  }
  const title = (v.kind === 'seed' ? v.title : sch.state.world.stories.find((s) => s.id === v.storyId)?.title)?.toUpperCase();
  if (!title) return null;
  if (v.kind === 'seed') return fill(lex.story.seed, { title });
  if (v.kind === 'echo') return fill(lex.story.echo, { title });
  if (v.kind === 'story' && (v.part ?? 0) >= LIMITS.parts) return fill(lex.story.climax, { title });
  return v.kind === 'story' ? fill(lex.story.part, { title, part: v.part ?? 1, of: LIMITS.parts }) : null;
}

/** What came of the last answer: the meters it moved, the outcome (a finale's ending), what it did
 * to the major story, an item won and what it does, a meter saved, a choice turned back. */
export function outcomeLines(theme: Theme, state: RealmState): string[] {
  const { last, items } = stateView(state, theme, { id: theme.id, hash: '' }, 0);
  if (!last) return [];
  // A choice turned back moved nothing.
  const moved = last.reprieved ? [] : METERS.filter((m) => last.effect[m]).map((m) => `${theme.meters[m].label} ${last.effect[m]! > 0 ? '+' : ''}${last.effect[m]}`);
  const verdict = last.approved === null ? '' : last.approved ? theme.lexicon.verdict.approved : theme.lexicon.verdict.refused;
  const lines = [`${[verdict, ...moved].filter(Boolean).join(' · ')}${last.outcome ? `: ${last.outcome}` : ''}`];
  if (last.major) lines.push(stepText(theme, last.major));
  if (last.gift) {
    const item = items.filter((i) => i.name === last.gift).at(-1);
    lines.push(`◆ ${fill(theme.lexicon.won, { gift: last.gift })}${item ? `: ${item.effect}` : ''}`);
  }
  if (last.saved) lines.push(`◆ ${fill(theme.lexicon.saved, { item: last.saved.item, meter: theme.meters[last.saved.meter].label.toLowerCase() })}`);
  if (last.reprieved) lines.push(`◆ ${fill(theme.lexicon.reprieved, { item: last.reprieved.item })}`);
  return lines;
}

function showOutcome(theme: Theme, sch: Scheduler, v: Visitor, io: PlayIo): void {
  for (const line of outcomeLines(theme, sch.state)) io.out(line);
  if (v.kind === 'news') io.out('');
}

function showChronicle(theme: Theme, sch: Scheduler, io: PlayIo): void {
  const lex = theme.lexicon;
  const c = chronicleView(sch.state, theme);
  const words = lex.major;
  io.out(`${lex.chronicle} · ${lex.ruler} ${numeral(c.reign, lex.rulers_numeral)}`);
  if (c.major) {
    const m = c.major;
    io.out(fill(words.heading, { title: m.title.toUpperCase() }));
    m.chapters.forEach((ch, i) => {
      const at = { numeral: numeral(i + 1, lex.rulers_numeral), chapter: ch.title };
      io.out(`  ${ch.by !== null ? fill(words.chapter_won, { ...at, nth: ordinal(ch.by) }) : i === m.chapter ? fill(words.chapter_now, { ...at, won: m.won, needed: m.needed }) : fill(words.chapter_ahead, at)}`);
    });
    if (m.chapter >= m.chapters.length) io.out(`  ${words.finale_next}`);
    if (m.best) io.out(`  ${fill(words.best, { nth: ordinal(m.best.reign), won: m.best.won })}`);
  }
  if (c.majors.length) io.out(words.done_heading);
  for (const d of c.majors) io.out(`  • ${fill(words.done, { title: d.title, epithet: d.epithet, ending: d.ending === 'won' ? words.ending_won : words.ending_costly })}`);
  if (!c.stories.length) io.out(lex.no_stories);
  for (const s of c.stories) {
    const title = s.title.toUpperCase();
    io.out(s.resolved ? fill(lex.story.ended, { title }) : fill(lex.story.progress, { title, part: s.part, of: s.of }));
    io.out(`  ${s.premise}`);
    if (s.ending) io.out(`  ${fill(lex.ending, { text: s.ending })}`);
  }
  if (c.items.length) io.out(lex.items_heading);
  for (const i of c.items) io.out(`  ◆ ${i.name}: ${i.effect}${i.used ? ` (${lex.item_used})` : ''}`);
  if (c.facts.length) io.out(lex.facts_heading);
  for (const f of c.facts) io.out(`  • ${f}`);
}

/** `steward play` from the command line. */
export async function playCommand(args: readonly string[], env: NodeJS.ProcessEnv, io: PlayIo): Promise<number> {
  // The server's own reading of its settings, a bad one said and its default used.
  const said = (line: string) => io.out(line);
  const config = readConfig(env, { webRoot: '', log: { info: said, warn: said, error: said } });
  const opts: PlayOptions = {
    theme: config.theme,
    host: config.ollamaHost,
    model: config.model,
    stallMs: config.stallMs,
    queue: config.queue,
    numPredict: config.numPredict,
    keepAlive: config.keepAlive,
  };
  for (let i = 0; i < args.length; i++) {
    const [flag, value] = [args[i], args[i + 1]];
    if (flag === '--timings') {
      opts.timings = true;
      continue;
    }
    if (value === undefined || !['--theme', '--model', '--auto', '--pace', '--seed'].includes(flag ?? '')) {
      io.out(`usage: ${PLAY_USAGE}`);
      return 2;
    }
    i++;
    if (flag === '--theme') opts.theme = value;
    else if (flag === '--model') opts.model = value;
    else if (flag === '--auto') opts.auto = positive(value) ?? 0;
    else if (flag === '--pace') opts.paceMs = positive(value) ?? 0;
    else opts.seed = Number(value);
  }
  let rl: ReturnType<typeof createInterface> | null = null;
  if (opts.auto === undefined) {
    // Lines are read as they come and kept until asked for, so piped keys are not lost; the end
    // of the input is a quit.
    rl = createInterface({ input: process.stdin, terminal: false });
    const lines = rl[Symbol.asyncIterator]();
    io = {
      ...io,
      ask: async (prompt) => {
        process.stdout.write(prompt);
        const next = await lines.next();
        return next.done ? 'q' : next.value;
      },
    };
  }
  try {
    const s = await play(opts, io);
    const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;
    io.out(`${plural(s.decisions, 'decision', 'decisions')} over ${plural(s.reigns, 'reign', 'reigns')}: ${s.written} written by the model, ${s.book} from the book.`);
    if (opts.timings) for (const line of timingSummary(s.calls, s.waits)) io.out(line);
    return 0;
  } finally {
    rl?.close();
  }
}

function positive(v: string | undefined): number | undefined {
  const n = Number(v);
  return v !== undefined && v !== '' && Number.isInteger(n) && n > 0 ? n : undefined;
}
