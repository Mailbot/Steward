// Text fitted to its box with the glasses' own font metrics (@evenrealities/pretext). Lines are
// broken here, at spaces, and sent broken: the glasses never break one themselves (their rules
// differ, and a box that overflows scrolls itself instead of passing swipes on). Fitting the same
// text to the same box again is remembered, not measured again.

import { getAdvW, getTextWidth as width } from '@evenrealities/pretext';

export { width };

/** Every line on the glasses is this tall. */
export const LINE = 27;

/** The most a box's words may take, in bytes of UTF-8: the glasses refuse a page with a box of
 * 1000. */
export const MOST_BYTES = 998;

export const bytesOf = (text: string): number => new TextEncoder().encode(text).length;

/** Stand-ins the glasses' fonts have for marks they lack. */
const STAND_IN: Record<string, string> = { '\t': ' ', '✓': '•', '✔': '•', '✗': '×', '✘': '×', '▸': '▶', '►': '▶', '✦': '◆', '⚠': '!' };

/** Words from elsewhere (Claude's) as the glasses can draw them: a mark their fonts lack is given
 * a stand-in they have, or left out. */
export function drawable(text: string): string {
  return Array.from(text, (c) => (c === '\n' || c === ' ' || getAdvW(c.codePointAt(0)!) > 0 ? c : (STAND_IN[c] ?? ''))).join('');
}

export const linesIn = (height: number): number => Math.max(1, Math.floor(height / LINE));

/** Fitted texts, newest last; past the limit the least recently used go. */
export class FitMemo {
  private readonly limit: number;
  private readonly fitted = new Map<string, string>();
  hits = 0;
  misses = 0;

  constructor(limit = 400) {
    this.limit = limit;
  }

  get size(): number {
    return this.fitted.size;
  }

  get(key: string, fit: () => string): string {
    const known = this.fitted.get(key);
    if (known !== undefined) {
      this.hits++;
      this.fitted.delete(key);
      this.fitted.set(key, known);
      return known;
    }
    this.misses++;
    const made = fit();
    this.fitted.set(key, made);
    if (this.fitted.size > this.limit) this.fitted.delete(this.fitted.keys().next().value!);
    return made;
  }
}

export const FITTED = new FitMemo();

/** The lines this text breaks into at this width: at spaces, a word too long for a line at a character. */
export function wrap(text: string, maxWidth: number): string[] {
  return text.split('\n').flatMap((para) => {
    const lines: string[] = [];
    let line = '';
    for (const word of para.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (width(next) <= maxWidth) {
        line = next;
        continue;
      }
      if (line) lines.push(line);
      line = word;
      while (width(line) > maxWidth) {
        const chars = Array.from(line);
        let n = chars.length - 1;
        while (n > 1 && width(chars.slice(0, n).join('')) > maxWidth) n--;
        lines.push(chars.slice(0, n).join(''));
        line = chars.slice(n).join('');
      }
    }
    return [...lines, line];
  });
}

/** How many lines this text takes at this width. */
export const lineCount = (text: string, maxWidth: number): number => wrap(text, maxWidth).length;

/** One line no wider than `maxWidth` (line breaks become spaces), cut at a word and marked "…" if it had to be. */
export function fitLine(text: string, maxWidth: number): string {
  return FITTED.get(`${maxWidth}|line|${text}`, () => {
    const one = text.replace(/[\r\n\t]+/g, ' ').trim();
    return width(one) <= maxWidth ? one : cut(one, (t) => width(t) <= maxWidth);
  });
}

/** Text in at most `maxLines` lines at `maxWidth`, broken into them, cut at a word and marked "…" if it had to be. */
export function fitLines(text: string, maxWidth: number, maxLines: number): string {
  return FITTED.get(`${maxWidth}|${maxLines}|${text}`, () => {
    const tidy = text.replace(/[ \t]+/g, ' ').trim();
    const fitted = lineCount(tidy, maxWidth) <= maxLines ? tidy : cut(tidy, (t) => lineCount(t, maxWidth) <= maxLines);
    return wrap(fitted, maxWidth).join('\n');
  });
}

/** The longest start of `text` that fits with "…" after it: at a word if one fits, else at a character. */
function cut(text: string, fits: (t: string) => boolean): string {
  const chars = Array.from(text);
  let [lo, hi] = [0, chars.length];
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    if (fits(chars.slice(0, mid).join('').trimEnd() + '…')) lo = mid;
    else hi = mid - 1;
  }
  const start = chars.slice(0, lo).join('');
  const space = start.lastIndexOf(' ');
  return (space > start.length / 2 ? start.slice(0, space) : start).replace(/[\s,;:.—-]+$/, '') + '…';
}
