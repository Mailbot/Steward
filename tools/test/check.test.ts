// steward theme check: the fantasy passes whole and on its text, the stub passes whole, and a
// broken copy exits 1 naming the file and key.

import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { checkCommand } from '../src/check.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');
const FANTASY = join(ROOT, 'themes', 'fantasy');
const STUB = join(ROOT, 'packages', 'engine', 'test', 'fixtures', 'stub');
const TMP = join(ROOT, '.tmp', `check-test-${process.pid}`);

function run(...args: string[]) {
  const out: string[] = [];
  const err: string[] = [];
  const code = checkCommand(args, { log: (l) => out.push(l), error: (l) => err.push(l) });
  return { code, out, err };
}

/** A copy of the fantasy theme.yaml in its own folder, with `edit` applied to its text. */
function brokenCopy(name: string, edit: (text: string) => string): string {
  const dir = join(TMP, name);
  mkdirSync(dir, { recursive: true });
  writeFileSync(join(dir, 'theme.yaml'), edit(readFileSync(join(FANTASY, 'theme.yaml'), 'utf8')));
  return dir;
}

afterEach(() => rmSync(TMP, { recursive: true, force: true }));

describe('steward theme check', () => {
  it('passes the whole fantasy pack, its art included', () => {
    const r = run(FANTASY);
    expect(r.code).toBe(0);
    expect(r.err).toEqual([]);
    expect(r.out).toEqual([`${FANTASY}: The Crooked Crown (fantasy) is good`]);
  });

  it('passes the fantasy text against the text rules', () => {
    const r = run(FANTASY, '--text');
    expect(r.code).toBe(0);
    expect(r.out[0]).toContain('The Crooked Crown (fantasy) is good');
  });

  it('passes the stub, text and art', () => {
    expect(run(STUB).code).toBe(0);
  });

  it('exits 1 on a broken copy, naming the file and key', () => {
    const dir = brokenCopy('no-who', (t) => t.replace('waiting: { who: The hall is quiet, text:', 'waiting: { text:'));
    const r = run(dir, '--text');
    expect(r.code).toBe(1);
    expect(r.err).toContain('theme.yaml: lexicon.waiting.who: missing');
    expect(r.err.at(-1)).toMatch(/1 error$/);
  });

  it('exits 1 on a theme that tries to change the numbers', () => {
    const dir = brokenCopy('rules', (t) => `${t}\nrules:\n  stakes: 2\n`);
    const r = run(dir, '--text');
    expect(r.code).toBe(1);
    expect(r.err[0]).toBe('theme.yaml: rules: themes cannot change the numbers: every theme plays the same rules');
  });

  it('exits 1 on YAML that does not parse, saying where', () => {
    const dir = brokenCopy('bad-yaml', (t) => t.replace('looks: [soldier,', 'looks: [soldier,,]: ['));
    const r = run(dir, '--text');
    expect(r.code).toBe(1);
    expect(r.err[0]).toMatch(/^theme\.yaml: does not parse as YAML \(line \d+, column \d+/);
  });

  it('wants art.yaml unless told to check the text alone', () => {
    const dir = join(TMP, 'text-only');
    mkdirSync(dir, { recursive: true });
    cpSync(join(FANTASY, 'theme.yaml'), join(dir, 'theme.yaml'));
    expect(run(dir).err[0]).toBe('art.yaml: missing: a theme needs its art.yaml');
    expect(run(dir, '--text').code).toBe(0);
  });

  it('exits 2 when the command is wrong', () => {
    expect(run().code).toBe(2);
    expect(run(FANTASY, '--art').code).toBe(2);
    expect(run(join(TMP, 'nowhere')).err[0]).toMatch(/^theme\.yaml: missing: no theme\.yaml in/);
  });
});
