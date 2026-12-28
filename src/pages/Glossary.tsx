import { plural } from '../plural';
import { ANY_SOURCE, htmlLangOfText } from '../languages';
import { picturePrompt } from '../art';
import { genreOf, kindLabel, kindsShown } from '../genres';
import { applyGuide, guideFileText, guideFor, guideInfo, parseGuide, type Guide } from '../guides';
import { chapterBefore } from '../trail';
import { pictureAt } from '../stages';
import { readingLine } from '../world/visible';
import { Check, Copy, ImagePlus, Lock, Plus, Search, Sparkles, Trash2, Unlock, X } from 'lucide-react';
import { searchGlossary } from '../glossarySearch';
import { useRef, useState } from 'react';
import { Gone, Empty, Sheet, TopBar } from '../components';
import { db } from '../db';
import { useLive } from '../hooks';
import { shrinkImage } from '../images';
import { toPicture, usePictureUrl, type Picture } from '../picture';
import { useNearScreen } from '../nearScreen';
import { isRead, needsTranslation, newId } from '../logic';
import { coveredUpTo } from '../translate/profiles';
import { NewPeopleSearch, UpdateSheet } from './Character';
import { loadSettings, modelFor, scanGlossary } from '../translate/run';
import type { Book, Gender, GlossaryEntry, GlossaryKind } from '../types';


/** A round face for a glossary person; nothing at all when there is no picture. */
export function Avatar({ entry, size = 32, onClick, line }: { entry: GlossaryEntry; size?: number; onClick?: () => void; line?: number }) {
  const url = usePictureUrl(line === undefined ? entry.picture : pictureAt(entry, line));
  if (!url) return null;
  const img = <img className="avatar" src={url} alt="" width={size} height={size} />;
  return onClick ? (
    <button type="button" className="avatar-btn" aria-label={entry.english} onClick={onClick}>
      {img}
    </button>
  ) : (
    img
  );
}

/** Initials for a face without a picture: "Song Zang" gives SZ, 林梅 gives 林. */
export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (!words.length) return '?';
  if (/[^\x00-\x7f]/.test(words[0][0])) return words[0][0];
  return (words[0][0] + (words[1]?.[0] ?? '')).toUpperCase();
}

const TONES = ['olive', 'ink', 'clay', 'sage', 'night'];
/** A colour for a character, always the same for the same name. */
export function toneOf(name: string): string {
  let h = 0;
  for (const c of name) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return `tone-${TONES[h % TONES.length]}`;
}

/** A character's face: their picture (the one for `line`, when given), or their initials on their own colour. */
export function Face({ entry, className = '', line, lazy }: { entry: GlossaryEntry; className?: string; line?: number; /** In a long list: the picture is read only near the screen. */ lazy?: boolean }) {
  const [slot, near] = useNearScreen<HTMLSpanElement>();
  const url = usePictureUrl(lazy && !near ? undefined : line === undefined ? entry.picture : pictureAt(entry, line));
  return (
    <span ref={lazy ? slot : undefined} className={`face ${url ? '' : toneOf(entry.english)} ${className}`} aria-hidden="true">
      {url ? <img src={url} alt="" /> : <b>{initials(entry.english)}</b>}
    </span>
  );
}

export function GlossaryPage({ bookId }: { bookId: string }) {
  // Remembered, so coming back from a character shows the cast at once.
  const book = useLive(async () => (await db.books.get(bookId)) ?? null, [bookId], 'book');
  const entries = useLive(() => db.glossary.where('bookId').equals(bookId).toArray(), [bookId], 'glossary');
  const chapters = useLive(() => db.chapters.where('bookId').equals(bookId).toArray(), [bookId], 'book-chapters-any');
  const [open, setOpen] = useState<GlossaryEntry | 'new'>();
  const [kind, setKind] = useState<GlossaryKind>('person');
  const [updating, setUpdating] = useState(false);
  const [scan, setScan] = useState('');
  // Search in every kind at once, by any name (src/glossarySearch.ts).
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');

  if (book === undefined) return <TopBar back="library" />;
  if (!book) {
    return <Gone>This book was deleted.</Gone>;
  }

  // An English book has no Chinese names and nothing to translate: the page is simply its cast.
  const plain = !needsTranslation(book);
  const list = (entries ?? []).sort((a, b) => a.english.localeCompare(b.english));
  const review = list.filter((g) => g.status === 'review');
  const approved = list.filter((g) => g.status === 'ok');
  const people = approved.filter((g) => g.kind === 'person');
  const main = people.filter((g) => g.role === 'main');
  const side = people.filter((g) => g.role !== 'main');
  const others = approved.filter((g) => g.kind === kind);
  const readNumbers = (chapters ?? []).filter(isRead).map((c) => c.number);
  const newSince = new Map<number, number>();
  // Chapters read since this profile was last updated, counted once for everyone at the same chapter. A profile that
  // was never built from the chapters (from a guide, or none) has nothing to be behind on: every one said "600 new".
  const newFor = (g: GlossaryEntry) => {
    const upTo = coveredUpTo(g);
    if (!upTo) return 0;
    if (!newSince.has(upTo)) newSince.set(upTo, readNumbers.filter((n) => n > upTo).length);
    return newSince.get(upTo)!;
  };
  // Faces show each character's look at my reading line (src/stages.ts).
  const line = readingLine(book, chapters ?? []);

  async function runScan() {
    setScan('Reading the first chapters…');
    try {
      const settings = await loadSettings();
      const added = await scanGlossary(bookId, settings, modelFor(settings, book!.model).id);
      setScan(added ? `Found ${added} ${plain ? 'characters' : 'names and terms'}. Check them below, then approve.` : 'No new names found.');
    } catch (e) {
      setScan(e instanceof Error ? e.message : 'The scan failed.');
    }
  }

  async function approveAll() {
    await db.glossary.bulkUpdate(review.map((g) => ({ key: g.id, changes: { status: 'ok' as const, updatedAt: Date.now() } })));
  }

  // Entries from before the stricter rules: English words that are not from the Chinese text.
  async function removeEnglishOnly() {
    const junk = review.filter((g) => !ANY_SOURCE.test(g.original));
    if (!junk.length || !confirm(`Remove ${plural(junk.length, 'entry', 'entries')} not written in the book's own language?`)) return;
    await db.glossary.bulkDelete(junk.map((g) => g.id));
  }

  const count = (k: GlossaryKind) => approved.filter((g) => g.kind === k).length;
  const genre = genreOf(book);
  const kinds = kindsShown(genre, list.map((g) => g.kind));

  return (
    <>
      <TopBar
        // Back to the chapter being read, when the cast was opened from it.
        back={(() => {
          const ch = chapterBefore((chapters ?? []).map((c) => c.id));
          return ch ? `chapter/${ch}` : `book/${bookId}`;
        })()}
        title={book.title}
        right={
          <>
            {list.length > 0 && (
              <button
                type="button"
                className={`round-btn${searching ? ' on' : ''}`}
                aria-label={searching ? 'Close search' : 'Search'}
                onClick={() => {
                  setSearching(!searching);
                  setQuery('');
                }}
              >
                {searching ? <X size={18} /> : <Search size={18} />}
              </button>
            )}
            <button type="button" className="round-btn" aria-label="Add a name" onClick={() => setOpen('new')}>
              <Plus size={18} />
            </button>
          </>
        }
      />
      <main className="page cast">
        <header className="page-title">
          <div className="page-title-text">
            <h1>
              The cast
              <i className="dot" aria-hidden="true">
                .
              </i>
            </h1>
            <p>
              {plain
                ? 'Who is who in this book. Profiles are built only from chapters you have read.'
                : 'Names the translator keeps the same, and who is who. Only approved entries are used.'}
            </p>
          </div>
        </header>

        {searching && (
          <input
            className="search"
            type="search"
            autoFocus
            placeholder={plain ? 'A name, nickname or place' : 'A name, nickname, place or 中文名'}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        )}

        {query.trim() ? (
          <SearchResults found={searchGlossary(list, query)} genre={genre} line={line} plain={plain} onOpen={setOpen} />
        ) : (
        <>
        <div className="filter-row" role="group" aria-label="Kind">
          {kinds.map((k) => (
            <button key={k} type="button" className={`filter-chip${kind === k ? ' on' : ''}`} aria-pressed={kind === k} onClick={() => setKind(k)}>
              {kindLabel(genre, k, true)} {count(k)}
            </button>
          ))}
        </div>

        {review.length > 0 && (
          <section className="glossary-group review">
            <div className="section-head">
              <h2>To check</h2>
              <button type="button" className="link" onClick={() => void approveAll()}>
                <Check size={16} /> Approve all
              </button>
              {!plain && (
                <button type="button" className="link" onClick={() => void removeEnglishOnly()}>
                  Remove English-only
                </button>
              )}
            </div>
            <EntryList entries={review} onOpen={setOpen} />
          </section>
        )}

        {kind === 'person' ? (
          <>
            {people.length > 0 && (
              <button type="button" className="cast-bar" onClick={() => setUpdating(true)}>
                Choose who to update
              </button>
            )}
            {main.length > 0 && (
              <section>
                <h2 className="cast-label">Main characters</h2>
                <ul className="cast-grid">
                  {main.map((g) => (
                    <li key={g.id}>
                      <a className="cast-card" href={`#/character/${g.id}`}>
                        <span className="cast-card-in">
                          <Face entry={g} className="cast-face" line={line} lazy />
                          <strong>{g.english}</strong>
                          {newFor(g) > 0 && <span className="cast-new">{plural(newFor(g), 'new chapter')}</span>}
                        </span>
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
            {side.length > 0 && (
              <section>
                <h2 className="cast-label">Side characters</h2>
                <ul className="cast-rows">
                  {side.map((g) => (
                    <li key={g.id}>
                      <a className="cast-row glass" href={`#/character/${g.id}`}>
                        <Face entry={g} className="cast-row-face" line={line} lazy />
                        <span className="g-names">
                          <strong>{g.english}</strong>
                          <span className="muted small">{g.profile?.line ?? g.note ?? (plain ? 'No profile yet' : g.original)}</span>
                        </span>
                        {newFor(g) > 0 && <span className="chip">{newFor(g)} new</span>}
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </>
        ) : (
          <section className="glossary-group">
            {others.length > 0 ? (
              <WorldList entries={others} onOpen={setOpen} />
            ) : (
              <p className="muted small center">No {kindLabel(genre, kind, true).toLowerCase()} yet. "Look for new names and places" below finds them in the chapters you have read.</p>
            )}
          </section>
        )}

        </>
        )}

        {entries && !list.length && <Empty title="Nobody here yet">Find the cast in the first chapters, or add names by hand with +.</Empty>}

        <GuideBox book={book} />

        {list.length > 0 ? (
          <NewPeopleSearch book={book} chapters={chapters ?? []} known={list.length} />
        ) : (
          <>
            <button type="button" className="btn ghost wide" disabled={scan.endsWith('…')} onClick={() => void runScan()}>
              <Sparkles size={16} /> {plain ? 'Find the cast in the first chapters' : 'Build glossary from the first chapters'}
            </button>
            {scan && <p className="small center">{scan}</p>}
          </>
        )}
      </main>

      {updating && <UpdateSheet book={book} chapters={chapters ?? []} people={people} onClose={() => setUpdating(false)} />}
      {open && <EntrySheet bookId={bookId} plain={plain} entry={open === 'new' ? undefined : open} onClose={() => setOpen(undefined)} />}
    </>
  );
}

/** What the search found, in every kind: a person opens their page, anything else its card to edit. */
function SearchResults({ found, genre, line, plain, onOpen }: { found: GlossaryEntry[]; genre: ReturnType<typeof genreOf>; line: number; plain: boolean; onOpen: (g: GlossaryEntry) => void }) {
  if (!found.length) return <p className="muted small center">Nothing by that name.</p>;
  return (
    <section>
      <h2 className="cast-label">
        {found.length} found
      </h2>
      <ul className="cast-rows search-results">
        {found.map((g) => {
          const inside = (
            <>
              <Face entry={g} className="cast-row-face" line={line} lazy />
              <span className="g-names">
                <strong>{g.english}</strong>
                <span className="muted small">
                  {kindLabel(genre, g.kind, false)}
                  {g.status === 'review' ? ' · to check' : ''}
                  {!plain && g.original !== g.english ? ` · ${g.original}` : ''}
                  {g.profile?.line || g.note ? ` · ${g.profile?.line ?? g.note}` : ''}
                </span>
              </span>
            </>
          );
          return (
            <li key={g.id}>
              {g.kind === 'person' && g.status === 'ok' ? (
                <a className="cast-row glass" href={`#/character/${g.id}`}>
                  {inside}
                </a>
              ) : (
                <button type="button" className="cast-row glass" onClick={() => onOpen(g)}>
                  {inside}
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

/**
 * Fills the glossary from a guide written in advance: the one that comes with the app for this book, or a guide file.
 * Free: nothing is sent to the provider.
 */
function GuideBox({ book }: { book: Book }) {
  const builtIn = guideFor(book);
  const info = guideInfo(book);
  const [result, setResult] = useState('');
  const [busy, setBusy] = useState(false);
  const file = useRef<HTMLInputElement>(null);

  async function fill(load: () => Promise<Guide>) {
    setBusy(true);
    setResult('');
    try {
      const guide = await load();
      const { added, filled } = await applyGuide(book.id, guide);
      const parts = guide.volumes?.length ? ` The book's ${guide.volumes.length} volumes are set: each starts with a title page.` : '';
      setResult(`From the ${guide.book} guide: added ${added}, filled in ${filled} already here.${parts} Free, nothing was sent.`);
    } catch (e) {
      setResult(e instanceof Error ? e.message : 'Could not read the guide.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="new-people glass guide-box">
      <div className="row between">
        <strong>Book guide</strong>
        <span className="muted small">{info && !info.spoilers ? 'free · no spoilers' : 'free · may have spoilers'}</span>
      </div>
      {builtIn && (
        <button type="button" className="update-btn" disabled={busy} onClick={() => void fill(builtIn)}>
          <span>
            Fill in from the book guide
            <small>{info?.blurb}</small>
          </span>
          <em>free</em>
        </button>
      )}
      <button type="button" className="link small" disabled={busy} onClick={() => file.current?.click()}>
        Import a guide file (.json or .json.gz)
      </button>
      <input
        ref={file}
        type="file"
        accept="application/json,.json,application/gzip,.gz"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void fill(async () => parseGuide(await guideFileText(f)));
        }}
      />
      {result && (
        <p className="small" role="status">
          {result}
        </p>
      )}
    </section>
  );
}

/** Places, gods, groups and terms: each with what it is, line by line, with the chapter it was read in. */
function WorldList({ entries, onOpen }: { entries: GlossaryEntry[]; onOpen: (g: GlossaryEntry) => void }) {
  return (
    <ul className="world-list">
      {entries.map((g) => {
        const facts = g.profile?.about ?? [];
        return (
          <li key={g.id}>
            <button type="button" className="world-card glass" onClick={() => onOpen(g)}>
              <WorldArt entry={g} />
              <strong>{g.english}</strong>
              {g.original !== g.english && (
                <span className="muted small" lang={htmlLangOfText(g.original)}>
                  {g.original}
                </span>
              )}
              {g.note && !facts.some((f) => f.text === g.note) && <span className="world-note">{g.note}</span>}
              {facts.length > 0 && (
                <ul>
                  {facts.map((f, i) => (
                    <li key={i}>
                      {f.text}
                      {f.chapter ? <em> · Ch. {f.chapter}</em> : null}
                    </li>
                  ))}
                </ul>
              )}
            </button>
          </li>
        );
      })}
    </ul>
  );
}

/** A place's, god's or group's picture on its card, or a hint that a description is ready for one. */
function WorldArt({ entry }: { entry: GlossaryEntry }) {
  // Only pictures near the screen are made and decoded, and each is let go again once it is far away: a guide's
  // Lore tab holds 100+ large pictures, and drawing them all at once crashed the page on iPhone.
  const [slot, near] = useNearScreen<HTMLSpanElement>();
  const url = usePictureUrl(near ? entry.picture : undefined);
  if (entry.picture) return <span ref={slot} className="world-art">{url && <img src={url} alt="" decoding="async" />}</span>;
  return entry.look ? <span className="world-hint">Picture description ready · open to copy it</span> : null;
}

function EntryList({ entries, onOpen }: { entries: GlossaryEntry[]; onOpen: (g: GlossaryEntry) => void }) {
  return (
    <ul className="glossary-list">
      {entries.map((g) => (
        <li key={g.id}>
          <button type="button" onClick={() => onOpen(g)}>
            <span className="avatar-slot">{g.picture ? <Avatar entry={g} size={36} /> : <span className="avatar-empty">{g.english.slice(0, 1)}</span>}</span>
            <span className="g-names">
              <strong>{g.english}</strong>
              {g.original !== g.english && (
                <span className="muted" lang={htmlLangOfText(g.original)}>
                  {g.original}
                </span>
              )}
            </span>
            {g.gender && <span className="chip">{g.gender}</span>}
            {g.locked && <Lock size={14} className="muted" aria-label="Locked" />}
          </button>
        </li>
      ))}
    </ul>
  );
}

export function EntrySheet({ bookId, entry, plain, onClose }: { bookId: string; entry?: GlossaryEntry; plain?: boolean; onClose: () => void }) {
  const [original, setOriginal] = useState(entry?.original ?? '');
  const [english, setEnglish] = useState(entry?.english ?? '');
  const [kind, setKind] = useState<GlossaryKind>(entry?.kind ?? 'person');
  const [gender, setGender] = useState<Gender | ''>(entry?.gender ?? '');
  const [note, setNote] = useState(entry?.note ?? '');
  const [role, setRole] = useState<'main' | 'side'>(entry?.role ?? 'side');
  const [aliases, setAliases] = useState((entry?.aliases ?? []).join(', '));
  const [locked, setLocked] = useState(entry?.locked ?? false);
  const [picture, setPicture] = useState<Picture | undefined>(entry?.picture);
  const [look, setLook] = useState(entry?.look ?? '');
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState('');
  const book = useLive(async () => (await db.books.get(bookId)) ?? null, [bookId]);
  const pictureUrl = usePictureUrl(picture);
  const genre = genreOf(book);

  async function save(approve: boolean) {
    // An English book has one name: it is kept in both places.
    const first = plain && !ANY_SOURCE.test(original) ? english.trim() : original.trim();
    if (!first || !english.trim()) return setError(plain ? 'A name is needed.' : 'Both names are needed.');
    const clash = await db.glossary.where('[bookId+original]').equals([bookId, first]).first();
    if (clash && clash.id !== entry?.id) return setError(`"${first}" is already in the glossary.`);
    const now = Date.now();
    const next: GlossaryEntry = {
      ...entry,
      id: entry?.id ?? newId(),
      bookId,
      original: first,
      english: english.trim(),
      kind,
      gender: kind === 'person' && gender ? gender : undefined,
      note: note.trim() || undefined,
      locked,
      // Anything I edit or add by hand counts as checked.
      status: approve || !entry ? 'ok' : entry.status,
      picture,
      look: look.trim() || undefined,
      role: kind === 'person' ? role : undefined,
      aliases: aliases.trim() ? aliases.split(',').map((a) => a.trim()).filter(Boolean) : undefined,
      createdAt: entry?.createdAt ?? now,
      updatedAt: now,
    };
    await db.glossary.put(next);
    onClose();
  }

  async function remove() {
    if (entry) await db.glossary.delete(entry.id);
    onClose();
  }

  return (
    <Sheet title={entry ? (entry.status === 'review' ? 'Check this name' : 'Edit name') : 'Add a name'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save(true);
        }}
      >
        {kind !== 'person' && (
          <div className="scene-pick">
            {pictureUrl ? <img src={pictureUrl} alt="" /> : <span className="scene-empty">No picture yet</span>}
            <div className="row">
              <label className="link">
                <ImagePlus size={16} /> {picture ? 'Change picture' : 'Add picture'}
                <input
                  type="file"
                  accept="image/*"
                  hidden
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    // Kept large enough for a full-width picture in the reader, small enough for the phone.
                    if (f) setPicture(await toPicture(await shrinkImage(f, 1600)));
                    e.target.value = '';
                  }}
                />
              </label>
              {picture && (
                <button type="button" className="link" onClick={() => setPicture(undefined)}>
                  Remove
                </button>
              )}
            </div>
          </div>
        )}
        {kind === 'person' && (
          <div className="picture-pick">
            {pictureUrl ? <img className="avatar" src={pictureUrl} alt="" width={64} height={64} /> : <span className="avatar-empty big">{english.slice(0, 1) || '?'}</span>}
            <label className="link">
              <ImagePlus size={16} /> {picture ? 'Change picture' : 'Add picture (optional)'}
              <input
                type="file"
                accept="image/*"
                hidden
                onChange={async (e) => {
                  const f = e.target.files?.[0];
                  if (f) setPicture(await toPicture(await shrinkImage(f, 200)));
                  e.target.value = '';
                }}
              />
            </label>
            {picture && (
              <button type="button" className="link" onClick={() => setPicture(undefined)}>
                Remove
              </button>
            )}
          </div>
        )}
        {plain ? (
          <label>
            Name
            <input value={english} disabled={entry?.locked && locked} onChange={(e) => setEnglish(e.target.value)} />
          </label>
        ) : (
          <div className="row-2">
            <label>
              Original
              <input lang={htmlLangOfText(original, book?.language)} value={original} disabled={entry?.locked && locked} onChange={(e) => setOriginal(e.target.value)} />
            </label>
            <label>
              English
              <input value={english} disabled={entry?.locked && locked} onChange={(e) => setEnglish(e.target.value)} />
            </label>
          </div>
        )}
        {kind === 'person' && (
          <>
            <div className="look-row">
              <span>Character</span>
              <div className="seg">
                <button type="button" className={role === 'main' ? 'on' : ''} aria-pressed={role === 'main'} onClick={() => setRole('main')}>
                  Main
                </button>
                <button type="button" className={role === 'side' ? 'on' : ''} aria-pressed={role === 'side'} onClick={() => setRole('side')}>
                  Side
                </button>
              </div>
            </div>
          </>
        )}
        <label>
          Other names <span className="muted small">(optional, with commas{kind === 'person' ? ': nicknames, titles' : ''})</span>
          <input value={aliases} placeholder={kind === 'person' ? 'e.g. Granny, the captain, the boss' : 'e.g. other spellings'} onChange={(e) => setAliases(e.target.value)} />
        </label>
        <div className="row-2">
          <label>
            Kind
            <select value={kind} onChange={(e) => setKind(e.target.value as GlossaryKind)}>
              {kindsShown(genre, entry ? [entry.kind] : []).map((k) => (
                <option key={k} value={k}>
                  {kindLabel(genre, k)}
                </option>
              ))}
            </select>
          </label>
          {kind === 'person' && (
            <label>
              Pronouns
              <select value={gender} onChange={(e) => setGender(e.target.value as Gender | '')}>
                <option value="">Not set</option>
                <option value="he">he / him</option>
                <option value="she">she / her</option>
                <option value="they">they / them</option>
                <option value="it">it</option>
              </select>
            </label>
          )}
        </div>
        <label>
          Note <span className="muted small">{plain ? '(optional)' : '(optional, also sent to the translator)'}</span>
          <input value={note} placeholder="e.g. always call him Senior Brother" onChange={(e) => setNote(e.target.value)} />
        </label>
        <label>
          How it looks <span className="muted small">(a picture description to paste into an image app)</span>
          <textarea rows={kind === 'person' ? 3 : 5} value={look} placeholder="What you would see: shape, size, colours, light, mood" onChange={(e) => setLook(e.target.value)} />
        </label>
        {look.trim() && (
          <button
            type="button"
            className="btn ghost"
            onClick={() => {
              void navigator.clipboard?.writeText(picturePrompt({ ...(entry as GlossaryEntry), english: english.trim(), kind, look }, book?.artStyle)).then(() => setCopied(true));
            }}
          >
            <Copy size={16} /> {copied ? 'Copied: paste it into ChatGPT' : 'Copy picture prompt'}
          </button>
        )}
        <label className="look-row">
          <span>
            {locked ? <Lock size={14} /> : <Unlock size={14} />} Lock (never change this name)
          </span>
          <input type="checkbox" className="switch" checked={locked} onChange={(e) => setLocked(e.target.checked)} />
        </label>
        {error && <p className="warn small">{error}</p>}
        <div className="row between">
          {entry ? (
            <button type="button" className="btn danger" onClick={() => void remove()}>
              <Trash2 size={16} /> {entry.status === 'review' ? 'Reject' : 'Delete'}
            </button>
          ) : (
            <span />
          )}
          <button className="pill-btn small" type="submit">
            <span>{entry?.status === 'review' ? 'Approve' : 'Save'}</span>
          </button>
        </div>
      </form>
    </Sheet>
  );
}
