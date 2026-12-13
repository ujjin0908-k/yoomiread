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
 * - An other name made of a word and the person's own name ("Just Elland", "Bloodless Heath") is an epithet: its
 *   first word is not a name.
 * - With the text being read, a short name that is also an everyday word in it ("will", "sea", "night") is left out:
 *   a real name is written with a capital everywhere.
 */

const TITLES = new Set(
  (
    'clown mr mrs ms miss mister madam madame sir lady lord dame dr doctor professor prof captain capt colonel general major ' +
    'sergeant lieutenant admiral commander officer detective inspector father mother brother sister uncle aunt grandpa ' +
    'grandma granny old young little big great elder saint st king queen prince princess duke duchess earl count countess ' +
    'baron baroness marquis emperor empress bishop pope priest archbishop cardinal master mistress the a an my our dear ' +
    'poor good bad holy black white red blue green grey gray golden silver dark bright mad lucky fat tall short ' +
    'first second third last new mr. mrs. ms. dr. st. just will law sea night steel singer lightning animal poison ' +
    'mushroom horror lovely bloodless undying baldy seabed councilor pale crazy silent iron blood death light shadow ' +
    'storm sun moon star fire ice snow wind stone gold hero devil angel demon god lady miss chief elder admiral'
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
  // "Goddess’s Sword", "Pale-White Empress", "Ma'am Greed" and "Ol' Keaton" have no given name in front.
  if (first.length < 3 || TITLES.has(first.toLowerCase()) || /[.'’-]/.test(first)) return undefined;
  return first;
}

/** The given name of a transliterated Chinese name: 克莱恩·莫雷蒂 gives 克莱恩. */
function dottedFirst(name: string): string | undefined {
  if (!NAME_DOT.test(name) || !CJK.test(name)) return undefined;
  const first = name.split(NAME_DOT)[0].trim();
  return first.length >= 2 ? first : undefined;
}

/** The everyday words of a text: every word written in lower case at least once. */
export function lowerWords(text: string): Set<string> {
  return new Set(text.match(/\b[a-z][a-z'’-]*\b/g) ?? []);
}

/**
 * The short names each person goes by, keyed by entry id. Only people get them. With `text` (the chapter or book being
 * read), a short name that the text also uses as an everyday word is left out.
 */
export function shortNames(entries: Pick<GlossaryEntry, 'id' | 'kind' | 'english' | 'original' | 'aliases'>[], text?: string): Map<string, string[]> {
  const everyday = text ? lowerWords(text) : undefined;
  const taken = new Set(entries.flatMap((g) => [g.english, g.original, ...(g.aliases ?? [])]).filter(Boolean).map(squash));
  const owners = new Map<string, Set<string>>();
  const found = new Map<string, string[]>();
  for (const g of entries) {
    if (g.kind !== 'person') continue;
    // A Chinese-style name keeps the family name first: "Cheng Shi" is never just "Cheng".
    const chineseStyle = CJK.test(g.original ?? '') && !NAME_DOT.test(g.original ?? '');
    const mine = new Set<string>();
    if (!chineseStyle) {
      // An epithet before the name ("Just Elland") gives nothing: its last word is one of the person's own names.
      const own = new Set(g.english.split(/\s+/).map((w) => w.toLowerCase()));
      const named = (g.aliases ?? []).filter((a) => {
        const w = a.trim().split(/\s+/);
        return w.length === 2 && !own.has(w[1].toLowerCase());
      });
      for (const n of [g.english, ...named]) {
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
      if (everyday && /^[A-Za-z]/.test(s) && everyday.has(s.toLowerCase())) continue;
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
export function withShortNames<T extends Pick<GlossaryEntry, 'id' | 'kind' | 'english' | 'original' | 'aliases'>>(entries: T[], text?: string): T[] {
  const short = shortNames(entries, text);
  if (!short.size) return entries;
  return entries.map((g) => (short.has(g.id) ? { ...g, aliases: [...(g.aliases ?? []), ...short.get(g.id)!] } : g));
}
