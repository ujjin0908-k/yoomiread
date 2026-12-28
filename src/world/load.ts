import { db } from '../db';
import type { Book, Chapter, GlossaryEntry, Note, WorldEvent, WorldLink } from '../types';
import { firstSeen } from './seen';
import { readingLine, worldAt, type WorldAt } from './visible';

/**
 * Loads a book's world as it stands at my reading line. The first-seen scan reads every chapter's text, so its result
 * is kept on the phone (settings key `world-seen:<bookId>`) and redone only when the names or the chapters change.
 */

/** A short fingerprint of what the scan depends on: every name, and every chapter's number and lengths. */
function fingerprint(entries: GlossaryEntry[], chapters: { id: string; number: number; length?: number }[], translated: Map<string, number>): string {
  const parts = [
    // Bumped when the way names are found changes, so the scan is redone (3: short names checked against everyday words).
    'names:3',
    ...entries.map((g) => `${g.id}:${g.english}|${g.original}|${(g.aliases ?? []).join('|')}|${g.kind}`).sort(),
    ...chapters.map((c) => `${c.number}:${c.length ?? 0}:${translated.get(c.id) ?? 0}`).sort(),
  ];
  let h = 2166136261;
  const s = parts.join('\n');
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return `${parts.length}:${(h >>> 0).toString(36)}`;
}

interface Seen {
  /** What the scan depends on, with the length of every translation. */
  sig: string;
  /** The same with only which chapters are translated: quick to work out, as no translation is read. */
  quick?: string;
  seen: [string, number][];
}

/**
 * With `quick`, a saved scan is used when the names and chapters still match, without reading the translations: that
 * took most of a second on a long book each time the World opened. The full check then runs a little later (see
 * `checkLater`); if a translation was changed, the scan is redone and the open page updates by itself.
 */
export async function loadFirstSeen(bookId: string, quick?: { entries: GlossaryEntry[]; chapters: Chapter[] }): Promise<Map<string, number>> {
  const [found, book] = await Promise.all([quick ? quickFirstSeen(bookId, quick.entries, quick.chapters) : scanFirstSeen(bookId), db.books.get(bookId)]);
  // A copied world remembers who was met in the book it came from, before this book's first chapter.
  for (const [id, n] of Object.entries(book?.seenBefore ?? {})) if (!found.has(id) || n < found.get(id)!) found.set(id, n);
  return found;
}

async function quickSignature(bookId: string, entries: GlossaryEntry[], chapters: Chapter[]): Promise<string> {
  const translated = await db.translations.where('bookId').equals(bookId).primaryKeys();
  return fingerprint(entries, chapters, new Map(translated.map((id) => [id, 1])));
}

async function quickFirstSeen(bookId: string, entries: GlossaryEntry[], chapters: Chapter[]): Promise<Map<string, number>> {
  const saved = (await db.settings.get(`world-seen:${bookId}`))?.value as Seen | undefined;
  if (!saved?.quick || saved.quick !== (await quickSignature(bookId, entries, chapters))) return scanFirstSeen(bookId, entries, chapters);
  checkLater(bookId, entries, chapters);
  return new Map(saved.seen);
}

const checks = new Map<string, ReturnType<typeof setTimeout>>();
/** The full check, once the page has settled. It writes only when something changed, so it does not set itself off again. */
function checkLater(bookId: string, entries: GlossaryEntry[], chapters: Chapter[]): void {
  clearTimeout(checks.get(bookId));
  checks.set(
    bookId,
    setTimeout(() => {
      checks.delete(bookId);
      void scanFirstSeen(bookId, entries, chapters).catch(() => {});
    }, CHECK_AFTER_MS),
  );
}
export const CHECK_AFTER_MS = 2500;

async function scanFirstSeen(bookId: string, knownEntries?: GlossaryEntry[], knownChapters?: Chapter[]): Promise<Map<string, number>> {
  const [entries, chapters] = await Promise.all([
    knownEntries ?? db.glossary.where('bookId').equals(bookId).toArray(),
    knownChapters ?? db.chapters.where('bookId').equals(bookId).toArray(),
  ]);
  const translatedLength = new Map<string, number>();
  await db.translations.where('bookId').equals(bookId).each((t) => translatedLength.set(t.chapterId, t.text.length));
  const sig = fingerprint(entries, chapters, translatedLength);
  const key = `world-seen:${bookId}`;
  const saved = (await db.settings.get(key))?.value as Seen | undefined;
  const quick = await quickSignature(bookId, entries, chapters);
  // Saved a moment later, on its own: this function is also run inside a live query, which may only read.
  const save = (value: Seen) => setTimeout(() => void db.settings.put({ key, value }).catch(() => {}), 0);
  if (saved?.sig === sig) {
    if (saved.quick !== quick) save({ ...saved, quick });
    return new Map(saved.seen);
  }

  // One chapter at a time, so a big book never sits in memory all at once.
  const numberOf = new Map(chapters.map((c) => [c.id, c.number]));
  const texts: { number: number; texts: (string | undefined)[] }[] = [];
  const seen = new Map<string, number>();
  const merge = (found: Map<string, number>) => {
    for (const [id, n] of found) if (!seen.has(id) || n < seen.get(id)!) seen.set(id, n);
  };
  await db.texts.where('bookId').equals(bookId).each((t) => {
    texts.push({ number: numberOf.get(t.chapterId) ?? Number.MAX_SAFE_INTEGER, texts: [t.text] });
    if (texts.length >= 50) merge(firstSeen(entries, texts.splice(0)));
  });
  await db.translations.where('bookId').equals(bookId).each((t) => {
    texts.push({ number: numberOf.get(t.chapterId) ?? Number.MAX_SAFE_INTEGER, texts: [t.text] });
    if (texts.length >= 50) merge(firstSeen(entries, texts.splice(0)));
  });
  merge(firstSeen(entries, texts));
  save({ sig, quick, seen: [...seen] });
  return seen;
}

/** Everything the world is built from, read once. `worldAt` then answers any line at or before `reached` in memory. */
export interface WorldData {
  book: Book;
  entries: GlossaryEntry[];
  links: WorldLink[];
  events: WorldEvent[];
  notes: Note[];
  chapters: Chapter[];
  firstSeen: Map<string, number>;
  /** My reading line: nothing past it may be asked for. */
  reached: number;
}

export async function loadWorldData(bookId: string): Promise<WorldData | undefined> {
  const book = await db.books.get(bookId);
  if (!book) return undefined;
  const [entries, links, events, notes, chapters] = await Promise.all([
    db.glossary.where('bookId').equals(bookId).toArray(),
    db.worldLinks.where('bookId').equals(bookId).toArray(),
    db.worldEvents.where('bookId').equals(bookId).toArray(),
    db.notes.where('bookId').equals(bookId).toArray(),
    db.chapters.where('bookId').equals(bookId).toArray(),
  ]);
  const seen = await loadFirstSeen(bookId, { entries, chapters: [...chapters] });
  chapters.sort((a, b) => a.number - b.number);
  return { book, entries, links, events, notes, chapters, firstSeen: seen, reached: readingLine(book, chapters) };
}

/** Changes only when something the world shows has changed, so a redraw is not started by an unrelated save. */
export function worldSignature(d: WorldData): string {
  const newest = (list: { updatedAt?: number; createdAt: number }[]) => list.reduce((m, x) => Math.max(m, x.updatedAt ?? x.createdAt), 0);
  return [d.book.id, d.reached, !!d.book.worldSpoilers, d.book.title, d.entries.length, newest(d.entries), d.links.length, newest(d.links), d.events.length, newest(d.events), d.notes.length, newest(d.notes), d.chapters.length, d.firstSeen.size, [...d.firstSeen.values()].reduce((a, n) => a + n, 0)].join('|');
}

/** The world at `line` (for the chapter slider), never past my reading line. */
export function worldOf(data: WorldData, line?: number): WorldAt {
  const at = line === undefined ? data.reached : Math.max(0, Math.min(line, data.reached));
  return worldAt(data, { line: at, spoilers: !!data.book.worldSpoilers });
}

/** The book's world at my reading line (or at `line` when given, for the chapter slider). */
export async function loadWorld(bookId: string, line?: number): Promise<WorldAt | undefined> {
  const data = await loadWorldData(bookId);
  return data && worldOf(data, line);
}
