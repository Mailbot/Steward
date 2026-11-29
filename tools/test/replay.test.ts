// steward replay: a recording is read in order and checked; its hooks are sent to a real server in
// turn, at the recorded pace (faster when asked), a hook that waits holding those after it; and the
// demo recording plays through against the game, its question answered from the glasses' side.

import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { seededRng } from '@steward/engine';
import { FileStore, Game, ThemeLibrary, createApp, listen, memoryLogger, type Host } from '@steward/server';
import { ScriptWriter } from '../../packages/engine/test/helpers.ts';
import { THEMES_DIR, cleanUp, tempDir } from '../../packages/server/test/helpers.ts';
import { readRecording, replay, replayCommand, stepLine } from '../src/replay.ts';
import { readFileSync } from 'node:fs';

const DEMO = resolve(import.meta.dirname, '..', 'replay', 'bakery.json');
const running: { game: Game; host: Host }[] = [];

afterEach(async () => {
  for (const r of running.splice(0)) {
    await r.game.close();
    await r.host.close(100);
  }
  cleanUp();
});

describe('a recording', () => {
  it('is read in order, and refused when it is not one', () => {
    expect(readRecording(JSON.stringify([{ at: 5, hook: { a: 2 } }, { at: 1, hook: { a: 1 } }])).map((s) => s.at)).toEqual([1, 5]);
    expect(() => readRecording('{}')).toThrow('a recording is a list of steps');
    expect(() => readRecording(JSON.stringify([{ hook: {} }]))).toThrow('step 1: needs "at" (ms) and "hook"');
  });

  it('says what each step is', () => {
    expect(stepLine({ session_id: 's1', hook_event_name: 'PreToolUse', tool_name: 'Bash' })).toBe('s1 PreToolUse Bash');
    expect(stepLine({ session_id: 's1', hook_event_name: 'UserPromptSubmit', prompt: 'Build it' })).toBe('s1 UserPromptSubmit: Build it');
  });
});

describe('the demo', () => {
  it('plays through against the game, its question answered from the glasses\' side', async () => {
    const dir = tempDir('replay');
    const library = new ThemeLibrary({ builtIn: THEMES_DIR, custom: null });
    library.scan();
    const log = memoryLogger();
    const game = await Game.start({ library, store: new FileStore(join(dir, 'realms')), writer: new ScriptWriter(() => null), log, rng: seededRng(1) }, 'fantasy');
    const host = await listen(createApp({ game, log, webRoot: null }), { port: 0, host: '127.0.0.1', log });
    running.push({ game, host });
    const server = `http://127.0.0.1:${host.port}`;
    // The glasses: watching (from before the first hook, so its question is held for them), and
    // answering whatever is asked with its first option.
    await fetch(`${server}/api/state`);
    let answered = 0;
    const glasses = setInterval(async () => {
      const s = (await (await fetch(`${server}/api/state`)).json()) as { work: { announcement: { id: string; blocking: boolean } | null } };
      const a = s.work.announcement;
      if (a?.blocking) {
        answered++;
        await fetch(`${server}/api/answer`, { method: 'POST', body: JSON.stringify({ announcement: a.id, choice: 0 }) });
      }
    }, 30);
    const lines: string[] = [];
    try {
      await replay(readRecording(readFileSync(DEMO, 'utf8')), { server, token: null, speed: 1000, run: 'r1' }, { log: (l) => lines.push(l), error: (l) => lines.push(l) });
    } finally {
      clearInterval(glasses);
    }
    expect(answered).toBe(2);
    expect(lines).toContain('  answered: {"hookEventName":"PermissionRequest","decision":{"behavior":"allow"}}');
    expect(lines.some((l) => l.includes('"answers":{"Which look should the menu page have?":"Warm and rustic"}'))).toBe(true);
    const work = game.state().work;
    // Two sessions, each in a realm of its own.
    expect(work.sessions.map((s) => [s.id, s.project, s.theme, s.retired])).toEqual([
      ['s-notes-r1', 'field-notes', 'ashen', false],
      ['s-bakery-r1', 'bakery-site', 'fantasy', false],
    ]);
  });

  it('is played from the command line, and a missing file is said plainly', async () => {
    const out: string[] = [];
    expect(await replayCommand(['nowhere.json'], { log: (l) => out.push(l), error: (l) => out.push(l) })).toBe(1);
    expect(out[0]).toMatch(/^nowhere\.json: /);
    expect(await replayCommand([], { log: () => {}, error: (l) => out.push(l) })).toBe(2);
  });
});
