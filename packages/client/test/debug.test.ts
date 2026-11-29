// The debug panel's lines: each part newest first and ten at most, whatever order the entries come
// in; what each line says; the parts when the server's entries are not in (yet, or at all); and the
// server's entries fetched from /api/debug with the token.

import type { DecisionEntry, ModelCallEntry } from '@steward/engine';
import { describe, expect, it } from 'vitest';
import { httpApi } from '../src/api.ts';
import { PANEL_ROWS, callRow, clockTime, debugPanel, decisionRow, pictureRow } from '../src/debug.ts';
import type { PictureSent } from '../src/display.ts';

/** 12:00:<s> today, on this machine's clock. */
const at = (s: number) => new Date(2026, 10, 27, 12, 0, s).getTime();

const callAt = (s: number, more: Partial<ModelCallEntry> = {}): ModelCallEntry => ({ at: at(s), kind: 'petition', result: 'answered', firstMs: 400 + s, totalMs: 3000 + s, tokens: 90, ...more });
const decisionAt = (s: number, more: Partial<DecisionEntry> = {}): DecisionEntry => ({ at: at(s), visitor: `v${s}`, approved: true, petitions: 2, ahead: 1, waiting: false, difficulty: 'normal', ...more });
const pictureAt = (s: number): PictureSent => ({ at: at(s), box: s % 2 ? 'bars' : 'portrait', bytes: 1000 + s, ms: 80 });

/** A shuffled copy, the same every run (for a list whose length 5 does not divide). */
const mixed = <T>(list: readonly T[]): T[] => list.map((v, i) => [(i * 5) % list.length, v] as const).sort(([a], [b]) => a - b).map(([, v]) => v);

describe('the debug panel', () => {
  it('shows each part newest first, and no more than ten lines', () => {
    const calls = mixed(Array.from({ length: 14 }, (_, i) => callAt(i)));
    expect(calls[0]!.at).not.toBe(at(13)); // not given newest first
    const [model] = debugPanel({ calls, decisions: [] }, []);
    expect(PANEL_ROWS).toBe(10);
    expect(model!.title).toBe('Model calls');
    expect(model!.rows).toHaveLength(10);
    expect(model!.rows.map((r) => r.slice(0, 8))).toEqual([13, 12, 11, 10, 9, 8, 7, 6, 5, 4].map((s) => clockTime(at(s))));
    expect(model!.rows.join('\n')).not.toContain('12:00:03');
  });

  it('keeps each part to itself: the server\'s calls and decisions, and the pictures this page sent', () => {
    const parts = debugPanel({ calls: [callAt(1)], decisions: [decisionAt(2), decisionAt(5), decisionAt(3)] }, Array.from({ length: 12 }, (_, i) => pictureAt(i)));
    expect(parts.map((p) => [p.title, p.rows.length])).toEqual([['Model calls', 1], ['Decisions', 3], ['Pictures sent', 10]]);
    expect(parts[1]!.rows.map((r) => r.split('  ')[1]!.split(' ')[0])).toEqual(['v5', 'v3', 'v2']);
    expect(parts[2]!.rows[0]).toBe('12:00:11  bars: 1011 bytes in 80 ms');
  });

  it('says what each entry was, in plain words', () => {
    expect(clockTime(at(5))).toBe('12:00:05');
    expect(callRow(callAt(5))).toBe('12:00:05  petition answered: first 405 ms, total 3005 ms, 90 tokens');
    expect(callRow(callAt(7, { kind: 'news', result: 'stalled', firstMs: null, totalMs: 10000, tokens: null }))).toBe('12:00:07  news stalled: no token, total 10000 ms');
    expect(decisionRow(decisionAt(6))).toBe('12:00:06  v6 approved: queue 3 (2 petitions, 1 ahead), waiting no, difficulty normal');
    expect(decisionRow(decisionAt(8, { approved: false, petitions: 0, ahead: 0, waiting: true, difficulty: 'hard' }))).toBe('12:00:08  v8 refused: queue 0 (0 petitions, 0 ahead), waiting yes, difficulty hard');
    expect(decisionRow(decisionAt(9, { approved: null }))).toContain('v9 carried on:');
    expect(pictureRow(pictureAt(4))).toBe('12:00:04  portrait: 1004 bytes in 80 ms');
  });

  it('says so when there is nothing yet, or the server\'s entries could not be fetched', () => {
    const rows = (parts: ReturnType<typeof debugPanel>) => parts.map((p) => p.rows);
    expect(rows(debugPanel({ calls: [], decisions: [] }, []))).toEqual([['none yet'], ['none yet'], ['none yet (only the glasses are sent pictures)']]);
    expect(rows(debugPanel(null, []))).toEqual([['fetching…'], ['fetching…'], ['none yet (only the glasses are sent pictures)']]);
    const failed = debugPanel(null, [pictureAt(1)], 'wrong or missing token');
    expect(rows(failed)).toEqual([['could not fetch: wrong or missing token'], ['could not fetch: wrong or missing token'], ['12:00:01  bars: 1001 bytes in 80 ms']]);
  });

  it('gets the server\'s entries from /api/debug, with the token', async () => {
    const asked: { url: string; headers: Record<string, string> }[] = [];
    const fetch = (async (input: RequestInfo | URL, init: RequestInit = {}) => {
      asked.push({ url: String(input), headers: init.headers as Record<string, string> });
      return new Response(JSON.stringify({ calls: [callAt(1)], decisions: [] }), { status: 200 });
    }) as typeof globalThis.fetch;
    const entries = await httpApi('http://host:8090', 's3cret', { fetch }).debug();
    expect(entries.calls).toEqual([callAt(1)]);
    expect(asked).toEqual([{ url: 'http://host:8090/api/debug', headers: { Authorization: 'Bearer s3cret' } }]);
  });
});
