// Encoded pictures kept by key: a hit is not made again, a miss is, the least recently used goes
// first, two asks at once share one making, and a failure is not kept.

import { describe, expect, it } from 'vitest';
import { PngCache } from '../src/pngcache.ts';

function counter() {
  const made: string[] = [];
  const make = (key: string) => async () => {
    made.push(key);
    return new TextEncoder().encode(key);
  };
  return { made, make };
}

describe('the PNG cache', () => {
  it('makes a picture on a miss, and gives the same bytes back on a hit', async () => {
    const cache = new PngCache(4);
    const { made, make } = counter();
    const first = await cache.get('portrait:wizard', make('portrait:wizard'));
    const again = await cache.get('portrait:wizard', make('portrait:wizard'));
    expect(again).toBe(first);
    expect(made).toEqual(['portrait:wizard']);
    expect([cache.hits, cache.misses]).toEqual([1, 1]);
  });

  it('lets the least recently used go when full', async () => {
    const cache = new PngCache(2);
    const { made, make } = counter();
    await cache.get('a', make('a'));
    await cache.get('b', make('b'));
    await cache.get('a', make('a'));
    await cache.get('c', make('c'));
    expect(cache.size).toBe(2);
    expect([cache.has('a'), cache.has('b'), cache.has('c')]).toEqual([true, false, true]);
    await cache.get('b', make('b'));
    expect(made).toEqual(['a', 'b', 'c', 'b']);
  });

  it('shares one making between two asks at once', async () => {
    const cache = new PngCache();
    const { made, make } = counter();
    const [x, y] = await Promise.all([cache.get('bars:5', make('bars:5')), cache.get('bars:5', make('bars:5'))]);
    expect(x).toBe(y);
    expect(made).toEqual(['bars:5']);
  });

  it('does not keep a picture that could not be made, so the next ask tries again', async () => {
    const cache = new PngCache();
    await expect(cache.get('scene:story', () => Promise.reject(new Error('no canvas')))).rejects.toThrow('no canvas');
    expect(cache.has('scene:story')).toBe(false);
    const { made, make } = counter();
    await cache.get('scene:story', make('scene:story'));
    expect(made).toEqual(['scene:story']);
  });

  it('keeps at least one', () => {
    expect(() => new PngCache(0)).toThrow('at least one picture');
    expect(() => new PngCache(1.5)).toThrow('at least one picture');
  });
});
