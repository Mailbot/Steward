// Your Claude Code sessions, over real HTTP as their hooks send them: a prompt names a session and
// appoints its Steward, whom a newer session in the same theme retires; what a tool does shows as
// plain words; a question is held until it is answered here and the answer goes back as Claude
// Code takes it, or is left to the keyboard (sent back, left too long, or nobody watching); leave
// to use a tool is granted or refused; the end of a turn is told without holding anything up, and
// "the work is done" ends the reign; no answer is taken in the game while a session needs you; a
// court opens on a session's theme; and hooks need the token like everything else. With speech
// written down: a question answered in your own words, and the end of a turn held while you play,
// so your words become Claude's next instruction.

import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { seededRng } from '@steward/engine';
import { FileStore, Game, SAID_MOST, ThemeLibrary, activityOf, createApp, hookSettings, leaveText, listen, lookFor, memoryLogger, stewardFor, type Host, type Transcriber } from '../src/index.ts';
import { ScriptWriter } from '../../engine/test/helpers.ts';
import { THEMES_DIR, cleanUp, tempDir } from './helpers.ts';

const TOKEN = 'work-token';
const running: { game: Game; host: Host }[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) {
    await r.game.close();
    await r.host.close(100);
  }
  cleanUp();
});

/** Speech written down (the words are the client's to send; this only says it can be done). */
const EAR: Transcriber = { transcribe: async () => 'words' };

async function start(holdMs = 5000, transcriber: Transcriber | null = null) {
  const dir = tempDir('work');
  const library = new ThemeLibrary({ builtIn: THEMES_DIR, custom: null });
  library.scan();
  const log = memoryLogger();
  const game = await Game.start({ library, store: new FileStore(join(dir, 'realms')), writer: new ScriptWriter(() => null), log, rng: seededRng(1), holdMs, transcriber }, 'fantasy');
  await game.idle();
  const host = await listen(createApp({ game, log, token: TOKEN, webRoot: null }), { port: 0, host: '127.0.0.1', log });
  running.push({ game, host });
  const call = async (method: string, path: string, body?: unknown, token: string | null = TOKEN) => {
    const res = await fetch(`http://127.0.0.1:${host.port}${path}`, {
      method,
      headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    return { status: res.status, json: (await res.json()) as any };
  };
  const hook = (event: string, session: string, more: Record<string, unknown> = {}) =>
    call('POST', '/api/hook', { hook_event_name: event, session_id: session, cwd: '/home/me/bakery-site', ...more });
  const state = async () => (await call('GET', '/api/state')).json;
  return { game, call, hook, state, port: host.port };
}

const question = {
  questions: [{ question: 'Which framework?', header: 'Framework', multiSelect: false, options: [{ label: 'React', description: 'Popular' }, { label: 'Svelte', description: 'Small' }] }],
};

/** Resolves once `ok` holds, or after two seconds. */
async function soon(ok: () => Promise<boolean>): Promise<void> {
  for (let i = 0; i < 100 && !(await ok()); i++) await new Promise((r) => setTimeout(r, 20));
}

describe('a session', () => {
  it('is named by its first prompt, and given a Steward from its theme, whom the realm remembers', async () => {
    const t = await start();
    await t.hook('SessionStart', 's1', { source: 'startup' });
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build a website for the bakery\nwith a menu page' });
    const { work } = await t.state();
    const steward = stewardFor('s1', ['Aldric', 'Mirelle', 'Osric', 'Tamsin', 'Godric', 'Hesper', 'Bartholomew', 'Wynn']);
    expect(work.sessions).toEqual([expect.objectContaining({ id: 's1', project: 'bakery-site', title: 'Build a website for the bakery', theme: 'fantasy', status: 'working', steward, retired: false })]);
    expect(work.court).toBe('s1');
    const facts = (await t.call('GET', '/api/chronicle')).json.facts as string[];
    // Named for its project, not for what was asked (a prompt is no name).
    expect(facts).toContain(`${steward} is appointed Steward for bakery-site.`);
  });

  it('takes a theme no other session at work is in, the one played first, and the game follows it', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    await t.hook('UserPromptSubmit', 's2', { prompt: 'Fix the login page', cwd: '/home/me/shop' });
    await t.hook('UserPromptSubmit', 's3', { prompt: 'Tidy the docs', cwd: '/home/me/docs' });
    await t.hook('UserPromptSubmit', 's4', { prompt: 'Write the release notes', cwd: '/home/me/notes' });
    await t.hook('UserPromptSubmit', 's5', { prompt: 'Plan the launch', cwd: '/home/me/launch' });
    await t.game.idle();
    const { work, theme } = await t.state();
    const themeOf = (id: string) => work.sessions.find((s: any) => s.id === id);
    const ids = ['s1', 's2', 's3', 's4', 's5'];
    expect(ids.map((id) => themeOf(id).theme)).toEqual(['fantasy', 'ashen', 'crawl', 'neon', 'starship']);
    expect(ids.map((id) => themeOf(id).realm)).toEqual(['The Crooked Crown', 'The Ashen Throne', 'Dungeon Crawler World', 'Neon District', 'Tiny Bridge']);
    expect(work.sessions.every((s: any) => !s.retired)).toBe(true);
    expect([work.court, theme.id]).toEqual(['s5', 'starship']);
  });

  it('once every theme is taken, takes the one whose session has been quiet longest, and its Steward moves on', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    await new Promise((r) => setTimeout(r, 20));
    await t.hook('UserPromptSubmit', 's2', { prompt: 'Fix the login page', cwd: '/home/me/shop' });
    await new Promise((r) => setTimeout(r, 20));
    await t.hook('UserPromptSubmit', 's3', { prompt: 'Tidy the docs', cwd: '/home/me/docs' });
    await new Promise((r) => setTimeout(r, 20));
    await t.hook('UserPromptSubmit', 's4', { prompt: 'Write the release notes', cwd: '/home/me/notes' });
    await new Promise((r) => setTimeout(r, 20));
    await t.hook('UserPromptSubmit', 's5', { prompt: 'Plan the launch', cwd: '/home/me/launch' });
    await new Promise((r) => setTimeout(r, 20));
    await t.hook('PostToolUse', 's1', { tool_name: 'Read', tool_input: {} });
    await t.hook('UserPromptSubmit', 's6', { prompt: 'Answer the support mail', cwd: '/home/me/support' });
    const { work } = await t.state();
    const [quiet, newest] = ['s2', 's6'].map((id) => work.sessions.find((s: any) => s.id === id));
    expect(newest.theme).toBe(quiet.theme);
    expect(quiet.retired).toBe(true);
  });

  it('is brought by its Steward, in their own theme\'s words and face, whichever realm is played', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    await t.hook('UserPromptSubmit', 's2', { prompt: 'Fix the login page', cwd: '/home/me/shop' });
    await t.game.idle();
    const { work, theme } = await t.state();
    expect(theme.id).toBe('ashen');
    const fantasy = t.game.pack('fantasy')!;
    const look = lookFor('s1', fantasy.looks);
    const one = work.sessions.find((x: any) => x.id === 's1');
    expect(one).toMatchObject({ office: 'Steward', face: fantasy.art.portraits[look] });
    expect(one.face).toHaveLength(16);
    void t.hook('PermissionRequest', 's1', { tool_name: 'Bash', tool_input: { command: 'npm test' } });
    await new Promise((r) => setTimeout(r, 50));
    const asked = (await t.state()).work.announcement;
    expect(asked).toMatchObject({
      session: 's1',
      steward: one.steward,
      office: 'Steward',
      face: fantasy.art.portraits[look],
      crest: fantasy.art.chrome.emblem,
      kind: 'permission',
      heading: 'THE STEWARD ASKS YOUR LEAVE',
      label: '',
      text: 'Run: npm test',
      options: ['Grant leave', 'Refuse leave'],
      notes: ['', ''],
    });
    await t.call('POST', '/api/answer', { announcement: asked.id, choice: 'defer' });
  });

  it('reports to court in its Steward\'s own face', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    let s = await t.state();
    const name = `Steward ${s.work.sessions[0].steward}`;
    for (let i = 0; i < 6 && s.visitor?.name !== name; i++) {
      await t.call('POST', '/api/decide', { visitor: s.visitor.id, approve: true });
      await t.game.idle();
      s = await t.state();
    }
    expect(s.visitor).toMatchObject({ kind: 'news', name, look: lookFor('s1', t.game.pack('fantasy')!.looks), steward: 's1' });
  });

  it('carries a long command whole for reading, up to what the glasses can scroll', async () => {
    const t = await start();
    await t.state();
    const command = `rsync -av ./dist/ deploy@bakery.example:/var/www/menu/ ${'--exclude drafts '.repeat(20)}`.trim();
    void t.hook('PermissionRequest', 's1', { tool_name: 'Bash', tool_input: { command } });
    await new Promise((r) => setTimeout(r, 50));
    const asked = (await t.state()).work.announcement;
    expect(asked.text).toBe(`Run: ${command}`);
    const longer = 'x '.repeat(600);
    void t.hook('PermissionRequest', 's2', { tool_name: 'Bash', tool_input: { command: longer } });
    await t.call('POST', '/api/answer', { announcement: asked.id, choice: 'defer' });
    await new Promise((r) => setTimeout(r, 50));
    const cut = (await t.state()).work.announcement;
    expect(cut.text.length).toBeLessThanOrEqual(SAID_MOST);
    expect(cut.text.endsWith('…')).toBe(true);
    await t.call('POST', '/api/answer', { announcement: cut.id, choice: 'defer' });
  });

  it('says what it is doing in plain words, follows its plan, and keeps what it did lately', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    const todos = [
      { content: 'Make the menu page', status: 'completed', activeForm: 'Making the menu page' },
      { content: 'Run the tests', status: 'in_progress', activeForm: 'Running the tests' },
    ];
    await t.hook('PostToolUse', 's1', { tool_name: 'TodoWrite', tool_input: { todos } });
    await t.hook('PreToolUse', 's1', { tool_name: 'Bash', tool_input: { command: 'npm test' } });
    let one = (await t.state()).work.sessions[0];
    expect(one).toMatchObject({ activity: 'running npm test', plan: { done: 1, total: 2, step: 'Run the tests' } });
    expect(one.since).toBeGreaterThan(0);
    await t.hook('PostToolUse', 's1', { tool_name: 'Bash', tool_input: { command: 'npm test' } });
    await t.hook('PostToolUse', 's1', { tool_name: 'Edit', tool_input: { file_path: '/home/me/bakery-site/src/menu.ts' } });
    one = (await t.state()).work.sessions[0];
    expect(one.activity).toBe('changing menu.ts');
    expect(one.trail.map((x: any) => x.what)).toEqual(['changing menu.ts', 'running npm test', 'making a plan', 'thinking']);
    expect(activityOf('Grep', {})).toBe('searching the code');
    expect(leaveText('Bash', { command: 'rm -rf build' })).toBe('Run: rm -rf build');
  });

  it('reports what it did when it finishes, until you set the report aside or it starts again', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    await t.hook('PostToolUse', 's1', { tool_name: 'Write', tool_input: { file_path: '/home/me/bakery-site/menu.html' } });
    await t.hook('PostToolUse', 's1', { tool_name: 'Edit', tool_input: { file_path: '/home/me/bakery-site/menu.html' } });
    await t.hook('PostToolUse', 's1', { tool_name: 'Edit', tool_input: { file_path: '/home/me/bakery-site/style.css' } });
    // Nobody is watching, so nothing is announced: the report waits on the sessions.
    await t.hook('Stop', 's1', { last_assistant_message: 'The menu page is built.\n\n- A menu with prices\n- A gluten-free filter', stop_hook_active: false });
    const { work } = await t.state();
    expect(work.announcement).toBeNull();
    expect(work.sessions[0].report).toMatchObject({ took: expect.any(Number), files: 2, summary: 'The menu page is built.', points: ['A menu with prices', 'A gluten-free filter'], seen: false });
    expect(work.sessions[0].report.text).toContain('gluten-free');
    const seen = await t.call('POST', '/api/seen', { session: 's1' });
    expect(seen.json.work.sessions[0].report.seen).toBe(true);
    expect((await t.call('POST', '/api/seen', { session: 'nobody' })).status).toBe(404);
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Now the order form' });
    expect((await t.state()).work.sessions[0]).toMatchObject({ report: null, plan: null, trail: [{ what: 'thinking' }] });
  });
});

describe('a question', () => {
  it('is held until it is answered here, and the answer goes back as Claude Code takes it', async () => {
    const t = await start();
    const before = await t.state();
    const held = t.hook('PreToolUse', 's1', { tool_name: 'AskUserQuestion', tool_input: question });
    await new Promise((r) => setTimeout(r, 100));
    const asked = (await t.state()).work.announcement;
    expect(asked).toMatchObject({ kind: 'question', heading: 'THE STEWARD SEEKS AN AUDIENCE', label: 'Framework', text: 'Which framework?', options: ['React', 'Svelte'], notes: ['Popular', 'Small'], blocking: true, project: 'bakery-site' });
    // No answer in the game is taken while the session waits on you.
    const tried = await t.call('POST', '/api/decide', { visitor: before.visitor.id, approve: true });
    expect(tried.json.day).toBe(before.day);
    const answered = await t.call('POST', '/api/answer', { announcement: asked.id, choice: 1 });
    expect(answered.json.work.announcement).toBeNull();
    expect((await held).json).toEqual({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', updatedInput: { ...question, answers: { 'Which framework?': 'Svelte' } } },
    });
    expect((await t.call('POST', '/api/answer', { announcement: asked.id, choice: 0 })).status).toBe(409);
    // Once Claude has the answer, the session is no longer said to be asking.
    await t.hook('PostToolUse', 's1', { tool_name: 'AskUserQuestion', tool_input: question });
    expect((await t.state()).work.sessions[0].activity).toBe('thinking');
  });

  it('is left to the keyboard when sent back, when it waits too long, or when nobody is watching', async () => {
    const t = await start(300);
    await t.state();
    const sentBack = t.hook('PreToolUse', 's1', { tool_name: 'AskUserQuestion', tool_input: question });
    await new Promise((r) => setTimeout(r, 100));
    const asked = (await t.state()).work.announcement;
    await t.call('POST', '/api/answer', { announcement: asked.id, choice: 'defer' });
    expect((await sentBack).json).toEqual({});
    const started = Date.now();
    expect((await t.hook('PreToolUse', 's1', { tool_name: 'AskUserQuestion', tool_input: question })).json).toEqual({});
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);

    const unseen = await start();
    const quick = Date.now();
    expect((await unseen.hook('PreToolUse', 's1', { tool_name: 'AskUserQuestion', tool_input: question })).json).toEqual({});
    expect(Date.now() - quick).toBeLessThan(250);
  });
});

describe('leave to use a tool', () => {
  it('is granted or refused here', async () => {
    const t = await start();
    await t.state();
    const held = t.hook('PermissionRequest', 's1', { tool_name: 'Bash', tool_input: { command: 'rm -rf build' } });
    await new Promise((r) => setTimeout(r, 100));
    const asked = (await t.state()).work.announcement;
    expect(asked).toMatchObject({ kind: 'permission', text: 'Run: rm -rf build', options: ['Grant leave', 'Refuse leave'] });
    await t.call('POST', '/api/answer', { announcement: asked.id, choice: 1 });
    expect((await held).json).toEqual({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'deny' } } });
  });
});

describe('the end of a turn', () => {
  it('is told without holding the session up, and the work done ends the reign', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    const before = await t.state();
    const told = await t.hook('Stop', 's1', { last_assistant_message: 'The site is built and the tests pass.', stop_hook_active: false });
    expect(told.json).toEqual({});
    const { work } = await t.state();
    expect(work.announcement).toMatchObject({ kind: 'turn', heading: 'THE STEWARD REPORTS', text: 'The site is built and the tests pass.', options: ['Carry on', 'The work is done'], notes: ['', 'ends this reign with honour'], blocking: false });
    // Answering it sees the report too.
    expect(work.sessions[0].report).toMatchObject({ summary: 'The site is built and the tests pass.', seen: false });
    expect(work.sessions[0]).toMatchObject({ status: 'waiting', activity: '' });
    const done = await t.call('POST', '/api/answer', { announcement: work.announcement.id, choice: 1 });
    expect(done.json.reign).toBe(before.reign + 1);
    expect(done.json.work.sessions[0].report.seen).toBe(true);
    const facts = (await t.call('GET', '/api/chronicle')).json.facts as string[];
    expect(facts.some((f) => /^The 1st ruler saw bakery-site done, and laid down the crown after \d+ days\.$/.test(f))).toBe(true);
  });

  it('carries on, and says nothing when a hook is already carrying the turn on', async () => {
    const t = await start();
    await t.state();
    await t.hook('Stop', 's1', { last_assistant_message: 'Done.', stop_hook_active: true });
    expect((await t.state()).work.announcement).toBeNull();
    await t.hook('Stop', 's1', { last_assistant_message: 'Done.', stop_hook_active: false });
    const { work, reign } = await t.state();
    const after = await t.call('POST', '/api/answer', { announcement: work.announcement.id, choice: 0 });
    expect(after.json).toMatchObject({ reign, work: { announcement: null } });
  });
});

describe('your own words', () => {
  it('answer a question as if typed at the keyboard, when speech can be written down', async () => {
    const t = await start(5000, EAR);
    await t.state();
    const held = t.hook('PreToolUse', 's1', { tool_name: 'AskUserQuestion', tool_input: question });
    await soon(async () => (await t.state()).work.announcement !== null);
    const asked = (await t.state()).work.announcement;
    expect(asked).toMatchObject({ kind: 'question', blocking: true, speak: true });
    const answered = await t.call('POST', '/api/answer', { announcement: asked.id, text: '  Vue, with Vite  ' });
    expect(answered.json.work.announcement).toBeNull();
    expect((await held).json).toEqual({
      hookSpecificOutput: { hookEventName: 'PreToolUse', permissionDecision: 'allow', updatedInput: { ...question, answers: { 'Which framework?': 'Vue, with Vite' } } },
    });
  });

  it('are refused for leave to use a tool, where speech cannot be written down, and when empty or too long', async () => {
    const t = await start(5000, EAR);
    await t.state();
    const leave = t.hook('PermissionRequest', 's1', { tool_name: 'Bash', tool_input: { command: 'npm test' } });
    await soon(async () => (await t.state()).work.announcement !== null);
    const asked = (await t.state()).work.announcement;
    expect(asked).toMatchObject({ kind: 'permission', speak: false });
    expect(await t.call('POST', '/api/answer', { announcement: asked.id, text: 'yes' })).toMatchObject({ status: 400, json: { error: 'text: this is not answered in your own words; choose one of its options' } });
    expect(await t.call('POST', '/api/answer', { announcement: asked.id, text: '   ' })).toMatchObject({ status: 400, json: { error: 'text: your own words, 1 to 2000 characters' } });
    expect((await t.call('POST', '/api/answer', { announcement: asked.id, text: 'x'.repeat(2001) })).status).toBe(400);
    expect((await t.call('POST', '/api/answer', { announcement: asked.id, text: 'yes', choice: 0 })).status).toBe(400);
    expect((await t.call('POST', '/api/answer', { announcement: asked.id, choice: 0 })).status).toBe(200);
    expect((await leave).json).toEqual({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } });

    const off = await start();
    await off.state();
    const held = off.hook('PreToolUse', 's1', { tool_name: 'AskUserQuestion', tool_input: question });
    await soon(async () => (await off.state()).work.announcement !== null);
    const plain = (await off.state()).work.announcement;
    expect(plain).toMatchObject({ kind: 'question', speak: false });
    expect((await off.call('POST', '/api/answer', { announcement: plain.id, text: 'Vue' })).status).toBe(400);
    await off.call('POST', '/api/answer', { announcement: plain.id, choice: 'defer' });
    expect((await held).json).toEqual({});
    // Nor is the end of a turn that is only told.
    await off.hook('Stop', 's1', { last_assistant_message: 'Done.', stop_hook_active: false });
    const told = (await off.state()).work.announcement;
    expect(told).toMatchObject({ kind: 'turn', blocking: false, speak: false });
    expect((await off.call('POST', '/api/answer', { announcement: told.id, text: 'More, please' })).status).toBe(400);
    expect((await off.call('POST', '/api/answer', { announcement: told.id, choice: 2 })).status).toBe(400);
    expect((await off.call('POST', '/api/answer', { announcement: told.id, choice: 0 })).status).toBe(200);
  });
});

describe('the end of a turn, while you play and speech can be written down', () => {
  type Started = Awaited<ReturnType<typeof start>>;
  /** A turn of s1's ended, and held: what its hook will be answered, and the announcement. */
  const ended = async (t: Started, said = 'The menu page is built.', more: Record<string, unknown> = {}) => {
    const held = t.hook('Stop', 's1', { last_assistant_message: said, stop_hook_active: false, ...more });
    await soon(async () => (await t.state()).work.announcement?.blocking === true);
    return { held, asked: (await t.state()).work.announcement };
  };

  it('waits for you, and your words are what Claude does next', async () => {
    const t = await start(5000, EAR);
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    await t.state();
    const first = await ended(t);
    expect(first.asked).toMatchObject({ kind: 'turn', heading: 'THE STEWARD REPORTS', text: 'The menu page is built.', options: ['Carry on', 'The work is done'], notes: ['', 'ends this reign with honour'], blocking: true, speak: true });
    const answered = await t.call('POST', '/api/answer', { announcement: first.asked.id, text: ' Now add a footer ' });
    expect((await first.held).json).toEqual({ decision: 'block', reason: 'Now add a footer' });
    // A new piece of work, as if you had typed it.
    expect(answered.json.work).toMatchObject({ announcement: null, sessions: [{ status: 'working', activity: 'thinking', report: null }] });
    // Carried on with your words, the turn's end comes from a hook, and is reported as any other.
    const second = await ended(t, 'The footer is in.', { stop_hook_active: true });
    expect(second.asked).toMatchObject({ kind: 'turn', text: 'The footer is in.', blocking: true, speak: true });
    expect((await t.state()).work.sessions[0].report).toMatchObject({ summary: 'The footer is in.', seen: false });
    await t.call('POST', '/api/answer', { announcement: second.asked.id, choice: 0 });
    expect((await second.held).json).toEqual({});
    // One that some other hook carried on ends quietly, as before.
    expect((await t.hook('Stop', 's1', { last_assistant_message: 'And more.', stop_hook_active: true })).json).toEqual({});
    expect((await t.state()).work.announcement).toBeNull();
  });

  it('takes up to 2000 characters of your words, in any alphabet', async () => {
    const t = await start(5000, EAR);
    await t.state();
    const { held, asked } = await ended(t);
    const words = 'é'.repeat(2000);
    expect((await t.call('POST', '/api/answer', { announcement: asked.id, text: words })).status).toBe(200);
    expect((await held).json).toEqual({ decision: 'block', reason: words });
  });

  it('lets Claude stop when you carry on, or call the work done, which ends the reign', async () => {
    const t = await start(5000, EAR);
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    const before = await t.state();
    const first = await ended(t);
    const carried = await t.call('POST', '/api/answer', { announcement: first.asked.id, choice: 0 });
    expect(carried.json).toMatchObject({ reign: before.reign, work: { announcement: null } });
    expect(carried.json.work.sessions[0].report.seen).toBe(true);
    expect((await first.held).json).toEqual({});
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Now the order form' });
    const second = await ended(t);
    const done = await t.call('POST', '/api/answer', { announcement: second.asked.id, choice: 1 });
    expect(done.json.reign).toBe(before.reign + 1);
    expect((await second.held).json).toEqual({});
    const facts = (await t.call('GET', '/api/chronicle')).json.facts as string[];
    expect(facts.some((f) => /^The 1st ruler saw bakery-site done/.test(f))).toBe(true);
  });

  it('sent back to the keyboard, waits there; given up by its hook, or left too long, it is told instead', async () => {
    const t = await start(5000, EAR);
    await t.state();
    const sentBack = await ended(t);
    await t.call('POST', '/api/answer', { announcement: sentBack.asked.id, choice: 'defer' });
    expect((await sentBack.held).json).toEqual({});
    expect((await t.state()).work.announcement).toBeNull();

    const gone = new AbortController();
    const given = fetch(`http://127.0.0.1:${t.port}/api/hook`, {
      method: 'POST',
      signal: gone.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ hook_event_name: 'Stop', session_id: 's1', cwd: '/home/me/bakery-site', last_assistant_message: 'The menu page is built.', stop_hook_active: false }),
    }).catch(() => null);
    await soon(async () => (await t.state()).work.announcement?.blocking === true);
    gone.abort();
    await given;
    await soon(async () => (await t.state()).work.announcement?.blocking === false);
    expect((await t.state()).work.announcement).toMatchObject({ kind: 'turn', text: 'The menu page is built.', blocking: false, speak: false });

    const quick = await start(300, EAR);
    await quick.state();
    const started = Date.now();
    const late = await ended(quick);
    expect((await late.held).json).toEqual({});
    expect(Date.now() - started).toBeGreaterThanOrEqual(250);
    expect((await quick.state()).work.announcement).toMatchObject({ kind: 'turn', blocking: false, speak: false });
  });

  it('is told at once, as before, when nobody is playing', async () => {
    const t = await start(5000, EAR);
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    const started = Date.now();
    expect((await t.hook('Stop', 's1', { last_assistant_message: 'Done.', stop_hook_active: false })).json).toEqual({});
    expect(Date.now() - started).toBeLessThan(250);
    const { work } = await t.state();
    expect(work.announcement).toBeNull();
    expect(work.sessions[0].report).toMatchObject({ summary: 'Done.', seen: false });
  });
});

describe('a court', () => {
  it('opens on the session\'s theme', async () => {
    const t = await start();
    await t.call('PUT', '/api/theme', { id: 'starship' });
    await t.hook('UserPromptSubmit', 's9', { prompt: 'Tidy the docs', cwd: '/home/me/docs' });
    await t.call('PUT', '/api/theme', { id: 'fantasy' });
    const opened = await t.call('PUT', '/api/court', { session: 's9' });
    expect(opened.json).toMatchObject({ theme: { id: 'starship' }, work: { court: 's9' } });
    expect((await t.call('PUT', '/api/court', { session: 'nobody' })).status).toBe(404);
  });

  it('goes to the newest Steward, unless you opened another that is still at work', async () => {
    const t = await start();
    await t.hook('SessionStart', 's0', { source: 'startup', cwd: '/home/me/scratch' });
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    expect((await t.state()).work.court).toBe('s1');
    await t.call('PUT', '/api/theme', { id: 'starship' });
    await t.hook('UserPromptSubmit', 's2', { prompt: 'Tidy the docs', cwd: '/home/me/docs' });
    expect((await t.state()).work.court).toBe('s2');
    await t.call('PUT', '/api/court', { session: 's1' });
    // A newer session in another theme leaves the court you opened.
    await t.call('PUT', '/api/theme', { id: 'ashen' });
    await t.hook('UserPromptSubmit', 's3', { prompt: 'Fix the login page', cwd: '/home/me/shop' });
    expect((await t.state()).work.court).toBe('s1');
    await t.hook('SessionEnd', 's1', { reason: 'exit' });
    await t.hook('UserPromptSubmit', 's4', { prompt: 'Write the release notes', cwd: '/home/me/notes' });
    expect((await t.state()).work.court).toBe('s4');
  });
});

describe('hooks', () => {
  it('keep the name work for the sessions: a theme of that name is refused', () => {
    const custom = tempDir('custom');
    mkdirSync(join(custom, 'work'));
    cpSync(join(THEMES_DIR, 'fantasy'), join(custom, 'work'), { recursive: true });
    const library = new ThemeLibrary({ builtIn: THEMES_DIR, custom });
    library.scan();
    expect(library.find('work')?.errors.join(' ')).toMatch(/"work" is kept for the game's own files/);
  });

  it('need the token', async () => {
    const t = await start();
    expect((await t.call('POST', '/api/hook', { hook_event_name: 'SessionStart', session_id: 's1' }, null)).status).toBe(401);
  });

  it('pasted into the settings wait as long for the end of a turn as for a question', () => {
    const { hooks } = hookSettings('http://127.0.0.1:8090/', 'tok');
    const hook = { type: 'http', url: 'http://127.0.0.1:8090/api/hook', timeout: 240, headers: { Authorization: 'Bearer tok' } };
    expect(hooks.Stop).toEqual([{ hooks: [hook] }]);
    expect(hooks.PreToolUse![0]).toEqual({ matcher: 'AskUserQuestion', hooks: [hook] });
  });

  it('that only tell never hold a question; the hook that waits for it does', async () => {
    const t = await start();
    await t.state();
    const res = await fetch(`http://127.0.0.1:${t.port}/api/hook`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}`, 'X-Steward-Hook': 'tell' },
      body: JSON.stringify({ hook_event_name: 'PreToolUse', session_id: 's1', tool_name: 'AskUserQuestion', tool_input: question }),
    });
    expect(await res.json()).toEqual({});
    expect((await t.state()).work.announcement).toBeNull();
  });
});

describe('what was asked', () => {
  const until = async (ok: () => Promise<boolean>) => {
    for (let i = 0; i < 100 && !(await ok()); i++) await new Promise((r) => setTimeout(r, 20));
  };

  it('is given up once its hook has gone, or its session has closed, and the court goes on', async () => {
    const t = await start();
    const before = await t.state();
    const gone = new AbortController();
    const asked = fetch(`http://127.0.0.1:${t.port}/api/hook`, {
      method: 'POST',
      signal: gone.signal,
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${TOKEN}` },
      body: JSON.stringify({ hook_event_name: 'PermissionRequest', session_id: 's1', cwd: '/home/me/bakery-site', tool_name: 'Bash', tool_input: { command: 'npm test' } }),
    }).catch(() => null);
    await until(async () => (await t.state()).work.announcement !== null);
    gone.abort();
    await asked;
    await until(async () => (await t.state()).work.announcement === null);
    expect((await t.state()).work.announcement).toBeNull();
    const decided = await t.call('POST', '/api/decide', { visitor: before.visitor.id, approve: true });
    expect(decided.json.day).toBe(before.day + 1);
    void t.hook('PermissionRequest', 's2', { tool_name: 'Bash', tool_input: { command: 'ls' } });
    await until(async () => (await t.state()).work.announcement?.session === 's2');
    await t.hook('SessionEnd', 's2', { reason: 'exit' });
    expect((await t.state()).work.announcement).toBeNull();
  });

  it('is answered with an option it has, or told plainly that it has no such option', async () => {
    const t = await start();
    await t.state();
    const held = t.hook('PermissionRequest', 's1', { tool_name: 'Bash', tool_input: { command: 'npm test' } });
    await until(async () => (await t.state()).work.announcement !== null);
    const asked = (await t.state()).work.announcement;
    const wrong = await t.call('POST', '/api/answer', { announcement: asked.id, choice: 7 });
    expect(wrong).toMatchObject({ status: 400 });
    expect((await t.call('POST', '/api/answer', { announcement: asked.id, choice: 0 })).status).toBe(200);
    await held;
    expect((await t.call('POST', '/api/answer', { announcement: asked.id, choice: 0 })).status).toBe(409);
  });

  it('is held only for someone playing lately, not for a page left open', async () => {
    const t = await start();
    // The game has only started: nobody has played, so the keyboard takes it at once.
    expect((await t.hook('PermissionRequest', 's1', { tool_name: 'Bash', tool_input: { command: 'npm test' } })).json).toEqual({});
  });
});

describe('the sessions kept', () => {
  it('make way past the most kept: ended ones first, never one at work that was there first', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 'busy', { prompt: 'Build the bakery site' });
    for (let i = 0; i < 12; i++) {
      await t.hook('UserPromptSubmit', `s${i}`, { prompt: 'Tidy up', cwd: `/home/me/p${i}` });
      await t.hook('SessionEnd', `s${i}`, { reason: 'exit' });
    }
    const { work } = await t.state();
    expect(work.sessions).toHaveLength(12);
    expect(work.sessions.find((x: any) => x.id === 'busy')).toMatchObject({ title: 'Build the bakery site' });
  });

  it('end one reign for several pieces of work finished while their realm was not played', async () => {
    const t = await start();
    await t.hook('UserPromptSubmit', 's1', { prompt: 'Build the bakery site' });
    await t.hook('UserPromptSubmit', 's2', { prompt: 'Fix the shop', cwd: '/home/me/shop' });
    await t.game.idle();
    for (const prompt of ['Build the bakery site', 'Now the menu']) {
      await t.hook('UserPromptSubmit', 's1', { prompt });
      await t.state();
      await t.hook('Stop', 's1', { last_assistant_message: 'Done.', stop_hook_active: false });
      const asked = (await t.state()).work.announcement;
      expect(asked.session).toBe('s1');
      await t.call('POST', '/api/answer', { announcement: asked.id, choice: 1 });
    }
    const fantasy = await t.call('PUT', '/api/court', { session: 's1' });
    expect(fantasy.json.theme.id).toBe('fantasy');
    expect(fantasy.json.reign).toBe(2);
  });

  it('are set aside when they cannot be read, and the server starts with none', async () => {
    const dir = tempDir('work-bad');
    const store = new FileStore(join(dir, 'realms'));
    await store.save('work', '{"not":"sessions"}');
    const library = new ThemeLibrary({ builtIn: THEMES_DIR, custom: null });
    library.scan();
    const log = memoryLogger();
    const game = await Game.start({ library, store, writer: new ScriptWriter(() => null), log, rng: seededRng(1) }, 'fantasy');
    expect(game.state().work.sessions).toEqual([]);
    expect(log.lines.some((l) => /the sessions kept could not be read \(they are not a list of sessions\); set aside/.test(l))).toBe(true);
    expect(existsSync(join(dir, 'realms', 'work.json.bad'))).toBe(true);
    await game.close();
  });
});
