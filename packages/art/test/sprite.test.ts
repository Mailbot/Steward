// Sprites read from theme text, and the bitmaps they are drawn into.

import { describe, expect, it } from 'vitest';
import { bitmap, blit, drawSprite, enlarge, fillRect, litCells, litPixels, mirror, parseSprite, sameBitmap, sizeOf, strokeRect, turn } from '../src/index.ts';

const at = (b: { w: number; bits: Uint8Array }, x: number, y: number) => b.bits[y * b.w + x];

describe('a sprite', () => {
  it('is read from a block of text or a list of rows', () => {
    expect(parseSprite('#.#\n.#.\n')).toEqual(['#.#', '.#.']);
    expect(parseSprite('#.#\r\n.#.')).toEqual(['#.#', '.#.']);
    expect(parseSprite(['##', '..'])).toEqual(['##', '..']);
    expect(sizeOf(parseSprite('#..\n.#.'))).toEqual([3, 2]);
  });

  it('keeps its blank rows, at the top, inside and at the bottom', () => {
    const s = parseSprite('....\n#..#\n....\n.##.\n....\n');
    expect(s).toHaveLength(5);
    expect(s[0]).toBe('....');
    expect(s[4]).toBe('....');
    expect(litCells(s)).toBe(4);
  });

  it('is refused at the wrong size, saying what it is and what it must be', () => {
    const fifteen = Array<string>(16).fill('.'.repeat(15));
    expect(() => parseSprite(fifteen, { w: 16, h: 16, exact: true })).toThrow('is 15 x 16; it must be 16 x 16 (width x height)');
    expect(() => parseSprite(['#'.repeat(12)], { w: 11, h: 9, exact: false })).toThrow('is 12 x 1; it must be at most 11 x 9');
    expect(parseSprite(['###'], { w: 11, h: 9, exact: false })).toEqual(['###']);
  });

  it('is refused when it is not a grid of # and .', () => {
    expect(() => parseSprite('#x#')).toThrow('only # (lit) and . (dark)');
    expect(() => parseSprite('##\n#')).toThrow('the same width');
    expect(() => parseSprite('\n')).toThrow('at least one row');
    expect(() => parseSprite('##\n\n##')).toThrow('only # (lit) and . (dark)');
  });

  it('turns, mirrors and grows', () => {
    const s = ['#..', '##.'];
    expect(mirror(s)).toEqual(['..#', '.##']);
    expect(turn(s)).toEqual(['##', '#.', '..']);
    expect(enlarge(['#.'], 2)).toEqual(['##..', '##..']);
  });
});

describe('a bitmap', () => {
  it('starts dark, and only whole sizes are bitmaps', () => {
    const b = bitmap(4, 3);
    expect(b.bits).toHaveLength(12);
    expect(litPixels(b)).toBe(0);
    expect(() => bitmap(0, 3)).toThrow('whole number of pixels');
    expect(() => bitmap(2.5, 3)).toThrow('whole number of pixels');
  });

  it('fills and outlines rectangles, clipped to its edges', () => {
    const b = bitmap(5, 5);
    fillRect(b, 3, 3, 10, 10);
    expect(litPixels(b)).toBe(4);
    fillRect(b, -2, -2, 3, 3);
    expect(at(b, 0, 0)).toBe(1);
    const o = bitmap(5, 4);
    strokeRect(o, 0, 0, 5, 4);
    expect(litPixels(o)).toBe(14);
    expect(at(o, 2, 2)).toBe(0);
  });

  it('draws a sprite at so many pixels a cell, lit or dark', () => {
    const b = bitmap(6, 4);
    drawSprite(b, ['#.', '.#'], 0, 0, 2);
    expect(litPixels(b)).toBe(8);
    expect([at(b, 0, 0), at(b, 1, 1), at(b, 2, 0), at(b, 3, 3)]).toEqual([1, 1, 0, 1]);
    drawSprite(b, ['#'], 0, 0, 2, 0);
    expect(litPixels(b)).toBe(4);
  });

  it('copies another in, clipped, and compares pixel for pixel', () => {
    const src = bitmap(2, 2);
    fillRect(src, 0, 0, 2, 2);
    const a = bitmap(3, 3);
    const b = bitmap(3, 3);
    blit(a, src, 2, 2);
    expect(litPixels(a)).toBe(1);
    expect(sameBitmap(a, b)).toBe(false);
    fillRect(b, 2, 2, 1, 1);
    expect(sameBitmap(a, b)).toBe(true);
  });
});
