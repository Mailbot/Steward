// The theme library: the built-in themes load, a whole pack gives its client pack, a broken custom
// theme is listed with its reasons, a folder leading outside its root is refused unread, an id
// must be its folder's and not a built-in's, and the hash follows the content.

import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeLibrary, clientPack, isGood, memoryLogger, scanThemes, themeInfo } from '../src/index.ts';
import { THEMES_DIR, cleanUp, linkDir, stubCopy, tempDir } from './helpers.ts';

afterEach(cleanUp);

describe('the built-in themes', () => {
  it('load whole: the fantasy with its art, and a client pack to draw it', () => {
    const fantasy = scanThemes({ builtIn: THEMES_DIR, custom: null }).find((e) => e.id === 'fantasy');
    expect(isGood(fantasy)).toBe(true);
    expect(fantasy).toMatchObject({ name: 'The Crooked Crown', builtIn: true, errors: [] });
    expect(fantasy!.hash).toMatch(/^[0-9a-f]{16}$/);
    expect(Object.keys(fantasy!.theme!.art!.portraits)).toHaveLength(fantasy!.theme!.looks.length + 2);
    expect(clientPack(fantasy!.theme!, fantasy!.hash!)!.art).toBe(fantasy!.theme!.art);
  });

  it('need their art.yaml: a theme without one is listed broken', () => {
    const root = tempDir('no-art');
    rmSync(join(stubCopy(root, 'stub'), 'art.yaml'));
    const [stub] = scanThemes({ builtIn: root, custom: null });
    expect(stub!.theme).toBeNull();
    expect(stub!.errors).toEqual(['art.yaml: missing: a theme needs its art.yaml']);
    expect(themeInfo(stub!)).toEqual({ id: 'stub', name: 'Blorp Quazz', hash: null, builtIn: true, broken: 'art.yaml: missing: a theme needs its art.yaml' });
  });

  it('with their art give a client pack of words and art', () => {
    const root = tempDir('pack');
    stubCopy(root, 'stub');
    const [stub] = scanThemes({ builtIn: root, custom: null });
    expect(isGood(stub)).toBe(true);
    const pack = clientPack(stub!.theme!, stub!.hash!)!;
    expect(Object.keys(pack)).toEqual(['id', 'name', 'hash', 'lexicon', 'meters', 'items', 'looks', 'news_look', 'art']);
    expect(pack).toMatchObject({ id: 'stub', name: 'Blorp Quazz', hash: stub!.hash, looks: ['blib', 'blob', 'blub'] });
    expect(pack.art.portraits.blib).toHaveLength(16);
    expect(JSON.stringify(pack)).not.toContain('a wobbly wubble');
  });
});

describe('custom themes', () => {
  it('are listed broken with their reasons, beside the good ones', () => {
    const builtIn = tempDir('built-in');
    const custom = tempDir('custom');
    stubCopy(builtIn, 'stub');
    stubCopy(custom, 'good-one');
    stubCopy(custom, 'no-who', (t) => t.replace('waiting: { who: Shushy Plonk, text:', 'waiting: { text:'));
    writeFileSync(join(custom, 'not-a-theme.txt'), 'ignored');
    mkdirSync(join(custom, 'Bad Name'));
    const entries = scanThemes({ builtIn, custom });
    expect(entries.map((e) => [e.id, e.builtIn, isGood(e)])).toEqual([
      ['stub', true, true],
      ['Bad Name', false, false],
      ['good-one', false, true],
      ['no-who', false, false],
    ]);
    expect(entries[3]!.errors).toEqual(['theme.yaml: lexicon.waiting.who: missing']);
    expect(entries[3]!.name).toBe('Blorp Quazz');
    expect(entries[1]!.errors[0]).toMatch(/^the folder's name must be the theme's id/);
  });

  it('that lead outside their folder are refused unread', () => {
    const custom = tempDir('custom-links');
    const outside = tempDir('outside');
    stubCopy(outside, 'elsewhere');
    linkDir(join(outside, 'elsewhere'), join(custom, 'elsewhere'));
    const log = memoryLogger();
    const [entry] = scanThemes({ builtIn: tempDir('none'), custom, log });
    expect(entry).toMatchObject({ id: 'elsewhere', theme: null, errors: ['resolves outside the themes folder; not read'] });
    expect(entry!.name).toBe('elsewhere');
    expect(log.lines).toEqual([]);
  });

  it('must carry their folder\'s id, and not a built-in\'s', () => {
    const builtIn = tempDir('ids-built-in');
    const custom = tempDir('ids-custom');
    stubCopy(builtIn, 'stub');
    stubCopy(custom, 'stub');
    stubCopy(custom, 'renamed', (t) => t.replace('id: renamed', 'id: other'));
    const [, renamed, clash] = scanThemes({ builtIn, custom });
    expect(renamed!.errors).toEqual(['theme.yaml: id: is "other", but the folder is "renamed"']);
    expect(clash!.errors[0]).toMatch(/^a built-in theme has this id/);
  });

  it('dropped in later are found on the next scan; a missing folder holds none', () => {
    const builtIn = tempDir('later');
    const library = new ThemeLibrary({ builtIn, custom: join(builtIn, 'nowhere') });
    expect(library.scan()).toEqual([]);
    stubCopy(builtIn, 'stub');
    expect(library.find('stub')).toBeUndefined();
    library.scan();
    expect(isGood(library.find('stub'))).toBe(true);
  });
});

describe('a theme\'s hash', () => {
  it('is the same for the same bytes, and changes with any word', () => {
    const [a, b, c] = ['a', 'b', 'c'].map((n) => tempDir(`hash-${n}`));
    stubCopy(a!, 'stub');
    stubCopy(b!, 'stub');
    stubCopy(c!, 'stub', (t) => t.replace('approve: Yarp', 'approve: Yerp'));
    const [ha, hb, hc] = [a, b, c].map((root) => scanThemes({ builtIn: root!, custom: null })[0]!.hash);
    expect(ha).toBe(hb);
    expect(hc).not.toBe(ha);
  });
});
