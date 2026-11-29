// The pictures as the client draws them: the fantasy pack's portraits, icons and scenes as the
// glasses had them; a picture known by its theme's hash and its content; blank before any theme,
// but for a sprite that came with the data, known by its rows alone.

import { DIGITS, allSceneLines, drawScene, litCells, sceneArt, type Sprite } from '@steward/art';
import { METERS, MOODS, PLACES, POSES, SCENE_H, SCENE_IDS, SCENE_W, THINGS, type SceneLine } from '@steward/engine';
import { describe, expect, it } from 'vitest';
import { pictureBitmap, pictureKey, rgba } from '../src/draw.ts';
import { FANTASY, STUB } from './helpers.ts';

const art = FANTASY.art;
const ref = { hash: FANTASY.hash, art };

describe('the fantasy pictures', () => {
  it('draw every look the model can pick as a 16 x 16 portrait, and the empty hall and fallen reign', () => {
    expect([...FANTASY.looks].sort()).toEqual(['child', 'elder', 'farmer', 'herald', 'merchant', 'noble', 'priest', 'rogue', 'sailor', 'smith', 'soldier', 'wizard']);
    for (const look of [...FANTASY.looks, 'empty', 'fallen']) {
      const p = art.portraits[look]!;
      expect(p, look).toHaveLength(16);
      for (const row of p) expect(row, look).toHaveLength(16);
    }
    expect(litCells(art.portraits.empty!)).toBe(0);
  });

  it('put a scene together for each meter going up or down, an item won, a meter saved, a story begun, and a major story\'s chapter won and finale', () => {
    expect([...SCENE_IDS].sort()).toEqual([...METERS.flatMap((m) => [`${m}-down`, `${m}-up`]), 'saved', 'story', 'treasure', 'chapter', 'finale'].sort());
    for (const [id, line] of allSceneLines(art)) {
      const s = drawScene(line, art);
      expect(s, id).toHaveLength(SCENE_H);
      for (const row of s) expect(row, id).toHaveLength(SCENE_W);
      expect(litCells(s), `${id}: ${JSON.stringify(line)}`).toBeGreaterThan(60);
    }
    // 6 px a cell, as the portraits are: as wide as the panel's picture.
    expect(SCENE_W * 6).toBe(288);
  });

  it('can put any situation with any of its parts and any mood, a mood only adding', () => {
    const lines: SceneLine[] = [
      ...POSES.flatMap((pose): SceneLine[] => [{ situation: 'crowd', pose }, { situation: 'solo', pose, thing: 'light', place: 'house' }]),
      ...THINGS.flatMap((thing): SceneLine[] => [{ situation: 'pair', thing }, { situation: 'pile', thing }, { situation: 'object', thing }]),
      ...PLACES.flatMap((place): SceneLine[] => [{ situation: 'place', place }, { situation: 'place', place, broken: true }]),
    ];
    for (const line of lines) {
      const bare = drawScene(line, art);
      for (const mood of MOODS) {
        const s = drawScene({ ...line, mood }, art);
        expect(s.every((row, y) => [...row].every((c, x) => bare[y]![x] !== '#' || c === '#')), `${JSON.stringify(line)} + ${mood}`).toBe(true);
      }
    }
    for (const mood of MOODS) expect(litCells(drawScene({ situation: 'solo', pose: 'stand', mood }, art)), mood).toBeGreaterThan(litCells(drawScene({ situation: 'solo', pose: 'stand' }, art)));
  });

  it('pick one of a scene\'s lines by a number: the same number, the same picture', () => {
    expect(sceneArt(art, 'people-up', 0)).toEqual(drawScene({ situation: 'crowd', pose: 'cheer', mood: 'joy' }, art));
    expect(sceneArt(art, 'people-up', 3)).toEqual(sceneArt(art, 'people-up', 0));
    expect(sceneArt(art, 'people-up', 1)).not.toEqual(sceneArt(art, 'people-up', 0));
    expect(sceneArt(art, 'treasure', 7)).toEqual(sceneArt(art, 'treasure', 0));
  });

  it('let a theme redraw a part, and leave the rest as it was', () => {
    const spear: Sprite = ['.#.', '###', ...Array<string>(7).fill('.#.')];
    const redrawn = { ...art, thing: { ...art.thing, tool: spear } };
    const ranks: SceneLine = { situation: 'crowd', pose: 'stand', thing: 'tool', count: 4 };
    expect(drawScene(ranks, redrawn)).not.toEqual(drawScene(ranks, art));
    const cheer: SceneLine = { situation: 'crowd', pose: 'cheer', mood: 'joy' };
    expect(drawScene(cheer, redrawn)).toEqual(drawScene(cheer, art));
  });

  it('have an icon for each meter, the chrome, and the small signs', () => {
    for (const m of METERS) {
      expect(art.meters[m]).toHaveLength(8);
      for (const row of art.meters[m]) expect(row).toHaveLength(8);
    }
    for (const g of Object.values(DIGITS)) expect(g.every((r) => r.length === 3) && g.length === 5).toBe(true);
    expect(art.chrome.item.every((r) => r.length === 8)).toBe(true);
    expect(art.chrome.emblem.every((r) => r.length === 8)).toBe(true);
  });
});

describe('a picture', () => {
  it('is drawn at its box\'s size with the theme\'s art, or blank before a theme is known', () => {
    const portrait = { kind: 'portrait', look: 'wizard', empty: false, fallen: false, heavy: false } as const;
    const drawn = pictureBitmap(ref, portrait, 104, 104);
    expect([drawn.w, drawn.h]).toEqual([104, 104]);
    expect(drawn.bits.some((v) => v === 1)).toBe(true);
    const blank = pictureBitmap(null, portrait, 104, 104);
    expect([blank.w, blank.h]).toEqual([104, 104]);
    expect(blank.bits.every((v) => v === 0)).toBe(true);
  });

  it('is known by its theme\'s hash and what it shows', () => {
    const bars = { kind: 'bars', meters: { wealth: 2, people: 6, power: 5, magic: 9 }, max: 10, last: null } as const;
    expect(pictureKey(ref, bars)).toBe(pictureKey(ref, { ...bars }));
    expect(pictureKey(ref, bars)).not.toBe(pictureKey(ref, { ...bars, meters: { ...bars.meters, wealth: 3 } }));
    expect(pictureKey(ref, bars)).not.toBe(pictureKey({ hash: STUB.hash, art: STUB.art }, bars));
    expect(pictureKey(null, bars)).not.toBe(pictureKey(ref, bars));
  });

  it('that came with the data (a Steward\'s face, a crest) is drawn with no theme, and known by its rows alone', () => {
    const face = { kind: 'sprite', sprite: art.portraits.wizard!, size: 'large' } as const;
    const drawn = pictureBitmap(null, face, 104, 104);
    // The same pixels as the portrait of that look, before any theme is known.
    expect([...drawn.bits]).toEqual([...pictureBitmap(ref, { kind: 'portrait', look: 'wizard', empty: false, fallen: false, heavy: false }, 104, 104).bits]);
    expect([pictureBitmap(ref, { ...face, size: 'small' }, 52, 52).w, pictureBitmap(ref, { ...face, size: 'crest' }, 40, 40).w]).toEqual([52, 40]);
    // Whatever theme is in hand: a switch sends no face again.
    expect(pictureKey(ref, face)).toBe(pictureKey({ hash: STUB.hash, art: STUB.art }, face));
    expect(pictureKey(null, face)).toBe(pictureKey(ref, face));
    expect(pictureKey(ref, face)).not.toBe(pictureKey(ref, { ...face, sprite: art.portraits.elder! }));
    expect(pictureKey(ref, face)).not.toBe(pictureKey(ref, { ...face, size: 'small' }));
  });

  it('becomes canvas pixels: lit in the colour given, dark black, all opaque', () => {
    const b = pictureBitmap(ref, { kind: 'scene', scene: 'story', variant: 0 }, 288, 104);
    const px = rgba(b, [1, 2, 3]);
    expect(px).toHaveLength(288 * 104 * 4);
    const lit = b.bits.indexOf(1);
    expect([...px.slice(4 * lit, 4 * lit + 4)]).toEqual([1, 2, 3, 255]);
    expect([...px.slice(0, 4)]).toEqual([0, 0, 0, 255]);
  });
});
