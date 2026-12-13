import { describe, expect, it } from 'vitest';
import { shortNames, withShortNames } from './shortNames';
import { firstSeen } from './world/seen';
import { speakersFrom, speakerOf } from './logic';
import type { GlossaryEntry } from './types';

const e = (id: string, english: string, original = english, extra: Partial<GlossaryEntry> = {}): GlossaryEntry => ({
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
});
