import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../components';
import { db } from '../db';
import { guessLanguage, newId, nextChapterNumber } from '../logic';
import { toPicture } from '../picture';
import { fetchCover } from '../import/cover';
import { chapterNumber, extractChapter, extractChapterLinks, failedReadReason, fetchPage, lockedChapter, findContentsChapter, findContentsLink, scriptOnlyReason, type ChapterLink } from '../import/web';
import { guessNumbers, inRange } from '../import/range';
import { webLink } from '../sources';
import { LinkGuide, LinkSites } from './LinkGuide';
import type { Book, Chapter } from '../types';

/** Chapters are fetched one at a time with this pause between them, so the site is not hammered. */
const PAUSE_MS = 700;
const DEFAULT_BATCH = 20;
/** Failures in a row before a batch stops. */
const STOP_AFTER = 3;

function wait(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((done) => {
    const timer = window.setTimeout(done, ms);
    signal.addEventListener(
      'abort',
      () => {
        window.clearTimeout(timer);
        done();
      },
      { once: true },
    );
  });
}

/** Waits until the app is on screen again (it is straight away when it already is). */
function whenVisible(signal: AbortSignal): Promise<void> {
  if (typeof document === 'undefined' || document.visibilityState !== 'hidden') return Promise.resolve();
  return new Promise((resolve) => {
    const done = () => {
      document.removeEventListener('visibilitychange', check);
      signal.removeEventListener('abort', done);
      resolve();
    };
    const check = () => {
      if (document.visibilityState !== 'hidden') done();
    };
    document.addEventListener('visibilitychange', check);
    signal.addEventListener('abort', done, { once: true });
  });
}

/** Reads one chapter's text. Tries a second time after a short wait when the site hiccups. */
async function readChapter(url: string, signal: AbortSignal): Promise<string> {
  for (let attempt = 0; ; attempt++) {
    try {
      const page = await fetchPage(url);
      const { text } = extractChapter(page.html);
      if (!text && lockedChapter(page.html)) throw new Error('locked on the site');
      if (!text) throw new Error('No story text was found.');
      return text;
    } catch (e) {
      if (attempt >= 1 || signal.aborted || (e instanceof Error && e.message === 'locked on the site')) throw e;
      // A phone that put the app in the background drops its connections: try again once the app is back on screen.
      await whenVisible(signal);
      await wait(1500, signal);
    }
  }
}

const same = (a: string, b: string) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();

/**
 * Adds many chapters to a book from the novel's contents page: paste its link, tick the chapters, and they are
 * read one after another and saved on this phone. Chapters already in the book are shown as added.
 */
export function ChapterLinks({
  book,
  chapters,
  initialLink,
  onClose,
}: {
  book: Book;
  chapters: Chapter[];
  /** When set, the page is read straight away (right after a contents page was pasted in "From a web link"). */
  initialLink?: string;
  onClose: () => void;
}) {
  const [link, setLink] = useState(initialLink ?? book.sources?.[0]?.url ?? '');
  const [found, setFound] = useState<ChapterLink[]>();
  const [picked, setPicked] = useState<Set<string>>(new Set());
  const [stray, setStray] = useState<Chapter>();
  const [removeStray, setRemoveStray] = useState(true);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [running, setRunning] = useState(false);
  // "From chapter … to …": starts after the last chapter in the book, so a book imported up to 520 offers 521 on.
  const [from, setFrom] = useState(() => String(nextChapterNumber(chapters)));
  const [to, setTo] = useState('');
  const [summary, setSummary] = useState('');
  const stop = useRef<AbortController>();
  const started = useRef(false);
  // The contents page as read, kept so its cover picture can be taken when chapters are added.
  const contents = useRef<{ html: string; url: string }>();

  // What is in the book already, by address and by title (a chapter pasted earlier has no address).
  const have = (l: ChapterLink) => chapters.some((c) => c.url === l.url || same(c.title, l.title));
  // Chapters the site marks as locked (they must be bought there) are not ticked for you: they would only fail.
  const toTick = (l: ChapterLink) => !have(l) && !/\(Locked\)/.test(l.title);

  async function find(raw: string) {
    setError('');
    setSummary('');
    const url = webLink(raw);
    if (!url) return setError('Paste a web address that starts with https://');
    const blocked = scriptOnlyReason(url);
    if (blocked) return setError(blocked);
    setStatus('Reading the contents page…');
    try {
      let page = await fetchPage(url);
      let links = extractChapterLinks(page.html, page.url);
      if (!links.length) {
        // A single chapter was pasted: if the page says where its novel's contents page is, go there.
        const up = findContentsLink(page.html, page.url);
        if (up) {
          page = await fetchPage(up);
          links = extractChapterLinks(page.html, page.url);
        }
      }
      if (!links.length) throw new Error("No chapter links were found on that page. Paste the novel's contents page, the one that lists all its chapters.");
      contents.current = { html: page.html, url: page.url };
      setLink(page.url);
      setFound(links);
      setPicked(new Set(links.filter(toTick).slice(0, DEFAULT_BATCH).map((l) => l.url)));
      // The contents page itself may have been saved as a "chapter" by an earlier import.
      const rows = await Promise.all(chapters.map(async (c) => ({ id: c.id, url: c.url, title: c.title, text: (await db.texts.get(c.id))?.text ?? '' })));
      const id = findContentsChapter(rows, links, extractChapter(page.html));
      setStray(chapters.find((c) => c.id === id));
    } catch (e) {
      setError(failedReadReason(url) ?? (e instanceof Error ? e.message : 'Could not read that page.'));
    } finally {
      setStatus('');
    }
  }

  useEffect(() => {
    if (initialLink && !started.current) {
      started.current = true;
      void find(initialLink);
    }
    return () => stop.current?.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function add() {
    const todo = (found ?? []).filter((l) => picked.has(l.url) && !have(l));
    if (!todo.length) return;
    setRunning(true);
    setError('');
    setSummary('');
    const controller = new AbortController();
    stop.current = controller;
    // Keeps the screen on while it reads: a phone that falls asleep stops the page.
    const awake = await navigator.wakeLock?.request('screen').catch(() => undefined);
    let added = 0;
    const failed: string[] = [];
    // Several failures in a row mean the connection is gone, not that those chapters are bad: stop instead of failing
    // every chapter left, so the reader can try again in one tap.
    let inARow = 0;
    let gaveUp = false;
    let lastText = '';
    try {
      if (stray && removeStray) {
        await db.deleteChapter(stray.id);
        setStray(undefined);
      }
      let existing = (await db.chapters.where('bookId').equals(book.id).toArray()) as Chapter[];
      for (let i = 0; i < todo.length && !controller.signal.aborted; i++) {
        const l = todo[i];
        setStatus(`Reading ${i + 1} of ${todo.length}: ${l.title}`);
        try {
          const text = await readChapter(l.url, controller.signal);
          const n = numbers[(found ?? []).indexOf(l)] ?? chapterNumber(l.title);
          const taken = new Set(existing.map((c) => c.number));
          const row: Chapter = {
            id: newId(),
            bookId: book.id,
            number: n !== undefined && !taken.has(n) ? n : nextChapterNumber(existing),
            title: l.title,
            url: l.url,
            read: false,
            createdAt: Date.now(),
          };
          // Saved as it arrives, so stopping (or the phone sleeping) never loses what is done.
          await db.addChapters([{ chapter: row, text }]);
          existing = [...existing, row];
          lastText = text;
          added++;
          setPicked((p) => {
            const next = new Set(p);
            next.delete(l.url);
            return next;
          });
          inARow = 0;
        } catch (e) {
          if (controller.signal.aborted) break;
          failed.push(`${l.title} (${e instanceof Error ? e.message : 'failed'})`);
          if (++inARow >= STOP_AFTER) {
            gaveUp = true;
            break;
          }
        }
        if (i < todo.length - 1) await wait(PAUSE_MS, controller.signal);
      }
      // Remember the contents page on the book, so next time the link is already there.
      const sources = book.sources ?? [];
      const change: Partial<Book> = { updatedAt: Date.now() };
      if (link && !sources.some((s) => s.url === link)) change.sources = [...sources, { name: new URL(link).hostname.replace(/^www\./, ''), url: link }];
      if (book.language === 'other' && lastText) change.language = guessLanguage(lastText);
      // A book without a cover takes the novel's own, once, and never replaces one chosen by hand.
      if (!book.cover && contents.current) {
        const cover = await fetchCover(contents.current.html, contents.current.url).catch(() => undefined);
        if (cover) change.cover = await toPicture(cover);
      }
      await db.books.update(book.id, change);
    } finally {
      await awake?.release().catch(() => {});
      const parts = [`Added ${added} ${added === 1 ? 'chapter' : 'chapters'}.`];
      if (controller.signal.aborted) parts.push('Stopped.');
      if (gaveUp) {
        parts.push(
          `Stopped after ${STOP_AFTER} chapters in a row could not be read (${failed[failed.length - 1]?.replace(/^.*\((.*)\)$/, '$1').replace(/\.$/, '').toLowerCase() ?? 'failed'}). This is usually the connection, or the app going to the background. Keep YoomiRead open on the screen and tap Add to carry on: the chapters not read yet are still ticked.`,
        );
      } else if (failed.length) parts.push(`Not read: ${failed.join('; ')}. They are still ticked, so tap Add again to try them.`);
      setSummary(parts.join(' '));
      setStatus('');
      setRunning(false);
    }
  }

  const list = found ?? [];
  const numbers = guessNumbers(list.map((l) => l.title));
  const added = list.filter(have).length;
  const pickRange = () => {
    const lo = from.trim() ? Number(from) : undefined;
    const hi = to.trim() ? Number(to) : undefined;
    setPicked(new Set(inRange(numbers, lo, hi).map((i) => list[i]).filter((l) => !have(l)).map((l) => l.url)));
  };
  const toAdd = list.filter((l) => picked.has(l.url) && !have(l)).length;

  return (
    <Sheet title="Add chapters" locked={running} onClose={onClose}>
      {!found ? (
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void find(link);
          }}
        >
          <p className="muted small">Chapters are read one after another and saved on this phone.</p>
          <LinkGuide />
          <label>
            Contents page link
            <input inputMode="url" autoCapitalize="off" autoCorrect="off" required value={link} onChange={(e) => setLink(e.target.value)} />
          </label>
          {status && <p className="small">{status}</p>}
          {error && <p className="warn small">{error}</p>}
          <button className="btn primary" type="submit" disabled={!link.trim() || !!status}>
            Find chapters
          </button>
          <LinkSites />
        </form>
      ) : (
        <div className="form">
          <p className="small">
            <b>{list.length} chapters found</b>
            {added ? `, ${added} already in this book` : ''}. Chapters are read one at a time, with a short pause. Keep the app open while it works.
          </p>

          {stray && (
            <label className="row small batch-stray">
              <input type="checkbox" className="switch" checked={removeStray} disabled={running} onChange={(e) => setRemoveStray(e.target.checked)} />
              <span>Remove “{stray.title}”: it is the contents page, saved as a chapter earlier.</span>
            </label>
          )}

          <div className="filter-row" role="group" aria-label="Choose chapters">
            <button
              type="button"
              className="filter-chip"
              disabled={running}
              onClick={() => setPicked(new Set(list.filter(toTick).slice(0, DEFAULT_BATCH).map((l) => l.url)))}
            >
              Next {DEFAULT_BATCH}
            </button>
            <button type="button" className="filter-chip" disabled={running} onClick={() => setPicked(new Set(list.filter(toTick).map((l) => l.url)))}>
              All
            </button>
            <button type="button" className="filter-chip" disabled={running} onClick={() => setPicked(new Set())}>
              None
            </button>
          </div>

          <form
            className="range-row"
            aria-label="Choose a range of chapters"
            onSubmit={(e) => {
              e.preventDefault();
              pickRange();
            }}
          >
            <span className="small">From</span>
            <input type="number" inputMode="numeric" min={1} aria-label="From chapter" value={from} disabled={running} onChange={(e) => setFrom(e.target.value)} />
            <span className="small">to</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              aria-label="To chapter"
              placeholder={list.length ? String(Math.max(...numbers)) : 'end'}
              value={to}
              disabled={running}
              onChange={(e) => setTo(e.target.value)}
            />
            <button type="submit" className="filter-chip" disabled={running}>
              Tick these
            </button>
          </form>

          <ul className="batch-list">
            {list.map((l) => {
              const done = have(l);
              const on = picked.has(l.url);
              return (
                <li key={l.url}>
                  <button
                    type="button"
                    className={`check${on || done ? ' on' : ''}`}
                    disabled={done || running}
                    aria-pressed={on || done}
                    aria-label={`${done ? 'Already added: ' : on ? 'Unselect ' : 'Select '}${l.title}`}
                    onClick={() =>
                      setPicked((p) => {
                        const next = new Set(p);
                        if (next.has(l.url)) next.delete(l.url);
                        else next.add(l.url);
                        return next;
                      })
                    }
                  >
                    {on || done ? '✓' : ''}
                  </button>
                  <span className={done ? 'muted' : ''}>{l.title}</span>
                </li>
              );
            })}
          </ul>

          {status && (
            <p className="small" role="status">
              {status}
            </p>
          )}
          {summary && (
            <p className={`small${summary.includes('Not read') ? ' warn' : ''}`} role="status">
              {summary}
            </p>
          )}
          {error && <p className="warn small">{error}</p>}

          {running ? (
            <button type="button" className="btn wide" onClick={() => stop.current?.abort()}>
              Stop
            </button>
          ) : (
            <button type="button" className="pill-btn" disabled={!toAdd} onClick={() => void add()}>
              <span>{toAdd ? `Add ${toAdd} ${toAdd === 1 ? 'chapter' : 'chapters'}` : 'Tick the chapters to add'}</span>
            </button>
          )}
        </div>
      )}
    </Sheet>
  );
}
