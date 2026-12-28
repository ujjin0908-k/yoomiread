import { plural } from '../plural';
import { htmlLangOf } from '../languages';
import { ChevronRight, Plus, Settings as Gear } from 'lucide-react';
import { useState } from 'react';
import { Book3D, Empty, Pocket, SampleButton, TabBar } from '../components';
import { loadBackupState, safetyNote, snoozeBackup } from '../backupNow';
import { useBackupSave } from '../useBackupSave';
import { accountsAvailable, signedIn } from '../account';
import { hideKeepDataNote, keepDataNote } from '../keepData';
import { db } from '../db';
import { go, useLive, useOnline } from '../hooks';
import { bookProgress, computeStats, titleOf, continueChapter, estimateMinutes, formatDuration } from '../logic';
import { useMood } from '../mascot/useMood';
import { Wizard } from '../mascot/Wizard';
import type { Book, Chapter } from '../types';
import { AddBook } from './AddBook';
import '../world/world.css';

/** `openAdd`: open the add-a-book sheet straight away (from the tour's "Add my own book"). */
export function Home({ openAdd = false }: { openAdd?: boolean } = {}) {
  const data = useLive(async () => {
    const books = await db.books.toArray();
    const chapters = await db.chapters.toArray();
    const sessions = await db.sessions.toArray();
    const lines = await db.notes.where('kind').equals('highlight').count();
    const byBook = new Map<string, Chapter[]>();
    for (const c of chapters) {
      const list = byBook.get(c.bookId);
      if (list) list.push(c);
      else byBook.set(c.bookId, [c]);
    }
    const keep = books.length
      ? await keepDataNote(async () => accountsAvailable && signedIn() && (await import('../syncRun')).syncOn())
      : { show: false, apple: false };
    return { books, byBook, sessions, lines, backup: await loadBackupState(), keep };
  }, [], 'home');
  const [adding, setAdding] = useState(openAdd);
  const [keepHidden, setKeepHidden] = useState(false);
  const backup = useBackupSave();
  const online = useOnline();
  const { mood } = useMood();

  const books = data?.books ?? [];
  const recent = [...books].sort((a, b) => (b.lastReadAt ?? b.updatedAt) - (a.lastReadAt ?? a.updatedAt));
  const current = recent.find((b) => b.shelf === 'reading');
  const others = recent.filter((b) => b !== current);

  // The strip of small facts that runs across the page. Only real numbers; nothing shows until there is one.
  const stats = data ? computeStats(data.books, data.sessions) : undefined;
  const facts: string[] = [];
  if (stats && stats.streak > 0) facts.push(`${stats.streak} day streak`);
  if (stats && stats.totalMs > 0) facts.push(`${formatDuration(stats.totalMs)} read`);
  if (data && data.lines > 0) facts.push(`${data.lines} ${data.lines === 1 ? 'line' : 'lines'} kept`);
  if (stats && stats.finishedThisYear > 0) facts.push(`${stats.finishedThisYear} finished in ${new Date().getFullYear()}`);
  if (!facts.length) facts.push('Read any world');

  // A weekly nudge to save a backup file: everything lives on this phone only.
  const firstBookAt = books.length ? Math.min(...books.map((b) => b.createdAt)) : undefined;
  const note = data ? safetyNote(data.backup, firstBookAt, data.keep.show && !keepHidden, Date.now()) : undefined;
  const backupDays = note?.backupDays;
  const keep = !!note?.keep;
  const howToKeep = data?.keep.apple ? 'Add YoomiRead to your Home Screen (Share, then Add to Home Screen)' : 'Install YoomiRead from the browser menu';

  // Back after a few days away: an offer to be reminded where the story stood.
  const daysAway = current?.lastReadAt ? Math.floor((Date.now() - current.lastReadAt) / 86_400_000) : undefined;

  return (
    <>
      <main className="page tabs-page home">
        <header className="home-top">
          <span className="brand">YoomiRead</span>
          <a className="round-btn" href="#/settings" aria-label="Settings">
            <Gear size={18} />
          </a>
        </header>

        {current ? (
          <h1 className="loud">
            Keep
            {/* The second word turns like a slot machine. A screen reader hears the first one only. */}
            <span className="slot">
              <span className="slot-reel">
                <i>reading.</i>
                <i aria-hidden="true">dreaming.</i>
                <i aria-hidden="true">going.</i>
                <i aria-hidden="true">reading.</i>
              </span>
            </span>
          </h1>
        ) : (
          <h1 className="loud">
            Start
            <span className="slot">
              <i>something.</i>
            </span>
          </h1>
        )}

        {!online && (
          <p className="offline-note" role="status">
            Offline: your books are here. Translating needs internet.
          </p>
        )}

        {(backupDays !== undefined || keep) && (
          <div className="backup-note glass" role="status">
            {backupDays !== undefined ? (
              <p>
                <b>{data!.backup.lastAt ? `Last backup: ${plural(backupDays, 'day')} ago.` : 'No backup yet.'}</b> Your books live on this phone only
                {keep ? `, and ${data!.keep.apple ? 'Safari can clear them after 7 days without a visit' : 'your browser may clear them when space runs low'}. ${howToKeep}.` : '.'}
              </p>
            ) : (
              <p>
                <b>Keep your books safe.</b>{' '}
                {data!.keep.apple ? 'Safari can clear what a website saves after 7 days without a visit' : 'Your browser may clear what this site saves when space runs low'}. {howToKeep}
                {accountsAvailable ? ', or turn on sync.' : ', and save a backup now and then.'}
              </p>
            )}
            <div className="row">
              {backupDays !== undefined ? (
                <>
                  <button type="button" className="pill-btn small" disabled={backup.saving} onClick={() => void backup.save()}>
                    {backup.saving ? 'Saving…' : 'Save a backup'}
                  </button>
                  <button type="button" className="link" onClick={() => void snoozeBackup()}>
                    Later
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="link"
                  onClick={() => {
                    setKeepHidden(true);
                    void hideKeepDataNote();
                  }}
                >
                  Got it
                </button>
              )}
            </div>
          </div>
        )}

        {daysAway !== undefined && daysAway >= 3 && current && (
          <a className="recap-note glass" href={`#/world/${current.id}/recap`}>
            <img src="/mascot/cat-idle.png" alt="" width={44} height={44} />
            <span>
              <b>Previously on…</b>
              <small>
                {daysAway} days since {titleOf(current)}. See where you were.
              </small>
            </span>
            <ChevronRight size={18} />
          </a>
        )}

        {data && !books.length && (
          <div className="home-empty">
            <img src="/mascot/cat-closeup.gif" alt="" width={180} height={180} />
            <Empty title="Your shelves are empty">Import a PDF or ePub, write down a book you have read, or start with a free classic.</Empty>
            <SampleButton />
          </div>
        )}

        {current && <NowReading book={current} chapters={data!.byBook.get(current.id) ?? []} />}

        {data && books.length > 0 && (
          <div className="ticker" aria-label={facts.join(', ')}>
            <div className="ticker-run" aria-hidden="true">
              {[0, 1].map((half) => (
                <span key={half}>
                  {[0, 1, 2, 3].flatMap((n) => facts.map((f) => <b key={`${n}-${f}`}>{f} ✦</b>))}
                </span>
              ))}
            </div>
          </div>
        )}

        {others.length > 0 && (
          <Pocket label="The shelf" count={books.length} books={others} tint="lilac" href="#/library">
            <span className="sticker pocket-sticker">
              <Wizard mood={mood ?? 'idle'} size={64} />
            </span>
          </Pocket>
        )}
      </main>
      <button type="button" className="fab" aria-label="Add book" onClick={() => setAdding(true)}>
        <Plus size={22} />
      </button>
      <TabBar active="" />
      {adding && <AddBook onClose={() => setAdding(false)} />}
    </>
  );
}

/** The book being read, as a 3D book, beside a glass card with how far along it is. */
function NowReading({ book, chapters }: { book: Book; chapters: Chapter[] }) {
  const next = continueChapter(book, chapters);
  const pct = Math.round(bookProgress(book, chapters) * 100);
  const left = next?.length ? estimateMinutes(next.length, book.language, next.position ?? 0) : undefined;
  // The ring is 264 units round; the part not yet read is left empty.
  const ring = 264;
  return (
    <section className="now">
      <a className="now-book" href={`#/book/${book.id}`} aria-label={`${book.title}: book page`}>
        <Book3D book={book} />
        <span className="sticker star-sticker" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="30" height="30">
            <path d="M12 1l3.2 6.9 7.5.9-5.5 5.2 1.4 7.5L12 17.8 5.4 21.5l1.4-7.5L1.3 8.8l7.5-.9z" fill="#ffd23f" />
          </svg>
        </span>
      </a>
      <div className="now-card glass">
        <div className="now-pct">
          <svg viewBox="0 0 100 100" width="50" height="50" role="img" aria-label={`${pct}% read`}>
            <circle className="ring-track" cx="50" cy="50" r="42" />
            <circle
              className="ring-fill"
              cx="50"
              cy="50"
              r="42"
              strokeDasharray={ring}
              strokeDashoffset={ring - (ring * pct) / 100}
              transform="rotate(-90 50 50)"
            />
          </svg>
          <span className="now-num" aria-hidden="true">
            {pct}
            <small>%</small>
          </span>
        </div>
        <h3 lang={htmlLangOf(book.language)}>{book.title}</h3>
        <span className="muted small">{next ? `${titleOf(next)}${left ? ` · ${left} min left` : ''}` : 'No chapters yet'}</span>
        <button type="button" className="pill-btn" onClick={() => go(next ? `chapter/${next.id}` : `book/${book.id}`)}>
          <span>{next ? 'Continue' : 'Open book'}</span>
          <ChevronRight size={18} />
        </button>
      </div>
    </section>
  );
}
