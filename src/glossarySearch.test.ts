import { describe, expect, it } from 'vitest';
import { fold, searchGlossary } from './glossarySearch';
import type { GlossaryEntry } from './types';

const e = (id: string, english: string, kind: GlossaryEntry['kind'] = 'person', extra: Partial<GlossaryEntry> = {}): GlossaryEntry => ({
  id,
  bookId: 'b',
  original: english,
  english,
  kind,
  status: 'ok',
  locked: false,
  createdAt: 1,
  updatedAt: 1,
  ...extra,
});

const all = [
  e('k', 'Klein Moretti', 'person', { original: '克莱恩·莫雷蒂', aliases: ['Dwayne Dantès', 'The Fool'] }),
  e('m', 'Melissa Moretti', 'person', { original: '梅丽莎·莫雷蒂' }),
  e('t', 'Tingen City', 'place', { note: 'A city in the Loen Kingdom where Klein lives.' }),
  e('n', 'Nighthawks', 'group'),
  e('f', 'The Fool', 'god'),
];
const ids = (q: string) => searchGlossary(all, q).map((g) => g.id);

describe('glossary search', () => {
  it('finds every kind, by any name, and the closest names first', () => {
    expect(ids('the fool')).toEqual(['k', 'f']);
    expect(ids('moretti')).toEqual(['k', 'm']);
    expect(ids('night')).toEqual(['n']);
  });

  it('ignores case and accents, and finds Chinese names and parts of them', () => {
    expect(ids('dantes')).toEqual(['k']);
    expect(ids('莫雷蒂')).toEqual(['k', 'm']);
    expect(ids('克莱恩')).toEqual(['k']);
  });

  it('finds the short name and puts note matches last', () => {
    expect(ids('klein')).toEqual(['k', 't']);
  });

  it('finds nothing for an empty search', () => {
    expect(ids('  ')).toEqual([]);
    expect(fold('Mr. Azik')).toBe('mr azik');
  });
});
