// steward theme sheet <dir> [--out <file>]: one PNG of a theme's art at the glasses' own pixels,
// so art can be reviewed without a pair of glasses. In order: every portrait in its frame (the
// looks, then empty and fallen); the meters as the main screen shows them, then the meters' icons
// and the chrome; then every scene line the theme shows, in the order of the scene table. Lit
// pixels are the glasses' green on black. Written as sheet.png in the theme's folder unless --out
// says where. The PNG is encoded here, over node:zlib.

import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { deflateSync } from 'node:zlib';
import { CELL, PICTURE_SIZE, barsBitmap, bitmap, blit, drawSprite, litPixels, portraitBitmap, sceneBitmap, sceneLines, type Bitmap } from '@steward/art';
import { METERS, PORTRAIT_EXTRAS, SCENE_IDS, formatError, type Art, type Theme } from '@steward/engine';
import { loadTheme } from '@steward/server';
import type { Output } from './check.ts';

export const SHEET_USAGE = 'steward theme sheet <dir> [--out <file>]';

/** Round the sheet, between pictures in a row and between rows, and between sections. */
export const MARGIN = 16;
export const GAP = 16;
export const SECTION_GAP = 32;
/** As wide as three scenes side by side. */
export const SHEET_W = 2 * MARGIN + 3 * PICTURE_SIZE.scene[0] + 2 * GAP;
/** The glasses' green. */
const LIT: readonly [number, number, number] = [0x58, 0xf0, 0x8a];

/** The meters as the sheet shows them: two near an edge (their icons lit behind), and what a choice did. */
const SAMPLE_BARS = { meters: { wealth: 2, people: 6, power: 5, magic: 9 }, max: 10, last: { wealth: -1, magic: 2 } };

/** An icon drawn as large as a portrait's cells, in a box of its own. */
function icon(rows: readonly string[]): Bitmap {
  const b = bitmap(8 * CELL, 8 * CELL);
  drawSprite(b, rows, 0, 0, CELL);
  return b;
}

/** The sheet's pictures, section by section. */
export function sheetSections(theme: Theme & { art: Art }): Bitmap[][] {
  const art = theme.art;
  const faces = [...theme.looks, ...PORTRAIT_EXTRAS].map((look) =>
    portraitBitmap(art, { kind: 'portrait', look, empty: look === 'empty', fallen: look === 'fallen', heavy: false }),
  );
  const meters = [barsBitmap(art, { kind: 'bars', ...SAMPLE_BARS }), ...METERS.map((m) => icon(art.meters[m])), icon(art.chrome.emblem), icon(art.chrome.item)];
  const scenes = SCENE_IDS.flatMap((scene) => sceneLines(art, scene).map((_, variant) => sceneBitmap(art, { kind: 'scene', scene, variant })));
  return [faces, meters, scenes];
}

export interface Placed {
  b: Bitmap;
  x: number;
  y: number;
}

/** Where each picture goes: left to right, a new row when one is full, a new row for each section. */
export function layOut(sections: readonly Bitmap[][]): { w: number; h: number; placed: Placed[] } {
  const placed: Placed[] = [];
  let y = MARGIN;
  sections.forEach((pictures, s) => {
    if (s > 0) y += SECTION_GAP;
    let x = MARGIN;
    let rowH = 0;
    for (const b of pictures) {
      if (x > MARGIN && x + b.w > SHEET_W - MARGIN) {
        y += rowH + GAP;
        [x, rowH] = [MARGIN, 0];
      }
      placed.push({ b, x, y });
      x += b.w + GAP;
      rowH = Math.max(rowH, b.h);
    }
    y += rowH;
  });
  return { w: SHEET_W, h: y + MARGIN, placed };
}

/** The whole sheet, as one bitmap. */
export function drawSheet(theme: Theme & { art: Art }): Bitmap {
  const { w, h, placed } = layOut(sheetSections(theme));
  const sheet = bitmap(w, h);
  for (const p of placed) blit(sheet, p.b, p.x, p.y);
  return sheet;
}

// ---------- PNG ----------

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

function crc32(bytes: Uint8Array): number {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff]! ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Buffer): Buffer {
  const head = Buffer.alloc(8);
  head.writeUInt32BE(data.length, 0);
  head.write(type, 4, 'latin1');
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(Buffer.concat([head.subarray(4), data])), 0);
  return Buffer.concat([head, data, crc]);
}

/** A bitmap as a PNG of two colours (one bit a pixel): black, and `lit` for its lit pixels. */
export function encodePng(b: Bitmap, lit: readonly [number, number, number] = LIT): Buffer {
  const stride = Math.ceil(b.w / 8);
  const raw = Buffer.alloc((stride + 1) * b.h);
  for (let y = 0; y < b.h; y++) {
    // Each row starts with its filter (0: none), then eight pixels a byte, the first in the top bit.
    for (let byte = 0; byte < stride; byte++) {
      let v = 0;
      for (let bit = 0; bit < 8; bit++) {
        const x = byte * 8 + bit;
        if (x < b.w && b.bits[y * b.w + x]) v |= 0x80 >> bit;
      }
      raw[y * (stride + 1) + 1 + byte] = v;
    }
  }
  const header = Buffer.alloc(13);
  header.writeUInt32BE(b.w, 0);
  header.writeUInt32BE(b.h, 4);
  header.set([1, 3, 0, 0, 0], 8); // 1 bit, a palette, deflate, no filtering, not interlaced
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', header),
    chunk('PLTE', Buffer.from([0, 0, 0, ...lit])),
    chunk('IDAT', deflateSync(raw, { level: 9 })),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}

// ---------- the command ----------

/** Writes the sheet; the exit code: 0 written, 1 the theme has errors, 2 the command was wrong. */
export function sheetCommand(args: readonly string[], out: Output): number {
  const rest = [...args];
  let file: string | null = null;
  const at = rest.indexOf('--out');
  if (at >= 0) {
    file = rest[at + 1] ?? null;
    rest.splice(at, 2);
  }
  const unknown = rest.find((a) => a.startsWith('--'));
  if (rest.length !== 1 || unknown || (at >= 0 && !file)) {
    out.error(unknown ? `unknown option ${unknown}` : `usage: ${SHEET_USAGE}`);
    return 2;
  }
  const dir = rest[0]!;
  const r = loadTheme(dir);
  if (!r.theme?.art) {
    for (const e of r.errors) out.error(formatError(e));
    out.error(`${dir}: ${r.errors.length} ${r.errors.length === 1 ? 'error' : 'errors'}; no sheet written`);
    return 1;
  }
  const theme = r.theme as Theme & { art: Art };
  const sheet = drawSheet(theme);
  const target = file ?? join(dir, 'sheet.png');
  try {
    writeFileSync(target, encodePng(sheet));
  } catch (e) {
    out.error(`${target}: cannot be written (${(e as Error).message})`);
    return 1;
  }
  const scenes = SCENE_IDS.reduce((n, id) => n + sceneLines(theme.art, id).length, 0);
  out.log(`${target}: ${sheet.w} x ${sheet.h}, ${theme.looks.length + PORTRAIT_EXTRAS.length} portraits and ${scenes} scene lines (${litPixels(sheet)} pixels lit)`);
  return 0;
}
