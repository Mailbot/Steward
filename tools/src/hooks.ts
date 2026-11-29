// steward hooks: prints the Claude Code settings that send your sessions to a Steward server, to
// paste into ~/.claude/settings.json (every project) or a project's .claude/settings.json.

import { hookSettings } from '@steward/server';
import type { Output } from './check.ts';

export const HOOKS_USAGE = 'steward hooks [--server <url>] [--token <token>]';

export function hooksCommand(args: readonly string[], out: Output): number {
  const flag = (name: string) => {
    const i = args.indexOf(name);
    return i >= 0 ? args[i + 1] : undefined;
  };
  const server = flag('--server') ?? process.env.STEWARD_SERVER ?? 'http://127.0.0.1:8090';
  const token = flag('--token') ?? process.env.STEWARD_TOKEN ?? null;
  out.log(JSON.stringify(hookSettings(server, token), null, 2));
  return 0;
}
