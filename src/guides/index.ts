import { db } from '../db';
import { newId } from '../logic';
import { features } from '../edition';
import { isGenre } from '../genres';
import { namesOf } from '../translate/profiles';
import { isPicture, type Picture } from '../picture';
import { tidyStages } from '../stages';
import type { Book, BookVolume, CharacterProfile, GlossaryEntry, GlossaryKind, PictureStage, ProfileFact, WorldEvent, WorldLink } from '../types';
import type { Guide, GuideEntry, GuideEvent, GuideLink, GuideVolume } from './types';

export type { Guide, GuideEntry, GuideEvent, GuideLink, GuideVolume } from './types';

/** Guides that come with the app, by book. Loaded only when asked for, so the app stays small. */
const BUILT_IN: { titles: string[]; load: () => Promise<Guide>; ownerOnly?: boolean; blurb: string; spoilers: boolean }[] = [
  {
    blurb: 'the cast, places, groups and lore, with links and events dated by chapter',
    spoilers: false,
    titles: ['the wonderful wizard of oz', 'wonderful wizard of oz', 'the wizard of oz', 'wizard of oz'],
    load: async () => (await import('./oz')).OZ,
  },
  // Owner's build only. Written this way so a public build leaves the guide out of the app files entirely.
  ...(import.meta.env.VITE_EDITION === 'public' ? [] : [{
    ownerOnly: true,
    blurb: 'the 16 gods and 6 paths, places, groups, game rules and main characters',
    spoilers: true,
    titles: ['foolish game of the gods', 'the foolish game of gods', 'foolish game of gods', "gods' foolish play", '诸神愚戏', '諸神愚戲', 'zhu shen yu xi', 'the fool of the gods', 'fool of the gods', 'the foolish play of the gods', 'foolish play of the gods'],
    load: async () => (await import('./foolish-game')).FOOLISH_GAME,
  }]),
];

const plainTitle = (t: string) => t.toLowerCase().replace(/[“”"'‘’]/g, "'").replace(/^the\s+/, '').replace(/\s+/g, ' ').trim();

function builtInFor(book: Book) {
  const mine = [book.title, book.originalTitle ?? ''].map(plainTitle).filter(Boolean);
  return BUILT_IN.filter((g) => features.ownerGuides || !g.ownerOnly).find((g) => g.titles.some((t) => mine.includes(plainTitle(t))));
}

/** The built-in guide for this book, if there is one. */
export function guideFor(book: Book): (() => Promise<Guide>) | undefined {
  return builtInFor(book)?.load;
}

/** What the built-in guide for this book holds, in a few words, and whether it gives away later events. */
export function guideInfo(book: Book): { blurb: string; spoilers: boolean } | undefined {
  const g = builtInFor(book);
  return g && { blurb: g.blurb, spoilers: g.spoilers };
}

const KINDS: GlossaryKind[] = ['person', 'place', 'god', 'group', 'term'];
const squash = (s: string) => s.toLowerCase().replace(/[“”"'‘’「」『』]/g, '').replace(/\s+/g, ' ').trim();

const PICTURE = /^data:(image\/(?:jpeg|png|webp|gif));base64,([A-Za-z0-9+/]+={0,2})$/;
/** Pictures bigger than this (as text) are left out of a guide file. */
const PICTURE_MAX = 4_000_000;

/** A guide picture (a data address) as it is saved on the phone. */
export function pictureFromData(data: string): Picture | undefined {
  const m = PICTURE.exec(data);
  if (!m) return undefined;
  const raw = atob(m[2]);
  const bytes = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) bytes[i] = raw.charCodeAt(i);
  return { type: m[1], bytes: bytes.buffer };
}

/** SHA-1 of a picture's bytes, in hex: how a guide recognises a picture an earlier version of it gave. */
export async function pictureHash(picture: Picture): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-1', picture.bytes);
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** The text of a guide file, plain (.json) or gzipped (.json.gz): the first two bytes (1f 8b) tell which. */
export async function guideFileText(file: Blob): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return new TextDecoder().decode(bytes);
  try {
    return await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  } catch {
    throw new Error('That file looks gzipped but could not be unpacked.');
  }
}

/** Reads a guide file. Throws with a plain message when it is not one. */
/** A guide entry's looks over the story: each with a first chapter and a picture, at most 20. */
function guideStages(v: unknown): GuideEntry['stages'] {
  if (!Array.isArray(v)) return undefined;
  const list = v
    .map((s) => s as { from?: unknown; label?: unknown; picture?: unknown })
    .filter((s) => typeof s?.from === 'number' && Number.isInteger(s.from) && s.from > 0)
    .filter((s) => typeof s.picture === 'string' && s.picture.length <= PICTURE_MAX && PICTURE.test(s.picture))
    .slice(0, 20)
    .map((s) => ({ from: s.from as number, label: typeof s.label === 'string' ? s.label.trim() || undefined : undefined, picture: s.picture as string }));
  return list.length ? list : undefined;
}

/** The guide's stages as saved, in place of the ones an earlier guide gave; the owner's own stages are kept. */
function withGuideStages(old: PictureStage[] | undefined, e: GuideEntry): PictureStage[] | undefined {
  const mine = (old ?? []).filter((s) => !s.guide);
  const given = (e.stages ?? []).flatMap((s) => {
    const picture = pictureFromData(s.picture);
    return picture ? [{ from: s.from, label: s.label, picture, guide: true as const }] : [];
  });
  // Where the owner has a look of their own for a chapter, theirs wins.
  const next = tidyStages([...given, ...mine]);
  return next.length ? next : undefined;
}

export function parseGuide(text: string): Guide {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new Error('That file is not a guide (it is not JSON).');
  }
  const r = raw as Partial<Guide>;
  if (!r || !Array.isArray(r.entries)) throw new Error('That file is not a guide: it has no "entries" list.');
  const strings = (v: unknown) => (Array.isArray(v) ? v.map((x) => String(x).trim()).filter(Boolean) : undefined);
  const entries: GuideEntry[] = r.entries
    .map((e) => e as Partial<GuideEntry>)
    .filter((e) => typeof e.english === 'string' && e.english.trim())
    .map((e) => ({
      english: e.english!.trim(),
      original: typeof e.original === 'string' && e.original.trim() ? e.original.trim() : e.english!.trim(),
      kind: KINDS.includes(e.kind as GlossaryKind) ? (e.kind as GlossaryKind) : 'term',
      aliases: strings(e.aliases),
      gender: ['he', 'she', 'they', 'it'].includes(String(e.gender)) ? e.gender : undefined,
      role: e.role === 'main' || e.role === 'side' ? e.role : undefined,
      note: typeof e.note === 'string' ? e.note.trim() || undefined : undefined,
      about: strings(e.about),
      powers: strings(e.powers),
      status: strings(e.status),
      look: typeof e.look === 'string' ? e.look.trim() || undefined : undefined,
      within: typeof e.within === 'string' ? e.within.trim() || undefined : undefined,
      picture: typeof e.picture === 'string' && e.picture.length <= PICTURE_MAX && PICTURE.test(e.picture) ? e.picture : undefined,
      replaces: strings(e.replaces)?.filter((h) => /^[0-9a-f]{40}$/.test(h)),
      stages: guideStages(e.stages),
    }));
  const str = (v: unknown) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
  const chapter = (v: unknown) => (typeof v === 'number' && Number.isInteger(v) && v > 0 ? v : undefined);
  const links: GuideLink[] = (Array.isArray(r.links) ? r.links : [])
    .map((l) => l as Partial<GuideLink>)
    .filter((l) => str(l.from) && str(l.to) && str(l.label))
    .map((l) => ({ from: str(l.from)!, to: str(l.to)!, label: str(l.label)!, chapter: chapter(l.chapter), safe: l.safe === true || undefined }));
  const events: GuideEvent[] = (Array.isArray(r.events) ? r.events : [])
    .map((e) => e as Partial<GuideEvent>)
    .filter((e) => str(e.title))
    .map((e) => ({ title: str(e.title)!, chapter: chapter(e.chapter), detail: str(e.detail), who: strings(e.who), where: str(e.where), arc: str(e.arc) }));
  const volumes: GuideVolume[] = (Array.isArray(r.volumes) ? r.volumes : [])
    .map((v) => v as Partial<GuideVolume>)
    .filter((v) => chapter(v.from) && str(v.title))
    .slice(0, 100)
    .map((v) => ({
      from: v.from!,
      to: chapter(v.to) && v.to! >= v.from! ? v.to : undefined,
      label: str(v.label) ?? 'Volume',
      title: str(v.title)!,
      original: str(v.original),
      quote: str(v.quote),
      picture: typeof v.picture === 'string' && v.picture.length <= PICTURE_MAX && PICTURE.test(v.picture) ? v.picture : undefined,
      credit: str(v.credit),
    }))
    .sort((a, b) => a.from - b.from);
  return {
    book: String(r.book ?? 'Imported guide'),
    titles: strings(r.titles) ?? [],
    entries,
    style: typeof r.style === 'string' ? r.style.trim() || undefined : undefined,
    genre: isGenre(r.genre) ? r.genre : undefined,
    links: links.length ? links : undefined,
    events: events.length ? events : undefined,
    volumes: volumes.length ? volumes : undefined,
  };
}

/** A guide's volumes as saved on the book, covers as pictures. */
export function bookVolumes(volumes: GuideVolume[]): BookVolume[] {
  return volumes.map(({ picture, ...v }) => {
    const cover = picture ? pictureFromData(picture) : undefined;
    return cover ? { ...v, picture: cover } : v;
  });
}

/**
 * The picture change for an entry already in the glossary: the guide's picture when it has none, or when its picture
 * is one an earlier version of the guide gave (`replaces`); removed when the guide no longer has one. Else no change.
 */
async function guidePicture(match: GlossaryEntry, e: GuideEntry): Promise<Partial<GlossaryEntry>> {
  if (!match.picture) return e.picture ? { picture: pictureFromData(e.picture) } : {};
  if (!e.replaces?.length || !isPicture(match.picture)) return {};
  if (!e.replaces.includes(await pictureHash(match.picture))) return {};
  return { picture: e.picture ? pictureFromData(e.picture) : undefined };
}

/** A guide line that says where the entry's picture came from ("Picture: …"). */
const isPictureLine = (f: ProfileFact) => !!f.guide && !f.mine && /^picture:/i.test(f.text.trim());

/**
 * Whether the entry shows the guide's own picture after this import: one it has just put in or taken away, or the
 * same one it gives. Then the guide's older "Picture: …" lines are out of date (a painting it swapped in is not
 * "AI-made"). A picture the owner chose keeps every line.
 */
async function showsGuidePicture(match: GlossaryEntry, e: GuideEntry, change: Partial<GlossaryEntry>): Promise<boolean> {
  if ('picture' in change) return true;
  if (!e.picture || !isPicture(match.picture)) return false;
  const given = pictureFromData(e.picture);
  return !!given && (await pictureHash(match.picture)) === (await pictureHash(given));
}

/** Adds lines from the guide that are not there yet. Guide lines are kept by later updates, like the owner's own. */
function addGuideLines(have: ProfileFact[] = [], lines: string[] = []): ProfileFact[] {
  const seen = new Set(have.map((f) => squash(f.text)));
  const out = [...have];
  for (const text of lines) {
    if (seen.has(squash(text))) continue;
    seen.add(squash(text));
    out.push({ text, guide: true });
  }
  return out;
}

/**
 * Fills in the book's glossary from a guide. A name already there (by any of its names) keeps everything it has and
 * gains the guide's other names, note, pronouns and lines; a new name is added as approved. Nothing is sent anywhere.
 */
export async function applyGuide(bookId: string, guide: Guide, now = Date.now()): Promise<{ added: number; filled: number }> {
  const all = (await db.glossary.where('bookId').equals(bookId).toArray()) as GlossaryEntry[];
  for (const fix of guide.fixes ?? []) {
    for (const g of all.filter((x) => x.kind === fix.kind && squash(x.english) === squash(fix.english))) {
      const drop = new Set((fix.removeAliases ?? []).map(squash));
      const change = { original: fix.original ?? g.original, aliases: g.aliases?.filter((a) => !drop.has(squash(a))), updatedAt: now };
      await db.glossary.update(g.id, change);
      Object.assign(g, change);
    }
  }
  let added = 0;
  let filled = 0;
  const fresh: GlossaryEntry[] = [];
  for (const e of guide.entries) {
    const names = [e.english, e.original, ...(e.aliases ?? [])].map(squash);
    // Same kind first (a god "Chaos" and the path of Chaos are different things), then any person by name.
    const match =
      [...all, ...fresh].find((g) => g.kind === e.kind && namesOf(g).some((n) => names.includes(squash(n)))) ??
      (e.kind === 'person' ? undefined : [...all, ...fresh].find((g) => g.kind === 'term' && g.status === 'review' && namesOf(g).some((n) => names.includes(squash(n)))));
    // An old-style profile (looks and scene-by-scene lines) is settled by the guide instead of a paid rebuild:
    // its old lines go, the owner's lines, one-liner, quote and chapter mark stay.
    const settle = (base?: CharacterProfile): CharacterProfile | undefined =>
      !base || base.v === 2
        ? base
        : { ...base, looks: base.looks.filter((f) => f.mine), about: base.about.filter((f) => f.mine || f.guide), powers: base.powers ?? [], status: base.status ?? [], v: 2 };
    const guideLines = new Set((e.about ?? []).map(squash));
    const profileFrom = (old?: CharacterProfile, dropPictureLines = false): CharacterProfile => {
      const base = settle(old);
      const about = dropPictureLines ? base?.about.filter((f) => !isPictureLine(f) || guideLines.has(squash(f.text))) : base?.about;
      return {
        looks: base?.looks ?? [],
        ...base,
        about: addGuideLines(about, e.about),
        powers: addGuideLines(base?.powers, e.powers),
        status: addGuideLines(base?.status, e.status),
        v: 2,
      };
    };
    if (match) {
      const picture = await guidePicture(match, e);
      const stalePictureLine = (match.profile?.about ?? []).some((f) => isPictureLine(f) && !guideLines.has(squash(f.text)));
      const dropPictureLines = stalePictureLine && (await showsGuidePicture(match, e, picture));
      const aliases = [...new Set([...(match.aliases ?? []), ...(e.aliases ?? []), e.english].filter((a) => !namesOf(match).some((n) => squash(n) === squash(a))))];
      const change: Partial<GlossaryEntry> = {
        aliases: aliases.length ? [...(match.aliases ?? []), ...aliases.filter((a) => !(match.aliases ?? []).includes(a))] : match.aliases,
        note: match.note || e.note,
        look: match.look || e.look,
        gender: match.gender ?? (e.kind === 'person' ? e.gender : undefined),
        role: match.role ?? e.role,
        ...picture,
        ...(e.stages || match.stages?.some((s) => s.guide) ? { stages: withGuideStages(match.stages, e) } : {}),
        kind: e.kind,
        status: 'ok',
        profile: profileFrom(match.profile, dropPictureLines),
        updatedAt: now,
      };
      await db.glossary.update(match.id, change);
      Object.assign(match, change);
      filled++;
    } else {
      const row: GlossaryEntry = {
        id: newId(),
        bookId,
        original: e.original,
        english: e.english,
        kind: e.kind,
        aliases: e.aliases?.length ? e.aliases : undefined,
        gender: e.kind === 'person' ? e.gender : undefined,
        role: e.kind === 'person' ? (e.role ?? 'side') : undefined,
        note: e.note,
        look: e.look,
        picture: e.picture ? pictureFromData(e.picture) : undefined,
        stages: withGuideStages(undefined, e),
        profile: profileFrom(undefined),
        locked: false,
        status: 'ok',
        createdAt: now,
        updatedAt: now,
      };
      fresh.push(row);
      added++;
    }
  }
  if (fresh.length) await db.glossary.bulkAdd(fresh);
  await applyGuideWorld(bookId, guide, [...all, ...fresh], now);
  // The guide's volumes take the place of any an earlier guide gave (only a guide sets them).
  if (guide.volumes?.length) await db.books.update(bookId, { volumes: bookVolumes(guide.volumes) });
  // The guide's art style and genre, unless the owner set them.
  if (guide.style || guide.genre) {
    const book = await db.books.get(bookId);
    if (book && guide.style && !book.artStyle) await db.books.update(bookId, { artStyle: guide.style });
    if (book && guide.genre && !book.genre) await db.books.update(bookId, { genre: guide.genre });
  }
  return { added, filled };
}

/**
 * The Living Book part of a guide: places nested in places, links and events. Names are found by any of an entry's
 * names. Something already there (same pair and label, or same event title) is not added twice; a place already
 * nested keeps its place; the owner's own links and events are never touched. Returns how many were added.
 */
export async function applyGuideWorld(bookId: string, guide: Guide, entries: GlossaryEntry[], now = Date.now()): Promise<{ links: number; events: number }> {
  const byName = new Map<string, GlossaryEntry>();
  // Shorter lists first, so an exact English name wins over someone else's other name.
  for (const g of entries) for (const n of namesOf(g)) if (!byName.has(squash(n))) byName.set(squash(n), g);
  for (const g of entries) byName.set(squash(g.english), g);
  const find = (name?: string) => (name ? byName.get(squash(name)) : undefined);

  for (const e of guide.entries) {
    if (e.kind !== 'place' || !e.within) continue;
    const place = entries.find((g) => g.kind === 'place' && squash(g.english) === squash(e.english));
    const parent = find(e.within);
    if (place && parent && parent.kind === 'place' && parent.id !== place.id && !place.within) {
      await db.glossary.update(place.id, { within: parent.id, updatedAt: now });
      place.within = parent.id;
    }
  }

  const haveLinks = await db.worldLinks.where('bookId').equals(bookId).toArray();
  const linkKey = (from: string, to: string, label: string) => `${from}|${to}|${squash(label)}`;
  const seenLinks = new Set(haveLinks.map((l) => linkKey(l.from, l.to, l.label)));
  const newLinks: WorldLink[] = [];
  for (const l of guide.links ?? []) {
    const from = find(l.from);
    const to = find(l.to);
    if (!from || !to || from.id === to.id) continue;
    const key = linkKey(from.id, to.id, l.label);
    if (seenLinks.has(key)) continue;
    seenLinks.add(key);
    newLinks.push({ id: newId(), bookId, from: from.id, to: to.id, label: l.label, chapter: l.chapter, guide: true, safe: l.safe, createdAt: now });
  }
  if (newLinks.length) await db.worldLinks.bulkAdd(newLinks);

  const haveEvents = await db.worldEvents.where('bookId').equals(bookId).toArray();
  const seenEvents = new Set(haveEvents.map((e) => squash(e.title)));
  const newEvents: WorldEvent[] = [];
  for (const e of guide.events ?? []) {
    if (seenEvents.has(squash(e.title))) continue;
    seenEvents.add(squash(e.title));
    const who = (e.who ?? []).map(find).filter((g): g is GlossaryEntry => !!g).map((g) => g.id);
    newEvents.push({
      id: newId(),
      bookId,
      chapter: e.chapter,
      title: e.title,
      detail: e.detail,
      who: who.length ? who : undefined,
      where: find(e.where)?.id,
      arc: e.arc,
      guide: true,
      createdAt: now,
    });
  }
  if (newEvents.length) await db.worldEvents.bulkAdd(newEvents);
  return { links: newLinks.length, events: newEvents.length };
}
