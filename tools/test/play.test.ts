// steward play: answers a model streaming its answer, falls back to the book when the model fails
// or stalls, and never waits longer than the stall limit. The major story shows: the herald, the
// chapter on its visitors, each step, the finale, and a reign's end compared. For a measured run:
// the server's knobs read from the environment, the model and decision lines with --timings and
// the summary after them, and --pace between its own answers.

import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, expect, it } from 'vitest';
import { decide, finaleVisitor, newRealm, succeed, takeOutline, type RealmState } from '@steward/engine';
import { findTheme, outcomeLines, overLines, play, playCommand, timingSummary, type PlayOptions } from '../src/play.ts';

/** A stand-in for the model on a random port. */
async function fakeModel(handle: Parameters<typeof createServer>[1]): Promise<{ host: string; server: Server; bodies: unknown[] }> {
  const bodies: unknown[] = [];
  const server = createServer((req, res) => {
    let body = '';
    req.on('data', (c) => (body += c));
    req.on('end', () => {
      bodies.push(JSON.parse(body || 'null'));
      handle!(req, res);
    });
  });
  await new Promise<void>((done) => server.listen(0, '127.0.0.1', done));
  return { host: `http://127.0.0.1:${(server.address() as AddressInfo).port}`, server, bodies };
}

const servers: Server[] = [];
afterEach(async () => {
  for (const s of servers.splice(0)) {
    s.closeAllConnections();
    await new Promise((done) => s.close(done));
  }
});

const options = (host: string, more: Partial<PlayOptions> = {}): PlayOptions => ({ theme: 'fantasy', host, model: 'test', stallMs: 300, auto: 3, seed: 5, ...more });
const petition = { name: 'Brother Tam', look: 'priest', request: 'Bless the well.', kind: 'mend_bridge', ifApproved: 'The well is blessed.', ifRefused: 'The well runs dry.' };

describe('steward play', () => {
  it('plays a model that streams its answer, a piece at a time', async () => {
    const model = await fakeModel((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      const text = JSON.stringify(petition);
      res.write(`${JSON.stringify({ message: { content: text.slice(0, 20) }, done: false })}\n`);
      res.end(`${JSON.stringify({ message: { content: text.slice(20) }, done: true })}\n`);
    });
    servers.push(model.server);
    const lines: string[] = [];
    const s = await play(options(model.host), { out: (l) => lines.push(l) });
    expect(s.decisions).toBe(3);
    expect(s.written).toBeGreaterThan(0);
    expect(lines.join('\n')).toContain('Brother Tam (priest)');
    const bodies = model.bodies as { messages: { role: string }[]; stream: boolean; format: { required: string[] } }[];
    expect(bodies[0]!.stream).toBe(true);
    expect(bodies[0]!.messages.map((m) => m.role)).toEqual(['system', 'user']);
    // A new story is asked for first; a petitioner's request asks for these fields alone.
    expect(bodies.map((b) => b.format.required)).toContainEqual(['name', 'look', 'request', 'kind', 'ifApproved', 'ifRefused']);
  });

  it('plays on with the book when the model answers an error', async () => {
    const model = await fakeModel((_req, res) => {
      res.writeHead(500);
      res.end('model not found');
    });
    servers.push(model.server);
    const lines: string[] = [];
    const s = await play(options(model.host), { out: (l) => lines.push(l) });
    expect(s).toMatchObject({ decisions: 3, written: 0, book: 3 });
    expect(lines.join('\n')).toContain('the model said 500');
  });

  it('gives up on a model that stops streaming, within the stall limit, and plays on with the book', async () => {
    const model = await fakeModel((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      res.write(`${JSON.stringify({ message: { content: '{"name":' }, done: false })}\n`);
    });
    servers.push(model.server);
    const lines: string[] = [];
    const started = Date.now();
    const s = await play(options(model.host, { stallMs: 200, auto: 1 }), { out: (l) => lines.push(l) });
    expect(s).toMatchObject({ decisions: 1, written: 0, book: 1 });
    expect(Date.now() - started).toBeLessThan(3000);
    // The first request in a fresh realm is for a new story.
    expect(lines.join('\n')).toContain('(no word from the model for 200 ms on a seed: playing on with the book)');
  });
});

describe('the major story in the terminal', () => {
  const fantasy = findTheme('fantasy');

  it('shows the herald\'s news, the chapter on its keystone, and each step on it, with no model at all', async () => {
    const model = await fakeModel((_req, res) => {
      res.writeHead(500);
      res.end('model not found');
    });
    servers.push(model.server);
    const lines: string[] = [];
    await play(options(model.host, { auto: 14 }), { out: (l) => lines.push(l) });
    const all = lines.join('\n');
    expect(all).toContain('NEWS FROM THE REALM: The Royal Herald (herald)');
    expect(all).toContain('The lake is lower this spring. Fishermen say they can see rooftops. So begins The Drowned Capital.');
    expect(all).toContain('THE DROWNED CAPITAL, I: TIDE-MAPS: Brother Ansel (priest)');
    expect(all).toMatch(/I\. Tide-Maps · 1 of 2 stories won|A setback in Tide-Maps: that story is lost\./);
    // The outlines asked for, which came to nothing, are summed up with the rest.
    expect(timingSummary([{ kind: 'major', result: 'failed', firstMs: null, totalMs: 9, tokens: null }], [])).toEqual(['major: 1 call (1 failed)', 'never waited']);
  });

  it('shows the finale: its ending, the line that completes it, and the relic won', () => {
    let s: RealmState = takeOutline(takeOutline(newRealm(), null, fantasy), null, fantasy);
    const m = s.world.major!;
    Object.assign(m, { begun: 1, chapter: 5, winners: [1, 1, 1, 1, 1], reached: [{ reign: 1, chapter: 6 }] });
    s.reign.current = { id: 'vF', ...finaleVisitor(m, 'second_wind') };
    s = decide(s, false, fantasy).state;
    expect(outcomeLines(fantasy, s)).toEqual([
      // D10 refused, at a climax's stakes: power +1 and magic -2, half as much again.
      'REFUSED · Army +2 · Magic -3: The bells ring, cracked and slow. The crown is yours, and the lake will want paying for it.',
      '◆ The Drowned Capital is finished. Your line: the Bell-Raisers.',
      '◆ Won for the crown: The Drowned Crown: once a reign, undoes a blunder that would lose you the throne',
    ]);
  });

  it('ends a reign with how it compares on the major story', () => {
    let s: RealmState = takeOutline(takeOutline(newRealm(), null, fantasy), null, fantasy);
    Object.assign(s.world.major!, { begun: 1, chapter: 2, winners: [1, 1], reached: [{ reign: 1, chapter: 3 }] });
    s = succeed(s, fantasy);
    Object.assign(s.reign, { over: true, end: { meter: 'magic', edge: 'full' }, legacy: { kind: 'behind', reign: 1, chapter: 'Other Claimants' }, day: 9 });
    expect(overLines(fantasy, s)).toEqual([
      'YOUR REIGN IS OVER',
      'Magic flooded the realm. Your throne grew legs and walked off into the hills, with you still sitting on it. The 2nd ruler reigned 9 days. The realm remembers.',
      'The 1st ruler got further. They reached Other Claimants.',
    ]);
  });
});

describe('a measured run', () => {
  const streamed = () =>
    fakeModel((_req, res) => {
      res.writeHead(200, { 'Content-Type': 'application/x-ndjson' });
      res.end(`${JSON.stringify({ message: { content: JSON.stringify(petition) }, done: true, eval_count: 42 })}\n`);
    });

  it('reads the server\'s knobs from the environment, and prints each call and decision with --timings', async () => {
    const model = await streamed();
    servers.push(model.server);
    const lines: string[] = [];
    const env = { OLLAMA_HOST: model.host, STEWARD_MODEL: 'test', STEWARD_NUM_PREDICT: 'petition=50', STEWARD_KEEP_ALIVE: '5m', STEWARD_QUEUE: 'lots' };
    expect(await playCommand(['--theme', 'fantasy', '--auto', '2', '--seed', '5', '--timings'], env, { out: (l) => lines.push(l) })).toBe(0);
    expect(model.bodies[0]).toMatchObject({ model: 'test', keep_alive: '5m' });
    expect(model.bodies).toContainEqual(expect.objectContaining({ options: expect.objectContaining({ num_predict: 50 }) }));
    expect(lines[0]).toBe('STEWARD_QUEUE=lots is not a whole number from 1 to 10; using 3');
    expect(lines).toContainEqual(expect.stringMatching(/^model petition answered: first token \d+ ms, total \d+ ms, 42 tokens$/));
    expect(lines).toContainEqual(expect.stringMatching(/^decision v\d+ (approved|refused); queue \d+ \(\d+ petitions, \d+ ahead\); waiting: (yes|no)$/));
    expect(lines).toContainEqual(expect.stringMatching(/^petition: \d+ calls? \(\d+ answered[^)]*\); median first token \d+ ms, total \d+ ms, 42 tokens$/));
    expect(lines[lines.length - 1]).toMatch(/^waited \d+ times?: median \d+ ms, longest \d+ ms$|^never waited$/);
  });

  it('prints no timings without --timings, and refuses a flag it does not know', async () => {
    const model = await streamed();
    servers.push(model.server);
    const lines: string[] = [];
    expect(await playCommand(['--auto', '1', '--seed', '5'], { OLLAMA_HOST: model.host }, { out: (l) => lines.push(l) })).toBe(0);
    expect(lines.filter((l) => /^(model|decision) /.test(l))).toEqual([]);
    expect(await playCommand(['--fast'], {}, { out: (l) => lines.push(l) })).toBe(2);
    expect(lines[lines.length - 1]).toContain('usage: steward play');
  });

  it('waits --pace before each of its own answers, as a player reading would', async () => {
    const model = await fakeModel((_req, res) => {
      res.writeHead(500);
      res.end('model not found');
    });
    servers.push(model.server);
    const started = Date.now();
    const s = await play(options(model.host, { auto: 3, paceMs: 150 }), { out: () => {} });
    expect(s.decisions).toBe(3);
    expect(Date.now() - started).toBeGreaterThanOrEqual(3 * 150 - 10);
  });

  it('sums up the calls of each kind, and the waits', () => {
    const call = (kind: 'petition' | 'news', result: 'answered' | 'stalled' | 'failed', firstMs: number | null, totalMs: number, tokens: number | null) => ({ kind, result, firstMs, totalMs, tokens });
    const calls = [
      call('petition', 'answered', 1500, 8000, 100),
      call('news', 'failed', 900, 2000, null),
      call('petition', 'stalled', null, 10000, null),
      call('petition', 'answered', 8400, 15700, 120),
      call('petition', 'answered', 1400, 7000, 110),
    ];
    expect(timingSummary(calls, [2000, 8000, 3000, 5000])).toEqual([
      'petition: 4 calls (3 answered, 1 stalled); median first token 1500 ms, total 8000 ms, 110 tokens',
      'news: 1 call (1 failed)',
      'waited 4 times: median 4000 ms, longest 8000 ms',
    ]);
    expect(timingSummary([], [])).toEqual(['never waited']);
  });
});
