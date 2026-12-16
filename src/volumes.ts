import type { BookVolume, Chapter } from './types';

/**
 * A chapter's number as the original numbers it: from a title that starts "Chapter 214" (or "第214章"), else its place
 * in the book. A file that holds a whole series may have a few extra pages or a missing chapter, so the title is the
 * surer guide to where a volume starts.
 */
export function storyNumber(c: Pick<Chapter, 'number' | 'title' | 'titleEn'>): number {
  for (const t of [c.title, c.titleEn]) {
    if (!t) continue;
    const m = /^\s*(?:chapter|ch\.?)\s*(\d+)\b/i.exec(t) ?? /^\s*第\s*(\d+)\s*[章回]/.exec(t);
    if (m) return Number(m[1]);
  }
  return c.number;
}

/** The volumes in order, with the chapter each one ends on (its `to`, or the chapter before the next one starts). */
export function volumeRanges(volumes: BookVolume[] | undefined): (BookVolume & { end?: number })[] {
  const list = [...(volumes ?? [])].sort((a, b) => a.from - b.from);
  return list.map((v, i) => ({ ...v, end: v.to ?? (list[i + 1] ? list[i + 1].from - 1 : undefined) }));
}

/** The volume a chapter opens (shown above its title) and the volume it closes (shown after its text). */
export function volumeMarks(volumes: BookVolume[] | undefined, chapter: Pick<Chapter, 'number' | 'title' | 'titleEn'>): { starts?: BookVolume; ends?: BookVolume } {
  if (!volumes?.length) return {};
  const n = storyNumber(chapter);
  const ranges = volumeRanges(volumes);
  const starts = ranges.find((v) => v.from === n);
  const ends = ranges.find((v) => v.end === n);
  return { starts, ends };
}
