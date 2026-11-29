// Encoded pictures, kept by their key (draw.ts pictureKey), so a look or a scene that comes back is
// not drawn and encoded again. A few dozen at most; past that, the least recently used go. Two
// asks for one picture at once share one encoding, and one that fails is not kept.

export class PngCache {
  private readonly limit: number;
  private readonly kept = new Map<string, Promise<Uint8Array>>();
  hits = 0;
  misses = 0;

  constructor(limit = 32) {
    if (!Number.isInteger(limit) || limit < 1) throw new Error(`a cache keeps at least one picture, not ${limit}`);
    this.limit = limit;
  }

  get size(): number {
    return this.kept.size;
  }

  has(key: string): boolean {
    return this.kept.has(key);
  }

  /** The picture known by `key`: kept, or made by `make` and kept. */
  get(key: string, make: () => Promise<Uint8Array>): Promise<Uint8Array> {
    const known = this.kept.get(key);
    if (known) {
      this.hits++;
      this.kept.delete(key);
      this.kept.set(key, known);
      return known;
    }
    this.misses++;
    const made = make();
    this.kept.set(key, made);
    made.catch(() => {
      if (this.kept.get(key) === made) this.kept.delete(key);
    });
    while (this.kept.size > this.limit) this.kept.delete(this.kept.keys().next().value!);
    return made;
  }
}
