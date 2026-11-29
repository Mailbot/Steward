// Text fitted to the glasses: wrapped and cut at words, a word too long cut at a character, the
// same fitting remembered, and the numbers the screens write.

import { numeral, ordinal } from '@steward/engine';
import { describe, expect, it } from 'vitest';
import { FITTED, FitMemo, fitLine, fitLines, lineCount, width, wrap } from '../src/text.ts';

describe('names and numbers', () => {
  it('numbers rulers in Roman numerals, or plainly', () => {
    expect([1, 3, 4, 9, 14, 40, 90, 400, 1994, 3999].map((n) => numeral(n, 'roman'))).toEqual(['I', 'III', 'IV', 'IX', 'XIV', 'XL', 'XC', 'CD', 'MCMXCIV', 'MMMCMXCIX']);
    expect(numeral(0, 'roman')).toBe('0');
    expect(numeral(4000, 'roman')).toBe('4000');
    expect(numeral(14, 'arabic')).toBe('14');
  });

  it('says 1st, 2nd, 3rd, 11th, 22nd', () => {
    expect([1, 2, 3, 4, 11, 12, 13, 21, 22, 23, 101, 111].map(ordinal)).toEqual(['1st', '2nd', '3rd', '4th', '11th', '12th', '13th', '21st', '22nd', '23rd', '101st', '111th']);
  });
});

describe('fitting text', () => {
  it('leaves what fits alone', () => {
    expect(fitLine('A short line', 300)).toBe('A short line');
    expect(fitLines('A short line', 300, 1)).toBe('A short line');
  });

  it('cuts a line at a word, marked', () => {
    const out = fitLine('The quick brown fox jumps over the lazy dog again and again', 200);
    expect(width(out)).toBeLessThanOrEqual(200);
    expect(out.endsWith('…')).toBe(true);
    expect('The quick brown fox jumps over the lazy dog again and again'.startsWith(out.slice(0, -1))).toBe(true);
  });

  it('cuts a word longer than the box at a character', () => {
    const out = fitLine('Supercalifragilisticexpialidocious', 100);
    expect(width(out)).toBeLessThanOrEqual(100);
    expect(out.endsWith('…')).toBe(true);
  });

  it('breaks lines itself, at spaces, each no wider than the box', () => {
    const out = fitLines('The quick brown fox jumps over the lazy dog again and again and again', 200, 9);
    expect(out.split('\n').length).toBeGreaterThan(1);
    for (const line of out.split('\n')) expect(width(line)).toBeLessThanOrEqual(200);
    expect(out.replace(/\n/g, ' ')).toBe('The quick brown fox jumps over the lazy dog again and again and again');
    expect(wrap('Supercalifragilisticexpialidocious', 100).every((l) => width(l) <= 100)).toBe(true);
    expect(wrap('Supercalifragilisticexpialidocious', 100).join('')).toBe('Supercalifragilisticexpialidocious');
  });

  it('fits lines to a count, keeping line breaks', () => {
    const long = 'word '.repeat(200);
    const out = fitLines(long, 300, 3);
    expect(lineCount(out, 300)).toBeLessThanOrEqual(3);
    expect(lineCount('one\ntwo\nthree', 300)).toBe(3);
    expect(lineCount('one\n\nthree', 300)).toBe(3);
  });

  it('fits a long unbroken word, and emoji, without splitting a character', () => {
    const unbroken = 'Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch'.repeat(3);
    const lines = wrap(unbroken, 150);
    expect(lines.length).toBeGreaterThan(1);
    expect(lines.every((l) => width(l) <= 150)).toBe(true);
    expect(lines.join('')).toBe(unbroken);
    const faces = '🙂🙃😀👑🚀'.repeat(12);
    const fitted = fitLines(`Hello ${faces} there`, 120, 2);
    expect(lineCount(fitted, 120)).toBeLessThanOrEqual(2);
    for (const line of fitted.split('\n')) expect(width(line)).toBeLessThanOrEqual(120);
    // Every character kept whole: nothing but whole emoji, letters, spaces and the mark.
    expect(Array.from(fitted.replace(/[\n …]/g, '')).every((c) => /^[A-Za-z]$/.test(c) || '🙂🙃😀👑🚀'.includes(c))).toBe(true);
  });
});

describe('fitting remembered', () => {
  it('gives the same result for the same text, width and lines, without fitting it again', () => {
    const text = `A text fitted once ${Math.random()}`;
    const misses = FITTED.misses;
    const first = fitLines(text, 200, 2);
    expect(FITTED.misses).toBe(misses + 1);
    const hits = FITTED.hits;
    expect(fitLines(text, 200, 2)).toBe(first);
    expect(FITTED.hits).toBe(hits + 1);
    // Another width, another count of lines, or one line: each fitted afresh.
    fitLines(text, 199, 2);
    fitLines(text, 200, 3);
    fitLine(text, 200);
    expect(FITTED.misses).toBe(misses + 4);
  });

  it('keeps only so many, letting the least recently used go', () => {
    const memo = new FitMemo(2);
    let fits = 0;
    const fit = (s: string) => () => {
      fits++;
      return s.toUpperCase();
    };
    expect(memo.get('a', fit('a'))).toBe('A');
    memo.get('b', fit('b'));
    memo.get('a', fit('a'));
    memo.get('c', fit('c'));
    expect(memo.size).toBe(2);
    expect(fits).toBe(3);
    // b was least recently used, so it went; a was kept.
    memo.get('a', fit('a'));
    expect(fits).toBe(3);
    memo.get('b', fit('b'));
    expect(fits).toBe(4);
  });
});
