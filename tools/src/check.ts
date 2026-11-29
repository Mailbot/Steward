// steward theme check <dir> [--text]: runs the validator over a theme folder and lists every
// error, each naming its file and key. Exits 1 if there is any. With --text, only theme.yaml is
// checked (for a theme whose art is not drawn yet).

import { formatError } from '@steward/engine';
import { loadTheme } from '@steward/server';

export interface Output {
  log(line: string): void;
  error(line: string): void;
}

export const CHECK_USAGE = 'steward theme check <dir> [--text]';

/** Runs the check; the exit code: 0 the theme is good, 1 it has errors, 2 the command was wrong. */
export function checkCommand(args: readonly string[], out: Output): number {
  const text = args.includes('--text');
  const dirs = args.filter((a) => a !== '--text');
  const unknown = dirs.find((a) => a.startsWith('--'));
  if (dirs.length !== 1 || unknown) {
    out.error(unknown ? `unknown option ${unknown}` : `usage: ${CHECK_USAGE}`);
    return 2;
  }
  const dir = dirs[0]!;
  const r = loadTheme(dir, { text });
  if (!r.theme) {
    for (const e of r.errors) out.error(formatError(e));
    out.error(`${dir}: ${r.errors.length} ${r.errors.length === 1 ? 'error' : 'errors'}`);
    return 1;
  }
  out.log(`${dir}: ${r.theme.name} (${r.theme.id}) is good${text ? ' (theme.yaml only; art.yaml not checked)' : ''}`);
  return 0;
}
