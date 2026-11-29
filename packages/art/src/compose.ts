// What came of a choice, as a scene put together from a kit. A scene is a situation (where things
// go) filled with parts (a figure in a pose, a thing, a place), then a mood drawn round them, on a
// stage of 48 x 17 cells: rows 0 to 5 are sky, where moods go; rows 6 to 15 the stage; row 16 the
// ground. Parts are ideas rather than a setting ("a figure holds up a thing"): a theme draws its
// own, and may redraw the glyphs the moods are made of, while the situations and moods stay as
// they are. A new scene is a new line in the table, not a new drawing.

import {
  SCENE_H,
  SCENE_IDS,
  SCENE_W,
  type Art,
  type Glyph,
  type Mood,
  type Pose,
  type SceneId,
  type SceneLine,
  type Situation,
  type Thing,
} from '@steward/engine';
import { enlarge, mirror, sizeOf, turn, type Sprite } from './sprite.ts';

/** What a scene is drawn with: the theme's parts, and any glyphs it redraws. */
export type Kit = Pick<Art, 'figure' | 'thing' | 'place' | 'glyph'>;

const GROUND_Y = SCENE_H - 1;
/** How many figures in a crowd when a line does not say. */
const CROWD = 5;
const DOT: Sprite = ['#'];

/** The moods' glyphs, for a theme that does not redraw them. */
export const DEFAULT_GLYPHS: Readonly<Record<Glyph, Sprite>> = {
  heart: ['.#.#.', '#####', '.###.', '..#..'],
  spark: ['.#.', '###', '.#.'],
  cloud: ['.....####.......', '...########.....', '..###########...', '.##############.', '################'],
  raincloud: ['...####.....', '.########...', '############', '.##########.'],
  bolt: ['..##', '.##.', '####', '.##.', '##..'],
  smoke: ['..##...##.', '.####.####', '##########', '.########.'],
  pest: ['##.##', '.###.', '..#..'],
  missile: ['#.....', '.#####', '#.....'],
  ground: ['#.'.repeat(SCENE_W / 2)],
  stand: ['.###########.', '#############'],
};

/** The scenes shown after an answer, each one or more lines: where there are several, a number
 * picks one. A theme may replace any scene's lines with its own. */
export const SCENES: Readonly<Record<SceneId, readonly SceneLine[]>> = {
  'people-up': [
    { situation: 'crowd', pose: 'cheer', mood: 'joy' },
    { situation: 'pile', thing: 'goods', mood: 'joy' },
    { situation: 'solo', pose: 'kneel', thing: 'goods', mood: 'joy' },
  ],
  'people-down': [
    { situation: 'crowd', pose: 'hold', mood: 'anger' },
    { situation: 'solo', pose: 'walk', place: 'house', mood: 'sorrow' },
  ],
  'wealth-up': [
    { situation: 'pile', thing: 'wealth', mood: 'wonder' },
    { situation: 'solo', pose: 'hold', thing: 'wealth', mood: 'glory' },
  ],
  'wealth-down': [{ situation: 'object', thing: 'container', mood: 'want' }],
  'power-up': [{ situation: 'crowd', pose: 'stand', thing: 'tool', count: 4, mood: 'glory' }],
  'power-down': [{ situation: 'solo', pose: 'fallen', thing: 'tool', mood: 'sorrow' }],
  'magic-up': [
    { situation: 'place', place: 'tower', mood: 'wonder' },
    { situation: 'solo', pose: 'hold', thing: 'light', mood: 'wonder' },
  ],
  'magic-down': [{ situation: 'place', place: 'tower', broken: true, mood: 'ruin' }],
  treasure: [{ situation: 'object', thing: 'prize', mood: 'glory' }],
  saved: [{ situation: 'place', place: 'barrier', mood: 'threat' }],
  story: [{ situation: 'pair', thing: 'message', mood: 'wonder' }],
  // A major story's chapter won: a cheering crowd. Its finale: two raising the prize together, or
  // the great place in its glory.
  chapter: [{ situation: 'crowd', pose: 'cheer', mood: 'glory' }],
  finale: [
    { situation: 'pair', thing: 'prize', mood: 'glory' },
    { situation: 'place', place: 'tower', mood: 'glory' },
  ],
};

/** A scene's lines under a theme: its own, if it gives any, else the table's. */
export function sceneLines(art: Pick<Art, 'scenes'>, id: SceneId): readonly SceneLine[] {
  const own = art.scenes[id];
  return own?.length ? own : SCENES[id];
}

/** Every scene line a theme shows, with its scene. */
export function allSceneLines(art: Pick<Art, 'scenes'>): [SceneId, SceneLine][] {
  return SCENE_IDS.flatMap((id) => sceneLines(art, id).map((line): [SceneId, SceneLine] => [id, line]));
}

/** One of a scene's lines, picked by `n` (the same n, the same picture), drawn. */
export function sceneArt(art: Kit & Pick<Art, 'scenes'>, id: SceneId, n: number): Sprite {
  const lines = sceneLines(art, id);
  return drawScene(lines[Math.abs(Math.trunc(n)) % lines.length]!, art);
}

/** A scene drawn, and how many lit cells of its parts fell off the stage (0 when it fits). */
export interface Composed {
  sprite: Sprite;
  clipped: number;
}

/** A line drawn: its situation, then its mood round whatever the situation put there, on the ground. */
export function compose(line: SceneLine, kit: Kit): Composed {
  const stage = new Stage(kit);
  SITUATIONS[line.situation](stage, line);
  stage.counting = false;
  if (line.mood) MOODS[line.mood](stage, stage.extent());
  stage.put(stage.glyph('ground'), 0, GROUND_Y);
  return { sprite: stage.cells.map((row) => row.join('')), clipped: stage.clipped };
}

export function drawScene(line: SceneLine, kit: Kit): Sprite {
  return compose(line, kit).sprite;
}

/** Where things are on the stage: their bounds, in cells. */
interface Box {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

class Stage {
  readonly cells: string[][] = Array.from({ length: SCENE_H }, () => Array<string>(SCENE_W).fill('.'));
  readonly kit: Kit;
  /** Lit cells of the situation's parts that fell outside the stage. */
  clipped = 0;
  /** While the situation is drawn; a mood cut off at the edge is not counted. */
  counting = true;

  constructor(kit: Kit) {
    this.kit = kit;
  }

  glyph(name: Glyph): Sprite {
    return this.kit.glyph[name] ?? DEFAULT_GLYPHS[name];
  }

  /** Lays a sprite on the stage at (x, y), clipped to it. */
  put(s: Sprite, x: number, y: number): void {
    s.forEach((row, dy) => {
      for (let dx = 0; dx < row.length; dx++) {
        if (row[dx] !== '#') continue;
        const cells = this.cells[y + dy];
        const cx = x + dx;
        if (cells && cx >= 0 && cx < SCENE_W) cells[cx] = '#';
        else if (this.counting) this.clipped++;
      }
    });
  }

  /** A straight run of cells from (x0, y0) to (x1, y1), above the ground. */
  stroke(x0: number, y0: number, x1: number, y1: number): void {
    const n = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0), 1);
    for (let i = 0; i <= n; i++) {
      const x = Math.round(x0 + ((x1 - x0) * i) / n);
      const y = Math.round(y0 + ((y1 - y0) * i) / n);
      if (y < GROUND_Y) this.put(DOT, x, y);
    }
  }

  /** Puts the sprite at each spot clear of what is on the stage, and above the ground. */
  scatter(b: Box, s: Sprite, spots: readonly (readonly [number, number])[]): void {
    const [w, h] = sizeOf(s);
    for (const [x, y] of spots) {
      const clear = x + w < b.x0 - 1 || x > b.x1 + 1 || y + h < b.y0 - 1 || y > b.y1 + 1;
      if (clear && y + h <= GROUND_Y && x >= 0 && x + w <= SCENE_W) this.put(s, x, y);
    }
  }

  /** What the situation put on the stage, as bounds (a lone figure's, if nothing). */
  extent(): Box {
    const b = { x0: SCENE_W, y0: SCENE_H, x1: -1, y1: -1 };
    this.cells.forEach((row, y) => {
      if (y >= GROUND_Y) return;
      row.forEach((c, x) => {
        if (c !== '#') return;
        b.x0 = Math.min(b.x0, x);
        b.x1 = Math.max(b.x1, x);
        b.y0 = Math.min(b.y0, y);
        b.y1 = Math.max(b.y1, y);
      });
    });
    return b.x1 < 0 ? { x0: 20, y0: 8, x1: 27, y1: 15 } : b;
  }

  /** Where a figure in this pose stands, so its feet are on the ground. */
  standsAt(pose: Pose): number {
    return GROUND_Y - sizeOf(this.kit.figure[pose])[1];
  }

  /** A figure in a pose at (x, y), with its thing placed by the pose: raised, at its side,
   * offered, dropped or carried. */
  figure(pose: Pose, x: number, y: number, thing?: Thing, flip = false): void {
    const f = flip ? mirror(this.kit.figure[pose]) : this.kit.figure[pose];
    const [fw, fh] = sizeOf(f);
    this.put(f, x, y);
    if (!thing) return;
    const t = this.kit.thing[thing];
    const [tw, th] = sizeOf(t);
    if (pose === 'hold') this.put(t, (flip ? x - 2 : x + fw + 1) - Math.floor(tw / 2), y - th);
    else if (pose === 'stand') this.put(t, flip ? x - tw + 1 : x + fw - 1, y + fh - th);
    else if (pose === 'kneel') this.put(t, x + fw + 1, y + fh - th);
    else if (pose === 'fallen') {
      const lying = th > tw ? turn(t) : t;
      this.put(lying, x + fw + 2, GROUND_Y - sizeOf(lying)[1]);
    } else if (pose === 'walk') this.put(t, x - tw, y + 3);
  }
}

/** A place in ruins: its top bitten away down to a jagged line. */
function ruined(s: Sprite): Sprite {
  const [w, h] = sizeOf(s);
  const cut = Math.ceil(h * 0.45);
  const bitten = (r: number, x: number) => r < cut && x >= Math.floor(w * 0.3) + Math.floor((w * 0.7 * r) / cut) + (r % 2);
  return s.map((row, r) => [...row].map((c, x) => (bitten(r, x) ? '.' : c)).join(''));
}

/** Where each situation puts its parts. */
const SITUATIONS: Readonly<Record<Situation, (st: Stage, line: SceneLine) => void>> = {
  /** Figures in a row, all in one pose, each with the thing if there is one. */
  crowd(st, { pose = 'stand', thing, count = CROWD }) {
    const fw = sizeOf(st.kit.figure[pose])[0];
    const unit = fw + (thing && pose === 'stand' ? sizeOf(st.kit.thing[thing])[0] - 1 : 0);
    const gap = Math.floor((SCENE_W - count * unit) / (count + 1));
    for (let i = 0; i < count; i++) st.figure(pose, gap + i * (unit + gap), st.standsAt(pose) - (pose === 'cheer' ? i % 2 : 0), thing);
  },
  /** One figure, its thing placed by its pose; a place beside it (walked away from, if walking). */
  solo(st, { pose = 'stand', thing, place }) {
    let x = Math.floor((SCENE_W - sizeOf(st.kit.figure[pose])[0]) / 2);
    if (place) {
      const p = st.kit.place[place];
      const leaving = pose === 'walk';
      st.put(p, leaving ? 6 : 30, GROUND_Y - sizeOf(p)[1]);
      x = leaving ? 30 : 14;
      if (leaving) {
        st.stroke(x - 3, 10, x - 2, 10);
        st.stroke(x - 4, 12, x - 2, 12);
      }
    }
    st.figure(pose, x, st.standsAt(pose), thing);
  },
  /** Two figures facing in, holding one thing up between them. */
  pair(st, { thing = 'message' }) {
    const t = st.kit.thing[thing];
    const [tw, th] = sizeOf(t);
    const y = st.standsAt('hold');
    st.figure('hold', 14, y);
    st.figure('hold', 27, y, undefined, true);
    st.put(t, 24 - Math.floor(tw / 2), y - th);
  },
  /** Things heaped: four, with three on top. */
  pile(st, { thing = 'wealth' }) {
    const t = st.kit.thing[thing];
    const [tw, th] = sizeOf(t);
    const x0 = Math.floor((SCENE_W - (4 * tw + 3)) / 2);
    for (let i = 0; i < 4; i++) st.put(t, x0 + i * (tw + 1), GROUND_Y - th);
    for (let i = 0; i < 3; i++) st.put(t, x0 + Math.ceil((tw + 1) / 2) + i * (tw + 1), GROUND_Y - 2 * th);
  },
  /** One thing shown large on a stand; a container sits on the ground. */
  object(st, { thing = 'prize' }) {
    const t = st.kit.thing[thing];
    const [tw, th] = sizeOf(t);
    if (thing === 'container') {
      st.put(enlarge(t, 2), Math.floor((SCENE_W - 2 * tw) / 2), GROUND_Y - 2 * th);
      return;
    }
    const stand = st.glyph('stand');
    const [sw, sh] = sizeOf(stand);
    st.put(stand, Math.floor((SCENE_W - sw) / 2), GROUND_Y - sh);
    const k = 2 * th <= 11 ? 2 : 1;
    st.put(enlarge(t, k), Math.floor((SCENE_W - k * tw) / 2), GROUND_Y - sh - 1 - k * th);
  },
  /** One place, whole or in ruins (rubble at its foot). */
  place(st, { place = 'tower', broken }) {
    const p = broken ? ruined(st.kit.place[place]) : st.kit.place[place];
    const [pw, ph] = sizeOf(p);
    const x = Math.floor((SCENE_W - pw) / 2);
    st.put(p, x, GROUND_Y - ph);
    if (!broken) return;
    const rubble: [Sprite, number, number][] = [[['##'], pw + 1, 1], [DOT, pw + 4, 1], [['##', '##'], pw + 2, 5], [DOT, -3, 1]];
    for (const [s, dx, up] of rubble) st.put(s, x + dx, GROUND_Y - up);
  },
};

/** How each mood is drawn round what is on the stage (inside `b`): in the sky, or round it, never over it. */
const MOODS: Readonly<Record<Mood, (st: Stage, b: Box) => void>> = {
  /** Hearts and sparkles in the sky. */
  joy(st, b) {
    st.scatter(b, st.glyph('heart'), [[3, 1], [13, 0], [22, 1], [31, 0], [40, 1]]);
    st.scatter(b, st.glyph('spark'), [[9, 4], [36, 4], [18, 4], [27, 4]]);
  },
  /** Sparks scattered round. */
  wonder(st, b) {
    st.scatter(b, st.glyph('spark'), [[4, 2], [12, 0], [20, 3], [29, 1], [37, 3], [44, 0], [2, 9], [43, 9]]);
    st.scatter(b, DOT, [[8, 6], [25, 0], [41, 7], [16, 5], [33, 6], [6, 12], [45, 13]]);
  },
  /** Rays round it; over something as wide as a crowd, a fan of them above. */
  glory(st, b) {
    const cx = Math.round((b.x0 + b.x1) / 2);
    const cy = Math.round((b.y0 + b.y1) / 2);
    if (b.x1 - b.x0 > 30) {
      for (const [dx, dy] of [[-12, -1], [-6, -2], [0, -2], [6, -2], [12, -1]] as const) st.stroke(cx + dx, b.y0 - 2, cx + dx * 1.5, b.y0 - 2 + dy * 2);
      return;
    }
    st.stroke(b.x0 - 6, cy, b.x0 - 3, cy);
    st.stroke(b.x1 + 3, cy, b.x1 + 6, cy);
    st.stroke(b.x0 - 2, b.y0 - 1, b.x0 - 4, b.y0 - 3);
    st.stroke(b.x1 + 2, b.y0 - 1, b.x1 + 4, b.y0 - 3);
    if (b.y0 >= 4) st.stroke(cx, b.y0 - 4, cx, b.y0 - 2);
  },
  /** A storm cloud and a bolt: above it if there is room, else to one side. */
  anger(st, b) {
    const cloud = st.glyph('cloud');
    const [cw] = sizeOf(cloud);
    const cx = Math.round((b.x0 + b.x1) / 2);
    const x = b.y0 >= 7 ? Math.max(0, Math.min(SCENE_W - cw, cx - Math.floor(cw / 2))) : cx < SCENE_W / 2 ? 30 : 2;
    st.put(cloud, x, 0);
    st.put(st.glyph('bolt'), x + 13 > SCENE_W - 4 ? x - 4 : x + 13, 4);
  },
  /** A rain cloud: above it if there is room, else to one side. */
  sorrow(st, b) {
    const cloud = st.glyph('raincloud');
    const [cw] = sizeOf(cloud);
    const cx = Math.round((b.x0 + b.x1) / 2);
    const x = b.y0 >= 7 ? Math.max(0, Math.min(SCENE_W - cw, cx - Math.floor(cw / 2))) : cx < SCENE_W / 2 ? 33 : 3;
    st.put(cloud, x, 0);
    for (let i = 1; i < cw; i += 3) st.scatter(b, DOT, [[x + i, 5], [x + i - 1, 7], [x + i + 1, 9]]);
  },
  /** Smoke above it, rubble at its foot. */
  ruin(st, b) {
    const smoke = st.glyph('smoke');
    const [sw] = sizeOf(smoke);
    const top = Math.max(0, b.y0 - 5);
    st.scatter(b, smoke, [[b.x1 - 6, top], [b.x1 - 2, top], [b.x0 - 4, top]]);
    st.put(smoke, Math.min(SCENE_W - sw, b.x1 - 4), top);
    for (const x of [b.x1 + 2, b.x1 + 3, b.x0 - 3, b.x1 + 5]) st.put(DOT, x, GROUND_Y - 1);
  },
  /** Pests and dust. */
  want(st, b) {
    const cx = Math.round((b.x0 + b.x1) / 2);
    st.scatter(b, st.glyph('pest'), [[b.x0 - 8, Math.max(0, b.y0 - 3)], [b.x1 + 3, Math.max(0, b.y0 - 2)], [cx - 2, Math.max(0, b.y0 - 4)], [cx + 6, 0]]);
    st.scatter(b, DOT, [[b.x0 - 3, b.y0 + 2], [b.x1 + 4, b.y0 + 4], [b.x0 - 6, 14], [b.x1 + 7, 13]]);
  },
  /** Missiles aimed at it, from whichever side has room. */
  threat(st, b) {
    const cy = Math.round((b.y0 + b.y1) / 2);
    const fromLeft = b.x0 >= 10;
    const a = fromLeft ? st.glyph('missile') : mirror(st.glyph('missile'));
    const [aw] = sizeOf(a);
    const x = fromLeft ? b.x0 - aw - 2 : b.x1 + 3;
    st.put(a, x, cy - 4);
    st.put(a, x + (fromLeft ? -2 : 2), cy + 1);
    const edge = fromLeft ? b.x0 - 2 : b.x1 + 2;
    for (const [dx, dy] of [[0, -6], [-1, -7], [0, 4], [-1, 5]] as const) st.put(DOT, edge + (fromLeft ? dx : -dx), cy + dy);
  },
};
