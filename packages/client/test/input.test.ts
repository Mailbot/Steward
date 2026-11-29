// The ring's gestures and the app's comings and goings, read from the glasses' events, one
// gesture taken once, and the sound the microphone sends.

import { OsEventTypeList, type EvenHubEvent } from '@evenrealities/even_hub_sdk';
import { describe, expect, it } from 'vitest';
import { Debounce, actionOf, pcmOf } from '../src/input.ts';

const textEvent = (eventType?: OsEventTypeList): EvenHubEvent => ({ textEvent: { containerID: 5, containerName: 'choices', eventType } as never });
const sysEvent = (eventType?: OsEventTypeList): EvenHubEvent => ({ sysEvent: { eventType } as never });

describe('gestures', () => {
  it('reads swipes, taps, double taps and long presses', () => {
    expect(actionOf(textEvent(OsEventTypeList.SCROLL_TOP_EVENT))).toBe('up');
    expect(actionOf(textEvent(OsEventTypeList.SCROLL_BOTTOM_EVENT))).toBe('down');
    expect(actionOf(textEvent(OsEventTypeList.CLICK_EVENT))).toBe('tap');
    expect(actionOf(textEvent(OsEventTypeList.DOUBLE_CLICK_EVENT))).toBe('double');
    expect(actionOf(sysEvent(OsEventTypeList.DOUBLE_CLICK_EVENT))).toBe('double');
    expect(actionOf(sysEvent(OsEventTypeList.LONG_PRESS_EVENT))).toBe('long');
  });

  it('takes an event with no type as a tap (a tap is 0, which may be left out)', () => {
    expect(actionOf(textEvent(undefined))).toBe('tap');
    expect(actionOf(sysEvent(undefined))).toBe('tap');
    expect(actionOf({ listEvent: { containerID: 1 } as never })).toBe('tap');
  });

  it('reads the app coming to the front, going back, and being closed', () => {
    expect(actionOf(sysEvent(OsEventTypeList.FOREGROUND_ENTER_EVENT))).toBe('front');
    expect(actionOf(sysEvent(OsEventTypeList.FOREGROUND_EXIT_EVENT))).toBe('back');
    expect(actionOf(sysEvent(OsEventTypeList.SYSTEM_EXIT_EVENT))).toBe('closed');
    expect(actionOf(sysEvent(OsEventTypeList.ABNORMAL_EXIT_EVENT))).toBe('closed');
  });

  it('ignores what is not a gesture', () => {
    expect(actionOf({})).toBeNull();
    expect(actionOf({ audioEvent: { audioPcm: new Uint8Array(2) } as never })).toBeNull();
    expect(actionOf(sysEvent(OsEventTypeList.IMU_DATA_REPORT))).toBeNull();
    expect(actionOf(sysEvent(OsEventTypeList.LONG_PRESS_RELEASE_EVENT))).toBeNull();
  });
});

describe('what the microphone hears', () => {
  it('comes as bytes of sound, however the app passed them on', () => {
    const bytes = new Uint8Array([1, 2, 3, 250]);
    expect(pcmOf({ audioEvent: { audioPcm: bytes } as never })).toBe(bytes);
    expect(pcmOf({ audioEvent: { audioPcm: [1, 2, 3, 250] } as never })).toEqual(bytes);
    expect(pcmOf({ audioEvent: { audioPcm: 'AQID+g==' } as never })).toEqual(bytes);
  });

  it('is nothing in an event without it, or with none in it', () => {
    expect(pcmOf({})).toBeNull();
    expect(pcmOf(textEvent(OsEventTypeList.CLICK_EVENT))).toBeNull();
    expect(pcmOf({ audioEvent: { audioPcm: new Uint8Array(0) } as never })).toBeNull();
    expect(pcmOf({ audioEvent: {} as never })).toBeNull();
  });
});

describe('one gesture, once', () => {
  it('drops the same action arriving twice at once, not a second gesture', () => {
    const d = new Debounce(60);
    expect(d.accept('down', 1000)).toBe(true);
    expect(d.accept('down', 1010)).toBe(false);
    expect(d.accept('down', 1200)).toBe(true);
    expect(d.accept('up', 1205)).toBe(true);
  });

  it('takes the window it is given', () => {
    const d = new Debounce(500);
    expect(d.accept('tap', 0)).toBe(true);
    expect(d.accept('tap', 400)).toBe(false);
    expect(d.accept('tap', 950)).toBe(true);
  });
});
