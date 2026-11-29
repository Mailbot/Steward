// A microphone to answer in your own spoken words: the glasses', through the Even app. Opened, it
// sends what it hears as events of 16 kHz mono PCM, signed 16-bit little-endian, a tenth of a
// second each. That is how the Even Hub simulator sends the computer's microphone, and the glasses
// are taken to do the same (which is why speaking is experimental). In a plain browser there is
// none, and speaking is not offered.

import { AudioInputSource, type EvenAppBridge } from '@evenrealities/even_hub_sdk';

/** Samples a second, and bytes a sample. */
export const PCM_RATE = 16_000;
export const PCM_BYTES = 2;

export interface Microphone {
  /** Whether there is one to hear you with. */
  readonly available: boolean;
  /** Opens it: each frame heard goes to `onFrame` until it is stopped. False if it did not open. */
  start(onFrame: (pcm: Uint8Array) => void): Promise<boolean>;
  /** Turns it off (and does nothing if it is off). */
  stop(): void;
}

/** No microphone: speaking is not offered. */
export const NO_MICROPHONE: Microphone = {
  available: false,
  start: () => Promise.resolve(false),
  stop: () => {},
};

/** The glasses' microphone. The app's one listener for the glasses' events hands it each frame
 * heard (`heard`), which goes on to whoever opened it. */
export class GlassesMicrophone implements Microphone {
  readonly available = true;
  private readonly bridge: Pick<EvenAppBridge, 'audioControl'>;
  private readonly log: (message: string) => void;
  /** Where frames go while it is open (or opening). */
  private onFrame: ((pcm: Uint8Array) => void) | null = null;

  constructor(bridge: Pick<EvenAppBridge, 'audioControl'>, log: (message: string) => void = () => {}) {
    this.bridge = bridge;
    this.log = log;
  }

  async start(onFrame: (pcm: Uint8Array) => void): Promise<boolean> {
    this.onFrame = onFrame;
    let opened = false;
    try {
      opened = await this.bridge.audioControl(true, AudioInputSource.Glasses);
    } catch (e) {
      this.log(`the microphone did not open: ${(e as Error)?.message ?? e}`);
    }
    // Stopped while it opened: it stays off.
    if (this.onFrame !== onFrame) return false;
    if (!opened) this.onFrame = null;
    return opened;
  }

  stop(): void {
    if (!this.onFrame) return;
    this.onFrame = null;
    this.bridge.audioControl(false).catch((e: unknown) => this.log(`the microphone did not close: ${(e as Error)?.message ?? e}`));
  }

  /** A frame the glasses heard. */
  heard(pcm: Uint8Array): void {
    this.onFrame?.(pcm);
  }
}

/** Frames heard, end to end, as one stretch of sound. */
export function joined(frames: readonly Uint8Array[]): Uint8Array<ArrayBuffer> {
  const all = new Uint8Array(frames.reduce((n, f) => n + f.length, 0));
  let at = 0;
  for (const f of frames) {
    all.set(f, at);
    at += f.length;
  }
  return all;
}
