// Whether a path stays inside a folder. Both should already be resolved (realpath), so a symlink
// cannot lead out of the folder unseen.

import { isAbsolute, relative, sep } from 'node:path';

/** `path` is `root` itself or below it. */
export function isWithin(root: string, path: string): boolean {
  const rel = relative(root, path);
  return rel === '' || (!isAbsolute(rel) && rel.split(sep)[0] !== '..');
}

/** `path` is below `root` (not `root` itself). */
export function isInside(root: string, path: string): boolean {
  return relative(root, path) !== '' && isWithin(root, path);
}
