import { fromLabels, paragraphs, speakersFrom, speakersOfChapter } from './logic';
import { scenesFor } from './scenes';
import { withShortNames } from './shortNames';
import { atLine, pictureAt } from './stages';
import type { GlossaryEntry } from './types';
import { nameFinder } from './world/seen';

export interface ChapterNamesInput {
  /** The text on screen; undefined while it loads. */
  text: string | undefined;
  glossary: GlossaryEntry[];
  /** The translator's speaker labels, when the translation has them. */
  labels?: (string | null)[];
  narrator?: string;
  chapterNumber?: number;
  /** The reader's choices in Look. */
  storyPictures: boolean;
  lineFaces: boolean;
  sceneCast: boolean;
}

export interface ChapterNames {
  /** Everyone in the cast, each with their short names. */
  people: GlossaryEntry[];
  shownParas: { start: number; text: string }[];
  /** For each paragraph, the entry whose picture shows after it. */
  scenes: (GlossaryEntry | undefined)[];
  /** For each paragraph, who speaks it, when known. */
  speakerIds: (string | undefined)[];
  /** For each paragraph, the face beside it, when chosen in Look. */
  faces: (GlossaryEntry | undefined)[];
  /** For each paragraph, the people named in it. Undefined when the scene's cast row is off. */
  named?: string[][];
}

/**
 * Everything the reader finds by looking for the glossary's names in a chapter. With a big book guide this takes
 * longer than a frame, so the reader calls it once per chapter, never while scrolling.
 */
export function chapterNames({ text, glossary, labels, narrator, chapterNumber, storyPictures, lineFaces, sceneCast }: ChapterNamesInput): ChapterNames {
  // Everyone in the cast is a possible speaker, so a line by someone without a picture never gets someone else's face.
  // Each person also goes by their short name: most lines say "Klein", not "Klein Moretti" (src/shortNames.ts).
  // A short name that this chapter also uses as an everyday word ("Just", "Will") is left out.
  const okEntries = glossary.filter((g) => g.status === 'ok');
  const people = withShortNames(okEntries, text ?? '').filter((g) => g.kind === 'person');
  if (!text) return { people, shownParas: [], scenes: [], speakerIds: [], faces: [] };

  const shownParas = paragraphs(text);
  const lines = shownParas.map((x) => x.text);
  // The picture book: a place, god or group with a picture is shown big after the paragraph that first names it.
  const scenes = storyPictures ? scenesFor(lines, glossary) : [];

  // Who speaks each paragraph, reading the chapter in order so "he said" and back-and-forth lines find their speaker.
  const speakers = speakersFrom(people);
  const genders = new Map(people.map((g) => [g.id, g.gender]));
  const followed = speakersOfChapter(
    lines,
    speakers.map((s) => ({ ...s, gender: genders.get(s.id) })),
    narrator,
    glossary.filter((g) => g.kind !== 'person').flatMap((g) => [g.english, ...(g.aliases ?? [])]),
  );
  // The translator's labels line up with the original's paragraphs too, as long as the counts match (one paragraph of
  // the original becomes one of the translation).
  const speakerIds = labels?.length === shownParas.length ? fromLabels(labels, speakers, narrator, followed) : followed;

  // A face beside each line, when chosen in Look: the look the character has in this chapter (src/stages.ts).
  const byId = new Map(glossary.map((g) => [g.id, g]));
  const faces = speakerIds.map((sid) => {
    const g = lineFaces && sid && chapterNumber !== undefined ? byId.get(sid) : undefined;
    return g && pictureAt(g, chapterNumber!) ? atLine(g, chapterNumber!) : undefined;
  });

  let named: string[][] | undefined;
  if (sceneCast) {
    // Every name is looked for, so a longer one wins: "Eternal Blazing Sun" is the god, not Danitz ("Blazing").
    // Then only the people are kept.
    const find = nameFinder([...people, ...okEntries.filter((g) => g.kind !== 'person')], { short: false });
    const isPerson = new Set(people.map((g) => g.id));
    named = lines.map((x) => [...find(x)].filter((pid) => isPerson.has(pid)));
  }
  return { people, shownParas, scenes, speakerIds, faces, named };
}
