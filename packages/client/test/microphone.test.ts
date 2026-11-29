// The glasses' microphone: opened and closed through the Even app, what it hears passed on only
// while it is open, and none at all in a plain browser.

import { AudioInputSource } from '@evenrealities/even_hub_sdk';
import { describe, expect, it } from 'vitest';
import { BrowserMicrophone, GlassesMicrophone, NO_MICROPHONE, joined, pcmFromSamples } from '../src/microphone.ts';

/** The Even app's microphone control: what it was asked, and what it answers (or a hold until
 * `answer()`). */
function fakeBridge(opens: boolean | Error = true) {
  const asked: [boolean, AudioInputSource | undefined][] = [];
  let held: (() => void) | null = null;
  const bridge = {
    hold: false,
    audioControl(isOpen: boolean, source?: AudioInputSource): Promise<boolean> {
      asked.push([isOpen, source]);
      const said = () => (!isOpen ? Promise.resolve(true) : opens instanceof Error ? Promise.reject(opens) : Promise.resolve(opens));
      if (!isOpen || !bridge.hold) return said();
      return new Promise((resolve, reject) => {
        held = () => void said().then(resolve, reject);
      });
    },
  };
  return { bridge, asked, answer: () => held?.() };
}

describe('the glasses\' microphone', () => {
  it('opens the glasses\' microphone, passes on what it hears while open, and closes once', async () => {
    const { bridge, asked } = fakeBridge();
    const mic = new GlassesMicrophone(bridge);
    const heard: number[] = [];
    mic.heard(new Uint8Array([9]));
    expect(await mic.start((pcm) => heard.push(...pcm))).toBe(true);
    mic.heard(new Uint8Array([1, 2]));
    mic.heard(new Uint8Array([3]));
    mic.stop();
    mic.heard(new Uint8Array([4]));
    mic.stop();
    expect(heard).toEqual([1, 2, 3]);
    expect(asked).toEqual([[true, AudioInputSource.Glasses], [false, undefined]]);
    expect(mic.available).toBe(true);
  });

  it('says so when it does not open, and passes nothing on', async () => {
    for (const opens of [false, new Error('no glasses')]) {
      const { bridge, asked } = fakeBridge(opens);
      const logged: string[] = [];
      const mic = new GlassesMicrophone(bridge, (m) => logged.push(m));
      const heard: Uint8Array[] = [];
      expect(await mic.start((pcm) => heard.push(pcm))).toBe(false);
      mic.heard(new Uint8Array([1]));
      mic.stop();
      expect([heard, asked]).toEqual([[], [[true, AudioInputSource.Glasses]]]);
      expect(logged).toEqual(opens instanceof Error ? ['the microphone did not open: no glasses'] : []);
    }
  });

  it('stays off when stopped while it opens', async () => {
    const { bridge, asked, answer } = fakeBridge();
    bridge.hold = true;
    const mic = new GlassesMicrophone(bridge);
    const heard: Uint8Array[] = [];
    const started = mic.start((pcm) => heard.push(pcm));
    mic.stop();
    answer();
    expect(await started).toBe(false);
    mic.heard(new Uint8Array([1]));
    expect([heard, asked]).toEqual([[], [[true, AudioInputSource.Glasses], [false, undefined]]]);
  });

  it('is none at all in a plain browser', async () => {
    expect(NO_MICROPHONE.available).toBe(false);
    expect(await NO_MICROPHONE.start(() => {})).toBe(false);
    expect(() => NO_MICROPHONE.stop()).not.toThrow();
  });

  it('puts what it heard end to end', () => {
    expect(Array.from(joined([new Uint8Array([1, 2]), new Uint8Array([]), new Uint8Array([3])]))).toEqual([1, 2, 3]);
    expect(joined([])).toHaveLength(0);
  });
});

/** Samples in PCM, as numbers. */
const samplesOf = (pcm: Uint8Array) => Array.from({ length: pcm.length / 2 }, (_, i) => new DataView(pcm.buffer, pcm.byteOffset).getInt16(i * 2, true));

describe('sound from the browser, as PCM', () => {
  it('keeps 16 kHz sound as it is, and takes the mean of each three at 48 kHz', () => {
    expect(samplesOf(pcmFromSamples(new Float32Array([0, 0.5, -0.5, 1, -1]), 16_000))).toEqual([0, 16384, -16384, 32767, -32768]);
    expect(samplesOf(pcmFromSamples(new Float32Array([0.3, 0.6, 0.9, -0.3, -0.6, -0.9, 0.1]), 48_000))).toEqual([19660, -19661]);
  });

  it('clips what is out of range, and gives nothing for too little sound', () => {
    expect(samplesOf(pcmFromSamples(new Float32Array([2, -3]), 16_000))).toEqual([32767, -32768]);
    expect(pcmFromSamples(new Float32Array([0.5]), 48_000).length).toBe(0);
  });
});

describe('the browser\'s microphone', () => {
  /** A browser with a microphone: what it was asked for, its tracks stopped, its sound sent. */
  function browser(opts: { secure?: boolean; refuse?: boolean; hold?: boolean } = {}) {
    const seen = { asked: 0, stopped: 0, closed: 0 };
    let release: (() => void) | null = null;
    let process: ((e: { inputBuffer: { getChannelData: () => Float32Array } }) => void) | null = null;
    const stream = { getTracks: () => [{ stop: () => void seen.stopped++ }] } as unknown as MediaStream;
    class FakeContext {
      sampleRate = 48_000;
      destination = {};
      createMediaStreamSource() {
        return { connect: () => {} };
      }
      createScriptProcessor() {
        const node = { connect: () => {}, disconnect: () => {}, set onaudioprocess(fn: typeof process) { process = fn; }, get onaudioprocess() { return process; } };
        return node;
      }
      createGain() {
        return { gain: { value: 1 }, connect: () => {} };
      }
      close() {
        seen.closed++;
        return Promise.resolve();
      }
    }
    const env = {
      isSecureContext: opts.secure ?? true,
      navigator: {
        mediaDevices: {
          getUserMedia: () => {
            seen.asked++;
            if (opts.refuse) return Promise.reject(new Error('Permission denied'));
            if (opts.hold) return new Promise<MediaStream>((r) => (release = () => r(stream)));
            return Promise.resolve(stream);
          },
        },
      },
      AudioContext: FakeContext as unknown as typeof AudioContext,
    };
    return { env, seen, hear: (samples: number[]) => process?.({ inputBuffer: { getChannelData: () => new Float32Array(samples) } }), release: () => release?.() };
  }

  it('is there only on a secure page with a microphone and Web Audio', async () => {
    expect(new BrowserMicrophone(browser().env).available).toBe(true);
    expect(new BrowserMicrophone(browser({ secure: false }).env).available).toBe(false);
    expect(new BrowserMicrophone({ isSecureContext: true }).available).toBe(false);
    await expect(new BrowserMicrophone({}).start(() => {})).resolves.toBe(false);
  });

  it('sends what it hears as 16 kHz PCM until stopped, then lets go of the microphone', async () => {
    const b = browser();
    const mic = new BrowserMicrophone(b.env);
    const frames: Uint8Array[] = [];
    expect(await mic.start((f) => frames.push(f))).toBe(true);
    b.hear([0.3, 0.6, 0.9, -0.3, -0.6, -0.9]);
    expect(frames.map(samplesOf)).toEqual([[19660, -19661]]);
    mic.stop();
    expect([b.seen.stopped, b.seen.closed]).toEqual([1, 1]);
    b.hear([0.5, 0.5, 0.5]);
    expect(frames).toHaveLength(1);
    mic.stop();
    expect(b.seen.stopped).toBe(1);
  });

  it('does not open when refused, nor when stopped while the browser was still asking', async () => {
    const logged: string[] = [];
    expect(await new BrowserMicrophone(browser({ refuse: true }).env, (m) => logged.push(m)).start(() => {})).toBe(false);
    expect(logged).toEqual(['the microphone did not open: Permission denied']);
    const b = browser({ hold: true });
    const mic = new BrowserMicrophone(b.env);
    const started = mic.start(() => {});
    mic.stop();
    b.release();
    expect(await started).toBe(false);
    expect(b.seen.stopped).toBe(1);
  });
});
