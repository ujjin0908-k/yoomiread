import { InChunks } from '../InChunks';
import { BOOK_LANGUAGES, htmlLangOf, htmlLangOfText, ANY_SOURCE, sourceOf, targetOf, TARGETS, type TargetLanguage } from '../languages';
import { BackdropPicker } from './BackdropPicker';
import { inOrder, useChapterOrder } from '../chapterOrder';
import '../world/world.css';
import { BookMarked, ChevronRight, ImagePlus, Languages, Lightbulb, MessageCircle, Orbit, PenLine, Plus, Quote, Send, Trash2 } from 'lucide-react';
import { accountsAvailable, signedIn } from '../account';
import { shareFinished } from '../friends/friends';
import { RecommendSheet } from '../friends/Recommend';
import { useEffect, useRef, useState } from 'react';
import { Book3D, Cover, OrderToggle, ProgressBar, Sheet, Stars, TopBar, Working } from '../components';
import { toPicture } from '../picture';
import { coverFromLink } from '../import/cover';
import { features } from '../edition';
import { ChapterLinks } from './ChapterLinks';
import { ChapterFile } from './ChapterFile';
import { FillText } from './FillText';
import { Ao3Card } from './Ao3Card';
import { BuddyCard } from '../buddy/BuddyCard';
import { CopyWorld } from './CopyWorld';
import { sameNovel, worldSources } from '../world/copyWorld';
import { celebrate } from '../motion';
import { useImportJob } from '../translate/onImport';
import { db } from '../db';
import { go, useLive } from '../hooks';
import { shrinkImage } from '../images';
import {
  SHELVES,
  bookProgress,
  continueChapter,
  dropBook,
  finishBook,
  formatDate,
  isRead,
  moveToShelf,
  needsTranslation,
  titleOf,
  newId,
  nextChapterNumber,
  progress,
} from '../logic';
import { costOf, estimateTokens, formatCost } from '../translate/prompt';
import { keepTranslation, aiReady, worldNotesOn, loadSettings, modelFor, translateChapter, translateTitle, translateTitles, type ChapterRun } from '../translate/run';
import type { Book, BookLanguage, BookStyle, Chapter, GenreId, GlossaryKind, Shelf, TranslateSettings } from '../types';
import { GENRES, guessGenre } from '../genres';
import { parseSources, sourcesText, webLink } from '../sources';

export function BookPage({ id, sub }: { id: string; sub?: string }) {
  const book = useLive(async () => (await db.books.get(id)) ?? null, [id], 'book');
  const chapters = useLive(() => db.chapters.where('bookId').equals(id).sortBy('number'), [id], 'book-chapters');
  const [order, setOrder] = useChapterOrder(id);
  const notes = useLive(() => db.notes.where('bookId').equals(id).toArray(), [id], 'book-notes');
  const translated = useLive(async () => new Set(await db.translations.where('bookId').equals(id).primaryKeys()), [id], 'book-translated');
  const chapterCosts = useLive(
    async () => (await db.translations.where('bookId').equals(id).toArray()).map((t) => t.cost).filter((c): c is number => c !== undefined),
    [id],
  );
  const glossaryCount = useLive(async () => {
    const all = await db.glossary.where('bookId').equals(id).toArray();
    return { all: all.length, review: all.filter((g) => g.status === 'review').length };
  }, [id]);
  const [addingChapter, setAddingChapter] = useState(false);
  const [addingMany, setAddingMany] = useState(false);
  const [addingFile, setAddingFile] = useState(false);
  const [copyingWorld, setCopyingWorld] = useState(false);
  // "English titles": every chapter title put into English, a few cheap requests for the whole book.
  const [titling, setTitling] = useState('');
  // Another book with a world to copy (the same novel first), offered until a world has been copied in.
  const twin = useLive(async () => {
    const b = await db.books.get(id);
    if (!b || b.worldFrom) return null;
    const list = await worldSources(b);
    const same = list.find((s) => sameNovel(b, s.book));
    // No same novel found by title: still offer a copy from another book while this one has (almost) no glossary.
    if (same) return { ...same, same: true };
    return list.length && (await db.glossary.where('bookId').equals(id).count()) < 5 ? { ...list[0], same: false } : null;
  }, [id]);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverError, setCoverError] = useState('');
  const [editingReview, setEditingReview] = useState(false);
  const [recommending, setRecommending] = useState(false);
  const canShare = accountsAvailable && signedIn();
  const [editingDetails, setEditingDetails] = useState(false);
  const [translating, setTranslating] = useState(false);
  // Chapters picked with the check boxes, to download (translate and keep on the phone).
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [onlyPicked, setOnlyPicked] = useState(false);
  const finishing = sub === 'finish';
  // Moving a book to Dropped asks for a rating and the reason first, the same way finishing asks for a review.
  const dropping = sub === 'drop';
  // Right after a contents page was pasted as a new book: its chapters are listed to pick from.
  const batching = sub === 'chapters';
  // Right after a PDF import: offer to fix the title.
  const justImported = sub === 'imported' || sub === 'scanned';
  const job = useImportJob(id);

  if (book === undefined) return <TopBar back="library" />;
  if (!book) {
    return (
      <>
        <TopBar back="library" />
        <p className="empty">This book was deleted.</p>
      </>
    );
  }

  const list = chapters ?? [];
  const p = progress(list);
  const pct = bookProgress(book, list);
  const next = continueChapter(book, list);
  const noteCounts = new Map<string, number>();
  for (const n of notes ?? []) if (n.kind !== 'theory') noteCounts.set(n.chapterId, (noteCounts.get(n.chapterId) ?? 0) + 1);
  const notesFor = (chapterId: string) => noteCounts.get(chapterId) ?? 0;
  const theories = (notes ?? []).filter((n) => n.kind === 'theory');
  const openTheories = theories.filter((n) => !n.verdict).length;
  const highlights = (notes ?? []).filter((n) => n.kind === 'highlight').length;
  const quoteCount = (notes ?? []).filter((n) => n.kind === 'highlight' && n.quote).length;

  async function setShelf(shelf: Shelf) {
    if (shelf === 'finished') return go(`book/${id}/finish`);
    if (shelf === 'dropped') return go(`book/${id}/drop`);
    await db.books.put(moveToShelf(book!, shelf));
  }

  /** Takes the novel's cover picture from the first of its links that has one. */
  async function getCover() {
    setCoverBusy(true);
    setCoverError('');
    const links = [...(book!.sources ?? []).map((s) => s.url), ...(list.map((c) => c.url).filter(Boolean) as string[])];
    let reason = 'This book has no link to get a cover from.';
    try {
      for (const link of links) {
        try {
          await db.books.update(id, { cover: await toPicture(await coverFromLink(link)), updatedAt: Date.now() });
          return;
        } catch (e) {
          reason = e instanceof Error ? e.message : 'Could not get a cover.';
        }
      }
      setCoverError(reason);
    } finally {
      setCoverBusy(false);
    }
  }

  async function changeCover(file: File) {
    await db.books.update(id, { cover: await toPicture(await shrinkImage(file)), updatedAt: Date.now() });
  }

  async function remove() {
    if (!confirm(`Delete "${book!.title}" with all its chapters, translations, notes and glossary? This cannot be undone.`)) return;
    await db.deleteBook(id);
    go('library');
  }

  const facts: [string, string][] = [
    ['Author', book.author],
    ['Original', book.originalTitle ?? ''],
    ['Language', BOOK_LANGUAGES.find((l) => l.id === book.language)?.label ?? 'Other'],
    ['Started', formatDate(book.startedAt)],
    ['Finished', formatDate(book.finishedAt)],
    ['Chapters', p.total ? `${p.read} of ${p.total} read` : ''],
    ['Highlights', highlights ? String(highlights) : ''],
    ['Translated', needsTranslation(book) && translated?.size ? `${translated.size} of ${p.total} chapters` : ''],
    ['AI spent', book.spent ? `${book.spentEstimated ? 'about ' : ''}${formatCost(book.spent)}` : ''],
    [
      'Per chapter',
      chapterCosts?.length ? `about ${formatCost(chapterCosts.reduce((a, b) => a + b, 0) / chapterCosts.length)}` : '',
    ],
  ];

  return (
    <>
      <TopBar
        back="library"
        title={SHELVES.find((s) => s.id === book.shelf)?.label}
        right={
          <>
          <button type="button" className="round-btn" aria-label="Edit details" onClick={() => setEditingDetails(true)}>
            <PenLine size={17} />
          </button>
          <label className="round-btn" aria-label="Change cover">
            <ImagePlus size={18} />
            <input
              type="file"
              accept="image/*"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void changeCover(f);
                e.target.value = '';
              }}
            />
          </label>
          </>
        }
      />
      <main className="page">
        <section className="book-hero">
          <Book3D book={book} size="lg" />
          <h1 lang={htmlLangOf(book.language)}>{book.title}</h1>
          {(book.shelf === 'finished' || book.shelf === 'dropped') && book.rating ? <Stars value={book.rating} /> : null}
          {book.shelf !== 'finished' && list.length > 0 && (
            <div className="hero-progress">
              <ProgressBar value={pct} label="Book progress" />
              <span className="small muted">{Math.round(pct * 100)}%</span>
            </div>
          )}
        </section>

        {job && (!job.finished || job.failed) && (
          <div className={`card small${job.failed ? ' warn-card' : ''}`} role="status">
            {job.failed
              ? `Translated ${job.done} of the first ${job.total} chapters, then stopped: ${job.failed}`
              : `Translating the first ${job.total === 1 ? 'chapter' : `${job.total} chapters`} in the background: ${job.done} done.`}
          </div>
        )}

        {book.ao3 && <Ao3Card work={book.ao3} notice={sub === 'updated' || sub === 'uptodate' ? sub : undefined} />}

        {sub === 'scanned' && (
          <div className="card warn-card">
            This PDF is made of scanned pictures, so there is no text to read yet. The cover was saved. Text recognition
            (OCR) is planned.
          </div>
        )}

        <dl className="facts">
          {facts
            .filter(([, v]) => v)
            .map(([k, v]) => (
              <div key={k}>
                <dt>{k}</dt>
                <dd lang={k === 'Original' ? htmlLangOfText(v, book.language) : undefined}>{v}</dd>
              </div>
            ))}
        </dl>

        {features.links && !book.cover && ((book.sources?.length ?? 0) > 0 || list.some((c) => c.url)) && (
          <div className="sources">
            <button type="button" className="btn ghost" disabled={coverBusy} onClick={() => void getCover()}>
              {coverBusy ? 'Getting the cover…' : 'Get cover from the link'}
            </button>
            {coverError && <p className="warn small">{coverError}</p>}
          </div>
        )}

        {((features.novelUpdates && book.novelUpdatesUrl) || (book.sources?.length ?? 0) > 0) && (
          <div className="sources">
            {features.novelUpdates && book.novelUpdatesUrl && (
              <a className="btn ghost" href={book.novelUpdatesUrl} target="_blank" rel="noopener noreferrer">
                Novel Updates
              </a>
            )}
            {book.sources?.map((src) => (
              <a key={src.url} className="btn ghost" href={src.url} target="_blank" rel="noopener noreferrer">
                Read on {src.name}
              </a>
            ))}
          </div>
        )}

        <div className="actions">
          {next && (
            <button type="button" className="pill-btn" onClick={() => go(`chapter/${next.id}`)}>
              <span>{book.lastChapterId ? 'Continue Reading' : 'Start Reading'}</span>
              <ChevronRight size={18} />
            </button>
          )}
        </div>

        {/* Which shelf the book sits on: one tap moves it. */}
        <div className="filter-row shelf-pick" role="group" aria-label="Shelf">
          <span className="filter-label">Shelf</span>
          {SHELVES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`filter-chip${s.id === book.shelf ? ' on' : ''}`}
              aria-pressed={s.id === book.shelf}
              onClick={() => s.id !== book.shelf && void setShelf(s.id)}
            >
              {s.label}
            </button>
          ))}
        </div>

        {twin && (
          <section className="card copy-world-card">
            <p className="small">
              {twin.same ? 'The same novel is already here: ' : 'Is this the same story as another book? '}
              <b>{twin.book.title}</b> has {twin.names} names, with its places, links and events.
            </p>
            <button type="button" className="btn wide" onClick={() => setCopyingWorld(true)}>
              {twin.same ? `Copy the world from ${twin.book.title}` : 'Copy the world from another book'}
            </button>
          </section>
        )}

        <div className="tool-row">
          <button type="button" className="tool" onClick={() => go(`glossary/${id}`)}>
            <BookMarked size={18} />
            <span>Glossary</span>
            <span className="muted small">
              {glossaryCount?.all ? `${glossaryCount.all} names` : 'empty'}
              {glossaryCount?.review ? ` · ${glossaryCount.review} to check` : ''}
            </span>
          </button>
          {needsTranslation(book) ? (
            <button type="button" className="tool" disabled={!list.length} onClick={() => setTranslating(true)}>
              <Languages size={18} />
              <span>Translate</span>
              <span className="muted small">{list.length ? `${list.length - (translated?.size ?? 0)} left` : 'no chapters'}</span>
            </button>
          ) : (
            <div className="tool" aria-disabled="true">
              <Languages size={18} />
              <span>English book</span>
              <span className="muted small">Nothing to translate</span>
            </div>
          )}
          <button type="button" className="tool" onClick={() => go(`quotes/${id}`)}>
            <Quote size={18} />
            <span>Quotes</span>
            <span className="muted small">{quoteCount ? `${quoteCount} kept` : 'none yet'}</span>
          </button>
          <button type="button" className="tool" onClick={() => go(`theories/${id}`)}>
            <Lightbulb size={18} />
            <span>Theories</span>
            <span className="muted small">{theories.length ? `${openTheories} open · ${theories.length - openTheories} settled` : 'Make a guess'}</span>
          </button>
          <button type="button" className="tool tool-world" onClick={() => go(`world/${id}`)}>
            <Orbit size={20} />
            <span>The world</span>
            <span className="muted small">Who is who, the map, the timeline and a recap, up to where you are</span>
          </button>
        </div>

        <BuddyCard book={book} chapters={chapters} />

        {book.shelf === 'finished' || book.shelf === 'dropped' ? (
          <section className="card review-card">
            <div className="section-head">
              <h2>{book.shelf === 'dropped' ? 'Why I dropped it' : 'My review'}</h2>
              <button type="button" className="link" onClick={() => setEditingReview(true)}>
                Edit
              </button>
            </div>
            {book.review ? (
              <p className="review">{book.review}</p>
            ) : (
              <p className="muted">{book.shelf === 'dropped' ? 'No reason written.' : 'No review written.'}</p>
            )}
          </section>
        ) : (
          <button type="button" className="btn ghost wide" onClick={() => go(`book/${id}/finish`)}>
            I finished this book
          </button>
        )}

        {canShare && (
          <button type="button" className="btn ghost wide" onClick={() => setRecommending(true)}>
            <Send size={16} /> Recommend to friends
          </button>
        )}
        {recommending && <RecommendSheet book={book} onClose={() => setRecommending(false)} />}

        <FillText bookId={id} />


        <section>
          <div className="section-head">
            <h2>Chapters</h2>
            <div className="row">
              {list.length > 1 && <OrderToggle order={order} onChange={setOrder} />}
              {needsTranslation(book) && list.some((c) => !c.titleEn && ANY_SOURCE.test(c.title)) && (
                <button
                  type="button"
                  className="link"
                  disabled={!!titling && !titling.startsWith('Done') && !titling.startsWith('Could')}
                  onClick={async () => {
                    setTitling(`Putting titles into ${targetOf(book).name}…`);
                    try {
                      const done = await translateTitles(id, (at, total) => setTitling(`Putting titles into ${targetOf(book).name}: ${at} of ${total}…`));
                      setTitling(`Done: ${done} titles in ${targetOf(book).name}.`);
                    } catch (e) {
                      setTitling(`Could not translate the titles: ${e instanceof Error ? e.message : 'failed'}`);
                    }
                  }}
                >
                  {targetOf(book).name} titles
                </button>
              )}
              {features.links && (
                <button type="button" className="link" onClick={() => setAddingMany(true)}>
                  Many from a link
                </button>
              )}
              <button type="button" className="link" onClick={() => setAddingFile(true)}>
                From a file
              </button>
              <button type="button" className="link" onClick={() => setAddingChapter(true)}>
                <Plus size={16} /> Chapter
              </button>
            </div>
          </div>
          {titling && <p className={`small${titling.startsWith('Could') ? ' warn' : ' muted'}`}>{titling}</p>}
          {chapters && chapters.length === 0 && (
            <p className="muted">Add chapters one by one, or paste a novel's contents page link to add many at once.</p>
          )}
          <ul className="chapter-list">
            <InChunks key={order} items={inOrder(list, order)} rowHeight={53}>{(c) => (
              <li key={c.id}>
                <button
                  type="button"
                  className={picked.has(c.id) ? 'check on' : 'check'}
                  aria-pressed={picked.has(c.id)}
                  aria-label={picked.has(c.id) ? `Unselect ${c.title}` : `Select ${c.title} to download`}
                  onClick={() =>
                    setPicked((prev) => {
                      const next = new Set(prev);
                      if (next.has(c.id)) next.delete(c.id);
                      else next.add(c.id);
                      return next;
                    })
                  }
                >
                  {picked.has(c.id) ? '✓' : ''}
                </button>
                <a href={`#/chapter/${c.id}`} className="chapter-link">
                  <span className="chapter-name">
                    <span className="muted">{c.number}</span>
                    <span lang={!c.titleEn ? htmlLangOf(book.language) : undefined}>{titleOf(c)}</span>
                  </span>
                  <span className="chips">
                    {isRead(c) ? (
                      <span className="chip">read</span>
                    ) : (c.position ?? 0) > 0.02 ? (
                      <span className="chip">{Math.round((c.position ?? 0) * 100)}%</span>
                    ) : null}
                    {needsTranslation(book) && translated?.has(c.id) && <span className="chip">{targetOf(book).short}</span>}
                    {notesFor(c.id) > 0 && (
                      <span className="chip">
                        <MessageCircle size={12} /> {notesFor(c.id)}
                      </span>
                    )}
                  </span>
                </a>
              </li>
            )}</InChunks>
          </ul>
        </section>

        <button type="button" className="btn danger wide" onClick={() => void remove()}>
          <Trash2 size={16} /> Delete book
        </button>
      </main>

      {features.links && (addingMany || batching) && (
        <ChapterLinks
          book={book}
          chapters={list}
          initialLink={batching ? book.sources?.[0]?.url : undefined}
          onClose={() => {
            setAddingMany(false);
            // Replace the step in history so Back does not open it again.
            if (batching) window.location.replace(`#/book/${id}`);
          }}
        />
      )}
      {copyingWorld && <CopyWorld book={book} onClose={() => setCopyingWorld(false)} />}
      {addingFile && <ChapterFile book={book} chapters={list} onClose={() => setAddingFile(false)} />}
      {addingChapter && (
        <AddChapter bookId={id} next={nextChapterNumber(list)} onClose={() => setAddingChapter(false)} />
      )}
      {(editingDetails || justImported) && (
        <DetailsSheet
          book={book}
          justImported={justImported}
          onClose={() => {
            setEditingDetails(false);
            // Replace the import step in history so Back does not ask again.
            if (justImported) window.location.replace(`#/book/${id}`);
          }}
        />
      )}
      {picked.size > 0 && (
        <div className="pick-bar" role="region" aria-label="Selected chapters">
          <span>{picked.size} selected</span>
          <button type="button" className="link" onClick={() => setPicked(new Set())}>
            Clear
          </button>
          <button
            type="button"
            className="pill-btn small"
            onClick={() => {
              setOnlyPicked(true);
              setTranslating(true);
            }}
          >
            <span>Download {picked.size}</span>
          </button>
        </div>
      )}
      {translating && (
        <TranslateSheet
          book={book}
          chapters={onlyPicked ? list.filter((c) => picked.has(c.id)) : list}
          done={translated ?? new Set()}
          onClose={() => {
            setTranslating(false);
            setOnlyPicked(false);
            setPicked(new Set());
          }}
        />
      )}
      {(finishing || dropping || editingReview) && (
        <FinishSheet
          book={book}
          drop={dropping || (editingReview && book.shelf === 'dropped')}
          onClose={() => {
            setEditingReview(false);
            // Replace the finish or drop step in history so Back does not open it again.
            if (finishing || dropping) window.location.replace(`#/book/${id}`);
          }}
        />
      )}
    </>
  );
}

/** Rating and a few words when a book leaves the reading pile: a review when finished, the reason when dropped. */
function FinishSheet({ book, drop, onClose }: { book: Book; drop?: boolean; onClose: () => void }) {
  const [rating, setRating] = useState(book.rating ?? 0);
  const [review, setReview] = useState(book.review ?? '');
  // A book saved straight to the Read shelf has no rating yet: that is still "finishing".
  const already = drop ? book.shelf === 'dropped' : book.shelf === 'finished' && book.rating !== undefined;

  async function save() {
    if (drop) {
      await db.books.put(dropBook(book, rating, review));
      return onClose();
    }
    const next = already
      ? { ...finishBook(book, rating, review), finishedAt: book.finishedAt }
      : finishBook(book, rating, review);
    await db.books.put(next);
    if (!already) {
      celebrate();
      // Friends see it in their feed, if I said so on my card.
      void shareFinished(book.title, rating);
    }
    onClose();
  }

  // A finished book needs a rating. A dropped one can be saved with only a reason, or with nothing at all.
  const ready = drop || rating > 0;
  return (
    <Sheet title={drop ? (already ? 'Why I dropped it' : 'Dropping this one?') : already ? 'Edit review' : 'Finished!'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (ready) void save();
        }}
      >
        <div className="rating-pick">
          <Cover book={book} size="sm" />
          <span className="serif">{drop ? 'How was it, as far as you got?' : 'How was it?'}</span>
          <Stars value={rating} onChange={setRating} />
          <span className="muted small">
            {rating ? `${rating} / 5 · tap a star again for half` : drop ? 'Tap to rate, or leave it empty' : 'Tap to rate'}
          </span>
        </div>
        <label>
          {drop ? 'Why did you drop it?' : 'Review'}
          <textarea
            rows={drop ? 5 : 7}
            placeholder={
              drop
                ? 'Too slow, the translation, the main character, just not in the mood? Would you try it again later?'
                : 'What stayed with you? Favorite characters, the ending, would you reread it?'
            }
            value={review}
            onChange={(e) => setReview(e.target.value)}
          />
        </label>
        <button className="pill-btn" type="submit" disabled={!ready}>
          <span>{drop ? (already ? 'Save' : 'Move to Dropped') : 'Save to my read list'}</span>
        </button>
      </form>
    </Sheet>
  );
}

function AddChapter({ bookId, next, onClose }: { bookId: string; next: number; onClose: () => void }) {
  const [number, setNumber] = useState(next);
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');

  async function save() {
    await db.addChapters([
      {
        chapter: { id: newId(), bookId, number, title: title.trim() || `Chapter ${number}`, read: false, createdAt: Date.now() },
        text: text.trim() ? text.replace(/\r\n/g, '\n') : undefined,
      },
    ]);
    await db.books.update(bookId, { updatedAt: Date.now() });
    onClose();
  }

  return (
    <Sheet title="Add chapter" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <div className="row-2">
          <label>
            Number
            <input type="number" min={1} value={number} onChange={(e) => setNumber(Number(e.target.value) || 1)} />
          </label>
          <label>
            Title
            <input value={title} placeholder={`Chapter ${number}`} onChange={(e) => setTitle(e.target.value)} />
          </label>
        </div>
        <label>
          Text <span className="muted small">(optional: paste it to highlight lines)</span>
          <textarea rows={8} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        <button className="pill-btn" type="submit">
          <span>Add chapter</span>
        </button>
      </form>
    </Sheet>
  );
}

function plural(n: number, word: string): string {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

/** Turns the form's style fields into a BookStyle, or nothing when all are empty. */
function styleFrom(input: { tone: BookStyle['tone'] | ''; honorifics: BookStyle['honorifics'] | ''; notes: string; sample: string }): BookStyle | undefined {
  const style: BookStyle = {};
  if (input.tone) style.tone = input.tone;
  if (input.honorifics) style.honorifics = input.honorifics;
  if (input.notes.trim()) style.notes = input.notes.trim();
  if (input.sample.trim()) style.sample = input.sample.trim();
  return Object.keys(style).length ? style : undefined;
}

/** What each kind holds, as the label over its rename box. */
const GENRE_DEFAULTS: Record<'place' | 'god' | 'group' | 'term', string> = {
  place: 'Places',
  god: 'Gods and great powers',
  group: 'Groups',
  term: 'Terms and things',
};

/** The reader's kind names, trimmed; undefined when none is set. */
function cleanKindNames(names: Partial<Record<GlossaryKind, string>>): Book['kindNames'] {
  const kept = Object.entries(names)
    .map(([k, v]) => [k, (v ?? '').trim()] as const)
    .filter(([k, v]) => k !== 'person' && v);
  return kept.length ? (Object.fromEntries(kept) as Book['kindNames']) : undefined;
}

/** A free guess at the genre from the first chapters, made on the phone. Undefined while loading or when unclear. */
function useGenreGuess(bookId: string): GenreId | undefined {
  const [guess, setGuess] = useState<GenreId>();
  useEffect(() => {
    let live = true;
    void (async () => {
      const first = (await db.chapters.where('bookId').equals(bookId).sortBy('number')).slice(0, 5);
      const texts = await db.texts.bulkGet(first.map((c) => c.id));
      const found = guessGenre(texts.map((t) => t?.text ?? '').join('\n'));
      if (live) setGuess(found);
    })();
    return () => {
      live = false;
    };
  }, [bookId]);
  return guess;
}

/** Rename a book and fix its details. After an import it asks "Keep this title?". */
function DetailsSheet({ book, justImported, onClose }: { book: Book; justImported: boolean; onClose: () => void }) {
  const [title, setTitle] = useState(book.title);
  const [author, setAuthor] = useState(book.author);
  const [originalTitle, setOriginalTitle] = useState(book.originalTitle ?? '');
  const [language, setLanguage] = useState<BookLanguage>(book.language);
  const [target, setTarget] = useState<TargetLanguage>(book.target ?? 'en');
  const [aiOk, setAiOk] = useState(!!book.aiOk);
  const [genre, setGenre] = useState<GenreId>(book.genre ?? 'general');
  const guess = useGenreGuess(book.id);
  const [kindNames, setKindNames] = useState<Partial<Record<GlossaryKind, string>>>(book.kindNames ?? {});
  const [novelUpdates, setNovelUpdates] = useState(book.novelUpdatesUrl ?? '');
  const [sources, setSources] = useState(sourcesText(book.sources));
  const [tone, setTone] = useState<BookStyle['tone'] | ''>(book.style?.tone ?? '');
  const [honorifics, setHonorifics] = useState<BookStyle['honorifics'] | ''>(book.style?.honorifics ?? '');
  const [styleNotes, setStyleNotes] = useState(book.style?.notes ?? '');
  const [styleSample, setStyleSample] = useState(book.style?.sample ?? '');
  const [storySoFar, setStorySoFar] = useState(book.storySoFar ?? '');
  const [narrator, setNarrator] = useState(book.narrator ?? '');
  const cast = useLive(
    async () => (await db.glossary.where('bookId').equals(book.id).toArray()).filter((g) => g.kind === 'person' && g.status === 'ok').sort((a, b) => a.english.localeCompare(b.english)),
    [book.id],
  );
  const [naming, setNaming] = useState('');
  const hasChinese = ANY_SOURCE.test(title);

  async function englishTitle() {
    setNaming('Translating the title…');
    try {
      const settings = await loadSettings();
      const english = await translateTitle(settings, modelFor(settings, book.model).id, title.trim(), author.trim() || undefined, book.id);
      // Keep the Chinese title as the original, so nothing is lost.
      if (!originalTitle.trim()) setOriginalTitle(title.trim());
      setTitle(english);
      setNaming('Done. Check it, then Save.');
    } catch (e) {
      setNaming(e instanceof Error ? e.message : 'Could not translate the title.');
    }
  }

  async function remove() {
    if (!confirm(`Delete "${book.title}" with all its chapters, translations, notes and glossary? This cannot be undone.`)) return;
    await db.deleteBook(book.id);
    window.location.replace('#/library');
  }

  async function save() {
    // An empty title is not allowed: keep the old one.
    await db.books.update(book.id, {
      title: title.trim() || book.title,
      author: author.trim(),
      originalTitle: originalTitle.trim() || undefined,
      language,
      genre: genre === 'general' ? undefined : genre,
      target: target === 'en' ? undefined : target,
      aiOk: book.ao3 ? aiOk : undefined,
      kindNames: cleanKindNames(kindNames),
      novelUpdatesUrl: webLink(novelUpdates),
      sources: parseSources(sources),
      style: styleFrom({ tone, honorifics, notes: styleNotes, sample: styleSample }),
      storySoFar: storySoFar.trim() || undefined,
      narrator: narrator || undefined,
      updatedAt: Date.now(),
    });
    onClose();
  }

  return (
    <Sheet title={justImported ? 'Keep this title?' : 'Edit details'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {justImported && <p className="muted small">The title was taken from the file. Fix it now if it has a strange name.</p>}
        {!justImported && <BackdropPicker book={book} />}
        <label>
          Title
          <input autoFocus={justImported && !hasChinese} required value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        {hasChinese && (
          <button type="button" className="btn ghost" disabled={naming.endsWith('…')} onClick={() => void englishTitle()}>
            <Languages size={16} /> Translate title to English
          </button>
        )}
        {naming && <p className="small">{naming}</p>}
        <label>
          Author
          <input value={author} onChange={(e) => setAuthor(e.target.value)} />
        </label>
        <label>
          Original title <span className="muted small">(optional)</span>
          <input lang={htmlLangOfText(originalTitle, language)} value={originalTitle} onChange={(e) => setOriginalTitle(e.target.value)} />
        </label>
        <label>
          Language
          <select value={language} onChange={(e) => setLanguage(e.target.value as BookLanguage)}>
            {BOOK_LANGUAGES.map((l) => (
              <option key={l.id} value={l.id}>
                {l.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Genre <span className="muted small">(names the world and guides the story search)</span>
          <select value={genre} onChange={(e) => setGenre(e.target.value as GenreId)}>
            {GENRES.map((g) => (
              <option key={g.id} value={g.id}>
                {g.name}
              </option>
            ))}
          </select>
          <span className="muted small">{GENRES.find((g) => g.id === genre)!.blurb}</span>
        </label>
        {!!cast?.length && (
          <label>
            Who is “I”? <span className="muted small">(for a book told in the first person)</span>
            <select value={narrator} onChange={(e) => setNarrator(e.target.value)}>
              <option value="">Nobody: not told as “I”</option>
              {cast.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.english}
                </option>
              ))}
            </select>
            <span className="muted small">Lines like “I said” then show this person’s face.</span>
          </label>
        )}
        <details className="kind-names">
          <summary className="small">Your own names for the kinds</summary>
          <p className="muted small">Leave a box empty to keep the genre's name. Naming a kind the genre leaves out turns it on.</p>
          {(['place', 'god', 'group', 'term'] as const).map((k) => (
            <label key={k}>
              {GENRE_DEFAULTS[k]}
              <input
                value={kindNames[k] ?? ''}
                maxLength={24}
                placeholder={GENRES.find((g) => g.id === genre)!.label[k][1]}
                onChange={(e) => setKindNames({ ...kindNames, [k]: e.target.value })}
              />
            </label>
          ))}
        </details>
        {guess && guess !== genre && (
          <button type="button" className="link small" onClick={() => setGenre(guess)}>
            The first chapters read like {GENRES.find((g) => g.id === guess)!.name}. Use it
          </button>
        )}
        {features.novelUpdates && (
          <label>
            Novel Updates link <span className="muted small">(optional)</span>
            <input inputMode="url" autoCapitalize="off" value={novelUpdates} onChange={(e) => setNovelUpdates(e.target.value)} />
          </label>
        )}
        <label>
          Where to read <span className="muted small">(one per line: name | link)</span>
          <textarea rows={3} value={sources} onChange={(e) => setSources(e.target.value)} />
        </label>
        {book.ao3 && (
          <label className="row between">
            <span>
              Allow AI for this fan work
              <br />
              <span className="muted small">
                Off by default: many fan authors do not want their work sent to AI. On allows translation, profiles, the story
                search and the cat's chat for this work.
              </span>
            </span>
            <input id="ai-ok" type="checkbox" className="switch" checked={aiOk} onChange={(e) => setAiOk(e.target.checked)} />
          </label>
        )}
        {sourceOf({ language }) && (
          <label>
            Translate into
            <select value={target} onChange={(e) => setTarget(e.target.value as TargetLanguage)}>
              {Object.values(TARGETS).map((t) => (
                <option key={t.id} value={t.id}>
                  {t.name}
                </option>
              ))}
            </select>
            <span className="muted small">Chapters translated before keep their language; translate one again to change it.</span>
          </label>
        )}
        <fieldset className="style-fields">
          <legend>How it should read in {TARGETS[target].name}</legend>
          <label>
            Tone
            <select value={tone} onChange={(e) => setTone(e.target.value as BookStyle['tone'] | '')}>
              <option value="">Default (natural)</option>
              <option value="natural">Natural, easy and modern</option>
              <option value="literary">Literary, richer wording</option>
              <option value="punchy">Punchy, fast action</option>
              <option value="formal">Formal, measured</option>
            </select>
          </label>
          <label>
            Titles of respect
            <select value={honorifics} onChange={(e) => setHonorifics(e.target.value as BookStyle['honorifics'] | '')}>
              <option value="">Default</option>
              <option value="romanised">Keep as in the original (Senior Brother, -san, sunbae)</option>
              <option value="english">Translate into {TARGETS[target].name}</option>
            </select>
          </label>
          <label>
            Notes <span className="muted small">(optional, e.g. keep cultivation terms in pinyin)</span>
            <textarea rows={2} value={styleNotes} onChange={(e) => setStyleNotes(e.target.value)} />
          </label>
          <label>
            Style sample <span className="muted small">(optional: one or two paragraphs of {TARGETS[target].name} you like; stays on this phone)</span>
            <textarea rows={4} value={styleSample} onChange={(e) => setStyleSample(e.target.value)} />
          </label>
          <label>
            The story so far <span className="muted small">(optional: before this book's first chapter, for a book that carries on from another)</span>
            <textarea rows={3} value={storySoFar} onChange={(e) => setStorySoFar(e.target.value)} />
          </label>
        </fieldset>
        <div className="row between">
          {justImported ? (
            <button type="button" className="btn" onClick={onClose}>
              Keep it
            </button>
          ) : (
            <span />
          )}
          <button className="pill-btn small" type="submit" disabled={!title.trim()}>
            <span>Save</span>
          </button>
        </div>
        <button type="button" className="btn danger" onClick={() => void remove()}>
          <Trash2 size={16} /> Delete this book
        </button>
      </form>
    </Sheet>
  );
}

/** Translate several chapters in a row, with a cost estimate first and a Stop button. */
function TranslateSheet({ book, chapters, done, onClose }: { book: Book; chapters: Chapter[]; done: Set<string>; onClose: () => void }) {
  const [settings, setSettings] = useState<TranslateSettings>();
  const [count, setCount] = useState(5);
  const [model, setModel] = useState(book.model ?? '');
  const [lengths, setLengths] = useState<Map<string, string>>();
  const [status, setStatus] = useState('');
  // The English as it streams in, so you can see progress.
  const [peek, setPeek] = useState('');
  const [running, setRunning] = useState(false);
  const stop = useRef<AbortController>();

  useEffect(() => {
    void loadSettings().then((loaded) => {
      setSettings(loaded);
      setModel((m) => m || loaded.defaultModel);
    });
  }, []);
  const todo = chapters.filter((c) => !done.has(c.id) && c.length);
  const batch = todo.slice(0, count);
  const batchKey = batch.map((c) => c.id).join();
  useEffect(() => {
    // Read the chapter texts once for a fair estimate.
    void Promise.all(batch.map(async (c) => [c.id, (await db.texts.get(c.id))?.text ?? ''] as const)).then((rows) =>
      setLengths(new Map(rows)),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [batchKey]);
  if (!settings) return null;
  const option = modelFor(settings, model);
  let input = 0;
  let output = 0;
  for (const c of batch) {
    const t = estimateTokens(lengths?.get(c.id) ?? '字'.repeat(c.length ?? 0), 0, worldNotesOn(settings));
    input += t.input;
    output += t.output;
  }
  const ready = aiReady(settings);

  async function run() {
    setRunning(true);
    stop.current = new AbortController();
    const signal = stop.current.signal;
    setPeek('');
    if (model !== book.model) await db.books.update(book.id, { model });
    // Up to three chapters at once: each one spends most of its time waiting on the provider.
    const CONCURRENCY = 3;
    const queue = [...batch];
    const finished: ChapterRun[] = [];
    const failed: string[] = [];
    let started = 0;
    const worker = async () => {
      while (queue.length && !signal.aborted) {
        const c = queue.shift()!;
        started++;
        setStatus(`Translating ${started} of ${batch.length}: ${c.title}…`);
        try {
          finished.push(
            await translateChapter(c, {
              settings: settings!,
              model: option.id,
              signal,
              save: false,
              onText: (piece) => setPeek((p) => (p + piece).slice(-400)),
            }),
          );
        } catch (e) {
          if (signal.aborted) return;
          failed.push(`${c.title} (${e instanceof Error ? e.message : 'failed'})`);
        }
      }
    };
    let newTerms = 0;
    let spent = 0;
    try {
      await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batch.length) }, worker));
    } finally {
      // Save in chapter order, one at a time, so the same new name is never written twice.
      const order = (r: ChapterRun) => batch.findIndex((c) => c.id === r.translation.chapterId);
      finished.sort((a, b) => order(a) - order(b));
      for (const r of finished) {
        newTerms += await keepTranslation(r);
        spent += r.translation.cost ?? 0;
      }
      const parts = [`Done: ${plural(finished.length, 'chapter')}.`];
      if (spent) parts.push(`Cost ${formatCost(spent)}.`);
      if (newTerms) parts.push(`${plural(newTerms, 'new name')} to check in the glossary.`);
      if (failed.length) parts.push(`Not translated: ${failed.join('; ')}.`);
      if (signal.aborted) parts.push('Stopped.');
      setStatus(parts.join(' '));
      setRunning(false);
    }
  }

  return (
    <Sheet title="Translate chapters" locked={running} onClose={onClose}>
      <div className="form">
        {!ready && (
          <p className="warn small">
            Set up AI in <a href="#/settings">Settings</a> first.
          </p>
        )}
        <label>
          Model for this book
          <select value={option.id} disabled={running} onChange={(e) => setModel(e.target.value)}>
            {settings.models.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </select>
        </label>
        <label>
          How many
          <select
            value={count}
            disabled={running}
            onChange={(e) => setCount(Number(e.target.value))}
          >
            {[1, 5, 10, 25, 1000].map((n) => (
              <option key={n} value={n}>
                {n === 1000 ? `All ${todo.length} left` : `Next ${Math.min(n, todo.length)}`}
              </option>
            ))}
          </select>
        </label>
        <p className="small">
          {plural(batch.length, 'chapter')} · about {formatCost(costOf(option, input, output))} (estimate)
        </p>
        <p className="muted small">The glossary is used for every chapter. New names are added for you to check, not used until approved.</p>
        {status && <p className="small">{status}</p>}
        {running ? (
          <>
            <Working label={status || 'Starting'} peek={peek} />
            <button type="button" className="btn" onClick={() => stop.current?.abort()}>
              Stop after this
            </button>
          </>
        ) : (
          <button type="button" className="pill-btn" disabled={!ready || !batch.length} onClick={() => void run()}>
            <span>Translate {plural(batch.length, 'chapter')}</span>
          </button>
        )}
      </div>
    </Sheet>
  );
}
