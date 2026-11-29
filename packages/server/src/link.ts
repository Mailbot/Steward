// Connecting Claude Code on a computer to a player's game, without copying a token anywhere. The
// Steward plugin asks for a link and is given a short code, a secret it keeps to itself, and a
// page to open. The player opens it, signs in, checks the code is the one Claude Code showed, and
// connects: the link is approved with their token. The plugin's next call claims the token with
// the secret, and the link is gone.
//
// Links are kept in memory for a quarter of an hour; a server that restarts meanwhile forgets
// them, and the plugin asks for a new one when the next session starts.

import { createHash, randomBytes, randomInt, timingSafeEqual } from 'node:crypto';

/** How long a link may wait to be approved and claimed. */
export const LINK_MS = 15 * 60_000;
/** The most links waiting at once; past it the oldest go. */
export const MAX_LINKS = 500;
/** Letters and digits that cannot be mistaken for each other. */
const ALPHABET = 'BCDFGHJKLMNPQRSTVWXZ23456789';
/** A code as it is shown: two groups of four. */
export const CODE = /^[B-Z2-9]{4}-[B-Z2-9]{4}$/;

interface Waiting {
  secret: Buffer;
  until: number;
  token: string | null;
}

export type Claimed = { token: string } | 'waiting' | 'gone';

const hashOf = (secret: string) => createHash('sha256').update(secret).digest();

export class Links {
  private readonly waiting = new Map<string, Waiting>();
  private readonly now: () => number;

  constructor(now: () => number = Date.now) {
    this.now = now;
  }

  /** A new link: its code, to show, and its secret, to claim it with. */
  start(): { code: string; secret: string } {
    this.sweep();
    while (this.waiting.size >= MAX_LINKS) this.waiting.delete(this.waiting.keys().next().value!);
    let code: string;
    do {
      const c = Array.from({ length: 8 }, () => ALPHABET[randomInt(ALPHABET.length)]).join('');
      code = `${c.slice(0, 4)}-${c.slice(4)}`;
    } while (this.waiting.has(code));
    const secret = randomBytes(24).toString('base64url');
    this.waiting.set(code, { secret: hashOf(secret), until: this.now() + LINK_MS, token: null });
    return { code, secret };
  }

  /** Approves the link `code` with `token`. False if there is no such link waiting. */
  approve(code: string, token: string): boolean {
    const w = this.live(code);
    if (!w || w.token !== null) return false;
    w.token = token;
    return true;
  }

  /** The token the link `code` was approved with, given its secret; then the link is gone. */
  claim(code: string, secret: string): Claimed {
    const w = this.live(code);
    if (!w) return 'gone';
    const given = hashOf(secret);
    if (!timingSafeEqual(given, w.secret)) return 'gone';
    if (w.token === null) return 'waiting';
    this.waiting.delete(code);
    return { token: w.token };
  }

  private live(code: string): Waiting | null {
    const w = this.waiting.get(code);
    if (!w) return null;
    if (w.until <= this.now()) {
      this.waiting.delete(code);
      return null;
    }
    return w;
  }

  private sweep(): void {
    const now = this.now();
    for (const [code, w] of this.waiting) if (w.until <= now) this.waiting.delete(code);
  }
}
