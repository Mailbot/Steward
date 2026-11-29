// Where to play: your own server, at its address with its token if it needs one, or Steward Cloud,
// with the token you get by signing in there. Your own server is the one in the page's address
// (?server=…&token=…, kept for next time; a token kept for another server is never sent to it), else the one kept, else the one the app was built for
// (VITE_STEWARD_SERVER, in a packed .ehpk), else the server this page came from. Steward Cloud is
// at the address the app was built with (VITE_STEWARD_CLOUD); the copy of the app the cloud serves
// itself (VITE_STEWARD_HOSTED) plays the cloud it came from, and a ?token= in its address is your
// cloud token. Until a choice is kept, a copy built for the cloud and no server of its own starts
// on the cloud. Kept with the Even app's own storage (it outlasts the WebView's), or a browser's
// localStorage. The theme is the server's to keep: the picker lists the themes it has, and a switch
// is asked of it. So is the difficulty: its picker shows the one the state names, and a change is
// asked of the server.

import { DIFFICULTIES, type Difficulty, type ThemeList } from '@steward/engine';

/** Your own server, or Steward Cloud. */
export type Where = 'own' | 'cloud';

export interface Settings {
  where: Where;
  /** Your own server's address, and its token if it needs one. */
  server: string;
  token: string | null;
  /** Your Steward Cloud token, from signing in. */
  cloudToken: string | null;
}

/** What the app was built with: the server it plays by default, Steward Cloud's address, and
 * whether it is the copy the cloud serves itself. */
export interface Built {
  server?: string;
  cloud?: string;
  hosted?: boolean;
}

export interface Store {
  get(key: string): Promise<string | null>;
  set(key: string, value: string): Promise<void>;
}

export const KEYS = { where: 'steward.where', server: 'steward.server', token: 'steward.token', cloudToken: 'steward.cloud-token' } as const;

/** An address as typed: trimmed, with a scheme, without a trailing slash. */
export function tidyServer(s: string): string {
  const t = s.trim().replace(/\/+$/, '');
  return !t || /^https?:\/\//i.test(t) ? t : `http://${t}`;
}

const pageOrigin = (url: URL) => (/^https?:$/.test(url.protocol) ? url.origin : '');

/** Steward Cloud's address: this page's own server when the cloud served the page, else the one
 * the app was built with; null if this copy of the app knows of none. */
export function cloudOf(href: string, built: Built): string | null {
  const own = pageOrigin(new URL(href));
  if (built.hosted && own) return own;
  return tidyServer(built.cloud ?? '') || null;
}

/** The server to play and the token to give it. */
export function playing(s: Settings, cloud: string | null): { server: string; token: string | null } {
  return s.where === 'cloud' && cloud ? { server: cloud, token: s.cloudToken } : { server: s.server, token: s.token };
}

export async function loadSettings(store: Store, href: string, built: Built = {}): Promise<Settings> {
  const url = new URL(href);
  const [server, token] = [url.searchParams.get('server'), url.searchParams.get('token')];
  // A token with no server named beside it, on the page the cloud served, is a cloud token.
  const forCloud = !server && cloudOf(href, built) !== null && !!built.hosted;
  if (server) {
    const named = tidyServer(server);
    const kept = await store.get(KEYS.server);
    await store.set(KEYS.server, named);
    await store.set(KEYS.where, 'own');
    // A server named in a link never gets the token kept for another: a link someone sends you
    // cannot carry your token off. It has the token named beside it, or none.
    if (named !== tidyServer(kept ?? '') && token === null) await store.set(KEYS.token, '');
  }
  if (token !== null) {
    await store.set(forCloud ? KEYS.cloudToken : KEYS.token, token);
    if (forCloud) await store.set(KEYS.where, 'cloud');
  }
  const where = await store.get(KEYS.where);
  return {
    where: where === 'own' || where === 'cloud' ? where : built.hosted || (built.cloud && !built.server) ? 'cloud' : 'own',
    server: tidyServer(server ?? (await store.get(KEYS.server)) ?? built.server ?? '') || pageOrigin(url),
    token: (forCloud ? null : token) || (await store.get(KEYS.token)) || null,
    cloudToken: (forCloud ? token : null) || (await store.get(KEYS.cloudToken)) || null,
  };
}

/** A sign-in page's address, if it is one to send a player to: http or https, nothing else (an
 * address the server gives could otherwise run script on this page). */
export function signInAddress(address: string): URL | null {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url : null;
  } catch {
    return null;
  }
}

export async function saveSettings(store: Store, s: Settings): Promise<Settings> {
  const tidy: Settings = { where: s.where, server: tidyServer(s.server), token: s.token?.trim() || null, cloudToken: s.cloudToken?.trim() || null };
  await store.set(KEYS.where, tidy.where);
  await store.set(KEYS.server, tidy.server);
  await store.set(KEYS.token, tidy.token ?? '');
  await store.set(KEYS.cloudToken, tidy.cloudToken ?? '');
  return tidy;
}

/** A theme as the picker offers it. */
export interface ThemeChoice {
  id: string;
  label: string;
  /** False for a broken theme: shown, but it cannot be picked. */
  available: boolean;
  /** Why it cannot be picked. */
  note: string | null;
  active: boolean;
}

/** The server's themes for the picker: each by its name, the broken ones unavailable with their reason. */
export function themeChoices(list: ThemeList): ThemeChoice[] {
  return list.themes.map((t) => ({
    id: t.id,
    label: t.broken ? `${t.name} (unavailable)` : t.name,
    available: !t.broken,
    note: t.broken ? `${t.name} is unavailable: ${t.broken}` : null,
    active: t.id === list.active,
  }));
}

/** A difficulty as the picker offers it, in the app's own words. */
export interface DifficultyChoice {
  id: Difficulty;
  label: string;
}

const DIFFICULTY_LABELS: Readonly<Record<Difficulty, string>> = { easy: 'Easy', normal: 'Normal', hard: 'Hard' };

/** The difficulties for the picker, easiest first. */
export function difficultyChoices(): DifficultyChoice[] {
  return DIFFICULTIES.map((id) => ({ id, label: DIFFICULTY_LABELS[id] }));
}
