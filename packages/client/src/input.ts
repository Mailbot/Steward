// What the player did on the R1 ring (or either temple, which send the same): a swipe up or down,
// a tap, a double tap, a hold; or the app coming to the front, going back, or being closed. A
// tap's event type is 0, which the glasses' messages may leave out: an event with no type is a tap.
// The same events bring what the microphone hears, while it is open.

import { AudioEvent, OsEventTypeList as T, type EvenHubEvent } from '@evenrealities/even_hub_sdk';

export type Action = 'up' | 'down' | 'tap' | 'double' | 'long' | 'front' | 'back' | 'closed';

const ACTIONS: Partial<Record<T, Action>> = {
  [T.CLICK_EVENT]: 'tap',
  [T.SCROLL_TOP_EVENT]: 'up',
  [T.SCROLL_BOTTOM_EVENT]: 'down',
  [T.DOUBLE_CLICK_EVENT]: 'double',
  [T.LONG_PRESS_EVENT]: 'long',
  [T.FOREGROUND_ENTER_EVENT]: 'front',
  [T.FOREGROUND_EXIT_EVENT]: 'back',
  [T.ABNORMAL_EXIT_EVENT]: 'closed',
  [T.SYSTEM_EXIT_EVENT]: 'closed',
};

export function actionOf(event: EvenHubEvent): Action | null {
  const e = event.textEvent ?? event.listEvent ?? event.sysEvent;
  return e ? (ACTIONS[e.eventType ?? T.CLICK_EVENT] ?? null) : null;
}

/** The sound an event brings from the microphone, as bytes of PCM; null if it brings none. The app
 * may pass it on as a list of numbers or as base64 rather than bytes. */
export function pcmOf(event: EvenHubEvent): Uint8Array | null {
  const a = event.audioEvent;
  if (!a) return null;
  const pcm = a.audioPcm instanceof Uint8Array ? a.audioPcm : AudioEvent.tryFromJson(a)?.audioPcm;
  return pcm?.length ? pcm : null;
}

/** One gesture may arrive twice (as the box's event and as a system event): the same action again
 * within `windowMs` is the same gesture. */
export class Debounce {
  private readonly windowMs: number;
  private last: { action: Action; at: number } | null = null;

  constructor(windowMs = 60) {
    this.windowMs = windowMs;
  }

  accept(action: Action, now: number): boolean {
    const dup = this.last?.action === action && now - this.last.at < this.windowMs;
    this.last = { action, at: now };
    return !dup;
  }
}
