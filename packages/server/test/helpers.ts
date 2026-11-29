// What the server's tests share: fresh folders under the repo's ignored .tmp/, copies of the stub
// theme to install, and folder links (junctions on Windows, which need no special rights).

import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

export const ROOT = resolve(import.meta.dirname, '..', '..', '..');
export const THEMES_DIR = join(ROOT, 'themes');
export const STUB_DIR = join(ROOT, 'packages', 'engine', 'test', 'fixtures', 'stub');

const made: string[] = [];

/** A new empty folder for one test; `cleanUp` removes every one made. */
export function tempDir(name: string): string {
  const dir = join(ROOT, '.tmp', `server-${name}-${process.pid}-${Math.random().toString(36).slice(2, 8)}`);
  mkdirSync(dir, { recursive: true });
  made.push(dir);
  return dir;
}

export function cleanUp(): void {
  for (const dir of made.splice(0)) rmSync(dir, { recursive: true, force: true });
}

/** The stub theme copied to `<root>/<id>`, its id made `id` and its theme.yaml changed by `edit`. */
export function stubCopy(root: string, id: string, edit: (text: string) => string = (t) => t): string {
  const dir = join(root, id);
  mkdirSync(root, { recursive: true });
  cpSync(STUB_DIR, dir, { recursive: true });
  const text = readFileSync(join(STUB_DIR, 'theme.yaml'), 'utf8').replace(/^id: stub$/m, `id: ${id}`);
  writeFileSync(join(dir, 'theme.yaml'), edit(text));
  return dir;
}

/** A link at `link` to the folder `target`. */
export function linkDir(target: string, link: string): void {
  symlinkSync(target, link, 'junction');
}
