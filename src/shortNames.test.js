import { describe, expect, it } from 'vitest';
import { shortNames, withShortNames } from './shortNames';
import { firstSeen } from './world/seen';
import { speakersFrom, speakerOf } from './logic';
const e = (id, english, original = english, extra = {}) => ({
    id,
    bookId: 'b',
    original,
    english,
    kind: 'person',
    status: 'ok',
    locked: false,
    createdAt: 1,
    updatedAt: 1,
    ...extra,
});
describe('short names', () => {
    it('gives a Western name its first name, and a transliterated Chinese name the part before the dot', () => {
        const s = shortNames([e('k', 'Klein Moretti', '克莱恩·莫雷蒂', { aliases: ['Gehrman Sparrow', 'The Fool', 'Hero Bandit Black Emperor'] })]);
        expect(s.get('k')).toEqual(['Klein', 'Gehrman', '克莱恩']);
    });
    it('gives a Chinese-style name none: the family name comes first', () => {
        expect(shortNames([e('c', 'Cheng Shi', '程实')]).get('c')).toBeUndefined();
    });
    it('never takes a title or a common word', () => {
        const s = shortNames([e('a', 'Mr. Azik', '阿兹克'), e('o', 'Old Neil', '老尼尔'), e('l', 'Leonard Mitchell', '伦纳德·米切尔', { aliases: ['Dear Poet'] })]);
        expect(s.get('a')).toBeUndefined();
        expect(s.get('o')).toBeUndefined();
        expect(s.get('l')).toEqual(['Leonard', '伦纳德']);
    });
    it('leaves out a short name two people share, or one that is already a name in the glossary', () => {
        const s = shortNames([
            e('w1', 'William Augustus'),
            e('w2', 'William Lee'),
            e('t', 'Tingen Smith'),
            { ...e('city', 'Tingen'), kind: 'place' },
        ]);
        expect(s.get('w1')).toBeUndefined();
        expect(s.get('w2')).toBeUndefined();
        expect(s.get('t')).toBeUndefined();
    });
    it('takes nothing from an epithet before the name', () => {
        const s = shortNames([e('e', 'Elland Kag', '艾尔兰·卡格', { aliases: ['Just Elland'] }), e('h', 'Heath Doyle', '希思·道尔', { aliases: ['Bloodless Heath'] })]);
        expect(s.get('e')).toEqual(['Elland', '艾尔兰']);
        expect(s.get('h')).toEqual(['Heath', '希思']);
    });
    it('leaves out a short name the text uses as an everyday word', () => {
        const cast = [e('r', 'Frank Lee', '弗兰克·李'), e('k', 'Klein Moretti')];
        const text = 'To be frank, Klein looked up.';
        expect(shortNames(cast, text).get('r')).toEqual(['弗兰克']);
        expect(shortNames(cast, text).get('k')).toEqual(['Klein']);
        expect(firstSeen(cast, [{ number: 1, texts: [text] }, { number: 4, texts: ['Frank smiled.'] }]).get('r')).toBe(4);
    });
    it('never takes the World by surprise with a sentence that starts with "Just"', () => {
        const cast = [e('e', 'Elland Kag', '艾尔兰·卡格', { aliases: ['Just Elland'] })];
        expect(firstSeen(cast, [{ number: 2, texts: ['Just then, Dunn turned.'] }]).get('e')).toBeUndefined();
    });
    it('only for people', () => {
        expect(shortNames([{ ...e('g', 'Evernight Goddess'), kind: 'god' }]).size).toBe(0);
    });
    it('lets the World meet a person by their first name', () => {
        const cast = [e('k', 'Klein Moretti', '克莱恩·莫雷蒂')];
        const seen = firstSeen(cast, [{ number: 3, texts: ['Klein looked at the moon.'] }, { number: 7, texts: ['Klein Moretti sighed.'] }]);
        expect(seen.get('k')).toBe(3);
        expect(firstSeen(cast, [{ number: 2, texts: ['克莱恩看着月亮。'] }]).get('k')).toBe(2);
    });
    it('finds the speaker of a line that uses the first name', () => {
        const people = speakersFrom(withShortNames([e('k', 'Klein Moretti'), e('d', 'Dunn Smith')]));
        expect(speakerOf('“Captain, I am ready,” Klein said.', people)).toBe('k');
    });
    it('takes no short name from a possessive, a hyphen or an apostrophe', () => {
        const cast = [
            e('a', 'Goddess’s Sword'), e('b', 'Pale-White Empress'), e('c', "Ma'am Greed"), e('d', "Ol' Keaton"), e('m', 'Klein Moretti', undefined, { aliases: ['Clown Angel'] }),
        ];
        const s = shortNames(cast);
        expect([...s.keys()]).toEqual(['m']);
        expect(s.get('m')).toEqual(['Klein']);
    });
});
