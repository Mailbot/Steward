// steward balance: plays whole realms, ruler after ruler, through the game's own scheduler, and
// reports how the game plays out: how long reigns last early and late, what ends them, how many
// stories and items come, and how long a major story takes. Where `steward simulate` plays the
// book's petitioners alone, this plays everything: stories and their stakes, items won and kept,
// echoes, news and major stories.
//
// The model is a stand-in that answers at once, picking one of the kinds of request it is
// offered, so the numbers are the engine's and never the words'. With `--model none` nothing is
// ever written: the book's petitioners and the theme's own major story only.
//
// Three ways of answering:
//
//   random   approves or refuses at even odds, and serves a major story at even odds
//   careful  reads which meters each answer moves and which way, never how far: guesses 2
//            (3 at high stakes) and keeps the meters nearest the middle. Serves a major story
//            unless its guess says that ends the reign.
//   exact    knows the real amounts, items included, and keeps the meters nearest the middle.
//            Serves a major story unless that ends the reign.
//
// The same seed gives the same numbers.

import {
  DIFFICULTIES,
  DILEMMAS,
  FALLBACK_MS,
  METERS,
  METER_MAX,
  METER_MIN,
  METER_START,
  Scheduler,
  decide,
  newRealm,
  pickOne,
  seededRng,
  stakes,
  type Clock,
  type Difficulty,
  type ItemKind,
  type MeterId,
  type Meters,
  type RealmState,
  type Rng,
  type Theme,
  type Visitor,
  type WriteRequest,
  type Writer,
} from '@steward/engine';
import type { Output } from './check.ts';
import { findTheme } from './play.ts';
import { percentile } from './simulate.ts';

export const BALANCE_USAGE = 'steward balance [--realms <n>] [--days <n>] [--seed <n>] [--model instant|none] [--difficulty easy|normal|hard|all] [--theme <id or dir>]';

export const BALANCE_POLICIES = ['random', 'careful', 'exact'] as const;
export type BalancePolicy = (typeof BALANCE_POLICIES)[number];
export type ModelMode = 'instant' | 'none';

/** A realm is played for this many days, across however many rulers it takes. */
export const DEFAULT_DAYS = 300;
export const DEFAULT_REALMS = 40;
/** Reigns that begin after this day count as late: the realm has had time to win items. */
export const LATE = 150;

// --- the stand-in model -----------------------------------------------------------------------

/** The kind tokens a request offers. */
function offered(req: WriteRequest): string[] {
  const line = /"kind" is what [^:]*, one of: (.*)\.$/m.exec(req.user)?.[1];
  return line ? line.split('; ').map((k) => k.replace(/ \(.*$/, '')) : [];
}

/** A model that answers every request at once, with one of the kinds it is offered. */
export function instantWriter(rng: Rng): Writer {
  let n = 0;
  return {
    async write(req: WriteRequest): Promise<string> {
      n++;
      const kinds = offered(req);
      const kind = kinds.length ? pickOne(rng, kinds) : '';
      const side = () => (rng() < 0.5 ? 'approve' : 'refuse');
      const base = { name: `Visitor ${n}`, look: '', request: `A plea, number ${n}.`, kind, ifApproved: 'So it was.', ifRefused: 'So it was not.', remember: `Plea ${n}.` };
      switch (req.kind) {
        case 'major':
          return JSON.stringify({
            title: `Great Matter ${n}`,
            premise: 'A matter for many rulers.',
            opening: 'It began quietly.',
            chapters: [1, 2, 3, 4, 5].map((c) => ({ title: `Part ${c}`, brief: 'The matter goes on.', keystone: { name: `Keeper ${c}`, look: '', request: 'Will you help?', kind: pickOne(rng, kinds), serves: side() } })),
            finale: { name: 'The Last', look: '', request: 'Is it done?', kind: pickOne(rng, kinds), serves: side(), won: 'It ended well.', costly: 'It ended at a cost.' },
            epithet: 'the Patient',
            relic: { name: `Relic ${n}`, about: 'Kept from the matter.' },
          });
        case 'seed':
          return JSON.stringify({ ...base, title: `Tale ${n}`, premise: 'A tale begins.', people: [`Person ${n}`] });
        case 'story':
          return JSON.stringify({ ...base, gift: side(), giftName: `Gift ${n}`, giftAbout: 'A gift.', serves: side() });
        case 'echo':
          return JSON.stringify({ ...base, gift: rng() < 0.5 ? side() : 'none', giftName: `Gift ${n}`, giftAbout: 'A gift.' });
        case 'news':
          return JSON.stringify({ name: 'Crier', request: 'Something happened.' });
        default:
          return JSON.stringify(base);
      }
    },
  };
}

/** A model that never answers. */
const silentWriter: Writer = { write: async () => null };

/** Time that moves only when told to. */
class TestClock implements Clock {
  private t = 0;
  private timers: { at: number; f: () => void }[] = [];
  now(): number {
    return this.t;
  }
  after(ms: number, f: () => void): () => void {
    const timer = { at: this.t + ms, f };
    this.timers.push(timer);
    return () => {
      this.timers = this.timers.filter((x) => x !== timer);
    };
  }
  advance(ms: number): void {
    this.t += ms;
    const due = this.timers.filter((x) => x.at <= this.t).sort((a, b) => a.at - b.at);
    this.timers = this.timers.filter((x) => x.at > this.t);
    for (const timer of due) timer.f();
  }
}

// --- the players ------------------------------------------------------------------------------

/** How far the meters are from the middle; past an edge, furthest of all. */
function spread(m: Meters): number {
  if (METERS.some((k) => m[k] <= METER_MIN || m[k] >= METER_MAX)) return Infinity;
  return METERS.reduce((sum, k) => sum + (m[k] - METER_START) ** 2, 0);
}

/** The careful player's guess at the meters after an answer: each meter it touches moves 2 its
 * way, or 3 when more is at stake. */
function guess(meters: Meters, v: Visitor, approve: boolean): Meters {
  const step = stakes(v) >= 3 ? 3 : 2;
  const out = { ...meters };
  const effect = approve ? DILEMMAS[v.slot].approve : DILEMMAS[v.slot].refuse;
  for (const [k, d] of Object.entries(effect) as [MeterId, number][]) out[k] += Math.sign(d) * step;
  return out;
}

/** The answer `policy` gives the visitor before the ruler. */
export function choose(policy: BalancePolicy, s: RealmState, theme: Theme, coin: Rng): boolean {
  const v = s.reign.current!;
  if (v.kind === 'news') return true;
  const serves = v.serves ? v.serves === 'approve' : null;
  if (policy === 'random') return coin() < 0.5;
  const after = (approve: boolean) => (policy === 'exact' ? decide(s, approve, theme).state.reign : null);
  const score = (approve: boolean) => {
    if (policy === 'careful') return spread(guess(s.reign.meters, v, approve));
    const r = after(approve)!;
    return r.over ? Infinity : spread(r.meters);
  };
  const yes = score(true);
  const no = score(false);
  if (serves !== null && (serves ? yes : no) !== Infinity) return serves;
  return no < yes ? false : true;
}

// --- one realm --------------------------------------------------------------------------------

export interface ReignRecord {
  began: number;
  days: number;
  /** What ended it, as "wealth empty"; null for a reign still going when the realm stopped. */
  end: string | null;
  items: number;
}

export interface RealmRecord {
  reigns: ReignRecord[];
  storiesEnded: number;
  /** Day the herald announced each major story, and the day each was completed. */
  begun: number[];
  completed: { tick: number; ending: string }[];
  /** Keystones and other visitors met. */
  keystones: number;
  visitors: number;
}

const endOf = (s: RealmState) => (s.reign.end ? `${s.reign.end.meter} ${s.reign.end.edge}` : null);

/** One realm played for `days` days by `policy`. */
export async function playRealm(theme: Theme, policy: BalancePolicy, opts: { days: number; seed: number; model: ModelMode; difficulty: Difficulty; items?: readonly ItemKind[] }): Promise<RealmRecord> {
  const clock = new TestClock();
  const state = newRealm(opts.difficulty);
  // Items held from the first day, to measure what they are worth with everything else playing.
  state.world.items = (opts.items ?? []).map((kind, i) => ({ name: `Item ${i + 1}`, about: '', kind, tick: 0 }));
  const writer = opts.model === 'instant' ? instantWriter(seededRng(opts.seed * 7 + 3)) : silentWriter;
  const sch = new Scheduler({ theme, writer, clock, rng: seededRng(opts.seed), state });
  const coin = seededRng(opts.seed * 7 + 5);
  const rec: RealmRecord = { reigns: [], storiesEnded: 0, begun: [], completed: [], keystones: 0, visitors: 0 };
  let began = 0;
  let items = 0;
  sch.start();
  for (let guard = 0; guard < opts.days * 20; guard++) {
    await sch.idle();
    const s = sch.state;
    if (s.world.tick >= opts.days) break;
    if (s.reign.over) {
      rec.reigns.push({ began, days: s.reign.day, end: endOf(s), items });
      sch.succeed();
      began = sch.state.world.tick;
      items = sch.state.world.items.length;
      continue;
    }
    if (!s.reign.current) {
      clock.advance(FALLBACK_MS);
      continue;
    }
    if (s.reign.current.major?.as === 'keystone') rec.keystones++;
    rec.visitors++;
    const d = sch.decide(choose(policy, s, theme, coin));
    for (const e of d.events) {
      if (e.type === 'story-ended') rec.storiesEnded++;
      if (e.type === 'major-begun') rec.begun.push(d.state.world.tick);
      if (e.type === 'major-complete') rec.completed.push({ tick: d.state.world.tick, ending: e.ending });
    }
  }
  await sch.idle();
  sch.stop();
  const s = sch.state;
  if (!s.reign.over) rec.reigns.push({ began, days: s.reign.day, end: null, items });
  return rec;
}

// --- many realms ------------------------------------------------------------------------------

export interface BalanceResult {
  policy: BalancePolicy;
  difficulty: Difficulty;
  /** Reign lengths in days, of reigns that ended: all of them, those begun by day 30, and late. */
  all: [number, number, number];
  early: number;
  late: number;
  /** What ended reigns, most often first, as shares of 1. */
  ends: [string, number][];
  /** Per 100 days. */
  stories: number;
  /** Items held as a late reign begins (median). */
  lateItems: number;
  /** Major stories completed per realm (mean), and the days the first took from its herald. */
  majors: number;
  firstMajor: number | null;
  costly: number;
}

const mid = (xs: number[]) => (xs.length ? percentile([...xs].sort((a, b) => a - b), 50) : 0);

export async function balance(theme: Theme, policy: BalancePolicy, difficulty: Difficulty, opts: { realms: number; days: number; seed: number; model: ModelMode }): Promise<BalanceResult> {
  const recs = await Promise.all(Array.from({ length: opts.realms }, (_, i) => playRealm(theme, policy, { days: opts.days, seed: opts.seed + i * 101, model: opts.model, difficulty })));
  const ended = recs.flatMap((r) => r.reigns.filter((g) => g.end !== null));
  const sorted = ended.map((g) => g.days).sort((a, b) => a - b);
  const ends = new Map<string, number>();
  for (const g of ended) ends.set(g.end!, (ends.get(g.end!) ?? 0) + 1);
  const firsts = recs.filter((r) => r.completed.length && r.begun.length).map((r) => r.completed[0]!.tick - r.begun[0]!);
  const completed = recs.flatMap((r) => r.completed);
  return {
    policy,
    difficulty,
    all: sorted.length ? [percentile(sorted, 10), percentile(sorted, 50), percentile(sorted, 90)] : [0, 0, 0],
    early: mid(ended.filter((g) => g.began <= 30).map((g) => g.days)),
    late: mid(ended.filter((g) => g.began >= LATE).map((g) => g.days)),
    ends: [...ends].sort((a, b) => b[1] - a[1]).map(([k, n]) => [k, n / ended.length]),
    stories: (100 * recs.reduce((a, r) => a + r.storiesEnded, 0)) / (recs.length * opts.days),
    lateItems: mid(ended.filter((g) => g.began >= LATE).map((g) => g.items)),
    majors: completed.length / recs.length,
    firstMajor: firsts.length ? mid(firsts) : null,
    costly: completed.length ? completed.filter((c) => c.ending === 'costly').length / completed.length : 0,
  };
}

export function formatBalance(results: readonly BalanceResult[]): string[] {
  const head = ['difficulty', 'policy', 'reign 10/50/90', 'early', 'late', 'items', 'stories', 'majors', '1st major', 'ends (top 3)'];
  const pct = (x: number) => `${Math.round(100 * x)}%`;
  const rows = results.map((r) => [
    r.difficulty,
    r.policy,
    r.all.join('/'),
    String(r.early),
    String(r.late),
    String(r.lateItems),
    r.stories.toFixed(1),
    r.majors.toFixed(2),
    r.firstMajor === null ? '-' : String(r.firstMajor),
    r.ends.slice(0, 3).map(([k, n]) => `${k} ${pct(n)}`).join(', '),
  ]);
  const widths = head.map((h, i) => Math.max(h.length, ...rows.map((row) => row[i]!.length)));
  const line = (cells: string[]) => cells.map((c, i) => (i < 2 || i === cells.length - 1 ? c.padEnd(widths[i]!) : c.padStart(widths[i]!))).join('  ');
  return [line(head), ...rows.map(line)];
}

/** Runs the balance; the exit code: 0 done, 1 the theme does not load, 2 the command was wrong. */
export async function balanceCommand(args: readonly string[], out: Output): Promise<number> {
  let realms = DEFAULT_REALMS;
  let days = DEFAULT_DAYS;
  let seed = 1;
  let model: ModelMode = 'instant';
  let levels: readonly Difficulty[] = DIFFICULTIES;
  let theme = 'fantasy';
  for (let i = 0; i < args.length; i += 2) {
    const [flag, value] = [args[i], args[i + 1]];
    const n = Number(value);
    if (flag === '--theme' && value) theme = value;
    else if (flag === '--realms' && value && Number.isInteger(n) && n > 0) realms = n;
    else if (flag === '--days' && value && Number.isInteger(n) && n > 0) days = n;
    else if (flag === '--seed' && value && Number.isInteger(n)) seed = n;
    else if (flag === '--model' && (value === 'instant' || value === 'none')) model = value;
    else if (flag === '--difficulty' && value === 'all') levels = DIFFICULTIES;
    else if (flag === '--difficulty' && (DIFFICULTIES as readonly string[]).includes(value ?? '')) levels = [value as Difficulty];
    else {
      out.error(`${flag === undefined ? '' : `${flag}${value === undefined ? '' : ` ${value}`}: not understood\n`}usage: ${BALANCE_USAGE}`);
      return 2;
    }
  }
  let loaded: Theme;
  try {
    loaded = findTheme(theme);
  } catch (e) {
    out.error((e as Error).message);
    return 1;
  }
  const started = performance.now();
  const results: BalanceResult[] = [];
  for (const difficulty of levels) for (const policy of BALANCE_POLICIES) results.push(await balance(loaded, policy, difficulty, { realms, days, seed, model }));
  const secs = ((performance.now() - started) / 1000).toFixed(1);
  out.log(`${loaded.name} (${loaded.id}): ${realms} realms of ${days} days for each way of answering, model ${model}, seed ${seed}.`);
  out.log(`Reigns in days (early: begun by day 30; late: begun after day ${LATE}); items held as a late reign begins; stories ended per 100 days; major stories completed per realm, and days the first took from its herald.`);
  for (const l of formatBalance(results)) out.log(l);
  out.log(`(${secs} s)`);
  return 0;
}
