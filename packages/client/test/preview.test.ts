// The phone's and the browser's preview lays words out as the glasses do, whatever its own font.

import { describe, expect, it } from 'vitest';
import { placed, previewLines } from '../src/preview.ts';
import { width, wrap } from '../src/text.ts';

describe('the preview', () => {
  it('breaks lines where the glasses do, keeping the spaces a line starts with', () => {
    const text = 'Majesty, the moon-grove wolves walked into the village last night, sat down in the square, and waited.';
    expect(previewLines(text, 300)).toEqual(wrap(text, 300));
    expect(previewLines('   ○ Cards · a card each', 500)).toEqual(['   ○ Cards · a card each']);
    expect(previewLines('one\ntwo', 500)).toEqual(['one', 'two']);
  });

  it('puts each word where the glasses put it, so words spread to the right end at the right', () => {
    // A banner's line: what it is, spaces, and the project at the right, as the glasses measure it.
    let line = '◆ THE STEWARD REPORTS bakery-site';
    while (width(line.replace(' bakery', '  bakery')) <= 560) line = line.replace(' bakery', '  bakery');
    const words = placed(line);
    expect(words.map((p) => p.word)).toEqual(['◆', 'THE', 'STEWARD', 'REPORTS', 'bakery-site']);
    const last = words.at(-1)!;
    // Within a pixel or two of where the line ends (letter spacing rounds a little differently in parts).
    expect(Math.abs(last.x + last.w - width(line))).toBeLessThanOrEqual(2);
    expect(last.x + last.w).toBeGreaterThan(540);
    expect(width(line)).toBeLessThanOrEqual(560);
    expect(words[0]!.x).toBe(0);
    for (const p of words) expect(p.w).toBe(width(p.word));
  });
});
