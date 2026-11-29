// Sprites and bitmaps. A sprite is rows of '#' (lit) and '.' (dark), as theme art writes them. A
// bitmap is a picture at the glasses' own pixels, one byte a pixel: 1 lit, 0 dark. Sprites are
// drawn into bitmaps at so many pixels a cell, so they stay crisp on the glasses.

import type { Grid } from '@steward/engine';

export type Sprite = Grid;

/** How big a sprite must be, in cells: exactly, or at most. */
export interface SpriteSize {
  w: number;
  h: number;
  exact: boolean;
}

/** A sprite from a block of text or a list of rows. Blank (all dark) rows are kept as they are;
 * only the empty line a block of text ends with is dropped. Throws, saying why, on anything that
 * is not a grid, or not of `size`. */
export function parseSprite(raw: string | readonly string[], size?: SpriteSize): Sprite {
  const rows = typeof raw === 'string' ? raw.replace(/\r/g, '').split('\n') : [...raw];
  while (rows.length && rows[rows.length - 1] === '') rows.pop();
  if (!rows.length) throw new Error('a sprite needs at least one row');
  const bad = rows.find((row) => !/^[#.]+$/.test(row));
  if (bad !== undefined) throw new Error(`rows may hold only # (lit) and . (dark): "${bad}"`);
  if (new Set(rows.map((row) => row.length)).size > 1) throw new Error('rows must all be the same width');
  if (size) {
    const [w, h] = sizeOf(rows);
    const ok = size.exact ? w === size.w && h === size.h : w <= size.w && h <= size.h;
    if (!ok) throw new Error(`is ${w} x ${h}; it must be ${size.exact ? '' : 'at most '}${size.w} x ${size.h} (width x height)`);
  }
  return rows;
}

/** [width, height] in cells. */
export function sizeOf(s: Sprite): [number, number] {
  return [s.reduce((w, row) => Math.max(w, row.length), 0), s.length];
}

/** Flipped left to right. */
export function mirror(s: Sprite): Sprite {
  return s.map((row) => [...row].reverse().join(''));
}

/** A quarter turn, clockwise. */
export function turn(s: Sprite): Sprite {
  const [w, h] = sizeOf(s);
  return Array.from({ length: w }, (_, x) => Array.from({ length: h }, (_, y) => s[h - 1 - y]?.[x] ?? '.').join(''));
}

/** Each cell made k x k. */
export function enlarge(s: Sprite, k: number): Sprite {
  return s.flatMap((row) => Array<string>(k).fill([...row].map((c) => c.repeat(k)).join('')));
}

/** How many cells a sprite lights. */
export function litCells(s: Sprite): number {
  return s.reduce((n, row) => n + [...row].filter((c) => c === '#').length, 0);
}

// ---------- bitmaps ----------

export interface Bitmap {
  readonly w: number;
  readonly h: number;
  /** Row by row, one byte a pixel: 1 lit, 0 dark. */
  readonly bits: Uint8Array;
}

/** A dark bitmap, w x h pixels. */
export function bitmap(w: number, h: number): Bitmap {
  if (!Number.isInteger(w) || !Number.isInteger(h) || w <= 0 || h <= 0) throw new Error(`a bitmap is a whole number of pixels each way, not ${w} x ${h}`);
  return { w, h, bits: new Uint8Array(w * h) };
}

/** Sets the pixels of a rectangle, clipped to the bitmap. */
export function fillRect(b: Bitmap, x: number, y: number, w: number, h: number, on: 0 | 1 = 1): void {
  const x0 = Math.max(0, x);
  const y0 = Math.max(0, y);
  const x1 = Math.min(b.w, x + w);
  const y1 = Math.min(b.h, y + h);
  for (let py = y0; py < y1; py++) b.bits.fill(on, py * b.w + x0, py * b.w + Math.max(x0, x1));
}

/** A rectangle's outline, one pixel wide, inside x..x+w-1 and y..y+h-1. */
export function strokeRect(b: Bitmap, x: number, y: number, w: number, h: number): void {
  fillRect(b, x, y, w, 1);
  fillRect(b, x, y + h - 1, w, 1);
  fillRect(b, x, y, 1, h);
  fillRect(b, x + w - 1, y, 1, h);
}

/** Draws a sprite's lit cells at (x, y), `scale` pixels a cell, as `on`; dark cells are left alone. */
export function drawSprite(b: Bitmap, s: Sprite, x: number, y: number, scale: number, on: 0 | 1 = 1): void {
  s.forEach((row, dy) => {
    for (let dx = 0; dx < row.length; dx++) {
      if (row[dx] === '#') fillRect(b, x + dx * scale, y + dy * scale, scale, scale, on);
    }
  });
}

/** Copies `src` into `dst` at (x, y), clipped. */
export function blit(dst: Bitmap, src: Bitmap, x: number, y: number): void {
  for (let sy = 0; sy < src.h; sy++) {
    const dy = y + sy;
    if (dy < 0 || dy >= dst.h) continue;
    for (let sx = 0; sx < src.w; sx++) {
      const dx = x + sx;
      if (dx >= 0 && dx < dst.w) dst.bits[dy * dst.w + dx] = src.bits[sy * src.w + sx]!;
    }
  }
}

/** How many pixels are lit. */
export function litPixels(b: Bitmap): number {
  let n = 0;
  for (const v of b.bits) n += v;
  return n;
}

/** The same pixels lit in both. */
export function sameBitmap(a: Bitmap, b: Bitmap): boolean {
  return a.w === b.w && a.h === b.h && a.bits.every((v, i) => v === b.bits[i]);
}
