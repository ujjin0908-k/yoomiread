import { describe, expect, it } from 'vitest';
import { CHUNK, chunksOf } from './InChunks';

describe('long lists in pieces', () => {
  it('keeps every row once and in order', () => {
    const list = Array.from({ length: CHUNK * 3 + 7 }, (_, i) => i);
    const pieces = chunksOf(list);
    expect(pieces).toHaveLength(4);
    expect(pieces.flat()).toEqual(list);
    expect(pieces[3]).toHaveLength(7);
  });
  it('gives nothing for an empty list', () => expect(chunksOf([])).toEqual([]));
});
