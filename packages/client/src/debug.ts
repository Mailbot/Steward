// The debug panel on the phone page: the latest model calls and decisions from the server
// (GET /api/debug), and the pictures this page sent to the glasses. Each part newest first, ten
// lines at most. The lines are made here, apart from the page, so they can be checked in tests.

import type { DebugEntries, DecisionEntry, ModelCallEntry } from '@steward/engine';
import type { PictureSent } from './display.ts';

/** Lines in each part of the panel. */
export const PANEL_ROWS = 10;

export interface PanelPart {
  title: string;
  rows: string[];
}

/** The time of day at `at`, as hh:mm:ss. */
export function clockTime(at: number): string {
  const d = new Date(at);
  return [d.getHours(), d.getMinutes(), d.getSeconds()].map((n) => String(n).padStart(2, '0')).join(':');
}

/** "12:00:05  petition answered: first 412 ms, total 3120 ms, 86 tokens". */
export function callRow(c: ModelCallEntry): string {
  const first = c.firstMs === null ? 'no token' : `first ${c.firstMs} ms`;
  const tokens = c.tokens === null ? '' : `, ${c.tokens} tokens`;
  return `${clockTime(c.at)}  ${c.kind} ${c.result}: ${first}, total ${c.totalMs} ms${tokens}`;
}

/** "12:00:06  v12 approved: queue 3 (2 petitions, 1 ahead), waiting no, difficulty normal". */
export function decisionRow(d: DecisionEntry): string {
  const what = d.approved === null ? 'carried on' : d.approved ? 'approved' : 'refused';
  return `${clockTime(d.at)}  ${d.visitor} ${what}: queue ${d.petitions + d.ahead} (${d.petitions} petitions, ${d.ahead} ahead), waiting ${d.waiting ? 'yes' : 'no'}, difficulty ${d.difficulty}`;
}

/** "12:00:06  bars: 1460 bytes in 85 ms". */
export function pictureRow(p: PictureSent): string {
  return `${clockTime(p.at)}  ${p.box}: ${p.bytes} bytes in ${p.ms} ms`;
}

/** The newest PANEL_ROWS of `list`, newest first (those at the same time in the order given). */
export function newest<T extends { at: number }>(list: readonly T[]): T[] {
  return [...list].sort((a, b) => b.at - a.at).slice(0, PANEL_ROWS);
}

function part<T extends { at: number }>(title: string, list: readonly T[], row: (e: T) => string, none: string): PanelPart {
  const rows = newest(list).map(row);
  return { title, rows: rows.length ? rows : [none] };
}

/** The panel's three parts. `server` is null until the server's entries come; `error` says why
 * they did not. */
export function debugPanel(server: DebugEntries | null, pictures: readonly PictureSent[], error: string | null = null): PanelPart[] {
  const missing = (title: string): PanelPart => ({ title, rows: [error ? `could not fetch: ${error}` : 'fetching…'] });
  return [
    server ? part('Model calls', server.calls, callRow, 'none yet') : missing('Model calls'),
    server ? part('Decisions', server.decisions, decisionRow, 'none yet') : missing('Decisions'),
    part('Pictures sent', pictures, pictureRow, 'none yet (only the glasses are sent pictures)'),
  ];
}
