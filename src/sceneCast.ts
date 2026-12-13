/**
 * The scene's cast: everyone in the scene being read, shown as a row of round faces at the top of the chapter, in
 * place of a face beside each line. A face beside a line needs the speaker to be found, which works for only some
 * lines; who is in the scene only needs their names, so it shows up far more often.
 *
 * Who counts: everyone named or speaking in the paragraphs on screen and in the few just before them; when there are
 * too many, the most recently named. They are shown in the order they came into the scene, so the row does not jump
 * about while reading. The person speaking the last line on screen, when known, is marked.
 */

export interface SceneCast {
  /** Ids of the people in the scene, in the order they came into it. */
  ids: string[];
  /** Who speaks the last line on screen with a known speaker, if anyone. */
  speaking?: string;
}

/**
 * `named[i]`: the people named in paragraph i. `speakers[i]`: who speaks it, when known. `top`: the first paragraph on
 * screen. `onScreen`: about how many paragraphs fit on the screen. `before`: how many paragraphs above the screen still
 * count as the same scene. At most `max` people.
 */
export function sceneCast(named: string[][], speakers: (string | undefined)[], top: number, { onScreen = 4, before = 6, max = 8 } = {}): SceneCast {
  if (!named.length) return { ids: [] };
  const from = Math.max(0, Math.min(top, named.length - 1) - before);
  const to = Math.min(named.length - 1, Math.max(0, top) + onScreen - 1);
  const last = new Map<string, number>();
  const first = new Map<string, number>();
  let speaking: string | undefined;
  for (let i = from; i <= to; i++) {
    const s = speakers[i];
    for (const id of s ? [s, ...(named[i] ?? [])] : named[i] ?? []) {
      last.set(id, i);
      if (!first.has(id)) first.set(id, i);
    }
    if (s && i >= top) speaking = s;
  }
  const kept = [...last.entries()].sort((a, b) => b[1] - a[1]).slice(0, max).map(([id]) => id);
  const ids = kept.sort((a, b) => first.get(a)! - first.get(b)!);
  return { ids, speaking: speaking && ids.includes(speaking) ? speaking : undefined };
}
