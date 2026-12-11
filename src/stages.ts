import type { Picture } from './picture';
import type { GlossaryEntry, PictureStage } from './types';

/**
 * A picture for each part of the story: from a chapter on, an entry shows another picture (Klein Moretti in Tingen,
 * then Sherlock Moriarty from chapter 214). Every screen shows the one for its line: the reader the chapter open, the
 * cast and the world the reading line, so a later look is never a spoiler.
 */

/** The stage shown at `line`: the newest one starting at or before it. */
export function stageAt(entry: Pick<GlossaryEntry, 'stages'>, line: number): PictureStage | undefined {
  let best: PictureStage | undefined;
  for (const s of entry.stages ?? []) if (s.from <= line && (!best || s.from >= best.from)) best = s;
  return best;
}

/** The picture shown at `line`. */
export function pictureAt(entry: Pick<GlossaryEntry, 'picture' | 'stages'>, line: number): Picture | undefined {
  return stageAt(entry, line)?.picture ?? entry.picture;
}

/** The entry with the picture for `line` in place of its own (the same object when nothing changes). */
export function atLine<T extends Pick<GlossaryEntry, 'picture' | 'stages'>>(entry: T, line: number): T {
  const picture = pictureAt(entry, line);
  return picture === entry.picture ? entry : { ...entry, picture };
}

/** Stages sorted by chapter, one per chapter (a later one for the same chapter wins). */
export function tidyStages(stages: PictureStage[]): PictureStage[] {
  const byFrom = new Map<number, PictureStage>();
  for (const s of stages) byFrom.set(s.from, s);
  return [...byFrom.values()].sort((a, b) => a.from - b.from);
}
