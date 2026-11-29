// Steward for Claude Code: sends this session's hooks to your Steward game, and brings back what
// you answer on the glasses. Claude Code runs it for each hook, with the hook on stdin:
//
//   node steward.mjs start   a session starts: connects this computer first, if it is not yet
//   node steward.mjs tell    something happened (Claude Code does not wait for it)
//   node steward.mjs ask     a question, a request for permission, or the end of a turn: waits for
//                            your answer (the game answers the end of a turn at once unless you
//                            are playing and it can take your answer in spoken words)
//
// Connecting: Steward Cloud gives a code and a page to open. The page is shown when a session
// starts; you sign in there and connect, and the next hook collects your token and keeps it in the
// plugin's data folder. A server of your own with no token needs no connecting, and one with a
// token takes it from the plugin's options. Nothing here ever stops Claude Code: when the game
// cannot be reached, or anything goes wrong, Claude carries on as it would have.

import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const CLOUD = 'https://steward-game.icyrock-968c3f81.australiaeast.azurecontainerapps.io';
/** How long a question, a request for permission or the end of a turn may wait for you (the server
 * gives up first). */
const ASK_MS = 235_000;
const TELL_MS = 8_000;

const mode = process.argv[2] ?? 'tell';
const server = (process.env.CLAUDE_PLUGIN_OPTION_SERVER || CLOUD).trim().replace(/\/+$/, '');
const given = (process.env.CLAUDE_PLUGIN_OPTION_TOKEN || '').trim();
const dir = process.env.CLAUDE_PLUGIN_DATA || join(homedir(), '.steward');
const LINK = join(dir, 'link.json');
const PENDING = join(dir, 'pending.json');

const readJson = (file) => {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
};

const writeJson = (file, value) => {
  mkdirSync(dir, { recursive: true });
  const tmp = `${file}.${process.pid}.tmp`;
  writeFileSync(tmp, JSON.stringify(value), { mode: 0o600 });
  renameSync(tmp, file);
};

const post = (path, body, token, ms) =>
  fetch(`${server}${path}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body,
    signal: AbortSignal.timeout(ms),
  });

/** The hook's fields the game reads, and no more: never the content of a file Claude writes or
 * reads, nor a command's output. A prompt goes as its first line, which names the session. */
const KEEP = ['hook_event_name', 'session_id', 'cwd', 'source', 'session_title', 'tool_name', 'notification_type', 'last_assistant_message', 'stop_hook_active', 'reason'];
const INPUT = ['command', 'description', 'file_path', 'notebook_path', 'pattern', 'url', 'query', 'todos'];

function slim(hook) {
  const out = {};
  for (const k of KEEP) if (hook[k] !== undefined) out[k] = hook[k];
  if (typeof hook.prompt === 'string') out.prompt = hook.prompt.split('\n').find((l) => l.trim())?.slice(0, 200) ?? '';
  const input = hook.tool_input;
  if (input && typeof input === 'object') {
    // A question goes whole: its answer is sent back to Claude Code as the tool's input.
    if (hook.tool_name === 'AskUserQuestion') out.tool_input = input;
    else out.tool_input = Object.fromEntries(INPUT.filter((k) => input[k] !== undefined).map((k) => [k, input[k]]));
  }
  return out;
}

async function stdin() {
  const chunks = [];
  for await (const c of process.stdin) chunks.push(c);
  return Buffer.concat(chunks).toString('utf8');
}

/** The token to send: the one in the options, the one kept, or one just approved. Null: not
 * connected yet. An empty string: this server needs none. */
async function tokenFor() {
  if (given) return given;
  const link = readJson(LINK);
  if (link?.server === server && typeof link.token === 'string') return link.token;
  const p = readJson(PENDING);
  if (p?.server !== server || !(p.until > Date.now())) return null;
  const res = await post('/api/link/claim', JSON.stringify({ code: p.code, secret: p.secret }), null, TELL_MS);
  if (res.status === 200) {
    const { token } = await res.json();
    writeJson(LINK, { server, token });
    rmSync(PENDING, { force: true });
    return token;
  }
  if (res.status === 410) rmSync(PENDING, { force: true });
  return null;
}

/** Asks to connect, or brings back the link already asked for. What to tell you, or an empty
 * token when this server needs none. */
async function connect() {
  let p = readJson(PENDING);
  if (p?.server !== server || !(p.until > Date.now() + 60_000)) {
    const res = await post('/api/link', '{}', null, TELL_MS);
    const body = await res.json().catch(() => ({}));
    if (res.status === 200 && body.open) {
      writeJson(LINK, { server, token: '' });
      return { token: '' };
    }
    if (res.status !== 200 || typeof body.code !== 'string') return { say: body.error ? `Steward: ${body.error}.` : null };
    p = { server, code: body.code, secret: body.secret, connect: body.connect, until: Date.now() + body.expiresIn * 1000 };
    writeJson(PENDING, p);
  }
  return { say: `Steward: to play while Claude works, open ${p.connect} and connect this computer (code ${p.code}).` };
}

async function main() {
  const raw = await stdin();
  const hook = JSON.parse(raw);
  // A question is sent by the hook that waits for it; the one that only tells leaves it alone.
  if (mode === 'tell' && hook.hook_event_name === 'PreToolUse' && hook.tool_name === 'AskUserQuestion') return;
  let token = await tokenFor();
  if (token === null) {
    if (mode !== 'start') return;
    const c = await connect();
    if (c.say) process.stdout.write(JSON.stringify({ systemMessage: c.say }));
    if (c.token === undefined) return;
    token = c.token;
  }
  const res = await post('/api/hook', JSON.stringify(slim(hook)), token, mode === 'ask' ? ASK_MS : TELL_MS);
  // Turned away: the token kept is no longer taken (the next session connects again).
  if (res.status === 401) {
    if (!given) rmSync(LINK, { force: true });
    return;
  }
  if (!res.ok || mode === 'tell') return;
  const answer = (await res.text()).trim();
  if (answer && answer !== '{}') process.stdout.write(answer);
}

main().catch(() => {
  // The game could not be reached, or something went wrong: Claude carries on as it would have.
});
