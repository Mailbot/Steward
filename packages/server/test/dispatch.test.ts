// What a session is doing, said plainly: each tool in a few words with its detail, a command by its
// program and subcommand alone (never its arguments), Claude's own plan, and a reply in brief.

import { describe, expect, it } from 'vitest';
import { activityOf, clip, commandHead, newsOf, planOf, stepDoing, summarize } from '../src/index.ts';

describe('what a tool is doing', () => {
  it('names the command, the file, or what it looks for', () => {
    expect(activityOf('Bash', { command: 'npm test -- work' })).toBe('running npm test');
    expect(activityOf('Edit', { file_path: '/home/me/site/src/menu.ts' })).toBe('changing menu.ts');
    expect(activityOf('Write', { file_path: 'C:\\code\\notes.md' })).toBe('writing notes.md');
    expect(activityOf('Read', { file_path: '/home/me/site/src/app.ts' })).toBe('reading app.ts');
    expect(activityOf('Grep', { pattern: 'freshTheme' })).toBe('searching for freshTheme');
    expect(activityOf('WebFetch', { url: 'https://docs.example.com/hooks?x=1' })).toBe('reading docs.example.com');
    expect(activityOf('WebSearch', { query: 'even realities g2 display resolution' })).toBe('searching the web for even realities g2…');
    expect(activityOf('Task', { description: 'Find the flaky test' })).toBe('sending a helper to find the flaky test');
    expect(activityOf('Grep', {})).toBe('searching the code');
    expect(activityOf('mcp__server__tool', {})).toBe('working');
  });

  it('shows a command by its program and subcommand alone, so nothing secret on its line shows', () => {
    expect(commandHead('cd /home/me/site && npm run build')).toBe('npm run');
    expect(commandHead('git status')).toBe('git status');
    expect(commandHead('API_KEY=abc123 node server.js --port 80')).toBe('node');
    expect(commandHead('curl -H "Authorization: Bearer s3cret" https://x.test')).toBe('curl');
    expect(commandHead('curl https://x.test/?token=s3cret')).toBe('curl');
    expect(commandHead('/usr/bin/python3 -m pytest')).toBe('python3');
    expect(commandHead('')).toBe('');
    expect(activityOf('Bash', { command: '$(echo hi)' })).toBe('running a command');
  });

  it('says everyday commands in plain words, shell and PowerShell alike', () => {
    expect(activityOf('Bash', { command: 'cat src/menu.ts' })).toBe('reading files');
    expect(activityOf('Bash', { command: 'cd site && grep -rn "price" src | head' })).toBe('searching the code');
    expect(activityOf('Bash', { command: 'find . -name "*.ts"' })).toBe('looking through the files');
    expect(activityOf('Bash', { command: 'for f in *.md; do wc -l $f; done' })).toBe('running a few commands');
    expect(activityOf('PowerShell', { command: 'Get-ChildItem -Recurse src' })).toBe('looking through the files');
    expect(activityOf('PowerShell', { command: 'npm run build' })).toBe('running npm run');
  });

  it('reports the step of the plan under way, and what is happening this moment', () => {
    const plan = { done: 2, total: 5, step: 'Fix the menu' };
    expect(newsOf('running npm test', plan, 'Fixing the menu')).toBe('step 3 of 5, fixing the menu (running npm test)');
    expect(newsOf('making a plan', plan, 'Fixing the menu')).toBe('step 3 of 5, fixing the menu');
    expect(newsOf('reading files', plan)).toBe('step 3 of 5, fix the menu (reading files)');
    expect(newsOf('changing README.md', { done: 1, total: 2, step: 'README badges.' })).toBe('step 2 of 2, README badges (changing README.md)');
    expect(newsOf('changing menu.ts', { done: 4, total: 4, step: '' })).toBe('4 of 4 steps done (changing menu.ts)');
    expect(newsOf('running npm test', null)).toBe('running npm test');
    expect(newsOf('', null)).toBe('working');
  });

  it('takes the step under way in the words Claude says it is doing it', () => {
    const todos = [
      { content: 'Write the menu', activeForm: 'Writing the menu', status: 'completed' },
      { content: 'Fix the tests', activeForm: 'Fixing the tests', status: 'in_progress' },
      { content: 'Deploy', status: 'pending' },
    ];
    expect(stepDoing({ todos })).toBe('Fixing the tests');
    expect(stepDoing({ todos: todos.map((t) => ({ ...t, status: t.status === 'in_progress' ? 'completed' : t.status })) })).toBe('Deploy');
    expect(stepDoing({ todos: todos.map((t) => ({ ...t, status: 'completed' })) })).toBe('');
    expect(stepDoing({})).toBe('');
  });
});

describe("Claude's plan", () => {
  it('is the steps done, all the steps, and the one under way (else the next)', () => {
    const todos = [
      { content: 'Read the code', status: 'completed', activeForm: 'Reading the code' },
      { content: 'Fix the Steward lines', status: 'in_progress', activeForm: 'Fixing the Steward lines' },
      { content: 'Run the tests', status: 'pending', activeForm: 'Running the tests' },
    ];
    expect(planOf({ todos })).toEqual({ done: 1, total: 3, step: 'Fix the Steward lines' });
    expect(planOf({ todos: todos.map((t) => ({ ...t, status: t.status === 'in_progress' ? 'pending' : t.status })) })).toEqual({ done: 1, total: 3, step: 'Fix the Steward lines' });
    expect(planOf({ todos: todos.map((t) => ({ ...t, status: 'completed' })) })).toEqual({ done: 3, total: 3, step: '' });
    expect(planOf({ todos: [] })).toBeNull();
    expect(planOf({})).toBeNull();
  });
});

describe('a reply in brief', () => {
  it('is its first sentence and its list, with markdown and code left out', () => {
    const reply = [
      '## Done',
      'I fixed the **Steward lines** so they name the project. Two other things changed too.',
      '',
      '- The appointment reads `Bartholomew is appointed Steward for Thrones-G2.`',
      '- Two flaky tests are steady again',
      '1. All [662 tests](https://x.test) pass',
      '```ts',
      'const x = 1;',
      '```',
    ].join('\n');
    expect(summarize(reply)).toEqual({
      summary: 'I fixed the Steward lines so they name the project.',
      points: ['The appointment reads Bartholomew is appointed Steward for Thrones-G2.', 'Two flaky tests are steady again', 'All 662 tests pass'],
    });
  });

  it('falls back on its sentences when it has no list, and copes with nothing at all', () => {
    expect(summarize('The site is built. Every page loads. The tests pass!')).toEqual({ summary: 'The site is built.', points: ['Every page loads.', 'The tests pass!'] });
    expect(summarize('')).toEqual({ summary: '', points: [] });
    expect(clip('the steward lines name the project', 20)).toBe('the steward lines…');
  });
});
