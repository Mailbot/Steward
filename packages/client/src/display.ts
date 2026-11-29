// The screens on the G2, through the Even app (@evenrealities/even_hub_sdk). The first screen
// starts the page; one with the same boxes in the same places changes only the words, how bright
// they are and the pictures that differ (quick); one laid out otherwise rebuilds the page. One call
// to the glasses at a time, and only the latest screen: one superseded while another is being sent
// is skipped. A picture is sent only when it differs from what its box shows, its PNG made once
// and kept (pngcache.ts), and each one sent is measured: its bytes, and how long the glasses took
// to take it. A page with a frame (a border the other boxes sit inside) puts every box in order,
// the frame at the back.

import {
  CreateStartUpPageContainer,
  ImageContainerProperty,
  ImageRawDataUpdate,
  ImageRawDataUpdateResult,
  RebuildPageContainer,
  StartUpPageCreateResult,
  TextContainerProperty,
  TextContainerUpgrade,
  type EvenAppBridge,
} from '@evenrealities/even_hub_sdk';
import { pictureKey, picturePng } from './draw.ts';
import type { Display } from './game.ts';
import { PngCache } from './pngcache.ts';
import { PAD, sameLayout, type Screen, type TextBox } from './screens.ts';

/** One picture sent to the glasses. */
export interface PictureSent {
  /** The box it went to ("portrait", "bars", "scene"). */
  box: string;
  bytes: number;
  /** From asking the glasses to show it to their answer. */
  ms: number;
  /** When it was sent (ms since the epoch). */
  at: number;
}

export interface GlassesOptions {
  log: (message: string) => void;
  /** Told of every picture sent. */
  onPicture?: (sent: PictureSent) => void;
  cache?: PngCache;
  /** A clock for the send times. */
  now?: () => number;
}

/** How many of the pictures sent are kept to look at. */
const KEEP_SENT = 10;

export class GlassesDisplay implements Display {
  private readonly bridge: EvenAppBridge;
  private readonly opts: GlassesOptions;
  private readonly cache: PngCache;
  private readonly now: () => number;
  private shown: Screen | null = null;
  /** Each box's picture as last shown, by its key. */
  private readonly pictures = new Map<number, string>();
  private pending: Screen | null = null;
  private sending = false;
  /** The last pictures sent, newest first. */
  readonly sent: PictureSent[] = [];

  constructor(bridge: EvenAppBridge, opts: GlassesOptions) {
    this.bridge = bridge;
    this.opts = opts;
    this.cache = opts.cache ?? new PngCache();
    this.now = opts.now ?? (() => performance.now());
  }

  show(screen: Screen): void {
    this.pending = screen;
    if (!this.sending) void this.pump();
  }

  /** Resolves once nothing is waiting to be sent (tests). */
  async idle(): Promise<void> {
    while (this.sending) await new Promise((r) => setTimeout(r, 0));
  }

  leave(): void {
    // The glasses ask whether to close it.
    this.bridge.shutDownPageContainer(1).catch((e: unknown) => this.opts.log(`could not close: ${e}`));
  }

  private async pump(): Promise<void> {
    this.sending = true;
    for (let s = this.pending; s; s = this.pending) {
      this.pending = null;
      await this.send(s).catch((e: unknown) => this.opts.log(`the glasses did not take it: ${(e as Error)?.message ?? e}`));
    }
    this.sending = false;
  }

  private async send(s: Screen): Promise<void> {
    // Where boxes lie over one another, each is given its place, back to front: frames first.
    const order = s.texts.some((t) => t.frame) ? [...s.texts.filter((t) => t.frame), ...s.texts.filter((t) => !t.frame), ...s.images].map((b) => b.id) : null;
    const z = (id: number) => (order ? { zOrderIndex: order.indexOf(id) + 1 } : {});
    const page = {
      containerTotalNum: s.texts.length + s.images.length,
      textObject: s.texts.map((t) => new TextContainerProperty({
        ...placed(t), containerID: t.id, containerName: t.name, content: t.content, isEventCapture: t.capture ? 1 : 0,
        ...(t.level !== undefined && { textColor: t.level }),
        ...z(t.id),
      })),
      ...(s.images.length && {
        imageObject: s.images.map((i) => new ImageContainerProperty({ xPosition: i.x, yPosition: i.y, width: i.w, height: i.h, containerID: i.id, containerName: i.name, ...z(i.id) })),
      }),
    };
    if (!this.shown) {
      const result = await this.bridge.createStartUpPageContainer(new CreateStartUpPageContainer(page));
      if (result !== StartUpPageCreateResult.success) throw new Error(`the page was not started (result ${result})`);
      this.pictures.clear();
    } else if (!sameLayout(this.shown, s)) {
      if (!(await this.bridge.rebuildPageContainer(new RebuildPageContainer(page)))) throw new Error('the page was not rebuilt');
      this.pictures.clear();
    } else {
      const before = new Map(this.shown.texts.map((t) => [t.id, t]));
      for (const t of s.texts) {
        const was = before.get(t.id);
        const level = t.level ?? 4;
        const relit = (was?.level ?? 4) !== level;
        if (was?.content === t.content && !relit) continue;
        await this.bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: t.id, containerName: t.name, content: t.content, ...(relit && { textColor: level }) }));
      }
    }
    this.shown = s;
    for (const img of s.images) {
      const key = pictureKey(s.art, img.picture);
      if (this.pictures.get(img.id) === key) continue;
      const png = await this.cache.get(`${key}@${img.w}x${img.h}`, () => picturePng(s.art, img.picture, img.w, img.h));
      const started = this.now();
      const result = await this.bridge.updateImageRawData(new ImageRawDataUpdate({ containerID: img.id, containerName: img.name, imageData: Array.from(png) }));
      this.record({ box: img.name, bytes: png.length, ms: Math.round(this.now() - started), at: Date.now() });
      if (result === ImageRawDataUpdateResult.success) this.pictures.set(img.id, key);
      else this.opts.log(`the ${img.name} picture was not shown (${result})`);
    }
  }

  private record(sent: PictureSent): void {
    this.sent.unshift(sent);
    this.sent.splice(KEEP_SENT);
    this.opts.onPicture?.(sent);
  }
}

/** Where a text box goes on the glasses. One with a border is padded inside it: the border and the
 * padding take the top and bottom too, and the box is laid out with room for them. One without is
 * set in from the sides, not padded, or its last line would no longer fit (it would scroll, and
 * take the ring's first swipe). */
function placed(t: TextBox): Partial<TextContainerProperty> {
  if (!t.border) return { xPosition: t.x + PAD, yPosition: t.y, width: t.w - 2 * PAD, height: t.h, paddingLength: 0, borderWidth: 0 };
  const b = t.border;
  return { xPosition: t.x, yPosition: t.y, width: t.w, height: t.h, paddingLength: b.pad, borderWidth: b.width, borderColor: b.level, borderRadius: b.radius };
}
