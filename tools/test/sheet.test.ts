// steward theme sheet: one PNG of a theme's art, the size the layout says, holding exactly the
// pictures drawn; the sheet kept beside each theme is up to date; a broken theme writes none.

import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { crc32, inflateSync } from 'node:zlib';
import { afterEach, describe, expect, it } from 'vitest';
import { sameBitmap, type Bitmap } from '@steward/art';
import type { Art, Theme } from '@steward/engine';
import { loadTheme } from '@steward/server';
import { drawSheet, encodePng, sheetCommand } from '../src/sheet.ts';

const ROOT = resolve(import.meta.dirname, '..', '..');
const FANTASY = join(ROOT, 'themes', 'fantasy');
const STUB = join(ROOT, 'packages', 'engine', 'test', 'fixtures', 'stub');
const TMP = join(ROOT, '.tmp', `sheet-test-${process.pid}`);

afterEach(() => rmSync(TMP, { recursive: true, force: true }));

function run(...args: string[]) {
  mkdirSync(TMP, { recursive: true });
  const out: string[] = [];
  const err: string[] = [];
  const code = sheetCommand(args, { log: (l) => out.push(l), error: (l) => err.push(l) });
  return { code, out, err };
}

/** A PNG read back: its header, whether every chunk's CRC holds, and its pixels as a bitmap. */
function readPng(bytes: Buffer) {
  expect([...bytes.subarray(0, 8)]).toEqual([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const chunks: { type: string; data: Buffer; crcOk: boolean }[] = [];
  for (let at = 8; at < bytes.length; ) {
    const len = bytes.readUInt32BE(at);
    const type = bytes.toString('latin1', at + 4, at + 8);
    const data = bytes.subarray(at + 8, at + 8 + len);
    chunks.push({ type, data, crcOk: crc32(bytes.subarray(at + 4, at + 8 + len)) === bytes.readUInt32BE(at + 8 + len) });
    at += 12 + len;
  }
  const ihdr = chunks.find((c) => c.type === 'IHDR')!.data;
  const w = ihdr.readUInt32BE(0);
  const h = ihdr.readUInt32BE(4);
  const raw = inflateSync(Buffer.concat(chunks.filter((c) => c.type === 'IDAT').map((c) => c.data)));
  const stride = Math.ceil(w / 8);
  const bits = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    expect(raw[y * (stride + 1)]).toBe(0);
    for (let x = 0; x < w; x++) bits[y * w + x] = (raw[y * (stride + 1) + 1 + (x >> 3)]! >> (7 - (x & 7))) & 1;
  }
  return { w, h, depth: ihdr[8], colour: ihdr[9], types: chunks.map((c) => c.type), crcOk: chunks.every((c) => c.crcOk), bitmap: { w, h, bits } as Bitmap, rawLength: raw.length };
}

const whole = (dir: string) => loadTheme(dir).theme as Theme & { art: Art };

describe('steward theme sheet', () => {
  it('writes the fantasy sheet at the size its layout gives', () => {
    const file = join(TMP, 'fantasy.png');
    const r = run(FANTASY, '--out', file);
    expect(r.code).toBe(0);
    expect(r.out[0]).toMatch(/fantasy\.png: 928 x 1248, 14 portraits and 19 scene lines/);
    const png = readPng(readFileSync(file));
    // Three scenes across (3 x 288, with 16 between and round them). Down: two rows of seven
    // portraits, the meters' row, seven rows of scenes (19 lines, three a row), each 104 high, with
    // 16 between rows, 32 between sections and 16 round them.
    expect([png.w, png.h]).toEqual([3 * 288 + 2 * 16 + 2 * 16, 16 + (2 * 104 + 16) + 32 + 104 + 32 + (7 * 104 + 6 * 16) + 16]);
    expect([png.depth, png.colour]).toEqual([1, 3]);
    expect(png.types).toEqual(['IHDR', 'PLTE', 'IDAT', 'IEND']);
    expect(png.crcOk).toBe(true);
  });

  it('holds exactly the pictures drawn, pixel for pixel', () => {
    const sheet = drawSheet(whole(STUB));
    const png = readPng(encodePng(sheet));
    expect(png.rawLength).toBe((Math.ceil(sheet.w / 8) + 1) * sheet.h);
    expect(sameBitmap(png.bitmap, sheet)).toBe(true);
    // The stub has five portraits, one row of them: a row shorter than the fantasy's.
    expect([sheet.w, sheet.h]).toEqual([928, 1248 - 104 - 16]);
  });

  it('writes sheet.png in the theme\'s folder when told nowhere else', () => {
    const dir = join(TMP, 'stub');
    cpSync(STUB, dir, { recursive: true });
    expect(run(dir).code).toBe(0);
    expect(existsSync(join(dir, 'sheet.png'))).toBe(true);
  });

  it('kept beside each theme is up to date with its art', () => {
    const themes = readdirSync(join(ROOT, 'themes'), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);
    expect(themes).toContain('fantasy');
    for (const id of themes) {
      const dir = join(ROOT, 'themes', id);
      const kept = readPng(readFileSync(join(dir, 'sheet.png')));
      expect(sameBitmap(kept.bitmap, drawSheet(whole(dir))), `run: npm run steward -- theme sheet themes/${id}`).toBe(true);
    }
  });

  it('exits 1 on a broken theme, naming the file and key, and writes nothing', () => {
    const dir = join(TMP, 'broken');
    cpSync(STUB, dir, { recursive: true });
    const art = readFileSync(join(dir, 'art.yaml'), 'utf8');
    writeFileSync(join(dir, 'art.yaml'), art.replace(/( {2}blib: \|\r?\n {4})################(\r?\n)/, '$1###############$2'));
    const r = run(dir);
    expect(r.code).toBe(1);
    expect(r.err[0]).toMatch(/^art\.yaml: portraits\.blib: /);
    expect(r.err.at(-1)).toMatch(/no sheet written$/);
    expect(existsSync(join(dir, 'sheet.png'))).toBe(false);
  });

  it('exits 2 when the command is wrong', () => {
    expect(run().code).toBe(2);
    expect(run(STUB, '--out').code).toBe(2);
    expect(run(STUB, '--big').err[0]).toBe('unknown option --big');
    expect(run(STUB, FANTASY).code).toBe(2);
  });
});
