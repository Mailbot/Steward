// The glasses: boxes that hold all their lines, inside their borders; only the pictures that
// changed are sent (a choice that moves the meters sends the meters alone), each measured; text and
// its brightness updated in place; a frame put behind what it holds; and only the latest screen
// sent.

import { ImageRawDataUpdateResult, StartUpPageCreateResult, type EvenAppBridge, type ImageContainerProperty, type TextContainerProperty } from '@evenrealities/even_hub_sdk';
import { describe, expect, it, vi } from 'vitest';
import { GlassesDisplay, type PictureSent } from '../src/display.ts';
import { picturePng } from '../src/draw.ts';
import { announcementScreen, arrivalScreen, chronicleScreen, CONTENTS, mainScreen, PAD, reactionScreen, sessionsScreen } from '../src/screens.ts';
import { LINE, lineCount } from '../src/text.ts';
import { FANTASY, LONG, STUB, announcement, chronicle, last, session, state, visitor } from './helpers.ts';

// No canvas here: a picture's PNG is a few bytes, its size by its box.
vi.mock('../src/draw.ts', async (importOriginal) => {
  const real = await importOriginal<typeof import('../src/draw.ts')>();
  return { ...real, picturePng: vi.fn(async (_art: unknown, _p: unknown, w: number) => new Uint8Array(w)) };
});

/** A bridge that keeps what it was sent; `hold` keeps the first page from being taken until let go. */
function fakeBridge(opts: { hold?: boolean; refuse?: boolean } = {}) {
  const pages: TextContainerProperty[][] = [];
  const imageBoxes: (ImageContainerProperty[] | undefined)[] = [];
  const upgrades: { name: string; content: string; textColor?: number }[] = [];
  const images: string[] = [];
  let release: () => void = () => {};
  const held = new Promise<void>((r) => (release = r));
  type Page = { textObject: TextContainerProperty[]; imageObject?: ImageContainerProperty[] };
  const bridge = {
    createStartUpPageContainer: async (p: Page) => {
      if (opts.hold) await held;
      pages.push(p.textObject);
      imageBoxes.push(p.imageObject);
      return StartUpPageCreateResult.success;
    },
    rebuildPageContainer: async (p: Page) => (pages.push(p.textObject), imageBoxes.push(p.imageObject), true),
    textContainerUpgrade: async (u: { containerName: string; content: string; textColor?: number }) => (upgrades.push({ name: u.containerName, content: u.content, ...(u.textColor !== undefined && { textColor: u.textColor }) }), true),
    updateImageRawData: async (u: { containerName: string }) => {
      images.push(u.containerName);
      return opts.refuse ? ImageRawDataUpdateResult.imageException : ImageRawDataUpdateResult.success;
    },
    shutDownPageContainer: async () => true,
  } as unknown as EvenAppBridge;
  return { bridge, pages, imageBoxes, upgrades, images, release: () => release() };
}

function display(bridge: EvenAppBridge, onPicture?: (p: PictureSent) => void) {
  let t = 0;
  const logged: string[] = [];
  const d = new GlassesDisplay(bridge, { log: (m) => logged.push(m), onPicture, now: () => (t += 7) });
  return { d, logged };
}

const main = (s = state()) => mainScreen({ state: s, error: null }, FANTASY);

describe('the glasses', () => {
  it('get boxes that hold all their lines, so none scrolls (and swallows a swipe)', async () => {
    const b = fakeBridge();
    const { d } = display(b.bridge);
    for (const s of [
      mainScreen({ state: state({ visitor: visitor({ request: LONG }), last: last({ outcome: LONG }) }), error: null }, FANTASY),
      reactionScreen({ visitor: visitor(), state: state({ last: last({ outcome: LONG, gift: 'Amulet of the Deep' }) }) }, FANTASY),
      chronicleScreen({ chronicle: chronicle(), error: null, ...CONTENTS }, FANTASY),
      sessionsScreen({ work: { sessions: [session(), session({ id: 's2' }), session({ id: 's3' }), session({ id: 's4' })], court: 's1', announcement: null }, cursor: 0 }, FANTASY),
      announcementScreen({ announcement: announcement({ text: LONG, notes: [LONG, LONG, LONG] }), cursor: 0 }, FANTASY),
      arrivalScreen(announcement(), FANTASY),
    ]) {
      d.show(s);
      await d.idle();
    }
    expect(b.pages).toHaveLength(6);
    for (const box of b.pages.flat()) {
      // The padding and the border both take room on every side.
      const inset = (box.paddingLength ?? 0) + (box.borderWidth ?? 0);
      const lines = lineCount(box.content!, box.width! - 2 * inset);
      expect(lines * LINE, `${box.containerName}: ${box.content}`).toBeLessThanOrEqual(box.height! - 2 * inset);
    }
  });

  it('get a bordered box padded inside its border, the rest set in from the sides, and each box\'s brightness', async () => {
    const b = fakeBridge();
    const { d } = display(b.bridge);
    d.show(announcementScreen({ announcement: announcement(), cursor: 2 }, FANTASY));
    await d.idle();
    const sent = (name: string) => b.pages[0]!.find((t) => t.containerName === name)!;
    expect(sent('banner')).toMatchObject({ xPosition: 0, width: 576, height: 36, borderWidth: 1, borderColor: 2, borderRadius: 8, paddingLength: 3 });
    expect(sent('prompt')).toMatchObject({ xPosition: 64, width: 512, height: 62, borderWidth: 1, borderColor: 2, borderRadius: 10, paddingLength: 3, textColor: 3 });
    expect(sent('response1')).toMatchObject({ xPosition: 64 + PAD, width: 512 - 2 * PAD, borderWidth: 0, paddingLength: 0, textColor: 2 });
    expect(sent('response2')).toMatchObject({ textColor: 4, content: '▶ ○ SQLite · One file, nothing else to run' });
    expect(sent('confirm')).toMatchObject({ height: 36, borderWidth: 1, borderColor: 2, paddingLength: 3, textColor: 1 });
    expect(sent('foot')).toMatchObject({ textColor: 1, isEventCapture: 1 });
    // A box that says no brightness is sent none: the glasses' own, the brightest.
    expect(sent('banner').textColor).toBeUndefined();
    // No frame on the page: no box is put in order.
    expect(b.pages[0]!.every((t) => t.zOrderIndex === undefined)).toBe(true);
  });

  it('move a cursor by changing words and brightness in place: no rebuild, and no picture sent again', async () => {
    const b = fakeBridge();
    const { d } = display(b.bridge);
    d.show(announcementScreen({ announcement: announcement(), cursor: 1 }, FANTASY));
    await d.idle();
    d.show(announcementScreen({ announcement: announcement(), cursor: 2 }, FANTASY));
    await d.idle();
    // Choosing, too.
    d.show(announcementScreen({ announcement: announcement(), cursor: 2, chosen: 1 }, FANTASY));
    await d.idle();
    expect(b.pages).toHaveLength(1);
    expect(b.images).toEqual(['face']);
    // Brightness sent only with a box whose brightness changed.
    expect(b.upgrades.map((u) => [u.name, u.textColor])).toEqual([['response1', 2], ['response2', 4], ['response2', undefined], ['confirm', 3]]);
    expect(b.upgrades[1]!.content).toBe('▶ ○ SQLite · One file, nothing else to run');
    expect(b.upgrades[3]!.content).toBe('     ■ Confirm response 2: SQLite');
    // The same on the sessions page: the mark and two rows, and no face again.
    const s = fakeBridge();
    const sessions = display(s.bridge).d;
    const work = { sessions: [session(), session({ id: 's2', at: 2000, status: 'waiting' })], court: null, announcement: null };
    sessions.show(sessionsScreen({ work, cursor: 0 }, FANTASY));
    await sessions.idle();
    sessions.show(sessionsScreen({ work, cursor: 1 }, FANTASY));
    await sessions.idle();
    expect([s.pages.length, s.images]).toEqual([1, ['face1', 'face2']]);
    expect(s.upgrades.map((u) => [u.name, u.textColor])).toEqual([['cursor', undefined], ['session1', 3], ['session2', 4]]);
  });

  it('put a frame behind what it holds, every box in order, and rebuild when the borders change', async () => {
    const b = fakeBridge();
    const { d } = display(b.bridge);
    d.show(arrivalScreen(announcement(), FANTASY));
    await d.idle();
    const texts = b.pages[0]!;
    const pictures = b.imageBoxes[0]!;
    expect(texts.find((t) => t.containerName === 'frame')).toMatchObject({ zOrderIndex: 1, borderWidth: 2, borderColor: 3, borderRadius: 14, content: '' });
    const order = [...texts, ...pictures].map((c) => c.zOrderIndex!);
    expect([...order].sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(b.images).toEqual(['left-crest', 'face', 'right-crest']);
    // Once the Steward has arrived, another page: no frame, so no order; the face sent again with it.
    d.show(announcementScreen({ announcement: announcement(), cursor: 0 }, FANTASY));
    await d.idle();
    expect(b.pages).toHaveLength(2);
    expect([...b.pages[1]!, ...b.imageBoxes[1]!].every((c) => c.zOrderIndex === undefined)).toBe(true);
    expect(b.images.slice(3)).toEqual(['face']);
  });

  it('get both pictures on the first screen, then only the meters when only the meters moved', async () => {
    const b = fakeBridge();
    const { d } = display(b.bridge);
    d.show(main());
    await d.idle();
    expect(b.images).toEqual(['portrait', 'bars']);
    d.show(main(state({ rev: 101, meters: { wealth: 3, people: 6, power: 5, magic: 9 } })));
    await d.idle();
    expect(b.images).toEqual(['portrait', 'bars', 'bars']);
    expect(b.pages).toHaveLength(1);
  });

  it('get the portrait for a new visitor who looks different, and nothing for one who looks the same', async () => {
    const b = fakeBridge();
    const { d } = display(b.bridge);
    d.show(main());
    await d.idle();
    d.show(main(state({ visitor: visitor({ id: 'v8', name: 'Brother Ansel' }) })));
    await d.idle();
    expect(b.images).toEqual(['portrait', 'bars']);
    d.show(main(state({ visitor: visitor({ id: 'v9', look: 'smith' }) })));
    await d.idle();
    expect(b.images).toEqual(['portrait', 'bars', 'portrait']);
    // Only the name changed each time; the plea is the same.
    expect(b.upgrades.map((u) => u.name)).toEqual(['who', 'who']);
  });

  it('change only the words that differ on the same layout, and rebuild for another layout', async () => {
    const b = fakeBridge();
    const { d } = display(b.bridge);
    d.show(main());
    await d.idle();
    d.show(main(state({ day: 13 })));
    await d.idle();
    expect(b.upgrades).toEqual([{ name: 'head', content: 'CROOKED CROWN · Ruler III · Day 13 · Best 30 · ◆ Amulet of the…' }]);
    d.show(reactionScreen({ visitor: visitor(), state: state() }, FANTASY));
    await d.idle();
    expect(b.pages).toHaveLength(2);
    // A rebuilt page has its pictures sent afresh.
    expect(b.images.slice(-2)).toEqual(['scene', 'bars']);
  });

  it('get only the latest screen: one superseded while another is being sent is skipped', async () => {
    const b = fakeBridge({ hold: true });
    const { d } = display(b.bridge);
    d.show(main());
    d.show(main(state({ day: 13 })));
    d.show(main(state({ day: 14 })));
    b.release();
    await d.idle();
    expect(b.pages).toHaveLength(1);
    expect(b.upgrades.map((u) => u.content)).toEqual(['CROOKED CROWN · Ruler III · Day 14 · Best 30 · ◆ Amulet of the…']);
  });

  it('are told each picture\'s bytes and send time, the last ten kept', async () => {
    const b = fakeBridge();
    const told: PictureSent[] = [];
    const { d } = display(b.bridge, (p) => told.push(p));
    d.show(main());
    await d.idle();
    expect(told.map((p) => [p.box, p.bytes, p.ms])).toEqual([['portrait', 104, 7], ['bars', 168, 7]]);
    for (let m = 0; m <= 10; m++) {
      d.show(main(state({ meters: { wealth: m, people: 6, power: 5, magic: 9 } })));
      await d.idle();
    }
    expect(d.sent).toHaveLength(10);
    expect(d.sent[0]).toBe(told.at(-1));
  });

  it('draw a picture once, and send it again from the cache when it comes back', async () => {
    const b = fakeBridge();
    const { d } = display(b.bridge);
    const draws = vi.mocked(picturePng);
    draws.mockClear();
    for (const wealth of [2, 3, 2]) {
      d.show(main(state({ meters: { wealth, people: 6, power: 5, magic: 9 } })));
      await d.idle();
    }
    expect(b.images).toEqual(['portrait', 'bars', 'bars', 'bars']);
    expect(draws).toHaveBeenCalledTimes(3);
  });

  it('send a picture again after the glasses refused it, or the theme changed', async () => {
    const refused = fakeBridge({ refuse: true });
    const r = display(refused.bridge);
    r.d.show(main());
    await r.d.idle();
    r.d.show(main(state({ day: 13 })));
    await r.d.idle();
    expect(refused.images).toEqual(['portrait', 'bars', 'portrait', 'bars']);
    expect(r.logged[0]).toMatch(/^the portrait picture was not shown/);

    const b = fakeBridge();
    const { d } = display(b.bridge);
    d.show(main());
    await d.idle();
    d.show(mainScreen({ state: state({}, STUB), error: null }, STUB));
    await d.idle();
    expect(b.images).toEqual(['portrait', 'bars', 'portrait', 'bars']);
  });
});
