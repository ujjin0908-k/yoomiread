import { describe, expect, it } from 'vitest';
import { storyNumber, volumeMarks, volumeRanges } from './volumes';
const VOLUMES = [
    { from: 214, label: 'Volume 2', title: 'Faceless' },
    { from: 1, label: 'Volume 1', title: 'Clown' },
    { from: 1354, to: 1394, label: 'Volume 8', title: 'Fool' },
    { from: 1403, to: 1430, label: 'Side story', title: 'In Modern Day' },
];
const ch = (number, title = '') => ({ number, title });
describe('storyNumber', () => {
    it('reads the number at the start of the title', () => {
        expect(storyNumber(ch(220, 'Chapter 214: The Train'))).toBe(214);
        expect(storyNumber(ch(220, 'Ch. 214 - The Train'))).toBe(214);
        expect(storyNumber(ch(220, '第214章 火车'))).toBe(214);
        expect(storyNumber({ number: 220, title: '火车', titleEn: 'Chapter 214 The Train' })).toBe(214);
    });
    it('falls back to the place in the book', () => {
        expect(storyNumber(ch(214, 'The Train'))).toBe(214);
        expect(storyNumber(ch(7, 'A Chapter 214 mention later'))).toBe(7);
    });
});
describe('volumeRanges', () => {
    it('sorts the volumes and ends each before the next', () => {
        const r = volumeRanges(VOLUMES);
        expect(r.map((v) => [v.title, v.from, v.end])).toEqual([
            ['Clown', 1, 213],
            ['Faceless', 214, 1353],
            ['Fool', 1354, 1394],
            ['In Modern Day', 1403, 1430],
        ]);
    });
    it('leaves the last volume open when it has no end', () => {
        expect(volumeRanges([{ from: 1, label: 'Volume 1', title: 'A' }])[0].end).toBeUndefined();
    });
});
describe('volumeMarks', () => {
    it('opens and closes volumes on the right chapters', () => {
        expect(volumeMarks(VOLUMES, ch(1)).starts?.title).toBe('Clown');
        expect(volumeMarks(VOLUMES, ch(213)).ends?.title).toBe('Clown');
        expect(volumeMarks(VOLUMES, ch(213)).starts).toBeUndefined();
        expect(volumeMarks(VOLUMES, ch(214)).starts?.title).toBe('Faceless');
        expect(volumeMarks(VOLUMES, ch(1394)).ends?.title).toBe('Fool');
        expect(volumeMarks(VOLUMES, ch(1395))).toEqual({ starts: undefined, ends: undefined });
        expect(volumeMarks(VOLUMES, ch(1430)).ends?.title).toBe('In Modern Day');
    });
    it('goes by the title number when the book has extra pages', () => {
        expect(volumeMarks(VOLUMES, ch(216, 'Chapter 214: The Train')).starts?.title).toBe('Faceless');
        expect(volumeMarks(VOLUMES, ch(214, 'Chapter 212: Before')).starts).toBeUndefined();
    });
    it('has nothing for a book without volumes', () => {
        expect(volumeMarks(undefined, ch(1))).toEqual({});
    });
});
