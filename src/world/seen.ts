import type { GlossaryEntry } from '../types';
import { lowerWords, shortNames } from '../shortNames';

/**
 * The Living Book: the chapter in which each glossary entry is first named. Found on the phone, from the chapter text
 * and its translation, so it costs nothing and works offline. It is what lets a person, place or god appear in the
 * world only once the story has reached them.
 *
 * Name rules follow the reader's (see `namedAt` in src/scenes.ts):
 * - Chinese names count wherever they appear.
 * - Latin names must stand as whole words, with their capitals ("Song" is not in "Songs" or "a song").
 * - A one-word god ("Fate", "Time") counts only in brackets ("[Fate]"); another one-word name that is not a person
 *   counts in brackets or capitalised in the middle of a sentence ("the Void"), not at the start of one.
 * - Names of one Latin letter are ignored.
 * - A person also counts by their short name ("Klein" for Klein Moretti, see src/shortNames.ts), but not in a text that
 *   also uses it as an everyday word ("Will" where the text says "will").
 * One pass over each chapter, looking names up by their first character, so a thousand chapters and names stay quick.
 */

const isLatin = (s: string) => /^[\x00-\x7f]+$/.test(s);
const isLetter = (c: string | undefined) => !!c && /[A-Za-z]/.test(c);

type Rule = 'any' | 'word' | 'brackets' | 'midSentence';

interface Name {
  ids: string[];
  rule: Rule;
  /** Only a short name: it does not count in a text that uses it in lower case. */
  short?: boolean;
}

/** Every name of every entry, with the rule it must meet to count. */
function namesTable(entries: GlossaryEntry[], withShort: boolean): Map<string, Name> {
  const table = new Map<string, Name>();
  const short = withShort ? shortNames(entries) : new Map<string, string[]>();
  for (const [id, names] of short) {
    for (const n of names) {
      const had = table.get(n);
      if (had) had.ids.push(id);
      else table.set(n, { ids: [id], rule: isLatin(n) ? 'word' : 'any', short: true });
    }
  }
  for (const g of entries) {
    const names = [g.english, g.original, ...(g.aliases ?? [])].map((n) => n?.trim()).filter((n): n is string => !!n);
    for (const n of new Set(names)) {
      if (isLatin(n) && n.length < 2) continue;
      const oneWord = isLatin(n) && !/\s/.test(n);
      const rule: Rule = !isLatin(n) ? 'any' : !oneWord || g.kind === 'person' ? 'word' : g.kind === 'god' ? 'brackets' : 'midSentence';
      const had = table.get(n);
      if (had?.short) {
        // Short names never clash with full ones (see src/shortNames.ts); a full name wins all the same.
        table.set(n, { ids: [g.id], rule });
      } else if (had) {
        had.ids.push(g.id);
        // Several entries share a name: the strictest rule wins, so a god's rule is never loosened by a term.
        const order: Rule[] = ['any', 'word', 'midSentence', 'brackets'];
        if (order.indexOf(rule) > order.indexOf(had.rule)) had.rule = rule;
      } else table.set(n, { ids: [g.id], rule });
    }
  }
  return table;
}

function meets(text: string, at: number, name: string, rule: Rule): boolean {
  if (rule === 'any') return true;
  const before = text[at - 1];
  const after = text[at + name.length];
  if (isLetter(before) || isLetter(after)) return false;
  if (rule === 'word') return true;
  const bracketed = (before === '[' || before === '【') && (after === ']' || after === '】');
  if (bracketed) return true;
  if (rule === 'brackets') return false;
  // Mid-sentence: a lower-case word, comma or semicolon, a space, then an optional small word before the name.
  return /[a-z,;] (?:the |of |to |by |for )?$/.test(text.slice(Math.max(0, at - 6), at));
}

/**
 * A finder that reports the ids of the entries named in a piece of text. Build once, use for every chapter.
 *
 * Names are looked up by their first character, longest first, at each place in the text. This gives the same result
 * as one big "name1|name2|…" pattern, which a book guide with well over a thousand names made too big for the iPhone's
 * browser: the world never finished loading and stayed blank.
 */
export function nameFinder(entries: GlossaryEntry[], { short = true }: { short?: boolean } = {}): (text: string) => Set<string> {
  const table = namesTable(entries, short);
  if (!table.size) return () => new Set();
  const byFirst = new Map<string, string[]>();
  for (const name of table.keys()) {
    const list = byFirst.get(name[0]);
    if (list) list.push(name);
    else byFirst.set(name[0], [name]);
  }
  for (const list of byFirst.values()) list.sort((a, b) => b.length - a.length);
  return (text: string) => {
    const found = new Set<string>();
    let everyday: Set<string> | undefined;
    for (let at = 0; at < text.length; ) {
      const name = byFirst.get(text[at])?.find((n) => text.startsWith(n, at));
      if (!name) {
        at++;
        continue;
      }
      const entry = table.get(name)!;
      const everydayWord = entry.short && isLatin(name) && (everyday ??= lowerWords(text)).has(name.toLowerCase());
      if (!everydayWord && meets(text, at, name, entry.rule)) {
        entry.ids.forEach((id) => found.add(id));
        at += name.length;
      } else at++; // failed its rule: look again from the next character
    }
    return found;
  };
}

/**
 * The first chapter number each entry is named in. `chapters` must give each chapter's number and its texts (original
 * and/or translation); they may come in any order. Entries never named are left out.
 */
export function firstSeen(entries: GlossaryEntry[], chapters: Iterable<{ number: number; texts: (string | undefined)[] }>): Map<string, number> {
  const find = nameFinder(entries);
  const first = new Map<string, number>();
  for (const c of chapters) {
    for (const text of c.texts) {
      if (!text) continue;
      for (const id of find(text)) {
        const had = first.get(id);
        if (had === undefined || c.number < had) first.set(id, c.number);
      }
    }
  }
  return first;
}
