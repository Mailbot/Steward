// What a session is doing, said plainly for the glasses: each tool Claude uses in a few words with
// its detail (the command, the file, what it searched for), its own plan when it keeps one, and a
// summary of its reply when it finishes.
//
// A command shows only its program and subcommand ("running npm test"), never its arguments, so
// nothing secret on a command line reaches the game; everyday ones (reading, searching, moving files)
// are said in plain words instead. A file shows its name, not its path.

import type { PlanView } from '@steward/engine';

const text = (v: unknown) => (typeof v === 'string' ? v : '');
const baseName = (path: string) => path.split(/[\\/]/).filter(Boolean).pop() ?? path;

/** `s` on one line, at most `n` characters (cut at a word where it can be). */
export function clip(s: string, n: number): string {
  const one = s.replace(/\s+/g, ' ').trim();
  if (one.length <= n) return one;
  const cut = one.slice(0, n - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > n * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,;:.]+$/, '')}…`;
}

/** A command's program and subcommand ("npm test", "git status"): leading `cd …` and settings
 * skipped, and nothing after a word that could be an argument. */
export function commandHead(command: string): string {
  const parts = command.split(/&&|;|\|\|/).map((p) => p.trim()).filter(Boolean);
  const main = parts.find((p) => !/^(cd|export|set|source|\.)\b/.test(p)) ?? parts[0] ?? '';
  const words = main.split(/\s+/).filter((w) => !/^[A-Z_][A-Z0-9_]*=/.test(w));
  const program = baseName(words[0] ?? '').replace(/\.(exe|cmd|sh)$/i, '');
  if (!/^[\w.+-]{1,24}$/.test(program)) return '';
  const sub = words[1] ?? '';
  return /^[a-z][a-z0-9:-]{0,15}$/.test(sub) ? `${program} ${sub}` : program;
}

/** Everyday commands, by program, in plain words. Lower case, shell and PowerShell alike. */
const CHORES: Record<string, string> = {
  ...Object.fromEntries(['cat', 'head', 'tail', 'less', 'more', 'nl', 'wc', 'bat', 'get-content', 'gc'].map((p) => [p, 'reading files'])),
  ...Object.fromEntries(['grep', 'egrep', 'rg', 'ag', 'ack', 'findstr', 'select-string', 'sls'].map((p) => [p, 'searching the code'])),
  ...Object.fromEntries(['find', 'fd', 'ls', 'dir', 'tree', 'du', 'stat', 'file', 'get-childitem', 'gci', 'test-path'].map((p) => [p, 'looking through the files'])),
  ...Object.fromEntries(['sed', 'awk', 'cut', 'sort', 'uniq', 'tr', 'jq', 'diff', 'cmp'].map((p) => [p, 'going through the files'])),
  ...Object.fromEntries(['cp', 'mv', 'mkdir', 'touch', 'ln', 'copy-item', 'move-item', 'new-item', 'set-content', 'out-file'].map((p) => [p, 'arranging the files'])),
  ...Object.fromEntries(['rm', 'rmdir', 'del', 'remove-item'].map((p) => [p, 'clearing away files'])),
  ...Object.fromEntries(['echo', 'printf', 'true', 'test', 'which', 'where', 'whoami', 'pwd', 'date', 'env', 'printenv', 'write-output', 'write-host', 'get-command'].map((p) => [p, 'checking something'])),
  ...Object.fromEntries(['sleep', 'wait', 'start-sleep', 'timeout'].map((p) => [p, 'waiting'])),
  ...Object.fromEntries(['curl', 'wget', 'invoke-webrequest', 'invoke-restmethod', 'iwr', 'irm'].map((p) => [p, 'fetching from the web'])),
  ...Object.fromEntries(['ps', 'tasklist', 'get-process', 'netstat', 'get-nettcpconnection', 'lsof'].map((p) => [p, "checking what's running"])),
  ...Object.fromEntries(['kill', 'pkill', 'killall', 'taskkill', 'stop-process'].map((p) => [p, 'stopping a program'])),
  ...Object.fromEntries(['tar', 'zip', 'unzip', 'gzip', 'gunzip', '7z', 'expand-archive', 'compress-archive'].map((p) => [p, 'packing files'])),
  ...Object.fromEntries(['for', 'while', 'if', 'until', 'case', 'foreach-object', 'foreach'].map((p) => [p, 'running a few commands'])),
};

/** What a tool call is doing, in a few plain words with its detail. */
export function activityOf(tool: string, input: unknown): string {
  const i = (input ?? {}) as Record<string, unknown>;
  const file = baseName(text(i.file_path) || text(i.notebook_path));
  switch (tool) {
    case 'Bash':
    case 'PowerShell': {
      const head = commandHead(text(i.command));
      const chore = CHORES[(head.split(' ')[0] ?? '').toLowerCase()];
      return chore ?? (head ? `running ${head}` : 'running a command');
    }
    case 'Edit':
    case 'MultiEdit':
    case 'NotebookEdit':
      return file ? `changing ${file}` : 'changing files';
    case 'Write':
      return file ? `writing ${file}` : 'writing a file';
    case 'Read':
      return file ? `reading ${file}` : 'reading the code';
    case 'Grep': {
      const pattern = text(i.pattern);
      return pattern ? `searching for ${clip(pattern, 24)}` : 'searching the code';
    }
    case 'Glob':
    case 'LS':
      return 'looking through the files';
    case 'WebFetch': {
      let host = '';
      try {
        host = new URL(text(i.url)).hostname;
      } catch {
        // Not an address: said plainly below.
      }
      return host ? `reading ${host}` : 'reading a web page';
    }
    case 'WebSearch': {
      const query = text(i.query);
      return query ? `searching the web for ${clip(query, 24)}` : 'searching the web';
    }
    case 'Task':
    case 'Agent': {
      const what = text(i.description);
      return what ? `sending a helper to ${clip(what.charAt(0).toLowerCase() + what.slice(1), 28)}` : 'sending a helper';
    }
    case 'TodoWrite':
      return PLANNING;
    case 'AskUserQuestion':
      return 'asking you';
    default:
      return tool && !tool.startsWith('mcp__') ? `using ${tool}` : 'working';
  }
}

const PLANNING = 'making a plan';

/** `s` with its first letter small, unless it starts a name in capitals ("API", "README"). */
const lowerFirst = (s: string) => (/^.[A-Z]/.test(s) ? s : s.charAt(0).toLowerCase() + s.slice(1));

/** The step of Claude's plan under way, as it says it is doing it ("Fixing the tests"), else the
 * step itself; '' when it keeps no plan or has nothing left. */
export function stepDoing(input: unknown): string {
  const todos = ((input ?? {}) as { todos?: unknown }).todos;
  if (!Array.isArray(todos)) return '';
  const items = todos.map((t) => (t ?? {}) as Record<string, unknown>);
  const now = items.find((t) => t.status === 'in_progress') ?? items.find((t) => t.status !== 'completed');
  return now ? clip(text(now.activeForm) || text(now.content), 60) : '';
}

/** What a Steward reports of the work: the step of the plan under way (`doing`, else the plan's
 * own words) with how far through it is, and what it is doing this moment. */
export function newsOf(activity: string, plan: PlanView | null, doing = ''): string {
  const now = activity === PLANNING ? '' : activity;
  if (!plan?.total) return now || 'working';
  const step = (doing || plan.step).replace(/[.\s]+$/, '');
  const where = plan.done >= plan.total || !step ? `${plan.done} of ${plan.total} steps done` : `step ${Math.min(plan.done + 1, plan.total)} of ${plan.total}, ${lowerFirst(step)}`;
  return now ? `${where} (${now})` : where;
}

/** Claude's own plan, from its to-do list: the steps done, all the steps, and the one under way
 * (else the next). Null when it keeps none. */
export function planOf(input: unknown): PlanView | null {
  const todos = ((input ?? {}) as { todos?: unknown }).todos;
  if (!Array.isArray(todos) || !todos.length) return null;
  const items = todos.map((t) => (t ?? {}) as Record<string, unknown>);
  const done = items.filter((t) => t.status === 'completed').length;
  const now = items.find((t) => t.status === 'in_progress') ?? items.find((t) => t.status !== 'completed');
  return { done, total: items.length, step: now ? clip(text(now.content) || text(now.activeForm), 60) : '' };
}

/** Markdown taken off a line: headings, quotes, list marks, emphasis, code marks and links. */
function plain(line: string): string {
  return line
    .replace(/^\s{0,3}(#{1,6}\s+|>\s?)/, '')
    .replace(/^\s*([-*+]|\d+[.)])\s+/, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/(\*\*|__|\*|_|`)/g, '')
    .trim();
}

/** A reply in brief: its first sentence, and its main points (its list items, else its first few
 * sentences), each on a line of its own. Code is left out. */
export function summarize(reply: string, most = 5): { summary: string; points: string[] } {
  const prose = reply.replace(/```[\s\S]*?(```|$)/g, '\n');
  const lines = prose.split('\n');
  const items = lines.filter((l) => /^\s*([-*+]|\d+[.)])\s+/.test(l)).map(plain).filter(Boolean);
  const paragraphs = lines
    .filter((l) => !/^\s*([-*+]|\d+[.)])\s+/.test(l) && !/^\s{0,3}#{1,6}\s/.test(l))
    .map(plain)
    .join(' ');
  const sentences = paragraphs.split(/(?<=[.!?])\s+/).map((x) => x.trim()).filter((x) => x.length > 1);
  const summary = clip(sentences[0] ?? items[0] ?? '', 90);
  const points = (items.length >= 2 ? items : sentences.slice(summary ? 1 : 0)).slice(0, most).map((p) => clip(p, 90));
  return { summary, points };
}
