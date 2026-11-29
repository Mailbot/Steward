// A microphone to answer in your own spoken words. In the Even app it is the glasses': opened, it
// sends what it hears as events of 16 kHz mono PCM, signed 16-bit little-endian, a tenth of a
// second each. That is how the Even Hub simulator sends the computer's microphone, and the glasses
// are taken to do the same (which is why speaking is experimental). In a browser it is the
// computer's own, asked for when first opened, and its sound is turned into the same PCM. Where
// there is none, speaking is not offered.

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

/** Sound as the browser hears it (samples from -1 to 1, at `rate` a second) as 16 kHz PCM: each
 * sample is the mean of those it stands for, so nothing above what 16 kHz can carry folds back in. */
export function pcmFromSamples(samples: Float32Array, rate: number): Uint8Array<ArrayBuffer> {
  const step = rate / PCM_RATE;
  const n = Math.floor(samples.length / step);
  const out = new DataView(new ArrayBuffer(n * PCM_BYTES));
  for (let i = 0; i < n; i++) {
    const from = Math.floor(i * step);
    const to = Math.max(from + 1, Math.floor((i + 1) * step));
    let sum = 0;
    for (let j = from; j < to; j++) sum += samples[j]!;
    const v = Math.max(-1, Math.min(1, sum / (to - from)));
    out.setInt16(i * PCM_BYTES, Math.round(v < 0 ? v * 0x8000 : v * 0x7fff), true);
  }
  return new Uint8Array(out.buffer);
}

/** What the browser's microphone needs: a secure page, getUserMedia and Web Audio. */
interface BrowserAudio {
  isSecureContext?: boolean;
  navigator?: { mediaDevices?: { getUserMedia?: (c: MediaStreamConstraints) => Promise<MediaStream> } };
  AudioContext?: typeof AudioContext;
}

/** The computer's own microphone, in a browser. The browser asks you the first time it opens. */
export class BrowserMicrophone implements Microphone {
  readonly available: boolean;
  private readonly env: BrowserAudio;
  private readonly log: (message: string) => void;
  /** The sound it is hearing, while open. */
  private open: { stream: MediaStream; context: AudioContext; node: ScriptProcessorNode } | null = null;
  /** Bumped by each start and stop, so a start that ends after a stop leaves it off. */
  private turn = 0;

  constructor(env: BrowserAudio = globalThis as BrowserAudio, log: (message: string) => void = () => {}) {
    this.env = env;
    this.log = log;
    this.available = !!(env.isSecureContext && env.navigator?.mediaDevices?.getUserMedia && env.AudioContext);
  }

  async start(onFrame: (pcm: Uint8Array) => void): Promise<boolean> {
    if (!this.available) return false;
    this.stop();
    const turn = ++this.turn;
    let stream: MediaStream;
    try {
      stream = await this.env.navigator!.mediaDevices!.getUserMedia!({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    } catch (e) {
      this.log(`the microphone did not open: ${(e as Error)?.message ?? e}`);
      return false;
    }
    if (turn !== this.turn) {
      for (const t of stream.getTracks()) t.stop();
      return false;
    }
    const context = new this.env.AudioContext!();
    const source = context.createMediaStreamSource(stream);
    // A tenth of a second or so at a time, as the glasses send it.
    const node = context.createScriptProcessor(4096, 1, 1);
    node.onaudioprocess = (e) => onFrame(pcmFromSamples(e.inputBuffer.getChannelData(0), context.sampleRate));
    // It only runs when it leads somewhere: to the speakers, silenced.
    const silent = context.createGain();
    silent.gain.value = 0;
    source.connect(node);
    node.connect(silent);
    silent.connect(context.destination);
    this.open = { stream, context, node };
    return true;
  }

  stop(): void {
    this.turn++;
    const o = this.open;
    if (!o) return;
    this.open = null;
    o.node.onaudioprocess = null;
    o.node.disconnect();
    for (const t of o.stream.getTracks()) t.stop();
    o.context.close().catch((e: unknown) => this.log(`the microphone did not close: ${(e as Error)?.message ?? e}`));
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
