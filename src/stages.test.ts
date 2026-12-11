import { describe, expect, it } from 'vitest';
import { makeBackup, parseBackup } from './backup';
import { atLine, pictureAt, stageAt, tidyStages } from './stages';
import { decodeRow, encodeRow } from './sync';
import type { GlossaryEntry, PictureStage } from './types';
import { worldAt } from './world/visible';

const pic = (n: number) => ({ type: 'image/jpeg', bytes: new Uint8Array([n]).buffer });
const stage = (from: number, n: number, label?: string): PictureStage => ({ from, label, picture: pic(n) });
const klein = (extra: Partial<GlossaryEntry> = {}): GlossaryEntry => ({
  id: 'k',
  bookId: 'b',
  original: '克莱恩',
  english: 'Klein Moretti',
  kind: 'person',
  status: 'ok',
  locked: false,
  createdAt: 1,
  updatedAt: 1,
  picture: pic(1),
  stages: [stage(214, 2, 'Sherlock Moriarty'), stage(483, 3, 'Gehrman Sparrow')],
  ...extra,
});
const byte = (p: { bytes: ArrayBuffer } | undefined) => (p ? new Uint8Array(p.bytes)[0] : undefined);

describe('looks over the story', () => {
  it('shows the newest look at or before the line, and the own picture before the first', () => {
    expect(byte(pictureAt(klein(), 1))).toBe(1);
    expect(byte(pictureAt(klein(), 213))).toBe(1);
    expect(byte(pictureAt(klein(), 214))).toBe(2);
    expect(byte(pictureAt(klein(), 600))).toBe(3);
    expect(stageAt(klein(), 600)?.label).toBe('Gehrman Sparrow');
    // No picture of its own: nothing before the first look.
    expect(pictureAt(klein({ picture: undefined }), 10)).toBeUndefined();
    // Nothing changes: the same object.
    const plain = klein({ stages: undefined });
    expect(atLine(plain, 999)).toBe(plain);
  });

  it('keeps one look per chapter, in chapter order', () => {
    const tidy = tidyStages([stage(483, 3), stage(214, 2), stage(214, 9)]);
    expect(tidy.map((s) => [s.from, byte(s.picture)])).toEqual([
      [214, 9],
      [483, 3],
    ]);
  });

  it('gives the world the look at its line', () => {
    const at = (line: number) =>
      worldAt({ entries: [klein()], links: [], events: [], notes: [], chapters: [], firstSeen: new Map([['k', 1]]) }, { line, spoilers: false }).entries[0];
    expect(byte(at(100).picture)).toBe(1);
    expect(byte(at(300).picture)).toBe(2);
  });

  it('keeps the looks through a backup and a sync', async () => {
    const raw = JSON.stringify(await makeBackup({ books: [{ id: 'b', title: 'LoM' } as never], chapters: [], notes: [], sessions: [], glossary: [klein()] }));
    const back = parseBackup(raw).glossary[0];
    expect(back.stages?.map((s) => [s.from, s.label, byte(s.picture)])).toEqual([
      [214, 'Sherlock Moriarty', 2],
      [483, 'Gehrman Sparrow', 3],
    ]);
    const row = decodeRow(JSON.parse(JSON.stringify(await encodeRow(klein() as unknown as Record<string, unknown>)))) as unknown as GlossaryEntry;
    expect(row.stages?.map((s) => byte(s.picture))).toEqual([2, 3]);
    expect(byte(row.picture)).toBe(1);
  });
});
