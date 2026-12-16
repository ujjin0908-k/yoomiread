import { pictureBlob, type Picture } from './picture';
import type { LibraryData } from './db';
import type { Backup, BookVolume, GlossaryEntry } from './types';

async function blobToDataUrl(blob: Blob): Promise<string> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return `data:${blob.type || 'application/octet-stream'};base64,${btoa(bin)}`;
}

export function dataUrlToPicture(url: string): Picture {
  const m = /^data:([^;,]*);base64,(.*)$/.exec(url);
  if (!m) throw new Error('A cover in the backup is damaged.');
  const bin = atob(m[2]);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return { type: m[1] || 'image/jpeg', bytes: bytes.buffer };
}

/** A picture as a data URL; an old Blob that can no longer be read is left out rather than failing the backup. */
export async function pictureToDataUrl(picture: Picture | Blob | undefined): Promise<string | undefined> {
  const blob = pictureBlob(picture);
  if (!blob) return undefined;
  try {
    return await blobToDataUrl(blob);
  } catch {
    return undefined;
  }
}

/** A glossary entry as written in a backup file or a sync row: its pictures (and its looks' pictures) as data URLs. */
export async function glossaryForFile(g: GlossaryEntry): Promise<NonNullable<Backup['glossary']>[number]> {
  const stages = g.stages?.length
    ? (await Promise.all(g.stages.map(async (s) => ({ ...s, picture: await pictureToDataUrl(s.picture) })))).filter(
        (s): s is typeof s & { picture: string } => !!s.picture,
      )
    : undefined;
  return { ...g, picture: await pictureToDataUrl(g.picture), stages: stages?.length ? stages : undefined };
}

/** The opposite of `glossaryForFile`. */
export function glossaryFromFile(g: NonNullable<Backup['glossary']>[number]): GlossaryEntry {
  const stages = Array.isArray(g.stages)
    ? g.stages.filter((s) => typeof s?.picture === 'string' && Number.isFinite(s.from)).map((s) => ({ ...s, picture: dataUrlToPicture(s.picture) }))
    : undefined;
  return { ...g, picture: g.picture ? dataUrlToPicture(g.picture) : undefined, stages: stages?.length ? stages : undefined };
}

/** A book's volumes as written in a backup file: covers as data URLs. */
async function volumesForFile(volumes: BookVolume[] | undefined): Promise<NonNullable<Backup['books'][number]['volumes']> | undefined> {
  if (!volumes?.length) return undefined;
  return Promise.all(volumes.map(async ({ picture, ...v }) => ({ ...v, picture: await pictureToDataUrl(picture) })));
}

/** The opposite of `volumesForFile`; a damaged cover is left out, not the volume. */
function volumesFromFile(volumes: Backup['books'][number]['volumes']): BookVolume[] | undefined {
  if (!Array.isArray(volumes) || !volumes.length) return undefined;
  return volumes
    .filter((v) => Number.isFinite(v?.from) && typeof v.title === 'string')
    .map(({ picture, ...v }) => {
      try {
        return picture ? { ...v, picture: dataUrlToPicture(picture) } : v;
      } catch {
        return v;
      }
    });
}

export async function makeBackup(data: LibraryData, now = Date.now()): Promise<Backup> {
  const books = await Promise.all(
    data.books.map(async (b) => ({
      ...b,
      cover: await pictureToDataUrl(b.cover),
      backdrop: b.backdrop ? { cover: b.backdrop.cover, picture: await pictureToDataUrl(b.backdrop.picture) } : undefined,
      volumes: await volumesForFile(b.volumes),
    })),
  );
  const glossary = await Promise.all(
    data.glossary.map(glossaryForFile),
  );
  return {
    app: 'yoomiread',
    version: 4,
    exportedAt: now,
    books,
    chapters: data.chapters,
    notes: data.notes,
    sessions: data.sessions,
    glossary,
    worldLinks: data.worldLinks ?? [],
    worldEvents: data.worldEvents ?? [],
  };
}

/** Checks a backup file before it replaces anything. Throws with a readable message. */
export function parseBackup(raw: string): LibraryData {
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch {
    throw new Error('This file is not a YoomiRead backup (not JSON).');
  }
  const b = data as Partial<Backup>;
  if (b?.app !== 'yoomiread' || ![1, 2, 3, 4].includes(b.version as number)) {
    throw new Error('This file is not a YoomiRead backup.');
  }
  if (!Array.isArray(b.books) || !Array.isArray(b.chapters) || !Array.isArray(b.notes)) {
    throw new Error('The backup is missing books, chapters or notes.');
  }
  const bookIds = new Set(b.books.map((x) => x.id));
  if (b.chapters.some((c) => !bookIds.has(c.bookId)) || b.notes.some((n) => !bookIds.has(n.bookId))) {
    throw new Error('The backup has chapters or notes for a book that is not in it.');
  }
  return {
    books: b.books.map((x) => ({
      ...x,
      cover: x.cover ? dataUrlToPicture(x.cover) : undefined,
      backdrop: x.backdrop?.picture ? { cover: x.backdrop.cover, picture: dataUrlToPicture(x.backdrop.picture) } : undefined,
      volumes: volumesFromFile(x.volumes),
    })),
    chapters: b.chapters,
    notes: b.notes,
    sessions: (b.sessions ?? []).filter((s) => bookIds.has(s.bookId)),
    glossary: (b.glossary ?? [])
      .filter((g) => bookIds.has(g.bookId))
      .map(glossaryFromFile),
    worldLinks: (Array.isArray(b.worldLinks) ? b.worldLinks : []).filter((l) => bookIds.has(l.bookId)),
    worldEvents: (Array.isArray(b.worldEvents) ? b.worldEvents : []).filter((e) => bookIds.has(e.bookId)),
  };
}
