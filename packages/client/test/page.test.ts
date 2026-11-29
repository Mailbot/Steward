// The phone page and its script agree: every id on the page is used once, and every element the
// script looks up by id is on the page. What a session asks is a card, its Steward first; your
// sessions are cards too, each with what it is doing or what it reported; and the words on them are
// the glasses' own, said for the phone.

import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { askedFrom, lately, planWords, reportPoints, sessionDoing, sessionState, stewardName } from '../src/screens.ts';
import { announcement, report, session } from './helpers.ts';

const MIN = 60_000;

const root = join(import.meta.dirname, '..');
const page = readFileSync(join(root, 'index.html'), 'utf8');
const script = readFileSync(join(root, 'src', 'main.ts'), 'utf8');
const style = readFileSync(join(root, 'src', 'style.css'), 'utf8');
const ids = [...page.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]!);

/** The page's markup inside the element with this id (up to its closing tag, none nested alike). */
const inside = (id: string, tag: string) => {
  const start = page.indexOf(`id="${id}"`);
  return page.slice(start, page.indexOf(`</${tag}>`, start));
};

describe('the phone page', () => {
  it('uses each id once', () => {
    expect(ids.filter((id, i) => ids.indexOf(id) !== i)).toEqual([]);
  });

  it('has every element its script looks up', () => {
    const looked = new Set([...script.matchAll(/\$(?:<[^>]+>)?\('([^']+)'\)/g)].map((m) => m[1]!));
    expect(looked.size).toBeGreaterThan(10);
    expect([...looked].filter((id) => !ids.includes(id))).toEqual([]);
  });

  it('keeps the ids and test ids it has always had for what a session asks and your sessions', () => {
    for (const id of ['asked', 'asked-heading', 'asked-text', 'asked-options', 'sessions', 'session-list', 'no-sessions']) expect(ids).toContain(id);
    for (const testId of ['announcement', 'announcement-heading', 'announcement-text', 'announcement-options', 'sessions', 'sessions-list', 'sessions-none']) expect(page).toContain(`data-testid="${testId}"`);
  });

  it('shows what a session asks as a card: its Steward\'s face, what it is, who brings it and from where, then the label, the words and the answers', () => {
    const card = inside('asked', 'section');
    const order = ['asked-face', 'asked-heading', 'asked-steward', 'asked-from', 'asked-label', 'asked-text', 'asked-options'].map((id) => card.indexOf(`id="${id}"`));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // The face is a canvas drawn a pixel a cell, and shown crisp.
    expect(card).toMatch(/<canvas id="asked-face" class="face"/);
    expect(style).toMatch(/\.face \{[^}]*image-rendering: pixelated/);
  });

  it('shows every word of what a session asks, however long, with nothing cut or hidden', () => {
    expect(script).toMatch(/\$\('asked-text'\)\.textContent = `“\$\{a\.text\.trim\(\)\}”`/);
    const said = /\.asked \.said \{([^}]*)\}/.exec(style)![1]!;
    expect(said).not.toMatch(/max-height|overflow:|text-overflow|line-clamp/);
    expect(said).toMatch(/overflow-wrap: anywhere/);
  });

  it('says on the card who brings it, from where, and whether Claude waits on it', () => {
    expect(stewardName('First Officer', 'Vance')).toBe('First Officer Vance');
    expect(stewardName('', 'Vance')).toBe('Vance');
    expect(askedFrom(announcement())).toBe('from notes-app · Claude is waiting on you');
    expect(askedFrom(announcement({ kind: 'turn', blocking: false }))).toBe('from notes-app');
  });

  it('says on a session\'s card what it is doing, unmarked', () => {
    expect(sessionDoing(session())).toBe('running the tests');
    expect(sessionDoing(session({ activity: '' }))).toBe('working');
    expect(sessionDoing(session({ status: 'waiting' }))).toBe('waiting on you');
    expect(sessionDoing(session({ status: 'ended' }))).toBe('closed');
    expect(sessionDoing(session({ retired: true }))).toBe('moved on');
  });

  it('says on a session\'s card how it is now: at work and for how long, finished and when, or what else', () => {
    const now = 10 * MIN;
    expect(sessionState(session({ since: 6 * MIN }), now)).toBe('at work 4 min');
    expect(sessionState(session({ since: now - 65 * MIN }), now)).toBe('at work 1 h 5 min');
    expect(sessionState(session(), now)).toBe('at work');
    expect(sessionState(session({ status: 'waiting', report: report({ at: 8 * MIN }) }), now)).toBe('finished 2 min ago');
    expect(sessionState(session({ status: 'waiting', report: report({ at: now - 20_000, seen: true }) }), now)).toBe('finished just now');
    expect(sessionState(session({ status: 'asking' }), now)).toBe('asking you');
    expect(sessionState(session({ status: 'waiting' }), now)).toBe('waiting on you');
    expect(sessionState(session({ status: 'ended' }), now)).toBe('closed');
    expect(sessionState(session({ retired: true, report: report() }), now)).toBe('moved on');
  });

  it('says how far through Claude\'s plan it is, and what it did lately with how long ago', () => {
    expect(planWords({ done: 2, total: 7, step: 'Fix the Steward lines' })).toBe('Step 3 of 7');
    expect(planWords({ done: 7, total: 7, step: '' })).toBe('Step 7 of 7');
    const trail = [{ what: 'running npm test', at: 10 * MIN - 5000 }, { what: 'changing menu.ts', at: 8 * MIN }, { what: 'reading app.ts', at: 10 * MIN - 65 * MIN }];
    expect(lately(session({ trail }), 10 * MIN)).toEqual([['running npm test', 'just now'], ['changing menu.ts', '2 min ago'], ['reading app.ts', '1 h 5 min ago']]);
    // None told (a server from before trails): what it is doing.
    expect(lately(session(), 10 * MIN)).toEqual([['running the tests', '']]);
    expect(lately(session({ activity: '' }), 10 * MIN)).toEqual([]);
  });

  it('lists what it reported, its summary first unless it is one of its points', () => {
    expect(reportPoints(report())).toEqual(['The sign-up form checks email addresses.', 'Added 4 tests for it; all 58 pass.', 'Asks you: should a bad address block sign-up?']);
    expect(reportPoints(report({ summary: 'Added 4 tests for it; all 58 pass.' }))).toHaveLength(2);
    expect(reportPoints(report({ summary: '', points: [] }))).toEqual([]);
  });

  it('builds each card as the design has it: the plan with its bar, what it did lately, the report with Claude\'s whole reply folded away, and its buttons', () => {
    for (const words of ["Claude's plan", 'Lately', "Claude's whole reply", 'Open its court', 'Seen it', 'Playing', 'Done']) {
      expect([`'${words}'`, `"${words}"`].some((quoted) => script.includes(quoted)), words).toBe(true);
    }
    expect(script).toMatch(/element\('details', \{ className: 'reply' \}\)/);
    expect(script).toMatch(/game\.setAside\(s\.id\)/);
    expect(script).toMatch(/game\.openCourt\(s\.id\)/);
    // "Seen it" only while the report is unseen; "Open its court" but for the court open.
    expect(script).toMatch(/unseen \? \[button\('Seen it'/);
    expect(script).toMatch(/open \? \[\] : \[button\('Open its court'/);
    for (const rule of ['.session .bar', '.session .lately', '.session .points', '.session .reply', '.session .actions']) expect(style).toContain(rule);
  });
});
