// The pictures the glasses show, as bitmaps at their own pixels: the visitor's portrait in its
// frame (104 x 104), the four meters (168 x 104), and a scene for what came of an answer
// (288 x 104). The theme's art fills them. The digits, the meters' ten steps and the portrait's
// frame are the engine's own, the same in every theme. On the main screen the portrait and the
// meters are two pictures, so a choice that only moves a meter resends the meters alone. A
// Steward's face and their realm's crest come with the data instead, as sprites, since a session
// may play in another theme than the one in hand: framed as the portrait is (104 x 104), framed
// small for a row of the sessions page (52 x 52), or a crest with no frame (40 x 40). The
// chronicle shows the theme's own 8 x 8 icons the same way: framed for a row of the items held
// (40 x 40) or large for one in full (104 x 104), and the realm's emblem with no frame (80 x 80).

import { METERS, SCENE_H, type Art, type Effect, type Meters, type SceneId } from '@steward/engine';
import { sceneArt } from './compose.ts';
import { bitmap, blit, drawSprite, fillRect, parseSprite, sizeOf, strokeRect, type Bitmap, type Sprite } from './sprite.ts';

export type Picture =
  | {
      kind: 'portrait';
      look: string | null;
      /** No one there. */
      empty: boolean;
      /** The reign is over. */
      fallen: boolean;
      /** More at stake than a petition: a heavier frame. */
      heavy: boolean;
    }
  | {
      kind: 'bars';
      meters: Meters;
      max: number;
      /** What the last choice did to each meter. */
      last: Effect | null;
    }
  /** A scene for what came of an answer: which, and which of its lines. */
  | { kind: 'scene'; scene: SceneId; variant: number }
  /** A sprite that came with the data (rows of # lit and . dark), in the box `size` names. */
  | { kind: 'sprite'; sprite: readonly string[]; size: SpriteBox };

export type PictureKind = Picture['kind'];

/** How a sprite is shown: large and framed, small and framed, or a crest with no frame; and for an
 * 8 x 8 icon, framed as one of a list or as large as a portrait, or an emblem with no frame. */
export type SpriteBox = 'large' | 'small' | 'crest' | 'icon' | 'badge' | 'emblem';

/** Each picture's size, [width, height], in pixels (a sprite's is its box's: SPRITE_SIZE). */
export const PICTURE_SIZE: Readonly<Record<Exclude<PictureKind, 'sprite'>, readonly [number, number]>> = {
  portrait: [104, 104],
  bars: [168, 104],
  scene: [288, 104],
};

/** Each sprite box's size, [width, height], in pixels. */
export const SPRITE_SIZE: Readonly<Record<SpriteBox, readonly [number, number]>> = {
  large: [104, 104],
  small: [52, 52],
  crest: [40, 40],
  icon: [40, 40],
  badge: [104, 104],
  emblem: [80, 80],
};

/** Pixels a cell, for portraits and scenes. */
export const CELL = 6;
/** Pixels a cell, for the meters' icons. */
export const ICON_CELL = 2;
/** Where the meters start, from the left of their picture. */
const BARS_X = 2;

/** Small digits and signs (3 x 5) for what the last choice did to a meter. */
export const DIGITS: Readonly<Record<string, Sprite>> = Object.fromEntries(
  Object.entries({
    '0': '###|#.#|#.#|#.#|###',
    '1': '.#.|##.|.#.|.#.|###',
    '2': '###|..#|###|#..|###',
    '3': '###|..#|###|..#|###',
    '4': '#.#|#.#|###|..#|..#',
    '5': '###|#..|###|..#|###',
    '6': '###|#..|###|#.#|###',
    '7': '###|..#|..#|..#|..#',
    '8': '###|#.#|###|#.#|###',
    '9': '###|#.#|###|..#|###',
    '+': '...|.#.|###|.#.|...',
    '-': '...|...|###|...|...',
  }).map(([ch, rows]) => [ch, parseSprite(rows.split('|'), { w: 3, h: 5, exact: true })]),
);

/** A picture, drawn at its size. */
export function drawPicture(art: Art, p: Picture): Bitmap {
  if (p.kind === 'portrait') return portraitBitmap(art, p);
  if (p.kind === 'bars') return barsBitmap(art, p);
  if (p.kind === 'sprite') return spriteBitmap(p);
  return sceneBitmap(art, p);
}

/** No portrait at all: what is drawn if a pack somehow lacks one. */
const BLANK: Sprite = ['.'];

/** The portrait for a look: the theme's, or no one if it has none by that name. */
export function portraitOf(art: Pick<Art, 'portraits'>, look: string | null): Sprite {
  return (look !== null ? art.portraits[look] : undefined) ?? art.portraits.empty ?? BLANK;
}

/** The visitor, framed (heavier when more is at stake); the fallen portrait once the reign is over. */
export function portraitBitmap(art: Art, p: Extract<Picture, { kind: 'portrait' }>): Bitmap {
  const [w, h] = PICTURE_SIZE.portrait;
  const b = bitmap(w, h);
  const frame = p.heavy ? 4 : 2;
  fillRect(b, 0, 0, w, h);
  fillRect(b, frame, frame, w - 2 * frame, h - 2 * frame, 0);
  const face = p.fallen ? (art.portraits.fallen ?? BLANK) : p.empty ? portraitOf(art, null) : portraitOf(art, p.look);
  drawSprite(b, face, 4, 4, CELL);
  return b;
}

/** The four meters: an icon, ten steps, and what the last choice did. Near either end (both end
 * the reign) the icon is lit behind. */
export function barsBitmap(art: Pick<Art, 'meters'>, p: Extract<Picture, { kind: 'bars' }>): Bitmap {
  const [w, h] = PICTURE_SIZE.bars;
  const b = bitmap(w, h);
  const x0 = BARS_X;
  const cx = x0 + 24;
  METERS.forEach((m, i) => {
    const v = p.meters[m] ?? 0;
    const y = 4 + i * 25;
    const edge = v <= 2 || v >= p.max - 2;
    if (edge) fillRect(b, x0 - 2, y, 20, 20);
    drawSprite(b, art.meters[m], x0, y + 2, ICON_CELL, edge ? 0 : 1);
    for (let step = 0; step < p.max; step++) {
      if (step < v) fillRect(b, cx + step * 11, y + 3, 8, 14);
      else strokeRect(b, cx + step * 11, y + 3, 8, 14);
    }
    const d = p.last?.[m];
    if (!d) return;
    [...(d > 0 ? `+${d}` : `${d}`)].forEach((ch, k) => {
      const digit = DIGITS[ch];
      if (digit) drawSprite(b, digit, cx + p.max * 11 + 4 + k * 12, y + 3, 3);
    });
  });
  return b;
}

/** A scene, six pixels a cell, as wide as its picture and centred in its height. */
export function sceneBitmap(art: Art, p: Extract<Picture, { kind: 'scene' }>): Bitmap {
  const [w, h] = PICTURE_SIZE.scene;
  const b = bitmap(w, h);
  drawSprite(b, sceneArt(art, p.scene, p.variant), 0, Math.floor((h - CELL * SCENE_H) / 2), CELL);
  return b;
}

/** Each sprite box's frame in pixels (as wide again is left dark inside it), and the most pixels a cell. */
const SPRITE_LOOK: Readonly<Record<SpriteBox, { frame: number; cell: number }>> = {
  large: { frame: 2, cell: CELL },
  small: { frame: 1, cell: 3 },
  crest: { frame: 0, cell: 5 },
  icon: { frame: 1, cell: 4 },
  badge: { frame: 2, cell: 10 },
  emblem: { frame: 0, cell: 10 },
};

/** A sprite in its box: framed or not, as many pixels a cell as fit (up to the box's most), and
 * centred. A Steward's 16 x 16 face in the large box is drawn just as a portrait is. */
export function spriteBitmap(p: Extract<Picture, { kind: 'sprite' }>): Bitmap {
  const [w, h] = SPRITE_SIZE[p.size];
  const { frame, cell } = SPRITE_LOOK[p.size];
  const b = bitmap(w, h);
  if (frame) {
    fillRect(b, 0, 0, w, h);
    fillRect(b, frame, frame, w - 2 * frame, h - 2 * frame, 0);
  }
  const [sw, sh] = sizeOf(p.sprite);
  if (!sw || !sh) return b;
  const inset = 2 * frame;
  const [roomW, roomH] = [w - 2 * inset, h - 2 * inset];
  const k = Math.max(1, Math.min(cell, Math.floor(roomW / sw), Math.floor(roomH / sh)));
  // Too big even at a pixel a cell, it is cut at the frame rather than drawn over it.
  const inside = bitmap(roomW, roomH);
  drawSprite(inside, p.sprite, Math.max(0, Math.floor((roomW - k * sw) / 2)), Math.max(0, Math.floor((roomH - k * sh) / 2)), k);
  blit(b, inside, inset, inset);
  return b;
}
