import { LANGUAGES, sourceOf, TARGETS } from '../languages';
import type { LookupLanguage } from '../dictionary';
import { inOrder, useChapterOrder } from '../chapterOrder';
import { mix, topColour } from '../backdrop';
import { BackdropPicker } from './BackdropPicker';
import { pictureBlob, usePictureUrl } from '../picture';
import { AlertTriangle, BookOpen, Bookmark, Headphones, ChevronLeft, ChevronRight, Highlighter, Languages, Lightbulb, List, MessageCircle, Orbit, PenLine, Trash2, Type } from 'lucide-react';
import '../world/world.css';
import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { OrderToggle, ProgressBar, Sheet, TopBar, Working } from '../components';
import { db } from '../db';
import { go, useLive } from '../hooks';
import { titleOf, bookProgress, folderNames, formatDate, isRead, moveToShelf, needsTranslation, newId, paragraphs, readingMinutes, segmentText, speakersFrom, speakersOfChapter, fromLabels, type Speaker } from '../logic';
import { QuickDefinition, WordSheet } from './WordSheet';
import { GlossaryCard, StoryPicture } from './GlossaryCard';
import { FixLine } from './FixLine';
import { ReadAloudBar, usePlayer } from '../speech/ReadAloud';
import { loadReadAloud, notice as readAloudNotice, startReading, stop as stopReading, wantNext } from '../speech/player';
import { scenesFor } from '../scenes';
import { withShortNames } from '../shortNames';
import { sceneCast, type SceneCast } from '../sceneCast';
import { nameFinder } from '../world/seen';
import { atLine, pictureAt } from '../stages';
import { glossaryFor } from '../glossaryMatch';
import { Mascot } from '../mascot/Mascot';
import { BuddyChapter } from '../buddy/BuddyChapter';
import { volumeMarks } from '../volumes';
import { VolumeEnd, VolumeStart } from './VolumePage';
import { CENSORED, withoutSpeakerTags } from '../translate/prompt';
import { FONT_SIZES, useReaderPrefs, type ReaderPrefs } from '../prefs';
import { costOf, estimateTokens, formatCost } from '../translate/prompt';
import { keepTranslation, aiReady, worldNotesOn, loadSettings, modelFor, translateChapter, type ChapterRun } from '../translate/run';
import { useTranslateAhead } from '../translate/ahead';
import type { Book, Chapter, GlossaryEntry, HighlightColor, Note, TranslateSettings } from '../types';

/** The page colour of each reader theme (also used for the status bar). */
/**
 * A flat colour painted as an image. Safari on iPhone copies the background colour of anything fixed at the top of
 * the screen into the status bar area as a solid band; a colour painted this way is not copied.
 */
const flat = (colour: string) => `linear-gradient(${colour}, ${colour})`;

const READER_COLORS: Record<ReaderPrefs['theme'], string> = {
  paper: '#f7f3ea',
  sepia: '#eee0c6',
  parchment: '#efe4c8',
  mint: '#e3eadc',
  rose: '#f4e2e1',
  night: '#161614',
};

const COLORS: { id: HighlightColor; label: string }[] = [
  { id: 'yellow', label: 'Yellow' },
  { id: 'green', label: 'Green' },
  { id: 'blue', label: 'Blue' },
  { id: 'pink', label: 'Pink' },
];
import { Avatar, Face } from './Glossary';

type View = 'original' | 'translation';

type Selection = { start: number; end: number; quote: string };

export function ChapterPage({ id }: { id: string }) {
  const chapter = useLive(async () => (await db.chapters.get(id)) ?? null, [id]);
  const book = useLive(async () => (chapter ? await db.books.get(chapter.bookId) : undefined), [chapter?.bookId]);
  // '' means no text; undefined means still loading.
  const text = useLive(async () => (await db.texts.get(id))?.text ?? '', [id]);
  const translation = useLive(async () => (await db.translations.get(id)) ?? null, [id]);
  const glossary = useLive(async () => (chapter ? db.glossary.where('bookId').equals(chapter.bookId).toArray() : []), [chapter?.bookId]);
  const notes = useLive(() => db.notes.where('chapterId').equals(id).sortBy('createdAt'), [id]);
  const siblings = useLive(
    async () => (chapter ? db.chapters.where('bookId').equals(chapter.bookId).sortBy('number') : []),
    [chapter?.bookId],
  );
  const [prefs, setPrefs] = useReaderPrefs();
  const [pending, setPending] = useState<Selection>();
  // The selection is copied here when the note opens; focusing the note box clears the live one.
  const [open, setOpen] = useState<Note | Selection>();
  const [sheet, setSheet] = useState<'look' | 'chapters' | 'notes' | 'edit' | 'translate'>();
  // English first when there is a translation; I can switch any time.
  const [chosenView, setView] = useState<View>();
  const [card, setCard] = useState<GlossaryEntry>();
  // "Check the original" for a selected English line (src/pages/FixLine.tsx).
  const [fixing, setFixing] = useState<Selection>();
  // A word tapped in the reader, looked up in a dictionary and Wikipedia.
  const [lookup, setLookup] = useState<{ word: string; lang: LookupLanguage }>();
  const [scroll, setScroll] = useState(0);
  const textRef = useRef<HTMLDivElement>(null);
  // The first paragraph on screen, for the scene's cast row.
  const [topPara, setTopPara] = useState(0);
  // Who is named in each paragraph, kept while the chapter text and the cast stay the same.
  const namedCache = useRef<{ key: string; named: string[][] }>();

  useReadingSession(chapter, book);
  const aheadStatus = useTranslateAhead(chapter, book);

  // Read aloud (src/speech): only English can be read, so the translation, or the text of an English book.
  const player = usePlayer();
  const readable = translation?.text ? translation.text : text && book && !needsTranslation(book, text) ? text : undefined;
  const listening = player.chapterId === id && player.status !== 'idle';
  // The paragraph being read is marked, and kept in view.
  useEffect(() => {
    const root = textRef.current;
    if (!root) return;
    root.querySelectorAll('p.speaking').forEach((el) => el.classList.remove('speaking'));
    if (!listening || !player.current) return;
    const at = player.current.start;
    const el = [...root.querySelectorAll<HTMLElement>('p[data-start]')].filter((x) => Number(x.dataset.start) <= at).pop();
    if (!el) return;
    el.classList.add('speaking');
    const r = el.getBoundingClientRect();
    if (r.top < 90 || r.bottom > window.innerHeight - 140) el.scrollIntoView({ block: 'center', behavior: 'smooth' });
  }, [listening, player.current?.start, chosenView, readable]);
  // The end of a chapter: it counts as read, and the next one is opened and read on when "next chapter" is on.
  useEffect(() => {
    if (player.status !== 'ended' || player.chapterId !== id || !siblings) return;
    void db.chapters.update(id, { read: true, position: 1 });
    void loadReadAloud().then((ra) => {
      const i = siblings.findIndex((c) => c.id === id);
      const after = siblings[i + 1];
      if (ra.autoNext && after) {
        wantNext(after.id);
        go(`chapter/${after.id}`);
      } else stopReading();
    });
  }, [player.status, player.chapterId, id, siblings]);
  // Arriving at the chapter the player asked for: read it from the start (once its text is loaded).
  useEffect(() => {
    if (player.nextChapterId !== id || text === undefined || translation === undefined || !chapter || !book) return;
    if (!readable) {
      readAloudNotice(`Chapter ${chapter.number} is not translated yet, so reading stopped.`);
      return;
    }
    void startReading({ bookId: chapter.bookId, chapterId: id, title: titleOf(chapter), text: readable, from: 0 });
  }, [player.nextChapterId, id, text, translation, chapter, book, readable]);
  useScrollMemory(chapter, text !== undefined && translation !== undefined, setScroll);
  // The first paragraph whose bottom is below the bars, found again on each scroll (once a frame at most).
  useEffect(() => {
    let frame = 0;
    const find = () => {
      frame = 0;
      const ps = [...(textRef.current?.querySelectorAll<HTMLElement>('p[data-start]') ?? [])];
      const i = ps.findIndex((el) => el.getBoundingClientRect().bottom > 120);
      setTopPara(i < 0 ? Math.max(0, ps.length - 1) : i);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(find);
    };
    find();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [id, text, translation, chosenView]);
  const backdrop = book?.backdrop;
  const [order, setOrder] = useChapterOrder(chapter?.bookId);
  // Scrolls the chapter being read into view when the chapter list opens (a stable function, so only once).
  const showCurrent = useCallback((el: HTMLElement | null) => el?.scrollIntoView({ block: 'center' }), []);
  const backdropUrl = usePictureUrl(backdrop?.picture, `backdrop-${book?.id}`);
  const [barsAway, setBarsAway] = useState(false);
  useAutoHideBars(setBarsAway);
  const source = sourceOf(book);

  // Reader theme colors the whole page while it is open, including the top of the screen (the status bar).
  useEffect(() => {
    const root = document.documentElement;
    const meta = [...document.querySelectorAll<HTMLMetaElement>('meta[name="theme-color"]')];
    const before = meta.map((m) => m.content);
    document.body.dataset.reader = prefs.theme;
    root.dataset.reader = prefs.theme;
    meta.forEach((m) => (m.content = READER_COLORS[prefs.theme]));
    // With a reading background, the status bar takes the colour of the top of the picture, under the page colour
    // just like the page, so it does not stand out as a plain band.
    let live = true;
    const blob = pictureBlob(backdrop?.picture);
    if (blob && backdrop) {
      void topColour(blob, window.innerWidth, window.innerHeight).then((rgb) => {
        if (live && rgb) meta.forEach((m) => (m.content = mix(READER_COLORS[prefs.theme], rgb, 1 - backdrop.cover)));
      });
    }
    return () => {
      live = false;
      delete document.body.dataset.reader;
      delete root.dataset.reader;
      meta.forEach((m, i) => (m.content = before[i]));
    };
  }, [prefs.theme, backdrop]);

  // Shows the "Highlight" bar while text in the chapter is selected.
  useEffect(() => {
    const onSelect = () => setPending(readSelection(textRef.current));
    document.addEventListener('selectionchange', onSelect);
    return () => document.removeEventListener('selectionchange', onSelect);
  }, []);

  if (chapter === undefined) return <TopBar back="" />;
  if (!chapter) {
    return (
      <>
        <TopBar back="library" />
        <p className="empty">This chapter was deleted.</p>
      </>
    );
  }

  const view: View = chosenView ?? (translation ? 'translation' : 'original');
  // A book that holds every volume in one file: the volume this chapter opens or closes (src/volumes.ts).
  const volume = volumeMarks(book?.volumes, chapter);
  const shown = view === 'translation' && translation ? translation.text : text;
  const english = view === 'translation' && !!translation && needsTranslation(book, text);
  const highlights = (notes ?? []).filter((n) => n.kind === 'highlight' && (n.on ?? 'original') === view);
  // Everyone in the cast is a possible speaker, so a line by someone without a picture never gets someone else's face.
  // Each person also goes by their short name: most lines say "Klein", not "Klein Moretti" (src/shortNames.ts).
  const okEntries = (glossary ?? []).filter((g) => g.status === 'ok');
  // A short name that this chapter also uses as an everyday word ("Just", "Will") is left out.
  const people = withShortNames(okEntries, shown ?? '').filter((g) => g.kind === 'person');
  const speakers: Speaker[] = speakersFrom(people);
  // The picture book: a place, god or group with a picture is shown big after the paragraph that first names it.
  const scenes = shown && prefs.storyPictures ? scenesFor(paragraphs(shown).map((x) => x.text), glossary ?? []) : [];
  // Who speaks each paragraph, reading the chapter in order so "he said" and back-and-forth lines find their speaker.
  const shownParas = shown ? paragraphs(shown) : [];
  const followed = speakersOfChapter(
    shownParas.map((x) => x.text),
    speakers.map((s) => ({ ...s, gender: people.find((g) => g.id === s.id)?.gender })),
    book?.narrator,
    (glossary ?? []).filter((g) => g.kind !== 'person').flatMap((g) => [g.english, ...(g.aliases ?? [])]),
  );
  // The translator's labels, when this translation has them: they line up with the original's paragraphs too, as
  // long as the counts match (one paragraph of the original becomes one of the translation).
  const labels = translation?.speakers?.length === shownParas.length ? translation.speakers : undefined;
  const speakerIds = labels ? fromLabels(labels, speakers, book?.narrator, followed) : followed;
  // A face beside each line, when chosen in Look. Each face is the look the character has in this chapter (src/stages.ts).
  const faces = speakerIds.map((sid) => {
    const g = prefs.lineFaces ? (glossary ?? []).find((p) => p.id === sid) : undefined;
    return g && pictureAt(g, chapter.number) ? atLine(g, chapter.number) : undefined;
  });
  // The scene's cast: everyone named or speaking around the paragraphs on screen (src/sceneCast.ts).
  const namedKey = `${view}|${shown?.length ?? 0}|${shown?.slice(0, 40)}|${people.map((g) => `${g.id}:${(g.aliases ?? []).length}`).join(',')}`;
  if (prefs.sceneCast && namedCache.current?.key !== namedKey) {
    // Every name is looked for, so a longer one wins: "Eternal Blazing Sun" is the god, not Danitz ("Blazing").
    // Then only the people are kept.
    const find = nameFinder([...people, ...okEntries.filter((g) => g.kind !== 'person')], { short: false });
    const isPerson = new Set(people.map((g) => g.id));
    namedCache.current = { key: namedKey, named: shownParas.map((x) => [...find(x.text)].filter((pid) => isPerson.has(pid))) };
  }
  const cast: SceneCast = prefs.sceneCast && namedCache.current ? sceneCast(namedCache.current.named, speakerIds, topPara) : { ids: [] };
  const castPeople = cast.ids.map((cid) => (glossary ?? []).find((g) => g.id === cid)).filter((g): g is GlossaryEntry => !!g);
  const comments = (notes ?? []).filter((n) => n.kind === 'chapter');
  // A name in the glossary was selected: the bar offers its short explanation instead of the dictionary.
  const known = pending ? glossaryFor(pending.quote, (glossary ?? []).filter((g) => g.status === 'ok')) : undefined;
  const list = siblings ?? [];
  const index = list.findIndex((c) => c.id === id);
  const prev = list[index - 1];
  const next = list[index + 1];
  const live = list.map((c) => (c.id === id ? { ...c, position: Math.max(c.position ?? 0, scroll) } : c));
  const bookPct = book ? bookProgress(book, live) : 0;
  const minutesLeft = shown ? readingMinutes(shown, scroll) : 0;
  const zh = !!source && !english;
  // The language the translation shown is in (older translations are English).
  const readIn = TARGETS[translation?.lang ?? 'en'];

  async function finishChapter() {
    await db.chapters.update(id, { read: true, position: 1 });
    go(next ? `chapter/${next.id}` : `book/${chapter!.bookId}`);
  }

  return (
    <div className={`reader-page font-${prefs.font} spacing-${prefs.spacing}${backdropUrl ? ' has-backdrop' : ''}`}>
      {backdropUrl && (
        <div className="reader-backdrop" aria-hidden="true" style={{ backgroundImage: `url(${backdropUrl})` }}>
          <span style={{ backgroundImage: flat(READER_COLORS[prefs.theme]), opacity: backdrop!.cover }} />
        </div>
      )}
      {/* The top of the screen stays clean: the page scrolls away under a strip that shows only the background
          picture (or the page colour), placed exactly like the picture behind the page, so it never shows a seam. */}
      <div className={`reader-top${barsAway ? ' away' : ''}${castPeople.length > 0 ? ' with-cast' : ''}`} aria-hidden="true">
        {backdropUrl ? (
          <div className="reader-top-pic" style={{ backgroundImage: `url(${backdropUrl})` }}>
            <span style={{ backgroundImage: flat(READER_COLORS[prefs.theme]), opacity: backdrop!.cover }} />
          </div>
        ) : (
          <div className="reader-top-pic" style={{ backgroundImage: flat(READER_COLORS[prefs.theme]) }} />
        )}
      </div>
      <TopBar
        away={barsAway}
        back={`book/${chapter.bookId}`}
        right={
          <>
            {needsTranslation(book, text) && (
              <button type="button" className="round-btn plain" aria-label="Translate" disabled={!text} onClick={() => setSheet('translate')}>
                <Languages size={19} />
              </button>
            )}
            {readable && (
              <button
                type="button"
                className={`round-btn plain${listening ? ' on' : ''}`}
                aria-label="Read aloud"
                onClick={() => {
                  // From the first paragraph on the screen; the translation is shown so the marks can be followed.
                  if (translation?.text) setView('translation');
                  const first = [...(textRef.current?.querySelectorAll<HTMLElement>('p[data-start]') ?? [])].find((el) => el.getBoundingClientRect().bottom > 90);
                  const from = chosenView === 'original' && translation?.text ? 0 : Number(first?.dataset.start ?? 0);
                  void startReading({ bookId: chapter.bookId, chapterId: id, title: titleOf(chapter), text: readable, from });
                }}
              >
                <Headphones size={19} />
              </button>
            )}
            {chapter && (
              <button
                type="button"
                className={`round-btn plain${chapter.bookmarked ? ' on' : ''}`}
                aria-label={chapter.bookmarked ? 'Remove bookmark' : 'Bookmark this chapter'}
                aria-pressed={!!chapter.bookmarked}
                onClick={() => void db.chapters.update(chapter.id, { bookmarked: !chapter.bookmarked })}
              >
                <Bookmark size={19} fill={chapter.bookmarked ? 'currentColor' : 'none'} />
              </button>
            )}
            <button type="button" className="round-btn plain" aria-label="Reading settings" onClick={() => setSheet('look')}>
              <Type size={19} />
            </button>
            <button type="button" className="round-btn plain" aria-label="Chapters" onClick={() => setSheet('chapters')}>
              <List size={19} />
            </button>
            <button type="button" className="round-btn plain" aria-label="Edit chapter" onClick={() => setSheet('edit')}>
              <PenLine size={18} />
            </button>
          </>
        }
      />
      {castPeople.length > 0 && (
        <div className={`scene-cast${barsAway ? ' away' : ''}`} role="group" aria-label="In this scene">
          {castPeople.map((g) => (
            <button
              type="button"
              key={g.id}
              className={`scene-face${g.id === cast.speaking ? ' speaking' : ''}`}
              aria-label={g.id === cast.speaking ? `${g.english}, speaking` : g.english}
              onClick={(e) => {
                e.stopPropagation();
                // The card shows the look the person has in this chapter (src/stages.ts).
                setCard(atLine(g, chapter.number));
              }}
            >
              <Face entry={atLine(g, chapter.number)} />
              <span>{shortLabel(g, people)}</span>
            </button>
          ))}
        </div>
      )}
      <main className="page reader-main" style={{ fontSize: FONT_SIZES[prefs.size] }}>
        {volume.starts && <VolumeStart volume={volume.starts} />}
        <p className="eyebrow">Chapter {chapter.number}</p>
        {aheadStatus && <p className="small muted">{aheadStatus}</p>}
        <h1 className="chapter-title" lang={english && chapter.titleEn ? undefined : zh ? source!.htmlLang : undefined}>
          {english && chapter.titleEn ? chapter.titleEn : chapter.title}
        </h1>
        <span className="title-rule" aria-hidden="true" />

        {translation && needsTranslation(book, text) && (
          <div className="view-toggle seg" role="group" aria-label="Show">
            <button type="button" className={view === 'original' ? 'on' : ''} aria-pressed={view === 'original'} onClick={() => setView('original')}>
              {(source ?? LANGUAGES.zh).native}
            </button>
            <button type="button" className={view === 'translation' ? 'on' : ''} aria-pressed={view === 'translation'} onClick={() => setView('translation')}>
              {readIn.native}
            </button>
          </div>
        )}
        {english && translation && <TranslatedBy translation={translation} />}
        {english && translation?.warnings?.length ? (
          <div className="card warn-card small">
            <AlertTriangle size={14} /> {translation.warnings.join(' ')}{' '}
            <a href={`#/glossary/${chapter.bookId}`}>Check the glossary</a>
          </div>
        ) : null}

        {text === undefined || translation === undefined ? null : shown ? (
          <div
            className={`reader ${prefs.dropCap ? 'drop' : ''}`}
            ref={textRef}
            lang={zh ? source!.htmlLang : readIn.htmlLang}
            onClick={(e) => {
              // A highlight opens its note; a press-and-hold or drag selects text (the bar then offers Highlight and Look up).
              const sel = window.getSelection();
              if ((sel && !sel.isCollapsed) || (e.target as HTMLElement).closest('mark')) return;
              // Any other tap shows or hides the top bar and the footer.
              setBarsAway((away) => !away);
            }}
          >
            {shownParas.map((p, i) => ({ p, face: faces[i] })).map(({ p, face }, i) => (
              <Fragment key={`${view}-${p.start}`}>
              {
              p.text === CENSORED ? (
                <p key={`${view}-${p.start}`} data-start={p.start} className="censored">
                  Censored and skipped
                </p>
              ) : (
              <p key={`${view}-${p.start}`} data-start={p.start} className={face ? 'has-face' : undefined}>
                {face && <Avatar entry={face} size={48} onClick={() => setCard(face)} />}
                {segmentText(p.text, shiftNotes(highlights, p.start, p.text.length)).map((s) =>
                  s.noteIds.length ? (
                    <mark
                      key={s.start}
                      className={`hl hl-${highlights.find((h) => h.id === s.noteIds[s.noteIds.length - 1])?.color ?? 'yellow'}`}
                      onClick={() => setOpen(highlights.find((h) => h.id === s.noteIds[s.noteIds.length - 1]))}
                    >
                      {s.text}
                    </mark>
                  ) : (
                    <span key={s.start}>{s.text}</span>
                  ),
                )}
              </p>
              )}
              {scenes[i] && <StoryPicture entry={scenes[i]!} onOpen={() => setCard(scenes[i])} />}
              </Fragment>
            ))}
          </div>
        ) : (
          <div className="card">
            <p className="muted">
              No text for this chapter. You can still leave comments below, or paste the text to highlight lines.
            </p>
            <button type="button" className="btn ghost" onClick={() => setSheet('edit')}>
              <PenLine size={16} /> Paste text
            </button>
          </div>
        )}

        <section className="end-of-chapter">
          {volume.ends ? (
            <VolumeEnd volume={volume.ends} />
          ) : (
            <span className="end-orn" aria-hidden="true">
              ❦
            </span>
          )}
          <CommentBox chapter={chapter} />
          {comments.length > 0 && (
            <ul className="note-list">
              {comments.map((c) => (
                <li key={c.id}>
                  <button type="button" className="note" onClick={() => setOpen(c)}>
                    <span>{c.body}</span>
                    <span className="muted small">{formatDate(c.createdAt)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          {book && <BuddyChapter book={book} chapter={chapter} chapters={siblings} />}
          <a className="theory-link" href={`#/theories/${chapter.bookId}/${chapter.id}`}>
            <Lightbulb size={16} /> Make a guess about what happens next
          </a>
          <nav className="chapter-nav">
            {prev ? (
              <a className="round-btn" href={`#/chapter/${prev.id}`} aria-label={`Previous: ${prev.title}`}>
                <ChevronLeft size={20} />
              </a>
            ) : (
              <span />
            )}
            <button type="button" className="pill-btn" onClick={() => void finishChapter()}>
              <span>{next ? 'Next chapter' : 'Finish chapter'}</span>
              <ChevronRight size={18} />
            </button>
          </nav>
        </section>
      </main>

      {pending && !open ? (
        <div className="selection-bar">
          {!known && lookable(pending.quote) && pending.quote.trim().split(/\s+/).length === 1 && (
            <QuickDefinition
              word={lookable(pending.quote)!}
              lang={source && !english ? source.id : readIn.id}
              onMore={() => {
                setLookup({ word: lookable(pending.quote)!, lang: source && !english ? source.id : readIn.id });
                window.getSelection()?.removeAllRanges();
              }}
            />
          )}
          {!english && (
            <span className="muted small">
              “{pending.quote.slice(0, 36)}
              {pending.quote.length > 36 ? '…' : ''}”
            </span>
          )}
          <button
            type="button"
            className="pill-btn small"
            // Keep the selection on iPhone when the button is pressed.
            onPointerDown={(e) => e.preventDefault()}
            onClick={() => setOpen(pending)}
          >
            <Highlighter size={16} />
            <span>Highlight</span>
          </button>
          {english && text && (
            <button
              type="button"
              className="pill-btn small ghost-pill"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                setFixing(pending);
                window.getSelection()?.removeAllRanges();
              }}
            >
              <Languages size={16} />
              <span>Original</span>
            </button>
          )}
          {known ? (
            <button
              type="button"
              className="pill-btn small ghost-pill"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                setCard(known);
                window.getSelection()?.removeAllRanges();
              }}
            >
              <BookOpen size={16} />
              <span>Glossary</span>
            </button>
          ) : lookable(pending.quote) && (
            <button
              type="button"
              className="pill-btn small ghost-pill"
              onPointerDown={(e) => e.preventDefault()}
              onClick={() => {
                // A word in the book's own language, or in the English translation.
                setLookup({ word: lookable(pending.quote)!, lang: source && !english ? source.id : readIn.id });
                window.getSelection()?.removeAllRanges();
              }}
            >
              <BookOpen size={16} />
              <span>Look up</span>
            </button>
          )}
        </div>
      ) : (
        <footer className={`reader-foot${barsAway ? ' away' : ''}`}>
          {(highlights.length > 0 || comments.length > 0) && (
            <button type="button" className="notes-pill" onClick={() => setSheet('notes')}>
              <Highlighter size={14} /> {highlights.length + comments.length} notes
            </button>
          )}
          <ProgressBar value={scroll} label="Chapter progress" />
          <div className="foot-row small muted">
            <span>{Math.round(bookPct * 100)}%</span>
            <span>
              Chapter {index + 1} of {list.length}
            </span>
            <span>{minutesLeft ? `${minutesLeft} min left` : ' '}</span>
          </div>
        </footer>
      )}

      {open && (
        <NoteSheet
          chapter={chapter}
          note={'id' in open ? open : undefined}
          pending={'id' in open ? undefined : open}
          on={view}
          onClose={() => {
            setOpen(undefined);
            window.getSelection()?.removeAllRanges();
          }}
        />
      )}
      {lookup && <WordSheet word={lookup.word} lang={lookup.lang} bookId={chapter.bookId} onClose={() => setLookup(undefined)} />}
      {book && <Mascot book={book} chapter={chapter} away={barsAway} />}
      {sheet === 'look' && <LookSheet book={book} prefs={prefs} setPrefs={setPrefs} onClose={() => setSheet(undefined)} />}
      {sheet === 'chapters' && (
        <Sheet title="Chapters" onClose={() => setSheet(undefined)}>
          <a className="world-enter" href={`#/world/${chapter.bookId}`}>
            <Orbit size={18} />
            <span>
              <b>The world</b>
              <small>People, places, timeline and a recap, up to this chapter</small>
            </span>
            <ChevronRight size={18} />
          </a>
          {list.length > 1 && <OrderToggle order={order} onChange={setOrder} />}
          <ul className="toc">
            {inOrder(list, order).map((c) => (
              <li key={c.id}>
                <a
                  href={`#/chapter/${c.id}`}
                  className={c.id === id ? 'on' : ''}
                  // The chapter being read is scrolled into view when the list opens.
                  ref={c.id === id ? showCurrent : undefined}
                  onClick={() => setSheet(undefined)}
                >
                  <span className="muted">{c.number}</span>
                  <span lang={zh && !c.titleEn ? source!.htmlLang : undefined}>{titleOf(c)}</span>
                  {c.bookmarked && <Bookmark size={14} aria-label="Bookmarked" />}
                  {isRead(c) && <span className="muted small">✓</span>}
                </a>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
      {sheet === 'notes' && (
        <Sheet title="Notes in this chapter" onClose={() => setSheet(undefined)}>
          <ul className="note-list">
            {[...highlights, ...comments].map((n) => (
              <li key={n.id}>
                <button
                  type="button"
                  className={n.kind === 'highlight' ? 'note hl-note' : 'note'}
                  onClick={() => {
                    setSheet(undefined);
                    setOpen(n);
                  }}
                >
                  {n.quote && <q>{n.quote}</q>}
                  {n.body && (
                    <span>
                      {n.kind === 'chapter' && <MessageCircle size={13} />} {n.body}
                    </span>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </Sheet>
      )}
      {sheet === 'edit' && <EditText chapter={chapter} text={text ?? ''} onClose={() => setSheet(undefined)} />}
      {sheet === 'translate' && book && (
        <TranslateChapterSheet
          book={book}
          chapter={chapter}
          text={text ?? ''}
          hasEnglishHighlights={(notes ?? []).some((n) => n.kind === 'highlight' && n.on === 'translation')}
          onClose={() => setSheet(undefined)}
          onDone={() => {
            setSheet(undefined);
            setView('translation');
          }}
        />
      )}
      {card && <GlossaryCard entry={card} onClose={() => setCard(undefined)} />}
      <ReadAloudBar chapterId={id} />
      {fixing && translation && text && (
        <FixLine bookId={chapter.bookId} chapterId={chapter.id} original={text} english={translation.text} selection={fixing} onClose={() => setFixing(undefined)} />
      )}
    </div>
  );
}

/** Saves reading time for this visit and marks the book as being read. */
function useReadingSession(chapter: Chapter | null | undefined, book: Book | undefined) {
  const chapterId = chapter?.id;
  const bookRef = useRef(book);
  bookRef.current = book;

  useEffect(() => {
    if (!chapterId || !chapter) return;
    const bookId = chapter.bookId;
    let startedAt = document.visibilityState === 'visible' ? Date.now() : 0;

    // Only touch the reading fields, so a cover or review saved at the same moment is not overwritten.
    void db.transaction('rw', db.books, async () => {
      const b = await db.books.get(bookId);
      if (!b) return;
      const changes: Partial<Book> = { lastChapterId: chapterId, lastReadAt: Date.now() };
      if (b.shelf === 'want') {
        const moved = moveToShelf(b, 'reading');
        Object.assign(changes, { shelf: moved.shelf, startedAt: moved.startedAt, updatedAt: moved.updatedAt });
      }
      await db.books.update(bookId, changes);
    });

    const flush = () => {
      if (!startedAt) return;
      const ms = Date.now() - startedAt;
      startedAt = 0;
      // Under 10 seconds is just passing through.
      if (ms < 10_000) return;
      void db.sessions.add({ id: newId(), bookId, chapterId, startedAt: Date.now() - ms, ms: Math.min(ms, 3 * 3_600_000) });
      void db.books.update(bookId, { lastReadAt: Date.now() });
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush();
      else startedAt = Date.now();
    };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', flush);
    return () => {
      flush();
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', flush);
    };
    // Only when the chapter changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId]);
}

/** Reading: the top bar and the progress footer slide away as you scroll down, and come back when you scroll up or reach the top. */
function useAutoHideBars(setAway: (away: boolean) => void) {
  useEffect(() => {
    let last = window.scrollY;
    const handle = () => {
      const y = window.scrollY;
      if (y < 60) setAway(false);
      else if (y > last + 6) setAway(true);
      else if (y < last - 6) setAway(false);
      last = y;
    };
    window.addEventListener('scroll', handle, { passive: true });
    return () => window.removeEventListener('scroll', handle);
  }, [setAway]);
}

/** Comes back to the same spot, and remembers how far down I got. */
/** The name under a face in the scene row: the short name ("Klein") when the person has one, else the full name. */
function shortLabel(g: GlossaryEntry, people: GlossaryEntry[]): string {
  const withShort = people.find((p) => p.id === g.id);
  const extra = (withShort?.aliases ?? []).slice((g.aliases ?? []).length);
  return extra[0] ?? g.english;
}

function useScrollMemory(chapter: Chapter | null | undefined, ready: boolean, onScroll: (fraction: number) => void) {
  const restored = useRef<string>();
  useEffect(() => {
    // Wait for the text: before it is on screen the page is too short to scroll to the saved spot.
    if (!chapter || !ready || restored.current === chapter.id) return;
    restored.current = chapter.id;
    const room = () => document.documentElement.scrollHeight - window.innerHeight;
    requestAnimationFrame(() => {
      const target = (chapter.position ?? 0) < 0.99 ? (chapter.position ?? 0) * room() : 0;
      window.scrollTo(0, target);
      onScroll(chapter.position && chapter.position < 0.99 ? chapter.position : 0);
    });

    let timer: number | undefined;
    const handle = () => {
      const r = room();
      const fraction = r > 0 ? Math.min(1, window.scrollY / r) : 1;
      onScroll(fraction);
      window.clearTimeout(timer);
      timer = window.setTimeout(() => {
        void db.chapters.get(chapter.id).then((c) => {
          if (!c) return;
          // Keep the furthest point, and tick the chapter off at the very end of a long chapter.
          const longEnough = r > window.innerHeight * 0.5;
          const changes: Partial<Chapter> = { position: fraction };
          if (fraction > 0.9 && longEnough) changes.read = true;
          void db.chapters.update(chapter.id, changes);
        });
      }, 600);
    };
    window.addEventListener('scroll', handle, { passive: true });
    return () => {
      window.removeEventListener('scroll', handle);
      window.clearTimeout(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapter?.id, ready]);
}

function CommentBox({ chapter }: { chapter: Chapter }) {
  const [comment, setComment] = useState('');
  async function add() {
    const body = comment.trim();
    if (!body) return;
    const now = Date.now();
    await db.notes.add({ id: newId(), bookId: chapter.bookId, chapterId: chapter.id, kind: 'chapter', body, createdAt: now, updatedAt: now });
    setComment('');
  }
  return (
    <form
      className="comment-form"
      onSubmit={(e) => {
        e.preventDefault();
        void add();
      }}
    >
      <textarea
        rows={2}
        placeholder="Your thoughts on this chapter…"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
      />
      <button className="pill-btn small" type="submit" disabled={!comment.trim()}>
        <span>Post</span>
      </button>
    </form>
  );
}

function LookSheet({ book, prefs, setPrefs, onClose }: { book?: Book; prefs: ReaderPrefs; setPrefs: (c: Partial<ReaderPrefs>) => void; onClose: () => void }) {
  return (
    <Sheet title="Reading" onClose={onClose}>
      <div className="look">
        <div className="look-row">
          <span>Text size</span>
          <div className="seg">
            {FONT_SIZES.map((px, i) => (
              <button
                key={px}
                type="button"
                className={prefs.size === i ? 'on' : ''}
                aria-label={`Text size ${i + 1}`}
                style={{ fontSize: 12 + i * 3 }}
                onClick={() => setPrefs({ size: i })}
              >
                A
              </button>
            ))}
          </div>
        </div>
        <div className="look-row look-row-wide">
          <span>Theme</span>
          <div className="themes">
            {(['paper', 'sepia', 'parchment', 'mint', 'rose', 'night'] as const).map((t) => (
              <button
                key={t}
                type="button"
                className={`theme-dot theme-${t} ${prefs.theme === t ? 'on' : ''}`}
                aria-label={t}
                aria-pressed={prefs.theme === t}
                onClick={() => setPrefs({ theme: t })}
              >
                Aa
              </button>
            ))}
          </div>
        </div>
        <div className="look-row look-row-wide">
          <span>Font</span>
          <div className="seg">
            <button type="button" className={prefs.font === 'serif' ? 'on serif' : 'serif'} onClick={() => setPrefs({ font: 'serif' })}>
              Serif
            </button>
            <button type="button" className={prefs.font === 'sans' ? 'on' : ''} onClick={() => setPrefs({ font: 'sans' })}>
              Sans
            </button>
            <button type="button" className={prefs.font === 'garamond' ? 'on serif' : 'serif'} onClick={() => setPrefs({ font: 'garamond' })}>
              Garamond
            </button>
            <button type="button" className={prefs.font === 'old' ? 'on serif' : 'serif'} onClick={() => setPrefs({ font: 'old' })}>
              Old print
            </button>
            <button type="button" className={prefs.font === 'caslon' ? 'on serif' : 'serif'} onClick={() => setPrefs({ font: 'caslon' })}>
              Caslon
            </button>
            <button type="button" className={prefs.font === 'antique' ? 'on serif' : 'serif'} onClick={() => setPrefs({ font: 'antique' })}>
              Antique
            </button>
          </div>
        </div>
        <div className="look-row">
          <span>Line spacing</span>
          <div className="seg">
            {(['snug', 'normal', 'airy'] as const).map((s) => (
              <button key={s} type="button" className={prefs.spacing === s ? 'on' : ''} onClick={() => setPrefs({ spacing: s })}>
                {s[0].toUpperCase() + s.slice(1)}
              </button>
            ))}
          </div>
        </div>
        <label className="look-row">
          <span>Big first letter</span>
          <input
            type="checkbox"
            className="switch"
            checked={prefs.dropCap}
            onChange={(e) => setPrefs({ dropCap: e.target.checked })}
          />
        </label>
        <label className="look-row">
          <span>Pictures in the story</span>
          <input
            type="checkbox"
            className="switch"
            checked={prefs.storyPictures}
            onChange={(e) => setPrefs({ storyPictures: e.target.checked })}
          />
        </label>
        <label className="look-row">
          <span>Who is in the scene</span>
          <input type="checkbox" className="switch" checked={prefs.sceneCast} onChange={(e) => setPrefs({ sceneCast: e.target.checked })} />
        </label>
        <label className="look-row">
          <span>Face beside each line</span>
          <input type="checkbox" className="switch" checked={prefs.lineFaces} onChange={(e) => setPrefs({ lineFaces: e.target.checked })} />
        </label>
        {book && <BackdropPicker book={book} />}
      </div>
    </Sheet>
  );
}

/**
 * The word or short phrase to look up from a selection, or undefined when the selection is too long to be one
 * (then only Highlight is offered). Punctuation at the edges is dropped.
 */
export function lookable(quote: string): string | undefined {
  const word = quote.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, '');
  if (!word) return undefined;
  if (/\p{Script=Han}/u.test(word)) return [...word].length <= 8 ? word : undefined;
  return word.split(/\s+/).length <= 3 && word.length <= 40 ? word : undefined;
}

/** Moves highlights into one paragraph's coordinates, cut to its edges. */
function shiftNotes(notes: Note[], start: number, length: number): Note[] {
  return notes
    .filter((n) => n.start! < start + length && n.end! > start)
    .map((n) => ({ ...n, start: Math.max(0, n.start! - start), end: Math.min(length, n.end! - start) }));
}

/** Turns the browser selection into offsets in the chapter text. */
function readSelection(root: HTMLElement | null): Selection | undefined {
  const sel = window.getSelection();
  if (!root || !sel || sel.isCollapsed || sel.rangeCount === 0) return undefined;
  const range = sel.getRangeAt(0);
  if (!root.contains(range.startContainer) || !root.contains(range.endContainer)) return undefined;
  const start = offsetOf(range.startContainer, range.startOffset);
  const end = offsetOf(range.endContainer, range.endOffset);
  if (start === undefined || end === undefined || end <= start) return undefined;
  const quote = sel.toString().trim();
  return quote ? { start, end, quote } : undefined;
}

function offsetOf(node: Node, offset: number): number | undefined {
  const el = node instanceof Element ? node : node.parentElement;
  const p = el?.closest<HTMLElement>('p[data-start]');
  if (!p) return undefined;
  const before = document.createRange();
  before.setStart(p, 0);
  before.setEnd(node, offset);
  return Number(p.dataset.start) + before.toString().length;
}

function NoteSheet({ chapter, note, pending, on, onClose }: { chapter: Chapter; note?: Note; pending?: Selection; on: View; onClose: () => void }) {
  const [body, setBody] = useState(note?.body ?? '');
  const [folder, setFolder] = useState(note?.folder ?? '');
  const [color, setColor] = useState<HighlightColor>(note?.color ?? 'yellow');
  const folders = useLive(async () => folderNames(await db.notes.where('kind').equals('highlight').toArray()), []) ?? [];
  const quote = note?.quote ?? pending?.quote;

  async function save() {
    const now = Date.now();
    if (note) {
      await db.notes.update(note.id, { body: body.trim(), folder: folder.trim() || undefined, color: note.kind === 'highlight' ? color : undefined, updatedAt: now });
    } else if (pending) {
      await db.notes.add({
        id: newId(),
        bookId: chapter.bookId,
        chapterId: chapter.id,
        kind: 'highlight',
        on,
        start: pending.start,
        end: pending.end,
        quote: pending.quote,
        folder: folder.trim() || undefined,
        color,
        body: body.trim(),
        createdAt: now,
        updatedAt: now,
      });
    }
    onClose();
  }

  async function remove() {
    if (note) await db.notes.delete(note.id);
    onClose();
  }

  return (
    <Sheet title={note?.kind === 'chapter' ? 'Comment' : 'Highlight'} onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        {quote && <blockquote>{quote}</blockquote>}
        <label>
          {note?.kind === 'chapter' ? 'Comment' : 'Note (optional)'}
          <textarea autoFocus rows={4} value={body} onChange={(e) => setBody(e.target.value)} />
        </label>
        {note?.kind !== 'chapter' && (
          <div className="look-row">
            <span>Color</span>
            <div className="swatches">
              {COLORS.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  className={`swatch swatch-${c.id} ${color === c.id ? 'on' : ''}`}
                  aria-label={c.label}
                  aria-pressed={color === c.id}
                  onClick={() => setColor(c.id)}
                />
              ))}
            </div>
          </div>
        )}
        {note?.kind !== 'chapter' && (
          <label>
            Folder <span className="muted small">(optional)</span>
            <input list="highlight-folders" value={folder} onChange={(e) => setFolder(e.target.value)} placeholder="e.g. Lines, Plot" />
            <datalist id="highlight-folders">
              {folders.map((f) => (
                <option key={f} value={f} />
              ))}
            </datalist>
          </label>
        )}
        <div className="row between">
          {note ? (
            <button type="button" className="btn danger" onClick={() => void remove()}>
              <Trash2 size={16} /> Delete
            </button>
          ) : (
            <span />
          )}
          <button className="pill-btn small" type="submit" disabled={note?.kind === 'chapter' && !body.trim()}>
            <span>Save</span>
          </button>
        </div>
      </form>
    </Sheet>
  );
}

function EditText({ chapter, text: original, onClose }: { chapter: Chapter; text: string; onClose: () => void }) {
  const [title, setTitle] = useState(chapter.title);
  const [text, setText] = useState(original);
  const hasHighlights = useLive(
    () => db.notes.where('chapterId').equals(chapter.id).filter((n) => n.kind === 'highlight').count(),
    [chapter.id],
  );

  async function save() {
    const clean = text.replace(/\r\n/g, '\n');
    await db.setText(chapter, clean.trim() ? clean : undefined);
    await db.chapters.update(chapter.id, { title: title.trim() || chapter.title });
    onClose();
  }

  async function removeChapter() {
    if (!confirm('Delete this chapter and its notes?')) return;
    await db.deleteChapter(chapter.id);
    go(`book/${chapter.bookId}`);
  }

  return (
    <Sheet title="Edit chapter" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <label>
          Title
          <input value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Text
          <textarea rows={12} value={text} onChange={(e) => setText(e.target.value)} />
        </label>
        {!!hasHighlights && text !== original && (
          <p className="warn small">Changing the text can move your highlights.</p>
        )}
        <div className="row between">
          <button type="button" className="btn danger" onClick={() => void removeChapter()}>
            <Trash2 size={16} /> Delete chapter
          </button>
          <button className="pill-btn small" type="submit">
            <span>Save</span>
          </button>
        </div>
      </form>
    </Sheet>
  );
}

/** "Claude Haiku 5.5 · 0.09¢": the model behind this English text and what it cost. */
function TranslatedBy({ translation }: { translation: { model: string; cost?: number; costEstimated?: boolean } }) {
  const [label, setLabel] = useState(translation.model);
  useEffect(() => {
    void loadSettings().then((s) => setLabel(s.models.find((m) => m.id === translation.model)?.label ?? translation.model));
  }, [translation.model]);
  return (
    <p className="translated-by small muted">
      {label}
      {translation.cost !== undefined && ` · ${translation.costEstimated ? 'about ' : ''}${formatCost(translation.cost)} for this chapter`}
    </p>
  );
}

type Mode = 'translate' | 'compare';

/** Translate this chapter, or compare two models on it and keep the better one. */
function TranslateChapterSheet({
  book,
  chapter,
  text,
  hasEnglishHighlights,
  onClose,
  onDone,
}: {
  book: Book;
  chapter: Chapter;
  text: string;
  hasEnglishHighlights: boolean;
  onClose: () => void;
  onDone: () => void;
}) {
  const [settings, setSettings] = useState<TranslateSettings>();
  const [mode, setMode] = useState<Mode>('translate');
  const [modelA, setModelA] = useState('');
  const [modelB, setModelB] = useState('');
  const [live, setLive] = useState<{ a: string; b: string }>({ a: '', b: '' });
  const [runs, setRuns] = useState<{ a?: ChapterRun; b?: ChapterRun; aMs?: number; bMs?: number }>({});
  const [tab, setTab] = useState<'a' | 'b'>('a');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  const [useForBook, setUseForBook] = useState(true);
  const stop = useRef<AbortController>();

  useEffect(() => {
    void loadSettings().then((s) => {
      setSettings(s);
      const first = modelFor(s, book.model).id;
      setModelA(first);
      setModelB(s.models.find((m) => m.id !== first)?.id ?? first);
    });
  }, [book.model]);
  useEffect(() => () => stop.current?.abort(), []);
  if (!settings) return null;

  const ready = aiReady(settings);
  const tokens = estimateTokens(text, 0, worldNotesOn(settings));
  const estimate = (id: string) => formatCost(costOf(modelFor(settings, id), tokens.input, tokens.output));
  const shownCost = (r?: ChapterRun) => (r?.translation.cost !== undefined ? formatCost(r.translation.cost) : undefined);

  async function translateOne() {
    setRunning(true);
    setError('');
    setLive({ a: '', b: '' });
    stop.current = new AbortController();
    try {
      if (useForBook && modelA !== book.model) await db.books.update(book.id, { model: modelA });
      await translateChapter(chapter, {
        settings: settings!,
        model: modelA,
        signal: stop.current.signal,
        onText: (piece) => setLive((l) => ({ ...l, a: l.a + piece })),
      });
      onDone();
    } catch (e) {
      setError(stop.current.signal.aborted ? 'Stopped. Nothing was saved.' : e instanceof Error ? e.message : 'The translation failed.');
    } finally {
      setRunning(false);
    }
  }

  async function compare() {
    setRunning(true);
    setError('');
    setRuns({});
    setLive({ a: '', b: '' });
    stop.current = new AbortController();
    const one = async (slot: 'a' | 'b', model: string) => {
      const started = Date.now();
      try {
        const run = await translateChapter(chapter, {
          settings: settings!,
          model,
          save: false,
          signal: stop.current!.signal,
          onText: (piece) => setLive((l) => ({ ...l, [slot]: l[slot] + piece })),
        });
        setRuns((r) => ({ ...r, [slot]: run, [`${slot}Ms`]: Date.now() - started }));
      } catch (e) {
        setError((old) => `${old}${old ? ' ' : ''}${modelFor(settings!, model).label}: ${e instanceof Error ? e.message : 'failed'}`);
      }
    };
    await Promise.all([one('a', modelA), one('b', modelB)]);
    setRunning(false);
  }

  async function keep(slot: 'a' | 'b') {
    const run = runs[slot];
    if (!run) return;
    await keepTranslation(run);
    if (useForBook) await db.books.update(book.id, { model: run.translation.model });
    onDone();
  }

  const picker = (value: string, set: (v: string) => void, label: string) => (
    <label>
      {label}
      <select value={value} disabled={running} onChange={(e) => set(e.target.value)}>
        {settings.models.map((m) => (
          <option key={m.id} value={m.id}>
            {m.label}
          </option>
        ))}
      </select>
    </label>
  );

  const preview = withoutSpeakerTags(mode === 'translate' ? live.a : tab === 'a' ? runs.a?.translation.text ?? live.a : runs.b?.translation.text ?? live.b);

  return (
    <Sheet title={mode === 'compare' ? 'Compare two models' : 'Translate this chapter'} locked={running} onClose={onClose}>
      <div className="form">
        <div className="seg mode-toggle" role="group">
          <button type="button" className={mode === 'translate' ? 'on' : ''} disabled={running} onClick={() => setMode('translate')}>
            Translate
          </button>
          <button type="button" className={mode === 'compare' ? 'on' : ''} disabled={running || settings.models.length < 2} onClick={() => setMode('compare')}>
            Compare
          </button>
        </div>
        {!ready && (
          <p className="warn small">
            Set up AI in <a href="#/settings">Settings</a> first.
          </p>
        )}
        {mode === 'translate' ? (
          <>
            {picker(modelA, setModelA, 'Model')}
            <p className="small">About {estimate(modelA)} for this chapter (estimate).</p>
          </>
        ) : (
          <>
            <div className="row-2">
              {picker(modelA, setModelA, 'A')}
              {picker(modelB, setModelB, 'B')}
            </div>
            <p className="small">
              About {estimate(modelA)} + {estimate(modelB)}. Nothing is saved until you keep one.
            </p>
          </>
        )}
        <label className="look-row small">
          <span>Use the kept model for this book from now on</span>
          <input type="checkbox" className="switch" checked={useForBook} onChange={(e) => setUseForBook(e.target.checked)} />
        </label>
        {hasEnglishHighlights && <p className="warn small">A new translation can move your highlights on the English text.</p>}

        {mode === 'compare' && (runs.a || runs.b || live.a || live.b) && (
          <div className="seg" role="tablist">
            {(['a', 'b'] as const).map((slot) => {
              const r = runs[slot];
              const ms = slot === 'a' ? runs.aMs : runs.bMs;
              return (
                <button key={slot} type="button" role="tab" aria-selected={tab === slot} className={tab === slot ? 'on' : ''} onClick={() => setTab(slot)}>
                  {slot.toUpperCase()}
                  {r ? ` · ${shownCost(r) ?? '?'} · ${Math.round((ms ?? 0) / 1000)}s` : ' …'}
                </button>
              );
            })}
          </div>
        )}
        {preview && (
          <div className="preview" aria-live="polite">
            {preview.split(/\n+/).map((p, i) => (
              <p key={i}>{p.split('===NEW TERMS===')[0]}</p>
            ))}
          </div>
        )}
        {error && <p className="warn small">{error}</p>}

        {running ? (
          <>
            <Working label={mode === 'compare' ? 'Comparing both models' : 'Translating this chapter'} peek={tab === 'b' ? live.b : live.a} />
            <button type="button" className="btn" onClick={() => stop.current?.abort()}>
              Stop
            </button>
          </>
        ) : mode === 'translate' ? (
          <button type="button" className="pill-btn" disabled={!ready || !text} onClick={() => void translateOne()}>
            <span>Translate</span>
          </button>
        ) : runs.a || runs.b ? (
          <div className="row-2">
            <button type="button" className="pill-btn small" disabled={!runs.a} onClick={() => void keep('a')}>
              <span>Keep A</span>
            </button>
            <button type="button" className="pill-btn small" disabled={!runs.b} onClick={() => void keep('b')}>
              <span>Keep B</span>
            </button>
          </div>
        ) : (
          <button type="button" className="pill-btn" disabled={!ready || !text} onClick={() => void compare()}>
            <span>Compare</span>
          </button>
        )}
      </div>
    </Sheet>
  );
}
