/**
 * A picture for each part of the story: from a chapter on, an entry shows another picture (Klein Moretti in Tingen,
 * then Sherlock Moriarty from chapter 214). Every screen shows the one for its line: the reader the chapter open, the
 * cast and the world the reading line, so a later look is never a spoiler.
 */
/** The stage shown at `line`: the newest one starting at or before it. */
export function stageAt(entry, line) {
    let best;
    for (const s of entry.stages ?? [])
        if (s.from <= line && (!best || s.from >= best.from))
            best = s;
    return best;
}
/** The picture shown at `line`. */
export function pictureAt(entry, line) {
    return stageAt(entry, line)?.picture ?? entry.picture;
}
/** The entry with the picture for `line` in place of its own (the same object when nothing changes). */
export function atLine(entry, line) {
    const picture = pictureAt(entry, line);
    return picture === entry.picture ? entry : { ...entry, picture };
}
/** Stages sorted by chapter, one per chapter (a later one for the same chapter wins). */
export function tidyStages(stages) {
    const byFrom = new Map();
    for (const s of stages)
        byFrom.set(s.from, s);
    return [...byFrom.values()].sort((a, b) => a.from - b.from);
}
