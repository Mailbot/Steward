// The realm's files: kept and read back, written beside and moved over (a failed move leaves the
// old file), saves made during a write coalesced into one, an unreadable file set aside as .bad,
// the write-ahead queue there after a reload, and a new realm at the difficulty asked for.

import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { newRealm } from '@steward/engine';
import { FileStore, loadRealm, memoryLogger, memoryRealmStore, nodeFs, type StoreFs } from '../src/index.ts';
import { visitor } from '../../engine/test/helpers.ts';
import { cleanUp, tempDir } from './helpers.ts';

afterEach(cleanUp);

const failing = (code: string, message: string) => async () => {
  throw Object.assign(new Error(message), { code });
};

describe('the file store', () => {
  it('keeps a realm in <dir>/<id>.json and reads it back; nothing kept is null', async () => {
    const dir = join(tempDir('keep'), 'realms');
    const store = new FileStore(dir);
    expect(await store.load('fantasy')).toBeNull();
    await store.save('fantasy', '{"a":1}');
    expect(readFileSync(join(dir, 'fantasy.json'), 'utf8')).toBe('{"a":1}');
    expect(await store.load('fantasy')).toBe('{"a":1}');
    expect(existsSync(join(dir, 'fantasy.json.tmp'))).toBe(false);
  });

  it('writes beside the file and moves it over, so a failed move leaves the last good one', async () => {
    const dir = tempDir('atomic');
    await new FileStore(dir).save('stub', 'good');
    const broken = new FileStore(dir, { ...nodeFs, rename: failing('EIO', 'the disk is unwell') });
    await expect(broken.save('stub', 'half')).rejects.toThrow('the disk is unwell');
    expect(readFileSync(join(dir, 'stub.json'), 'utf8')).toBe('good');
    expect(readFileSync(join(dir, 'stub.json.tmp'), 'utf8')).toBe('half');
    // The next save that lands is whole.
    await new FileStore(dir).save('stub', 'better');
    expect(readFileSync(join(dir, 'stub.json'), 'utf8')).toBe('better');
  });

  it('coalesces saves made while one is being written: only the newest is written next', async () => {
    const dir = tempDir('coalesce');
    const writes: string[] = [];
    let release = () => {};
    const gate = new Promise<void>((done) => (release = done));
    const slow: StoreFs = {
      ...nodeFs,
      async writeFile(path, data) {
        writes.push(data);
        await gate;
        await nodeFs.writeFile(path, data);
      },
    };
    const store = new FileStore(dir, slow);
    const first = store.save('stub', 'one');
    await vi.waitFor(() => expect(writes).toEqual(['one']));
    const later = [store.save('stub', 'two'), store.save('stub', 'three')];
    release();
    await Promise.all([first, ...later]);
    expect(writes).toEqual(['one', 'three']);
    expect(readFileSync(join(dir, 'stub.json'), 'utf8')).toBe('three');
    await store.flush();
  });

  it('refuses a name that is not a theme id', async () => {
    const store = new FileStore(tempDir('names'));
    await expect(store.save('../outside', 'x')).rejects.toThrow('not a realm name');
    await expect(store.load('a/b')).rejects.toThrow('not a realm name');
  });
});

describe('a kept realm', () => {
  it('that cannot be read is set aside as .bad, and a new realm starts', async () => {
    const dir = tempDir('bad');
    writeFileSync(join(dir, 'stub.json'), '{"version": 1, "world": ');
    const log = memoryLogger();
    const realm = await loadRealm(new FileStore(dir), 'stub', log);
    expect(realm).toEqual(newRealm());
    expect(existsSync(join(dir, 'stub.json'))).toBe(false);
    expect(readFileSync(join(dir, 'stub.json.bad'), 'utf8')).toBe('{"version": 1, "world": ');
    expect(log.lines).toEqual([expect.stringMatching(/^warn the realm "stub" could not be read \(not JSON .*\); a new one starts, the old one kept as .*stub\.json\.bad$/)]);
  });

  it('of the wrong shape is set aside too', async () => {
    const dir = tempDir('shape');
    writeFileSync(join(dir, 'stub.json'), JSON.stringify({ ...newRealm(), version: 3 }));
    const log = memoryLogger();
    expect(await loadRealm(new FileStore(dir), 'stub', log)).toEqual(newRealm());
    expect(existsSync(join(dir, 'stub.json.bad'))).toBe(true);
    expect(log.lines[0]).toContain('unknown version 3');
  });

  it('plays at its own difficulty; a new one, for none kept or one that cannot be read, at the one asked for', async () => {
    const store = memoryRealmStore();
    const log = memoryLogger();
    expect((await loadRealm(store, 'stub', log, 'hard')).world.difficulty).toBe('hard');
    expect((await loadRealm(store, 'stub', log)).world.difficulty).toBe('normal');
    await store.save('stub', JSON.stringify(newRealm('easy')));
    expect((await loadRealm(store, 'stub', log, 'hard')).world.difficulty).toBe('easy');
    await store.save('stub', '{');
    expect((await loadRealm(store, 'stub', log, 'hard')).world.difficulty).toBe('hard');
  });

  it('keeps its write-ahead queue: the same visitors are there after a reload', async () => {
    const state = newRealm();
    state.reign.current = visitor({ id: 'v4' });
    state.queue.petitions = [visitor({ id: 'v5' }), visitor({ id: 'v6', name: 'Brin' })];
    state.queue.ahead.seed = visitor({ id: 'v7', kind: 'seed', title: 'The Well', premise: 'p' });
    state.queue.next = 8;
    const log = memoryLogger();
    for (const store of [new FileStore(tempDir('queue')), memoryRealmStore()]) {
      await store.save('stub', JSON.stringify(state));
      await store.flush();
      expect(await loadRealm(store, 'stub', log)).toEqual(state);
    }
    expect(log.lines).toEqual([]);
  });

  it('that the store cannot read at all is an error, not a new realm', async () => {
    const store = new FileStore(tempDir('unreadable'), { ...nodeFs, readFile: failing('EACCES', 'permission denied') });
    await expect(loadRealm(store, 'stub', memoryLogger())).rejects.toThrow('permission denied');
  });
});
