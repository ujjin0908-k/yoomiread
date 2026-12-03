import { BOOK_LANGUAGES, htmlLangOfText } from '../languages';
import { features } from '../edition';
import { type Ao3Work, ao3DownloadUrl } from '../import/ao3';
import { addNewAo3Chapters, bookForAo3, setUpAo3Book } from '../import/ao3Book';
import { translateFirstChapters } from '../translate/onImport';
import { BookHeart, BookOpen, ClipboardPaste, FileText, Globe, PenLine } from 'lucide-react';
import { useState } from 'react';
import { Sheet } from '../components';
import { db } from '../db';
import { go } from '../hooks';
import { shrinkImage } from '../images';
import { SHELVES, guessLanguage, moveToShelf, newId } from '../logic';
import type { DraftChapter } from '../import/chapters';
import { toPicture } from '../picture';
import { lookUpNovel } from '../import/cover';
import { extractChapter, extractChapterLinks, failedReadReason, fetchPage, lockedChapter, scriptOnlyReason } from '../import/web';
import { numbersFor } from '../import/range';
import { webLink } from '../sources';
import { LINK_SITES } from '../import/sites';

const LOCKED = 'That chapter is locked on the site (it needs a login or buying), so there is no story text to read.';
import { sameNovel } from '../world/copyWorld';
import type { Book, BookLanguage, Shelf } from '../types';

export function AddBook({ shelf = 'reading', onClose }: { shelf?: Shelf; onClose: () => void }) {
  const [mode, setMode] = useState<'pick' | 'manual' | 'link' | 'paste' | 'ao3'>('pick');
  const [pasteTitle, setPasteTitle] = useState('');
  const [pasteText, setPasteText] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const [link, setLink] = useState('');
  const [ao3Link, setAo3Link] = useState('');

  /** Saves an imported book with its chapters, then asks "Keep this title?". */
  async function save(
    result: { title: string; author: string; language: BookLanguage; cover?: Blob; chapters: DraftChapter[]; scanned?: boolean; sources?: Book['sources']; ao3?: Ao3Work },
    source: 'pdf' | 'epub' | 'web' | 'paste',
    after?: string,
  ) {
    setStatus('Saving…');
    const now = Date.now();
    // Saved as bytes, not a Blob (see picture.ts).
    const cover = result.cover ? await toPicture(result.cover) : undefined;
    const book: Book = moveToShelf(
      {
        id: newId(),
        title: result.title,
        author: result.author,
        language: result.language,
        shelf: 'want',
        cover,
        sources: result.ao3?.url ? [{ name: 'AO3', url: result.ao3.url }] : result.sources,
        ao3: result.ao3,
        source,
        createdAt: now,
        updatedAt: now,
      },
      shelf === 'finished' ? 'reading' : shelf,
      now,
    );
    // Empty pages (a volume title on its own) are left out when there is real text.
    const drafts = result.chapters.some((c) => c.text.trim()) ? result.chapters.filter((c) => c.text.trim()) : result.chapters;
    const numbers = numbersFor(drafts.map((c) => c.title));
    // The same novel already in the library (an English edition, say): its world can be copied over first, so the
    // first chapters are not translated before the glossary is there.
    const others = (await db.books.toArray()) as Book[];
    const twin = others.some((b) => sameNovel(b, book));
    await db.transaction('rw', db.books, db.chapters, db.texts, async () => {
      await db.books.add(book);
      await db.addChapters(
        drafts.map((c, i) => ({
          chapter: { id: newId(), bookId: book.id, number: numbers[i], title: c.title, url: c.url, read: false, createdAt: now },
          text: c.text,
        })),
      );
    });
    // An AO3 work: its cast and relationships from the tags, for free, before anything else.
    if (result.ao3) await setUpAo3Book(book.id, result.ao3, book.title);
    // Not awaited: the first chapters are translated in the background while the book page opens.
    if (!twin) void translateFirstChapters(book.id);
    onClose();
    go(`book/${book.id}/${after ?? (result.scanned ? 'scanned' : 'imported')}`);
  }

  async function fromLink(raw: string) {
    setError('');
    const url = webLink(raw);
    if (!url) return setError('Paste a web address that starts with https://');
    setStatus('Reading the page…');
    try {
      const page = await fetchPage(url);
      const chapter = extractChapter(page.html);
      // A contents page lists many chapters. It becomes a new book, and its chapters are listed to pick from.
      const listed = extractChapterLinks(page.html, page.url);
      if (listed.length >= 5) {
        const host = new URL(page.url).hostname.replace(/^www\./, '');
        await save(
          {
            title: chapter.title,
            author: '',
            language: guessLanguage(listed.map((l) => l.title).join(' ')),
            cover: (await lookUpNovel(page.html, page.url))?.cover,
            chapters: [],
            sources: [{ name: host, url: page.url }],
          },
          'web',
          'chapters',
        );
        return;
      }
      if (!chapter.text && lockedChapter(page.html)) throw new Error(LOCKED);
      if (!chapter.text) throw new Error(scriptOnlyReason(page.url) ?? 'No story text was found on that page.');
      // A chapter of a novel with a contents page: the book takes the novel's title, cover and link, not the chapter's.
      const novel = await lookUpNovel(page.html, page.url);
      const chapterTitle = novel ? chapter.title.replace(/^[A-Z][A-Z0-9]{0,5}\s*[–—-]\s+/, '') : chapter.title;
      await save(
        {
          title: novel?.title || chapter.title,
          author: '',
          language: guessLanguage(chapter.text),
          cover: novel?.cover,
          chapters: [{ ...chapter, title: chapterTitle, url: page.url }],
          sources: novel ? [{ name: new URL(novel.url).hostname.replace(/^www\./, ''), url: novel.url }] : undefined,
        },
        'web',
      );
    } catch (e) {
      setStatus('');
      const message = e instanceof Error ? e.message : 'Could not read that page.';
      setError(message === LOCKED ? message : (failedReadReason(url) ?? message));
    }
  }

  async function fromPaste() {
    const text = pasteText.replace(/\r\n/g, '\n').trim();
    if (!text) return setError('Paste the chapter text first.');
    const title = pasteTitle.trim() || 'Pasted chapter';
    await save({ title, author: '', language: guessLanguage(text), chapters: [{ title, text }] }, 'paste');
  }

  async function fromPdf(file: File) {
    setError('');
    setStatus('Opening the PDF…');
    try {
      // Loaded only when needed: the PDF reader is big.
      const { importPdf } = await import('../import/pdf');
      const result = await importPdf(file, (page, pages) => setStatus(`Reading page ${page} of ${pages}…`));
      await save(result, 'pdf');
    } catch (e) {
      console.error(e);
      setStatus('');
      setError('Could not read this PDF. Is it password protected or damaged?');
    }
  }

  async function fromEpub(file: File) {
    setError('');
    setStatus('Opening the ePub…');
    try {
      const { readEpub, EpubError } = await import('../import/epub');
      let parsed;
      try {
        parsed = readEpub(new Uint8Array(await file.arrayBuffer()));
      } catch (e) {
        throw e instanceof EpubError ? e : new Error('Could not read this ePub. Is it damaged?');
      }
      let cover: Blob | undefined;
      if (parsed.cover) {
        const raw = new Blob([parsed.cover.bytes], { type: parsed.cover.type });
        // Smaller covers keep the phone light; keep the original if it cannot be shrunk.
        cover = await shrinkImage(raw).catch(() => raw);
      }
      // A newer download of an AO3 work already in the library: add its new chapters instead of a second copy.
      const same = await bookForAo3(parsed.ao3?.url);
      if (same && parsed.ao3) {
        setStatus('Adding new chapters…');
        const added = await addNewAo3Chapters(same, parsed.chapters, parsed.ao3);
        onClose();
        go(`book/${same.id}/${added ? 'updated' : 'uptodate'}`);
        return;
      }
      await save({ ...parsed, title: parsed.title || file.name.replace(/\.epub$/i, ''), cover }, 'epub');
    } catch (e) {
      console.error(e);
      setStatus('');
      setError(e instanceof Error ? e.message : 'Could not read this ePub.');
    }
  }

  if (mode === 'manual') return <ManualBook shelf={shelf} onClose={onClose} />;
  if (mode === 'ao3') {
    const download = ao3DownloadUrl(ao3Link);
    return (
      <Sheet title="From AO3" onClose={onClose}>
        <div className="form">
          <ol className="ao3-steps small">
            <li>
              On the work's page on Archive of Our Own, tap <b>Download</b>, then <b>EPUB</b>, and save the file.
            </li>
            <li>Choose that file here. The tags, cast, relationships and summary come with it.</li>
          </ol>
          <label>
            Work link <span className="muted small">(optional: for a download button)</span>
            <input inputMode="url" autoCapitalize="off" autoCorrect="off" placeholder="https://archiveofourown.org/works/…" value={ao3Link} onChange={(e) => setAo3Link(e.target.value)} />
          </label>
          {download && (
            <a className="btn ghost" href={download} target="_blank" rel="noopener noreferrer">
              Download the EPUB from AO3
            </a>
          )}
          <label className={`btn primary${status ? ' busy' : ''}`}>
            Choose the AO3 EPUB
            <input
              type="file"
              accept="application/epub+zip,.epub"
              hidden
              disabled={!!status}
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void fromEpub(f);
                e.target.value = '';
              }}
            />
          </label>
          <p className="muted small">
            A newer download of a work you already have adds its new chapters, and keeps your notes. Fan works keep AI off
            unless you turn it on for that work. YoomiRead never fetches anything from AO3 itself.
          </p>
          {status && <p className="muted small center">{status}</p>}
          {error && <p className="warn small center">{error}</p>}
        </div>
      </Sheet>
    );
  }
  if (mode === 'paste') {
    return (
      <Sheet title="Paste a chapter" onClose={onClose}>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void fromPaste();
          }}
        >
          <p className="muted small">Copy the text from any page or app and paste it here. Nothing is fetched.</p>
          <label>
            Title <span className="muted small">(the book and chapter name)</span>
            <input value={pasteTitle} onChange={(e) => setPasteTitle(e.target.value)} />
          </label>
          <label>
            Chapter text
            <textarea rows={12} value={pasteText} onChange={(e) => setPasteText(e.target.value)} />
          </label>
          {status && <p className="small">{status}</p>}
          {error && <p className="warn small">{error}</p>}
          <button className="btn primary" type="submit" disabled={!pasteText.trim() || !!status}>
            Save chapter
          </button>
        </form>
      </Sheet>
    );
  }
  if (mode === 'link' && features.links) {
    return (
      <Sheet title="From a web link" onClose={onClose}>
        <form
          className="form"
          onSubmit={(e) => {
            e.preventDefault();
            void fromLink(link);
          }}
        >
          <p className="muted small">Paste the link to one chapter, or to a novel's contents page to add many chapters at once. The page is read through YoomiRead's own server, and only the sites it allows.</p>
          <label>
            Chapter link
            <input inputMode="url" autoCapitalize="off" autoCorrect="off" required value={link} onChange={(e) => setLink(e.target.value)} />
          </label>
          {status && <p className="small">{status}</p>}
          {error && <p className="warn small">{error}</p>}
          <button className="btn primary" type="submit" disabled={!link.trim() || !!status}>
            Read this page
          </button>
        </form>
        <div className="link-sites">
          <p className="small"><strong>Sites YoomiRead can read</strong></p>
          <ul className="small">
            {LINK_SITES.map((site) => (
              <li key={site.host}>
                <a href={`https://${site.host}/`} target="_blank" rel="noopener noreferrer">
                  {site.name}
                </a>{' '}
                <span className="muted">· {site.note}</span>
              </li>
            ))}
          </ul>
        </div>
      </Sheet>
    );
  }

  return (
    <Sheet title="Add a book" onClose={onClose}>
      <div className="add-options">
        <label className={`add-option ${status ? 'busy' : ''}`}>
          <FileText size={26} strokeWidth={1.5} />
          <span>
            <strong>Import a PDF</strong>
            <span className="muted small">Cover, title and chapters are filled in for you</span>
          </span>
          <input
            type="file"
            accept="application/pdf,.pdf"
            hidden
            disabled={!!status}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void fromPdf(f);
              e.target.value = '';
            }}
          />
        </label>
        <label className={`add-option ${status ? 'busy' : ''}`}>
          <BookOpen size={26} strokeWidth={1.5} />
          <span>
            <strong>Import an ePub</strong>
            <span className="muted small">Cover, title and chapters from the book file</span>
          </span>
          <input
            type="file"
            accept="application/epub+zip,.epub"
            hidden
            disabled={!!status}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void fromEpub(f);
              e.target.value = '';
            }}
          />
        </label>
        <button type="button" className="add-option" disabled={!!status} onClick={() => setMode('ao3')}>
          <BookHeart size={26} strokeWidth={1.5} />
          <span>
            <strong>From AO3</strong>
            <span className="muted small">A fan work's EPUB, with its tags, cast and relationships</span>
          </span>
        </button>
        {features.links && (
          <button type="button" className="add-option" disabled={!!status} onClick={() => setMode('link')}>
            <Globe size={26} strokeWidth={1.5} />
            <span>
              <strong>From a web link</strong>
              <span className="muted small">Paste a chapter's link and read it here</span>
            </span>
          </button>
        )}
        <button type="button" className="add-option" disabled={!!status} onClick={() => setMode('paste')}>
          <ClipboardPaste size={26} strokeWidth={1.5} />
          <span>
            <strong>Paste a chapter</strong>
            <span className="muted small">Copy the text from anywhere and paste it</span>
          </span>
        </button>
        <button type="button" className="add-option" disabled={!!status} onClick={() => setMode('manual')}>
          <PenLine size={26} strokeWidth={1.5} />
          <span>
            <strong>Write it down</strong>
            <span className="muted small">A book I read elsewhere, for my journal</span>
          </span>
        </button>
        {status && <p className="muted small center">{status}</p>}
        {error && <p className="warn small center">{error}</p>}
      </div>
    </Sheet>
  );
}

function ManualBook({ shelf, onClose }: { shelf: Shelf; onClose: () => void }) {
  const [title, setTitle] = useState('');
  const [author, setAuthor] = useState('');
  const [originalTitle, setOriginalTitle] = useState('');
  const [language, setLanguage] = useState<BookLanguage>('en');
  const [where, setWhere] = useState<Shelf>(shelf);
  const [cover, setCover] = useState<Blob>();

  async function save() {
    const now = Date.now();
    const picture = cover ? await toPicture(cover) : undefined;
    const base: Book = {
      id: newId(),
      title: title.trim(),
      author: author.trim(),
      originalTitle: originalTitle.trim() || undefined,
      language,
      shelf: 'want',
      cover: picture,
      source: 'manual',
      createdAt: now,
      updatedAt: now,
    };
    const book = moveToShelf(base, where, now);
    await db.books.add(book);
    onClose();
    // Finished books go straight to the rating and review step.
    go(where === 'finished' ? `book/${book.id}/finish` : `book/${book.id}`);
  }

  return (
    <Sheet title="Write down a book" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          if (title.trim()) void save();
        }}
      >
        <label>
          Title
          <input autoFocus required value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          Author
          <input value={author} onChange={(e) => setAuthor(e.target.value)} />
        </label>
        <label>
          Original title <span className="muted small">(optional, in the book's own language)</span>
          <input value={originalTitle} onChange={(e) => setOriginalTitle(e.target.value)} lang={htmlLangOfText(originalTitle)} />
        </label>
        <div className="row-2">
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
            Shelf
            <select value={where} onChange={(e) => setWhere(e.target.value as Shelf)}>
              {SHELVES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <label className="btn ghost">
          {cover ? 'Cover added ✓' : 'Add a cover photo (optional)'}
          <input
            type="file"
            accept="image/*"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (f) setCover(await shrinkImage(f));
            }}
          />
        </label>
        <button className="btn primary" type="submit" disabled={!title.trim()}>
          Save book
        </button>
      </form>
    </Sheet>
  );
}
