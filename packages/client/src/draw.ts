// The pictures as the glasses take them: drawn by @steward/art as 1-bit bitmaps, then encoded as
// PNGs on a canvas, lit pixels white and the rest black (the glasses show them in their green, as
// 16 levels of grey). Before any theme is known a picture is drawn blank, but for a sprite that came
// with the data, which needs no theme. The canvas is only here, so tests replace this module.

import { bitmap, drawPicture, spriteBitmap, type Bitmap, type Picture } from '@steward/art';
import type { ArtRef } from './screens.ts';

export type Rgb = readonly [number, number, number];

const WHITE: Rgb = [255, 255, 255];

/** A picture at its box's size: drawn with the theme's art, or blank before a theme is known; a
 * sprite as it came. */
export function pictureBitmap(art: ArtRef | null, p: Picture, w: number, h: number): Bitmap {
  if (p.kind === 'sprite') return spriteBitmap(p);
  return art ? drawPicture(art.art, p) : bitmap(w, h);
}

/** What a picture is known by: the same key, the same pixels (a sprite's are its own, whatever
 * theme is in hand). */
export function pictureKey(art: ArtRef | null, p: Picture): string {
  return `${p.kind === 'sprite' ? '*' : (art?.hash ?? '-')}:${JSON.stringify(p)}`;
}

/** A bitmap as canvas pixels: `lit` where it is lit, black elsewhere. */
export function rgba(b: Bitmap, lit: Rgb): Uint8ClampedArray<ArrayBuffer> {
  const out = new Uint8ClampedArray(b.w * b.h * 4);
  for (let i = 0; i < b.bits.length; i++) {
    const on = b.bits[i] === 1;
    out[4 * i] = on ? lit[0] : 0;
    out[4 * i + 1] = on ? lit[1] : 0;
    out[4 * i + 2] = on ? lit[2] : 0;
    out[4 * i + 3] = 255;
  }
  return out;
}

/** A bitmap as PNG bytes, as the glasses take them. */
export async function bitmapPng(b: Bitmap): Promise<Uint8Array> {
  const canvas = Object.assign(document.createElement('canvas'), { width: b.w, height: b.h });
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('no canvas to draw the picture on');
  ctx.putImageData(new ImageData(rgba(b, WHITE), b.w, b.h), 0, 0);
  const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/png'));
  if (!blob) throw new Error('the picture could not be encoded');
  return new Uint8Array(await blob.arrayBuffer());
}

/** A picture as PNG bytes. */
export function picturePng(art: ArtRef | null, p: Picture, w: number, h: number): Promise<Uint8Array> {
  return bitmapPng(pictureBitmap(art, p, w, h));
}
