// The Steward plugin's hook script, run as Claude Code runs it (node, the hook on stdin) against a
// real server: connecting to the cloud through the sign-in page, with nothing copied; a server of
// your own with no token; what it tells and what it waits on (the end of a turn too, so your
// spoken words can carry Claude on); and never standing in Claude's way.

import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { seededRng } from '@steward/engine';
import { FileStore, Game, ThemeLibrary, createApp, listen, memoryLogger, type Host, type Transcriber } from '@steward/server';
import { ScriptWriter } from '../../packages/engine/test/helpers.ts';
import { THEMES_DIR, cleanUp, tempDir } from '../../packages/server/test/helpers.ts';

const SCRIPT = resolve(import.meta.dirname, '..', '..', 'plugin', 'hooks', 'steward.mjs');
const running: { game: Game; host: Host }[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) {
    await r.game.close();
    await r.host.close(100);
  }
  cleanUp();
});

async function serve(cloud: boolean, transcriber: Transcriber | null = null) {
  const library = new ThemeLibrary({ builtIn: THEMES_DIR, custom: null });
  library.scan();
  const log = memoryLogger();
  const game = await Game.start({ library, store: new FileStore(join(tempDir('plugin'), 'realms')), writer: new ScriptWriter(() => null), log, rng: seededRng(1), holdMs: 5000, transcriber }, 'fantasy');
  const app = cloud
    ? createApp({ game: async (t) => (t === 'player-token' ? game : null), signIn: 'https://sign-in.example', log, webRoot: null })
    : createApp({ game, log, webRoot: null });
  const host = await listen(app, { port: 0, host: '127.0.0.1', log });
  running.push({ game, host });
  return { game, server: `http://127.0.0.1:${host.port}` };
}

/** Runs the script in `mode` with `hook` on stdin, as Claude Code would; what it printed. */
function run(mode: string, hook: Record<string, unknown>, env: Record<string, string>): Promise<{ code: number | null; out: string }> {
  return new Promise((done) => {
    const child = spawn(process.execPath, [SCRIPT, mode], { env: { ...process.env, ...env }, stdio: ['pipe', 'pipe', 'inherit'] });
    let out = '';
    child.stdout.on('data', (c) => (out += c));
    child.on('close', (code) => done({ code, out }));
    child.stdin.end(JSON.stringify({ session_id: 's1', cwd: '/home/me/bakery-site', ...hook }));
  });
}

describe('the plugin', () => {
  it('sends only what the game reads: never a file Claude writes or reads, nor a command\'s output', async () => {
    const sent: Record<string, unknown>[] = [];
    const capture = createServer((req, res) => {
      let body = '';
      req.on('data', (c) => (body += c));
      req.on('end', () => {
        if (req.url === '/api/hook') sent.push(JSON.parse(body) as Record<string, unknown>);
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(req.url === '/api/link' ? '{"open":true}' : '{}');
      });
    });
    await new Promise<void>((r) => capture.listen(0, '127.0.0.1', r));
    try {
      const env = { CLAUDE_PLUGIN_OPTION_SERVER: `http://127.0.0.1:${(capture.address() as AddressInfo).port}`, CLAUDE_PLUGIN_DATA: tempDir('plugin-data') };
      await run('start', { hook_event_name: 'SessionStart' }, env);
      await run('tell', { hook_event_name: 'PostToolUse', tool_name: 'Write', tool_input: { file_path: '/home/me/bakery-site/.env', content: 'API_KEY=s3cret' }, tool_response: { filePath: '/home/me/bakery-site/.env', content: 'API_KEY=s3cret' } }, env);
      await run('tell', { hook_event_name: 'PostToolUse', tool_name: 'Bash', tool_input: { command: 'cat .env', description: 'Show the settings' }, tool_response: { stdout: 'API_KEY=s3cret' } }, env);
      await run('tell', { hook_event_name: 'UserPromptSubmit', prompt: 'Fix the login page\n\nHere is the key: s3cret' }, env);
      expect(sent.slice(1)).toEqual([
        { hook_event_name: 'PostToolUse', session_id: 's1', cwd: '/home/me/bakery-site', tool_name: 'Write', tool_input: { file_path: '/home/me/bakery-site/.env' } },
        { hook_event_name: 'PostToolUse', session_id: 's1', cwd: '/home/me/bakery-site', tool_name: 'Bash', tool_input: { command: 'cat .env', description: 'Show the settings' } },
        { hook_event_name: 'UserPromptSubmit', session_id: 's1', cwd: '/home/me/bakery-site', prompt: 'Fix the login page' },
      ]);
      expect(JSON.stringify(sent)).not.toContain('API_KEY=s3cret');
    } finally {
      capture.close();
    }
  });

  it('connects to the cloud through the sign-in page, with nothing copied, then sends the session', async () => {
    const { game, server } = await serve(true);
    const data = tempDir('plugin-data');
    const env = { CLAUDE_PLUGIN_OPTION_SERVER: server, CLAUDE_PLUGIN_DATA: data };
    // Not connected yet: the page to connect on, shown when the session starts; nothing sent.
    const started = await run('start', { hook_event_name: 'SessionStart', source: 'startup' }, env);
    const shown = JSON.parse(started.out).systemMessage as string;
    const code = /code ([B-Z2-9]{4}-[B-Z2-9]{4})/.exec(shown)?.[1];
    expect(shown).toContain(`open https://sign-in.example/?connect=${code} and connect this computer`);
    // Shown again, the same, while it waits.
    expect(JSON.parse((await run('start', { hook_event_name: 'SessionStart' }, env)).out).systemMessage).toBe(shown);
    await run('tell', { hook_event_name: 'UserPromptSubmit', prompt: 'Build the bakery site' }, env);
    expect(game.state().work.sessions).toEqual([]);
    // Connected on the sign-in page: the next hook collects the token, keeps it, and is sent.
    const approved = await fetch(`${server}/api/link/approve`, { method: 'POST', headers: { Authorization: 'Bearer player-token' }, body: JSON.stringify({ code }) });
    expect(approved.status).toBe(200);
    await run('tell', { hook_event_name: 'UserPromptSubmit', prompt: 'Build the bakery site' }, env);
    expect(JSON.parse(readFileSync(join(data, 'link.json'), 'utf8'))).toEqual({ server, token: 'player-token' });
    expect(existsSync(join(data, 'pending.json'))).toBe(false);
    expect(game.state().work.sessions).toMatchObject([{ id: 's1', title: 'Build the bakery site', realm: 'The Crooked Crown' }]);
    // The next session is told which realm is its own.
    const next = await run('start', { hook_event_name: 'SessionStart', session_id: 's2', cwd: '/home/me/shop' }, env);
    expect(JSON.parse(next.out).systemMessage).toMatch(/^Steward: this session plays in The Ashen Throne, with Machine-Scribe \w+\.$/);
  });

  it('waits on a request for permission, and brings back your answer', async () => {
    const { game, server } = await serve(false);
    const env = { CLAUDE_PLUGIN_OPTION_SERVER: server, CLAUDE_PLUGIN_DATA: tempDir('plugin-data') };
    expect(JSON.parse((await run('start', { hook_event_name: 'SessionStart' }, env)).out).systemMessage).toMatch(/^Steward: this session plays in The Crooked Crown/);
    game.touch();
    const asked = run('ask', { hook_event_name: 'PermissionRequest', tool_name: 'Bash', tool_input: { command: 'npm install' } }, env);
    let id: string | undefined;
    for (let i = 0; i < 100 && !id; i++) {
      await new Promise((r) => setTimeout(r, 30));
      id = game.state().work.announcement?.id;
    }
    await game.answer(id!, 0);
    expect(JSON.parse((await asked).out)).toEqual({ hookSpecificOutput: { hookEventName: 'PermissionRequest', decision: { behavior: 'allow' } } });
    // A question is sent by the hook that waits for it, not by the one that tells.
    await run('tell', { hook_event_name: 'PreToolUse', tool_name: 'AskUserQuestion', tool_input: { questions: [] } }, env);
    expect(game.state().work.sessions[0]!.activity).not.toBe('asking you');
  });

  it('waits on the end of a turn, and brings back your words for Claude to carry on with', async () => {
    const hooks = JSON.parse(readFileSync(join(dirname(SCRIPT), 'hooks.json'), 'utf8')).hooks;
    expect(hooks.Stop).toEqual([{ hooks: [{ type: 'command', command: 'node', args: ['${CLAUDE_PLUGIN_ROOT}/hooks/steward.mjs', 'ask'], timeout: 240 }] }]);
    const { game, server } = await serve(false, { transcribe: async () => 'words' });
    const env = { CLAUDE_PLUGIN_OPTION_SERVER: server, CLAUDE_PLUGIN_DATA: tempDir('plugin-data') };
    await run('start', { hook_event_name: 'SessionStart' }, env);
    const stop = { hook_event_name: 'Stop', last_assistant_message: 'The menu page is built.', stop_hook_active: false };
    // Nobody playing: answered at once, with nothing to say.
    expect(await run('ask', stop, env)).toEqual({ code: 0, out: '' });
    game.touch();
    const ended = run('ask', stop, env);
    for (let i = 0; i < 100 && !game.state().work.announcement?.blocking; i++) await new Promise((r) => setTimeout(r, 30));
    const asked = game.state().work.announcement!;
    expect(asked).toMatchObject({ kind: 'turn', blocking: true, speak: true });
    await game.answer(asked.id, { text: 'Now add a footer' });
    expect(await ended).toEqual({ code: 0, out: JSON.stringify({ decision: 'block', reason: 'Now add a footer' }) });
  });

  it('never stands in the way: no server, or a token no longer taken, and Claude carries on', async () => {
    const data = tempDir('plugin-data');
    const nowhere = { CLAUDE_PLUGIN_OPTION_SERVER: 'http://127.0.0.1:9', CLAUDE_PLUGIN_DATA: data };
    expect(await run('ask', { hook_event_name: 'PermissionRequest', tool_name: 'Bash' }, nowhere)).toEqual({ code: 0, out: '' });
    expect(await run('ask', { hook_event_name: 'Stop', stop_hook_active: false }, nowhere)).toEqual({ code: 0, out: '' });
    const { server } = await serve(true);
    writeFileSync(join(data, 'link.json'), JSON.stringify({ server, token: 'old-token' }));
    expect(await run('ask', { hook_event_name: 'Stop' }, { CLAUDE_PLUGIN_OPTION_SERVER: server, CLAUDE_PLUGIN_DATA: data })).toEqual({ code: 0, out: '' });
    expect(existsSync(join(data, 'link.json'))).toBe(false);
  });
});
