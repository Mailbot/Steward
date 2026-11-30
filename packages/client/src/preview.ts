// The glasses' screen drawn on the phone (or in a browser): the same boxes, green on black, each as
// bright as on the glasses and with its border, in a font near enough to the glasses' own to see
// what they show. Lines break, and each word is placed, by the glasses' own measurements: words
// spaced out to the right (a banner's project, a foot's hints) land where they do on the glasses,
// whatever font the browser has, and a word wider in that font is drawn narrower to fit its place.

import { pictureBitmap, rgba, type Rgb } from './draw.ts';
import type { Display } from './game.ts';
import { insetOf, SCREEN_H, SCREEN_W, type Level, type Screen } from './screens.ts';
import { LINE, linesIn, width } from './text.ts';

export const GREEN: Rgb = [0x58, 0xf0, 0x8a];

/** The green at each brightness, as the glasses' five levels look. */
const SHADE: Readonly<Record<Level, number>> = { 0: 0.15, 1: 0.5, 2: 0.65, 3: 0.82, 4: 1 };
const green = (level: Level = 4) => `rgb(${GREEN.map((c) => Math.round(c * SHADE[level])).join(',')})`;

export class PreviewDisplay implements Display {
  private readonly ctx: CanvasRenderingContext2D;

  constructor(canvas: HTMLCanvasElement) {
    Object.assign(canvas, { width: SCREEN_W, height: SCREEN_H });
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('no canvas to draw the preview on');
    this.ctx = ctx;
  }

  show(s: Screen): void {
    const ctx = this.ctx;
    ctx.fillStyle = '#000';
    ctx.fillRect(0, 0, SCREEN_W, SCREEN_H);
    // Borders first, so a frame is behind what it holds.
    for (const t of s.texts) {
      if (!t.border) continue;
      const b = t.border.width;
      ctx.strokeStyle = green(t.border.level);
      ctx.lineWidth = b;
      ctx.beginPath();
      // An older WebView has no rounded rectangles: a square one will do for the preview.
      if ('roundRect' in ctx) ctx.roundRect(t.x + b / 2, t.y + b / 2, t.w - b, t.h - b, t.border.radius);
      else (ctx as CanvasRenderingContext2D).rect(t.x + b / 2, t.y + b / 2, t.w - b, t.h - b);
      ctx.stroke();
    }
    for (const img of s.images) {
      const b = pictureBitmap(s.art, img.picture, img.w, img.h);
      ctx.putImageData(new ImageData(rgba(b, GREEN), b.w, b.h), img.x, img.y);
    }
    ctx.font = '19px "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif';
    ctx.textBaseline = 'top';
    for (const t of s.texts) {
      const inset = insetOf(t);
      const top = t.border ? inset : 0;
      ctx.fillStyle = green(t.level);
      previewLines(t.content, t.w - 2 * inset)
        .slice(0, linesIn(t.h - 2 * top))
        .forEach((line, i) => {
          for (const p of placed(line)) drawWord(ctx, p, t.x + inset, t.y + top + 3 + i * LINE);
        });
    }
  }
}

/** A word in its place, from where the glasses start it. One narrower in this font than on the
 * glasses is spaced out a little towards its width, so the gaps between words stay even; one wider
 * is drawn narrower to fit. */
function drawWord(ctx: CanvasRenderingContext2D, p: { word: string; x: number; w: number }, x: number, y: number): void {
  const spare = p.w - ctx.measureText(p.word).width;
  const letters = [...p.word].length;
  if (spare <= 0 || letters < 2 || !('letterSpacing' in ctx)) {
    ctx.fillText(p.word, x + p.x, y, p.w);
    return;
  }
  const each = Math.min(spare / letters, 1.5);
  ctx.letterSpacing = `${each}px`;
  ctx.fillText(p.word, x + p.x, y, p.w);
  ctx.letterSpacing = '0px';
}

/** Each line as the glasses break it, the spaces it starts with kept (they set it in, or centre it). */
export function previewLines(text: string, maxWidth: number): string[] {
  return text.split('\n').flatMap((para) => {
    const lead = /^ */.exec(para)![0];
    const lines = [lead];
    for (const word of para.slice(lead.length).split(' ')) {
      const last = lines[lines.length - 1]!;
      const next = last.trim() ? `${last} ${word}` : `${last}${word}`;
      if (last.trim() && width(next) > maxWidth) lines.push(word);
      else lines[lines.length - 1] = next;
    }
    return lines;
  });
}

/** The words of a line, each where the glasses put it and as wide as it is there. */
export function placed(line: string): { word: string; x: number; w: number }[] {
  return Array.from(line.matchAll(/\S+/g), (m) => ({ word: m[0], x: width(line.slice(0, m.index)), w: width(m[0]) }));
}
