// When a Steward reports to court, and what they say.

import { describe, expect, it } from 'vitest';
import type { WorkWords } from '@steward/engine';
import { REPORT_EVERY_MS, STEP_REPORT_MS, Work, type WorkHost } from '../src/index.ts';

const WORDS: WorkWords = {
  steward: 'Steward',
  front: 'YOUR STEWARDS',
  quiet: 'No one is at work.',
  audience: 'AN AUDIENCE',
  leave: 'LEAVE',
  report: 'THE STEWARD REPORTS',
  allow: 'Allow',
  deny: 'Deny',
  carry: 'Carry on',
  done: 'Done',
  ending: 'ends it',
  appointed: '{name} is appointed {steward} for {title}.',
  retired: '{name} has moved on.',
  completed: '{title} is done after {days} days.',
  news: 'Word from {steward} {name}: {activity}.',
};

function setUp() {
  let now = 1_000_000;
  const reports: { text: string; session: string }[] = [];
  const host: WorkHost = {
    now: () => now,
    activeTheme: () => 'fantasy',
    themes: () => ['fantasy'],
    realm: () => 'the realm',
    hasTheme: () => true,
    words: () => WORDS,
    stewards: () => ['Aldric'],
    looks: () => ['farmer'],
    face: () => [],
    crest: () => [],
    note: () => {},
    report: (_theme, _name, _look, text, session) => reports.push({ text, session }),
    complete: () => {},
    watching: () => false,
    changed: () => {},
  };
  const work = new Work(host);
  const hook = (event: string, more: Record<string, unknown> = {}) => work.hook({ hook_event_name: event, session_id: 's1', cwd: '/home/me/bakery-site', ...more });
  const tool = (tool_name: string, tool_input: unknown) => hook('PostToolUse', { tool_name, tool_input });
  const plan = (doing: number, total = 3) =>
    tool('TodoWrite', {
      todos: Array.from({ length: total }, (_, i) => ({
        content: `Step ${i + 1}`,
        activeForm: `Doing step ${i + 1}`,
        status: i < doing ? 'completed' : i === doing ? 'in_progress' : 'pending',
      })),
    });
  return { reports, hook, tool, plan, wait: (ms: number) => (now += ms) };
}

describe('Steward reports', () => {
  it('come from their session: the appointment first, then the work every few minutes', async () => {
    const t = setUp();
    await t.hook('UserPromptSubmit', { prompt: 'Build the bakery site' });
    expect(t.reports).toEqual([{ text: 'Aldric is appointed Steward for bakery-site.', session: 's1' }]);
    await t.tool('Bash', { command: 'npm test' });
    t.wait(REPORT_EVERY_MS - 1);
    await t.tool('Bash', { command: 'npm test' });
    expect(t.reports).toHaveLength(1);
    t.wait(1);
    await t.tool('Bash', { command: 'npm test' });
    expect(t.reports[1]).toEqual({ text: 'Word from Steward Aldric: running npm test.', session: 's1' });
  });

  it('come when a step of the plan begins, though not twice in quick succession', async () => {
    const t = setUp();
    await t.hook('UserPromptSubmit', { prompt: 'Build the bakery site' });
    t.wait(STEP_REPORT_MS);
    await t.plan(0);
    expect(t.reports.at(-1)!.text).toBe('Word from Steward Aldric: step 1 of 3, doing step 1.');
    // The next step begins too soon after: it waits, and is told once the time has passed.
    t.wait(1000);
    await t.plan(1);
    expect(t.reports).toHaveLength(2);
    t.wait(STEP_REPORT_MS);
    await t.tool('Bash', { command: 'cat menu.ts' });
    expect(t.reports.at(-1)!.text).toBe('Word from Steward Aldric: step 2 of 3, doing step 2 (reading files).');
    // Nothing new: no report until the time is up.
    t.wait(STEP_REPORT_MS);
    await t.tool('Bash', { command: 'npm test' });
    expect(t.reports).toHaveLength(3);
    t.wait(STEP_REPORT_MS);
    await t.plan(3);
    expect(t.reports.at(-1)!.text).toBe('Word from Steward Aldric: 3 of 3 steps done.');
  });

  it('stop when a newer Steward takes over the realm', async () => {
    const t = setUp();
    await t.hook('UserPromptSubmit', { prompt: 'Build the bakery site' });
    await t.hook('UserPromptSubmit', { session_id: 's2', cwd: '/home/me/notes', prompt: 'Tidy the notes' });
    expect(t.reports.map((r) => r.session)).toEqual(['s1', 's2']);
    t.wait(REPORT_EVERY_MS);
    await t.tool('Bash', { command: 'npm test' });
    expect(t.reports).toHaveLength(2);
  });
});
