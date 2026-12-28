import { describe, expect, it } from 'vitest';
import { chapterNames, type ChapterNamesInput } from './chapterNames';
import type { GlossaryEntry } from './types';

const pic = { type: 'image/png', bytes: new ArrayBuffer(1) };
const e = (id: string, english: string, extra: Partial<GlossaryEntry> = {}): GlossaryEntry => ({ id, bookId: 'b', original: english, english, kind: 'person', status: 'ok', locked: false, createdAt: 1, updatedAt: 1, ...extra });
const glossary = [
  e('klein', 'Klein Moretti', { picture: pic, gender: 'he' }),
  e('danitz', 'Danitz', { aliases: ['Blazing'] }),
  e('sun', 'Eternal Blazing Sun', { kind: 'god' }),
  e('club', 'Tarot Club', { kind: 'group', picture: pic }),
  e('maybe', 'Leonard Mitchell', { status: 'review' }),
];
const text = 'Klein entered the Tarot Club.\n\n“Praise the Eternal Blazing Sun,” said Klein.\n\nLeonard Mitchell and Danitz waited.';
const input: ChapterNamesInput = { text, glossary, chapterNumber: 3, storyPictures: true, lineFaces: true, sceneCast: true };

describe('the names in a chapter', () => {
  it('finds the scene, the speaker, their face and the picture', () => {
    const out = chapterNames(input);
    expect(out.named).toEqual([['klein'], ['klein'], ['danitz']]);
    expect(out.speakerIds[1]).toBe('klein');
    expect(out.faces.map((g) => g?.id)).toEqual([undefined, 'klein', undefined]);
    expect(out.scenes.map((g) => g?.id)).toEqual(['club', undefined, undefined]);
  });

  it('follows the Look settings', () => {
    const out = chapterNames({ ...input, storyPictures: false, lineFaces: false, sceneCast: false });
    expect(out.scenes).toEqual([]);
    expect(out.faces.some(Boolean)).toBe(false);
    expect(out.named).toBeUndefined();
  });

  it('uses the translator’s labels only when they line up with the paragraphs', () => {
    expect(chapterNames({ ...input, labels: [null, 'Danitz', null] }).speakerIds[1]).toBe('danitz');
    expect(chapterNames({ ...input, labels: ['Danitz'] }).speakerIds[1]).toBe('klein');
  });

  it('has nothing to show while the text loads', () => {
    expect(chapterNames({ ...input, text: undefined })).toMatchObject({ shownParas: [], scenes: [], speakerIds: [], faces: [] });
  });
});
