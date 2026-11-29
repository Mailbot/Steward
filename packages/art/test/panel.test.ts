// The pictures the glasses show: each its exact size, the portrait framed by the stakes, the meters
// changing only with the meters, a scene as wide as its picture, and a sprite that came with the
// data drawn in its box.

import { describe, expect, it } from 'vitest';
import { DIGITS, PICTURE_SIZE, SPRITE_SIZE, barsBitmap, drawPicture, litCells, litPixels, portraitBitmap, portraitOf, sameBitmap, sceneBitmap, spriteBitmap, type Picture } from '../src/index.ts';
import { stubTheme } from '../../engine/test/helpers.ts';

const art = stubTheme().art!;

const portrait = (over: Partial<Extract<Picture, { kind: 'portrait' }>> = {}): Extract<Picture, { kind: 'portrait' }> => ({
  kind: 'portrait', look: 'blib', empty: false, fallen: false, heavy: false, ...over,
});
const bars = (over: Partial<Extract<Picture, { kind: 'bars' }>> = {}): Extract<Picture, { kind: 'bars' }> => ({
  kind: 'bars', meters: { wealth: 2, people: 6, power: 5, magic: 9 }, max: 10, last: { wealth: -1, magic: 2 }, ...over,
});

describe('the pictures', () => {
  it('are their exact sizes: the portrait 104 x 104, the meters 168 x 104, a scene 288 x 104', () => {
    expect(PICTURE_SIZE).toEqual({ portrait: [104, 104], bars: [168, 104], scene: [288, 104] });
    const drawn = [drawPicture(art, portrait()), drawPicture(art, bars()), drawPicture(art, { kind: 'scene', scene: 'story', variant: 0 })];
    expect(drawn.map((b) => [b.w, b.h])).toEqual([[104, 104], [168, 104], [288, 104]]);
    // Side by side as before: the portrait and the meters take no more than the old panel's 288.
    expect(PICTURE_SIZE.portrait[0] + 10 + PICTURE_SIZE.bars[0]).toBeLessThanOrEqual(288);
  });

  it('frame the portrait, heavier when more is at stake, and fall when the reign is over', () => {
    const plain = portraitBitmap(art, portrait());
    const heavy = portraitBitmap(art, portrait({ heavy: true }));
    expect(litPixels(heavy)).toBeGreaterThan(litPixels(plain));
    expect(plain.bits[0]).toBe(1);
    expect(plain.bits[2 * 104 + 2]).toBe(0);
    expect(heavy.bits[2 * 104 + 2]).toBe(1);
    expect(sameBitmap(portraitBitmap(art, portrait({ fallen: true })), portraitBitmap(art, portrait({ look: 'blob', fallen: true })))).toBe(true);
    expect(sameBitmap(portraitBitmap(art, portrait({ look: 'blob' })), plain)).toBe(false);
  });

  it('show no one for an empty hall, or a look the theme has no portrait for', () => {
    expect(portraitOf(art, 'dragon')).toBe(art.portraits.empty);
    expect(portraitOf(art, null)).toBe(art.portraits.empty);
    expect(sameBitmap(portraitBitmap(art, portrait({ look: 'dragon' })), portraitBitmap(art, portrait({ empty: true })))).toBe(true);
  });

  it('change the meters only when a meter changes, or what the last choice did', () => {
    const a = barsBitmap(art, bars());
    expect(sameBitmap(a, barsBitmap(art, bars()))).toBe(true);
    expect(sameBitmap(a, barsBitmap(art, bars({ meters: { wealth: 3, people: 6, power: 5, magic: 9 } })))).toBe(false);
    expect(sameBitmap(a, barsBitmap(art, bars({ last: null })))).toBe(false);
    // A step lit for each point: one more point, one more step filled.
    const low = barsBitmap(art, bars({ meters: { wealth: 4, people: 4, power: 4, magic: 4 }, last: null }));
    const high = barsBitmap(art, bars({ meters: { wealth: 5, people: 4, power: 4, magic: 4 }, last: null }));
    expect(litPixels(high)).toBeGreaterThan(litPixels(low));
  });

  it('write what the last choice did in small digits, with its sign', () => {
    const none = barsBitmap(art, bars({ last: null }));
    const one = barsBitmap(art, bars({ last: { magic: 2 } }));
    const both = barsBitmap(art, bars({ last: { wealth: -1, magic: 2 } }));
    expect(litPixels(one)).toBeGreaterThan(litPixels(none));
    expect(litPixels(both)).toBeGreaterThan(litPixels(one));
    for (const d of Object.values(DIGITS)) expect(d.length === 5 && d.every((r) => r.length === 3)).toBe(true);
  });

  it('draw a sprite that came with the data in its box: large as a portrait, small, or a crest unframed', () => {
    expect(SPRITE_SIZE).toEqual({ large: [104, 104], small: [52, 52], crest: [40, 40], icon: [40, 40], badge: [104, 104], emblem: [80, 80] });
    const face = art.portraits.blib!;
    const large = drawPicture(art, { kind: 'sprite', sprite: face, size: 'large' });
    // A 16 x 16 face, large, is the portrait of the same look, pixel for pixel.
    expect(sameBitmap(large, portraitBitmap(art, portrait()))).toBe(true);
    const small = spriteBitmap({ kind: 'sprite', sprite: face, size: 'small' });
    expect([small.w, small.h]).toEqual([52, 52]);
    // A frame a pixel wide, a dark pixel inside it, then the face at three pixels a cell.
    expect([small.bits[0], small.bits[52 + 1]]).toEqual([1, 0]);
    expect(litPixels(small)).toBe(4 * 51 + 9 * litCells(face));
    // A crest of 8 x 5 at five pixels a cell, centred top to bottom, with no frame.
    const crest = spriteBitmap({ kind: 'sprite', sprite: ['#..##..#', '##.##.##', '########', '#......#', '########'], size: 'crest' });
    expect([crest.w, crest.h]).toEqual([40, 40]);
    expect(crest.bits.slice(0, 40 * 7).every((v) => v === 0)).toBe(true);
    expect(crest.bits[40 * 7]).toBe(1);
    expect(crest.bits.slice(40 * 32).every((v) => v === 0)).toBe(true);
    expect(litPixels(crest)).toBe(25 * 28);
  });

  it('draw an 8 x 8 icon framed for a row of a list, framed as large as a portrait, or an emblem unframed', () => {
    const icon = art.meters.wealth;
    expect([icon[0]!.length, icon.length]).toEqual([8, 8]);
    // A frame a pixel wide, a dark pixel inside it, then the icon at four pixels a cell.
    const small = spriteBitmap({ kind: 'sprite', sprite: icon, size: 'icon' });
    expect([small.w, small.h, small.bits[0], small.bits[40 + 1]]).toEqual([40, 40, 1, 0]);
    expect(litPixels(small)).toBe(40 * 40 - 38 * 38 + 16 * litCells(icon));
    // Two pixels of frame, as a portrait has, then ten pixels a cell: larger than a face is drawn.
    const badge = drawPicture(art, { kind: 'sprite', sprite: icon, size: 'badge' });
    expect([badge.w, badge.h, badge.bits[104 * 2 + 2]]).toEqual([104, 104, 0]);
    expect(litPixels(badge)).toBe(104 * 104 - 100 * 100 + 100 * litCells(icon));
    // An emblem of 8 x 5 at ten pixels a cell, centred top to bottom, with no frame.
    const emblem = spriteBitmap({ kind: 'sprite', sprite: ['#..##..#', '##.##.##', '########', '#......#', '########'], size: 'emblem' });
    expect([emblem.w, emblem.h]).toEqual([80, 80]);
    expect(emblem.bits.slice(0, 80 * 15).every((v) => v === 0)).toBe(true);
    expect(emblem.bits[80 * 15]).toBe(1);
    expect(litPixels(emblem)).toBe(100 * 28);
  });

  it('draw a sprite of any size within its box, smaller cells for a bigger one, and none at all as an empty frame', () => {
    const big = Array<string>(30).fill('#'.repeat(30));
    const b = spriteBitmap({ kind: 'sprite', sprite: big, size: 'small' });
    // Three pixels a cell would not fit 30 cells in 48: one does, and nothing is drawn over the frame.
    expect(litPixels(b)).toBe(4 * 51 + 30 * 30);
    const huge = spriteBitmap({ kind: 'sprite', sprite: Array<string>(60).fill('#'.repeat(60)), size: 'small' });
    expect(huge.bits[52 + 1]).toBe(0);
    expect(litPixels(spriteBitmap({ kind: 'sprite', sprite: [], size: 'large' }))).toBe(litPixels(portraitBitmap(art, portrait({ empty: true }))));
    expect(litPixels(spriteBitmap({ kind: 'sprite', sprite: [], size: 'crest' }))).toBe(0);
  });

  it('draw a scene six pixels a cell, centred in its picture', () => {
    const s = sceneBitmap(art, { kind: 'scene', scene: 'treasure', variant: 0 });
    // Rows 0 and 103 are outside the 102-pixel stage; the ground is lit near the bottom.
    expect(s.bits.slice(0, 288).every((v) => v === 0)).toBe(true);
    expect(s.bits.slice(103 * 288).every((v) => v === 0)).toBe(true);
    expect(s.bits.slice(97 * 288, 98 * 288).some((v) => v === 1)).toBe(true);
  });
});
