import type { GlossaryEntry } from './types';

/**
 * Short names: most stories call a person by their first name ("Klein") far more than by their full name
 * ("Klein Moretti"). The glossary rarely lists that short name, so the reader missed most lines by a person: no face,
 * no place in the scene, and the World page met them late. The short names are worked out here, on the phone, each
 * time they are needed; they are never saved into the glossary.
 *
 * Rules, for people only:
 * - A Western-style name: the first word of the English name and of each two-word other name ("Gehrman Sparrow" gives
 *   "Gehrman"), and the part before the dot of a transliterated Chinese name (克莱恩·莫雷蒂 gives 克莱恩).
 * - A Chinese-style name ("Cheng Shi", 程实) has the family name first, so it gives no short name.
 * - A title or a common word is never a short name: "Mr. Azik" does not give "Mr.", "Dear Poet" does not give "Dear".
 * - A short name two people share, or one that is already a name of anything in the glossary, is left out, so
 *   "William" stays with nobody rather than with the wrong William.
 */

const TITLES = new Set(
  (
    'mr mrs ms miss mister madam madame sir lady lord dame dr doctor professor prof captain capt colonel general major ' +
    'sergeant lieutenant admiral commander officer detective inspector father mother brother sister uncle aunt grandpa ' +
    'grandma granny old young little big great elder saint st king queen prince princess duke duchess earl count countess ' +
    'baron baroness marquis emperor empress bishop pope priest archbishop cardinal master mistress the a an my our dear ' +
    'poor good bad holy black white red blue green grey gray golden silver dark bright mad lucky fat tall short ' +
    'first second third last new mr. mrs. ms. dr. st.'
  ).split(' '),
);

const CJK = /[㐀-鿿豈-﫿]/;
/** The dots between the parts of a transliterated name: 克莱恩·莫雷蒂. */
const NAME_DOT = /[·・•‧∙]/;

const squash = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '');

/** A two-or-three-word personal name in Latin letters, every word capitalised: "Klein Moretti", "Ince Zangwill". */
function westernFirst(name: string): string | undefined {
  const words = name.trim().split(/\s+/);
  if (words.length < 2 || words.length > 3) return undefined;
  if (!words.every((w) => /^\p{Lu}[\p{L}'’.-]*$/u.test(w))) return undefined;
  const first = words[0].replace(/[.,]$/, '');
  if (first.length < 3 || TITLES.has(first.toLowerCase()) || /\./.test(first)) return undefined;
  return first;
}

/** The given name of a transliterated Chinese name: 克莱恩·莫雷蒂 gives 克莱恩. */
function dottedFirst(name: string): string | undefined {
  if (!NAME_DOT.test(name) || !CJK.test(name)) return undefined;
  const first = name.split(NAME_DOT)[0].trim();
  return first.length >= 2 ? first : undefined;
}

/** The short names each person goes by, keyed by entry id. Only people get them. */
export function shortNames(entries: Pick<GlossaryEntry, 'id' | 'kind' | 'english' | 'original' | 'aliases'>[]): Map<string, string[]> {
  const taken = new Set(entries.flatMap((g) => [g.english, g.original, ...(g.aliases ?? [])]).filter(Boolean).map(squash));
  const owners = new Map<string, Set<string>>();
  const found = new Map<string, string[]>();
  for (const g of entries) {
    if (g.kind !== 'person') continue;
    // A Chinese-style name keeps the family name first: "Cheng Shi" is never just "Cheng".
    const chineseStyle = CJK.test(g.original ?? '') && !NAME_DOT.test(g.original ?? '');
    const mine = new Set<string>();
    if (!chineseStyle) {
      for (const n of [g.english, ...(g.aliases ?? []).filter((a) => a.trim().split(/\s+/).length === 2)]) {
        const s = n && westernFirst(n);
        if (s) mine.add(s);
      }
    }
    for (const n of [g.original, ...(g.aliases ?? [])]) {
      const s = n && dottedFirst(n);
      if (s) mine.add(s);
    }
    for (const s of mine) {
      const key = squash(s);
      if (taken.has(key)) continue;
      if (!owners.has(key)) owners.set(key, new Set());
      owners.get(key)!.add(g.id);
    }
    found.set(g.id, [...mine]);
  }
  const out = new Map<string, string[]>();
  for (const [id, names] of found) {
    const ok = names.filter((s) => owners.get(squash(s))?.size === 1);
    if (ok.length) out.set(id, ok);
  }
  return out;
}

/** The entries with each person's short names added to their other names, for finding them in the text. */
export function withShortNames<T extends Pick<GlossaryEntry, 'id' | 'kind' | 'english' | 'original' | 'aliases'>>(entries: T[]): T[] {
  const short = shortNames(entries);
  if (!short.size) return entries;
  return entries.map((g) => (short.has(g.id) ? { ...g, aliases: [...(g.aliases ?? []), ...short.get(g.id)!] } : g));
}
