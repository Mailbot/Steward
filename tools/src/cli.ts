#!/usr/bin/env node
// The steward command, for theme authors:
//   steward theme check <dir> [--text]   checks a theme folder; exits 1 on any error
//   steward theme sheet <dir> [--out f]  draws the theme's art on one PNG (sheet.png in the folder)
//   steward play [--theme <id>] ...      plays in the terminal against the model at OLLAMA_HOST
//   steward simulate [--reigns <n>] ...  plays many reigns with the book alone; how long they last
//   steward balance [--realms <n>] ...   plays whole realms, stories and all, at each difficulty
//   steward replay <file> ...            plays a recorded Claude Code session into a server
//   steward hooks [--server <url>] ...   prints the Claude Code settings that send sessions to a server

import { CHECK_USAGE, checkCommand, type Output } from './check.ts';
import { PLAY_USAGE, playCommand } from './play.ts';
import { SHEET_USAGE, sheetCommand } from './sheet.ts';
import { BALANCE_USAGE, balanceCommand } from './balance.ts';
import { HOOKS_USAGE, hooksCommand } from './hooks.ts';
import { REPLAY_USAGE, replayCommand } from './replay.ts';
import { SIMULATE_USAGE, simulateCommand } from './simulate.ts';

const USAGE = ['usage:', `  ${CHECK_USAGE}`, `  ${SHEET_USAGE}`, `  ${PLAY_USAGE}`, `  ${SIMULATE_USAGE}`, `  ${BALANCE_USAGE}`, `  ${REPLAY_USAGE}`, `  ${HOOKS_USAGE}`].join('\n');

const out: Output = {
  log: (line) => process.stdout.write(`${line}\n`),
  error: (line) => process.stderr.write(`${line}\n`),
};

async function main(args: string[]): Promise<number> {
  const [command, sub, ...rest] = args;
  if (command === 'theme' && sub === 'check') return checkCommand(rest, out);
  if (command === 'theme' && sub === 'sheet') return sheetCommand(rest, out);
  if (command === 'play') return playCommand(args.slice(1), process.env, { out: out.log });
  if (command === 'simulate') return simulateCommand(args.slice(1), out);
  if (command === 'replay') return replayCommand(args.slice(1), out);
  if (command === 'hooks') return hooksCommand(args.slice(1), out);
  if (command === 'balance') return balanceCommand(args.slice(1), out);
  if (command === undefined || command === 'help' || command === '--help') {
    out.log(USAGE);
    return 0;
  }
  out.error(`unknown command "${args.join(' ')}"\n${USAGE}`);
  return 2;
}

main(process.argv.slice(2)).then(
  (code) => {
    process.exitCode = code;
  },
  (e: unknown) => {
    out.error(e instanceof Error ? e.message : String(e));
    process.exitCode = 1;
  },
);
