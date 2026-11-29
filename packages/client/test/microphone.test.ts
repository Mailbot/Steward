// The glasses' microphone: opened and closed through the Even app, what it hears passed on only
// while it is open, and none at all in a plain browser.

import { AudioInputSource } from '@evenrealities/even_hub_sdk';
import { describe, expect, it } from 'vitest';
import { GlassesMicrophone, NO_MICROPHONE, joined } from '../src/microphone.ts';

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
