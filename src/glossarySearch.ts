import type { GlossaryEntry } from './types';
import { shortNames } from './shortNames';

/**
 * Search in the cast and glossary: every kind at once (people, places, groups, gods, terms), by any name an entry goes
 * by (English, original, other names, short name) and then by its note. Letters are compared without case or accents,
 * so "dantes" finds Dwayne Dantès.
 *
 * Order: a name that is the search, then a name that starts with it, then a word of a name that starts with it, then a
 * name that holds it anywhere, then a match in the note only. Alphabetical within each.
 */

export const fold = (s: string) =>
  s
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[“”"'‘’.,·・()[\]【】]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

export function searchGlossary<T extends GlossaryEntry>(entries: T[], query: string): T[] {
  const q = fold(query);
  if (!q) return [];
  const short = shortNames(entries);
  const scored: { g: T; rank: number }[] = [];
  for (const g of entries) {
    const names = [g.english, g.original, ...(g.aliases ?? []), ...(short.get(g.id) ?? [])].filter(Boolean).map(fold);
    let rank = 0;
    if (names.some((n) => n === q)) rank = 5;
    else if (names.some((n) => n.startsWith(q))) rank = 4;
    else if (names.some((n) => n.split(' ').some((w) => w.startsWith(q)))) rank = 3;
    else if (names.some((n) => n.includes(q))) rank = 2;
    else if (q.length >= 3 && fold([g.note, g.profile?.line].filter(Boolean).join(' ')).includes(q)) rank = 1;
    if (rank) scored.push({ g, rank });
  }
  return scored.sort((a, b) => b.rank - a.rank || a.g.english.localeCompare(b.g.english)).map((x) => x.g);
}
