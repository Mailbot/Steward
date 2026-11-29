// Which server to play, from the page's address, what was kept, what the app was built for, or the
// page's own; Steward Cloud, where the app finds it and when it is played; the server's themes as
// the picker offers them; and the difficulties.

import { DIFFICULTIES } from '@steward/engine';
import { describe, expect, it } from 'vitest';
import { KEYS, cloudOf, difficultyChoices, loadSettings, playing, saveSettings, signInAddress, themeChoices, tidyServer, type Store } from '../src/settings.ts';

function memory(init: Record<string, string> = {}): Store & { data: Record<string, string> } {
  const data = { ...init };
  return {
    data,
    async get(k) {
      return k in data ? data[k]! : null;
    },
    async set(k, v) {
      data[k] = v;
    },
  };
}

describe('which server', () => {
  it('tidies an address as typed', () => {
    expect(tidyServer(' 192.168.1.20:8090/ ')).toBe('http://192.168.1.20:8090');
    expect(tidyServer('https://steward.example.com')).toBe('https://steward.example.com');
    expect(tidyServer('')).toBe('');
  });

  it('plays the server the page came from, by default', async () => {
    expect(await loadSettings(memory(), 'http://10.0.0.5:8090/')).toEqual({ where: 'own', server: 'http://10.0.0.5:8090', token: null, cloudToken: null });
  });

  it('takes the address bar first, and keeps it', async () => {
    const store = memory({ [KEYS.server]: 'http://old:8090', [KEYS.where]: 'cloud' });
    const s = await loadSettings(store, 'http://10.0.0.5:8090/?server=192.168.1.9:8090&token=abc', { server: 'http://built:8090', cloud: 'https://cloud' });
    expect(s).toEqual({ where: 'own', server: 'http://192.168.1.9:8090', token: 'abc', cloudToken: null });
    expect(store.data).toEqual({ 'steward.server': 'http://192.168.1.9:8090', 'steward.token': 'abc', 'steward.where': 'own' });
  });

  it('never sends a token kept for one server to another a link names', async () => {
    const kept = () => memory({ [KEYS.server]: 'http://home:8090', [KEYS.token]: 'mine', [KEYS.where]: 'own' });
    // A link to another server: no token goes with it.
    const other = kept();
    expect(await loadSettings(other, 'http://home:8090/?server=https://evil.example')).toMatchObject({ server: 'https://evil.example', token: null });
    expect(other.data[KEYS.token]).toBe('');
    // The same server: the token kept is still its own.
    expect(await loadSettings(kept(), 'http://home:8090/?server=home:8090')).toMatchObject({ server: 'http://home:8090', token: 'mine' });
    // Another server with its own token named beside it.
    expect(await loadSettings(kept(), 'http://home:8090/?server=http://other:8090&token=theirs')).toMatchObject({ server: 'http://other:8090', token: 'theirs' });
  });

  it('sends a player to sign in at a web address alone, never one that could run script', () => {
    expect(signInAddress('https://sign-in.example/')?.host).toBe('sign-in.example');
    expect(signInAddress('http://10.0.0.5:8091')?.host).toBe('10.0.0.5:8091');
    expect(signInAddress('javascript://evil.example/%0aalert(1)')).toBeNull();
    expect(signInAddress('data:text/html,hi')).toBeNull();
    expect(signInAddress('not an address')).toBeNull();
  });

  it('then what was kept, then what it was built for', async () => {
    expect((await loadSettings(memory({ [KEYS.server]: 'http://kept:8090' }), 'http://page/', { server: 'http://built:8090' })).server).toBe('http://kept:8090');
    expect((await loadSettings(memory(), 'file:///index.html', { server: 'http://built:8090' })).server).toBe('http://built:8090');
    expect((await loadSettings(memory(), 'file:///index.html')).server).toBe('');
  });

  it('keeps what was set', async () => {
    const store = memory();
    const set = { where: 'cloud', server: '192.168.1.20:8090', token: '  ', cloudToken: ' s1.abc.def ' } as const;
    expect(await saveSettings(store, set)).toEqual({ where: 'cloud', server: 'http://192.168.1.20:8090', token: null, cloudToken: 's1.abc.def' });
    expect(store.data[KEYS.token]).toBe('');
    expect(await loadSettings(store, 'file:///x')).toEqual({ where: 'cloud', server: 'http://192.168.1.20:8090', token: null, cloudToken: 's1.abc.def' });
  });
});

describe('Steward Cloud', () => {
  it("is where the app was built to find it, or the page's own server when the cloud served the page", () => {
    expect(cloudOf('file:///index.html', { cloud: 'cloud.example/' })).toBe('http://cloud.example');
    expect(cloudOf('https://game.example/?token=x', { hosted: true })).toBe('https://game.example');
    expect(cloudOf('http://10.0.0.5:8090/', {})).toBeNull();
    expect(cloudOf('file:///index.html', { hosted: true })).toBeNull();
  });

  it('is played with the cloud token when chosen, and your own server otherwise', () => {
    const s = { where: 'cloud', server: 'http://own:8090', token: 'mine', cloudToken: 's1.abc.def' } as const;
    expect(playing(s, 'https://game.example')).toEqual({ server: 'https://game.example', token: 's1.abc.def' });
    expect(playing({ ...s, where: 'own' }, 'https://game.example')).toEqual({ server: 'http://own:8090', token: 'mine' });
    // A copy of the app that knows of no cloud plays your own server, whatever was kept.
    expect(playing(s, null)).toEqual({ server: 'http://own:8090', token: 'mine' });
  });

  it('is chosen by default on the page the cloud served, and a token in its address is your cloud token', async () => {
    const store = memory({ [KEYS.token]: 'mine' });
    const s = await loadSettings(store, 'https://game.example/?token=s1.abc.def', { hosted: true });
    expect(s).toEqual({ where: 'cloud', server: 'https://game.example', token: 'mine', cloudToken: 's1.abc.def' });
    expect(store.data[KEYS.cloudToken]).toBe('s1.abc.def');
    expect((await loadSettings(memory(), 'https://game.example/', { hosted: true })).where).toBe('cloud');
  });

  it('is chosen by default in a copy built for the cloud and no server of its own', async () => {
    expect((await loadSettings(memory(), 'file:///index.html', { cloud: 'https://game.example' })).where).toBe('cloud');
    expect((await loadSettings(memory(), 'file:///index.html', { cloud: 'https://game.example', server: '' })).where).toBe('cloud');
  });

  it('is not chosen by default anywhere else, and keeps the choice made', async () => {
    expect((await loadSettings(memory(), 'file:///index.html', { cloud: 'https://game.example', server: 'http://own:8090' })).where).toBe('own');
    expect((await loadSettings(memory({ [KEYS.where]: 'cloud' }), 'file:///index.html', { cloud: 'https://game.example' })).where).toBe('cloud');
    expect((await loadSettings(memory({ [KEYS.where]: 'own' }), 'https://game.example/', { hosted: true })).where).toBe('own');
  });
});

describe('the theme picker', () => {
  it('offers each theme by name, the active one picked, a broken one unavailable with its reason', () => {
    const choices = themeChoices({
      active: 'stub',
      themes: [
        { id: 'fantasy', name: 'The Crooked Crown', hash: 'aaa', builtIn: true, broken: null },
        { id: 'stub', name: 'Blorp Quazz', hash: 'bbb', builtIn: false, broken: null },
        { id: 'odd', name: 'Odd One', hash: null, builtIn: false, broken: 'art.yaml: portraits.elder: is 15 x 16' },
      ],
    });
    expect(choices).toEqual([
      { id: 'fantasy', label: 'The Crooked Crown', available: true, note: null, active: false },
      { id: 'stub', label: 'Blorp Quazz', available: true, note: null, active: true },
      { id: 'odd', label: 'Odd One (unavailable)', available: false, note: 'Odd One is unavailable: art.yaml: portraits.elder: is 15 x 16', active: false },
    ]);
  });

  it('offers nothing when the server has no themes to list', () => {
    expect(themeChoices({ active: 'fantasy', themes: [] })).toEqual([]);
  });
});

describe('the difficulty picker', () => {
  it('offers every difficulty the game has, easiest first, in the app\'s own words', () => {
    expect(difficultyChoices()).toEqual([
      { id: 'easy', label: 'Easy' },
      { id: 'normal', label: 'Normal' },
      { id: 'hard', label: 'Hard' },
    ]);
    expect(difficultyChoices().map((c) => c.id)).toEqual([...DIFFICULTIES]);
  });
});
