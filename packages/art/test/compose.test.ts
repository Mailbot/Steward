// The scene composer: every scene line a theme shows fits its 48 x 17 stage, a theme's own lines
// and glyphs win over the table's, a glyph it leaves out is the default, and a mood only adds.

import { MOODS, PLACES, POSES, SCENE_H, SCENE_IDS, SCENE_W, THINGS, type SceneLine } from '@steward/engine';
import { describe, expect, it } from 'vitest';
import { DEFAULT_GLYPHS, SCENES, allSceneLines, compose, drawScene, litCells, sceneArt, sceneLines, type Kit } from '../src/index.ts';
import { stubTheme } from '../../engine/test/helpers.ts';

const stub = stubTheme().art!;

/** A kit of plain shapes, every part the same size as the stub's. */
const plainKit = (over: Partial<Kit> = {}): Kit => ({ figure: stub.figure, thing: stub.thing, place: stub.place, glyph: {}, ...over });

describe('the stub\'s scenes', () => {
  it('every line composes inside the 48 x 17 stage, nothing cut off', () => {
    const lines = allSceneLines(stub);
    expect(lines.length).toBeGreaterThanOrEqual(SCENE_IDS.length);
    for (const [id, line] of lines) {
      const { sprite, clipped } = compose(line, stub);
      expect(sprite, id).toHaveLength(SCENE_H);
      for (const row of sprite) expect(row, id).toHaveLength(SCENE_W);
      expect(clipped, `${id}: ${JSON.stringify(line)}`).toBe(0);
      // Something more than the ground.
      expect(litCells(sprite.slice(0, -1)), id).toBeGreaterThan(0);
    }
  });

  it('use the theme\'s own lines for a scene it overrides, and the table\'s for the rest', () => {
    expect(sceneLines(stub, 'story')).toEqual([{ situation: 'pair', thing: 'message', mood: 'joy' }]);
    expect(sceneLines(stub, 'story')).not.toEqual(SCENES.story);
    expect(sceneLines(stub, 'treasure')).toBe(SCENES.treasure);
    expect(sceneArt(stub, 'story', 0)).toEqual(drawScene({ situation: 'pair', thing: 'message', mood: 'joy' }, stub));
  });

  it('draw a glyph the theme left out as the default, and one it redrew as its own', () => {
    const joy: SceneLine = { situation: 'solo', pose: 'stand', mood: 'joy' };
    expect(drawScene(joy, stub)).toEqual(drawScene(joy, plainKit({ glyph: { heart: DEFAULT_GLYPHS.heart } })));
    const want: SceneLine = { situation: 'object', thing: 'container', mood: 'want' };
    expect(drawScene(want, stub)).toEqual(drawScene(want, plainKit({ glyph: { pest: stub.glyph.pest! } })));
    expect(drawScene(want, stub)).not.toEqual(drawScene(want, plainKit()));
  });
});

describe('a scene', () => {
  it('is the same picture for the same number, one of its lines for each', () => {
    expect(sceneArt(stub, 'people-up', 0)).toEqual(drawScene(SCENES['people-up'][0]!, stub));
    expect(sceneArt(stub, 'people-up', SCENES['people-up'].length)).toEqual(sceneArt(stub, 'people-up', 0));
    expect(sceneArt(stub, 'people-up', -1)).toEqual(sceneArt(stub, 'people-up', 1));
    expect(sceneArt(stub, 'people-up', 1)).not.toEqual(sceneArt(stub, 'people-up', 0));
    expect(sceneArt(stub, 'treasure', 7)).toEqual(sceneArt(stub, 'treasure', 0));
  });

  it('can put any situation with any of its parts, and a mood only adds round them', () => {
    const lines: SceneLine[] = [
      ...POSES.flatMap((pose): SceneLine[] => [
        { situation: 'crowd', pose },
        { situation: 'solo', pose, thing: 'light', place: 'house' },
      ]),
      ...THINGS.flatMap((thing): SceneLine[] => [
        { situation: 'pair', thing },
        { situation: 'pile', thing },
        { situation: 'object', thing },
      ]),
      ...PLACES.flatMap((place): SceneLine[] => [{ situation: 'place', place }, { situation: 'place', place, broken: true }]),
    ];
    for (const line of lines) {
      const bare = drawScene(line, stub);
      expect(bare, JSON.stringify(line)).toHaveLength(SCENE_H);
      for (const mood of MOODS) {
        const s = drawScene({ ...line, mood }, stub);
        const kept = s.every((row, y) => [...row].every((c, x) => bare[y]![x] !== '#' || c === '#'));
        expect(kept, `${JSON.stringify(line)} + ${mood}`).toBe(true);
      }
    }
    for (const mood of MOODS) {
      expect(litCells(drawScene({ situation: 'solo', pose: 'stand', mood }, stub)), mood).toBeGreaterThan(litCells(drawScene({ situation: 'solo', pose: 'stand' }, stub)));
    }
  });

  it('is drawn with the theme\'s parts: redraw one, and only scenes using it change', () => {
    const spear = ['.#.', '###', '.#.', '.#.', '.#.'];
    const redrawn = plainKit({ thing: { ...stub.thing, tool: spear } });
    const ranks: SceneLine = { situation: 'crowd', pose: 'stand', thing: 'tool', count: 4 };
    expect(drawScene(ranks, redrawn)).not.toEqual(drawScene(ranks, stub));
    const cheer: SceneLine = { situation: 'crowd', pose: 'cheer', mood: 'joy' };
    expect(drawScene(cheer, redrawn)).toEqual(drawScene(cheer, plainKit()));
  });

  it('says how much of its parts fell off a stage too small for them', () => {
    const wide = ['##########', '##########'];
    const big = plainKit({ figure: { ...stub.figure, stand: wide } });
    const crowd = compose({ situation: 'crowd', pose: 'stand', count: 6 }, big);
    expect(crowd.clipped).toBeGreaterThan(0);
    expect(crowd.sprite).toHaveLength(SCENE_H);
    const tall = plainKit({ thing: { ...stub.thing, tool: Array<string>(9).fill('###') } });
    expect(compose({ situation: 'pile', thing: 'tool' }, tall).clipped).toBeGreaterThan(0);
    expect(compose({ situation: 'solo', pose: 'stand' }, big).clipped).toBe(0);
  });
});
