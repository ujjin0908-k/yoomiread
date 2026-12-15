import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { BOOK_LANGUAGES, htmlLangOfText } from '../languages';
import { features } from '../edition';
import { ao3DownloadUrl } from '../import/ao3';
import { addNewAo3Chapters, bookForAo3, setUpAo3Book } from '../import/ao3Book';
import { translateFirstChapters } from '../translate/onImport';
import { BookHeart, BookOpen, ClipboardPaste, FileText, Globe, PenLine } from 'lucide-react';
import { useState } from 'react';
import { Sheet } from '../components';
import { db } from '../db';
import { go } from '../hooks';
import { shrinkImage } from '../images';
import { SHELVES, guessLanguage, moveToShelf, newId } from '../logic';
import { toPicture } from '../picture';
import { lookUpNovel } from '../import/cover';
import { extractChapter, extractChapterLinks, failedReadReason, MIN_CONTENTS, fetchPage, lockedChapter, scriptOnlyReason } from '../import/web';
import { numbersFor } from '../import/range';
import { webLink } from '../sources';
import { LinkGuide, LinkSites } from './LinkGuide';
const LOCKED = 'That chapter is locked on the site (it needs a login or buying), so there is no story text to read.';
import { sameNovel } from '../world/copyWorld';
export function AddBook({ shelf = 'reading', onClose }) {
    const [mode, setMode] = useState('pick');
    const [pasteTitle, setPasteTitle] = useState('');
    const [pasteText, setPasteText] = useState('');
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [link, setLink] = useState('');
    const [ao3Link, setAo3Link] = useState('');
    /** Saves an imported book with its chapters, then asks "Keep this title?". */
    async function save(result, source, after) {
        setStatus('Saving…');
        const now = Date.now();
        // Saved as bytes, not a Blob (see picture.ts).
        const cover = result.cover ? await toPicture(result.cover) : undefined;
        const book = moveToShelf({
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
        }, shelf === 'finished' ? 'reading' : shelf, now);
        // Empty pages (a volume title on its own) are left out when there is real text.
        const drafts = result.chapters.some((c) => c.text.trim()) ? result.chapters.filter((c) => c.text.trim()) : result.chapters;
        const numbers = numbersFor(drafts.map((c) => c.title));
        // The same novel already in the library (an English edition, say): its world can be copied over first, so the
        // first chapters are not translated before the glossary is there.
        const others = (await db.books.toArray());
        const twin = others.some((b) => sameNovel(b, book));
        await db.transaction('rw', db.books, db.chapters, db.texts, async () => {
            await db.books.add(book);
            await db.addChapters(drafts.map((c, i) => ({
                chapter: { id: newId(), bookId: book.id, number: numbers[i], title: c.title, url: c.url, read: false, createdAt: now },
                text: c.text,
            })));
        });
        // An AO3 work: its cast and relationships from the tags, for free, before anything else.
        if (result.ao3)
            await setUpAo3Book(book.id, result.ao3, book.title);
        // Not awaited: the first chapters are translated in the background while the book page opens.
        if (!twin)
            void translateFirstChapters(book.id);
        onClose();
        go(`book/${book.id}/${after ?? (result.scanned ? 'scanned' : 'imported')}`);
    }
    async function fromLink(raw) {
        setError('');
        const url = webLink(raw);
        if (!url)
            return setError('Paste a web address that starts with https://');
        setStatus('Reading the page…');
        try {
            const page = await fetchPage(url);
            const chapter = extractChapter(page.html);
            // A contents page lists many chapters. It becomes a new book, and its chapters are listed to pick from.
            const listed = extractChapterLinks(page.html, page.url);
            if (listed.length >= MIN_CONTENTS) {
                const host = new URL(page.url).hostname.replace(/^www\./, '');
                await save({
                    title: chapter.title,
                    author: '',
                    language: guessLanguage(listed.map((l) => l.title).join(' ')),
                    cover: (await lookUpNovel(page.html, page.url))?.cover,
                    chapters: [],
                    sources: [{ name: host, url: page.url }],
                }, 'web', 'chapters');
                return;
            }
            if (!chapter.text && lockedChapter(page.html))
                throw new Error(LOCKED);
            if (!chapter.text)
                throw new Error(scriptOnlyReason(page.url) ?? 'No story text was found on that page.');
            // A chapter of a novel with a contents page: the book takes the novel's title, cover and link, not the chapter's.
            const novel = await lookUpNovel(page.html, page.url);
            const chapterTitle = novel ? chapter.title.replace(/^[A-Z][A-Z0-9]{0,5}\s*[–—-]\s+/, '') : chapter.title;
            await save({
                title: novel?.title || chapter.title,
                author: '',
                language: guessLanguage(chapter.text),
                cover: novel?.cover,
                chapters: [{ ...chapter, title: chapterTitle, url: page.url }],
                sources: novel ? [{ name: new URL(novel.url).hostname.replace(/^www\./, ''), url: novel.url }] : undefined,
            }, 'web');
        }
        catch (e) {
            setStatus('');
            const message = e instanceof Error ? e.message : 'Could not read that page.';
            setError(message === LOCKED ? message : (failedReadReason(url) ?? message));
        }
    }
    async function fromPaste() {
        const text = pasteText.replace(/\r\n/g, '\n').trim();
        if (!text)
            return setError('Paste the chapter text first.');
        const title = pasteTitle.trim() || 'Pasted chapter';
        await save({ title, author: '', language: guessLanguage(text), chapters: [{ title, text }] }, 'paste');
    }
    async function fromPdf(file) {
        setError('');
        setStatus('Opening the PDF…');
        try {
            // Loaded only when needed: the PDF reader is big.
            const { importPdf } = await import('../import/pdf');
            const result = await importPdf(file, (page, pages) => setStatus(`Reading page ${page} of ${pages}…`));
            await save(result, 'pdf');
        }
        catch (e) {
            console.error(e);
            setStatus('');
            setError('Could not read this PDF. Is it password protected or damaged?');
        }
    }
    async function fromEpub(file) {
        setError('');
        setStatus('Opening the ePub…');
        try {
            const { readEpub, EpubError } = await import('../import/epub');
            let parsed;
            try {
                parsed = readEpub(new Uint8Array(await file.arrayBuffer()));
            }
            catch (e) {
                throw e instanceof EpubError ? e : new Error('Could not read this ePub. Is it damaged?');
            }
            let cover;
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
        }
        catch (e) {
            console.error(e);
            setStatus('');
            setError(e instanceof Error ? e.message : 'Could not read this ePub.');
        }
    }
    if (mode === 'manual')
        return _jsx(ManualBook, { shelf: shelf, onClose: onClose });
    if (mode === 'ao3') {
        const download = ao3DownloadUrl(ao3Link);
        return (_jsx(Sheet, { title: "From AO3", onClose: onClose, children: _jsxs("div", { className: "form", children: [_jsxs("ol", { className: "ao3-steps small", children: [_jsxs("li", { children: ["On the work's page on Archive of Our Own, tap ", _jsx("b", { children: "Download" }), ", then ", _jsx("b", { children: "EPUB" }), ", and save the file."] }), _jsx("li", { children: "Choose that file here. The tags, cast, relationships and summary come with it." })] }), _jsxs("label", { children: ["Work link ", _jsx("span", { className: "muted small", children: "(optional: for a download button)" }), _jsx("input", { inputMode: "url", autoCapitalize: "off", autoCorrect: "off", placeholder: "https://archiveofourown.org/works/\u2026", value: ao3Link, onChange: (e) => setAo3Link(e.target.value) })] }), download && (_jsx("a", { className: "btn ghost", href: download, target: "_blank", rel: "noopener noreferrer", children: "Download the EPUB from AO3" })), _jsxs("label", { className: `btn primary${status ? ' busy' : ''}`, children: ["Choose the AO3 EPUB", _jsx("input", { type: "file", accept: "application/epub+zip,.epub", hidden: true, disabled: !!status, onChange: (e) => {
                                    const f = e.target.files?.[0];
                                    if (f)
                                        void fromEpub(f);
                                    e.target.value = '';
                                } })] }), _jsx("p", { className: "muted small", children: "A newer download of a work you already have adds its new chapters, and keeps your notes. Fan works keep AI off unless you turn it on for that work. YoomiRead never fetches anything from AO3 itself." }), status && _jsx("p", { className: "muted small center", children: status }), error && _jsx("p", { className: "warn small center", children: error })] }) }));
    }
    if (mode === 'paste') {
        return (_jsx(Sheet, { title: "Paste a chapter", onClose: onClose, children: _jsxs("form", { className: "form", onSubmit: (e) => {
                    e.preventDefault();
                    void fromPaste();
                }, children: [_jsx("p", { className: "muted small", children: "Copy the text from any page or app and paste it here. Nothing is fetched." }), _jsxs("label", { children: ["Title ", _jsx("span", { className: "muted small", children: "(the book and chapter name)" }), _jsx("input", { value: pasteTitle, onChange: (e) => setPasteTitle(e.target.value) })] }), _jsxs("label", { children: ["Chapter text", _jsx("textarea", { rows: 12, value: pasteText, onChange: (e) => setPasteText(e.target.value) })] }), status && _jsx("p", { className: "small", children: status }), error && _jsx("p", { className: "warn small", children: error }), _jsx("button", { className: "btn primary", type: "submit", disabled: !pasteText.trim() || !!status, children: "Save chapter" })] }) }));
    }
    if (mode === 'link' && features.links) {
        return (_jsxs(Sheet, { title: "From a web link", onClose: onClose, children: [_jsxs("form", { className: "form", onSubmit: (e) => {
                        e.preventDefault();
                        void fromLink(link);
                    }, children: [_jsx(LinkGuide, {}), _jsxs("label", { children: ["Chapter link", _jsx("input", { inputMode: "url", autoCapitalize: "off", autoCorrect: "off", required: true, value: link, onChange: (e) => setLink(e.target.value) })] }), status && _jsx("p", { className: "small", children: status }), error && _jsx("p", { className: "warn small", children: error }), _jsx("button", { className: "btn primary", type: "submit", disabled: !link.trim() || !!status, children: "Read this page" })] }), _jsx(LinkSites, {})] }));
    }
    return (_jsx(Sheet, { title: "Add a book", onClose: onClose, children: _jsxs("div", { className: "add-options", children: [_jsxs("label", { className: `add-option ${status ? 'busy' : ''}`, children: [_jsx(FileText, { size: 26, strokeWidth: 1.5 }), _jsxs("span", { children: [_jsx("strong", { children: "Import a PDF" }), _jsx("span", { className: "muted small", children: "Cover, title and chapters are filled in for you" })] }), _jsx("input", { type: "file", accept: "application/pdf,.pdf", hidden: true, disabled: !!status, onChange: (e) => {
                                const f = e.target.files?.[0];
                                if (f)
                                    void fromPdf(f);
                                e.target.value = '';
                            } })] }), _jsxs("label", { className: `add-option ${status ? 'busy' : ''}`, children: [_jsx(BookOpen, { size: 26, strokeWidth: 1.5 }), _jsxs("span", { children: [_jsx("strong", { children: "Import an ePub" }), _jsx("span", { className: "muted small", children: "Cover, title and chapters from the book file" })] }), _jsx("input", { type: "file", accept: "application/epub+zip,.epub", hidden: true, disabled: !!status, onChange: (e) => {
                                const f = e.target.files?.[0];
                                if (f)
                                    void fromEpub(f);
                                e.target.value = '';
                            } })] }), _jsxs("button", { type: "button", className: "add-option", disabled: !!status, onClick: () => setMode('ao3'), children: [_jsx(BookHeart, { size: 26, strokeWidth: 1.5 }), _jsxs("span", { children: [_jsx("strong", { children: "From AO3" }), _jsx("span", { className: "muted small", children: "A fan work's EPUB, with its tags, cast and relationships" })] })] }), features.links && (_jsxs("button", { type: "button", className: "add-option", disabled: !!status, onClick: () => setMode('link'), children: [_jsx(Globe, { size: 26, strokeWidth: 1.5 }), _jsxs("span", { children: [_jsx("strong", { children: "From a web link" }), _jsx("span", { className: "muted small", children: "Paste a chapter's link and read it here" })] })] })), _jsxs("button", { type: "button", className: "add-option", disabled: !!status, onClick: () => setMode('paste'), children: [_jsx(ClipboardPaste, { size: 26, strokeWidth: 1.5 }), _jsxs("span", { children: [_jsx("strong", { children: "Paste a chapter" }), _jsx("span", { className: "muted small", children: "Copy the text from anywhere and paste it" })] })] }), _jsxs("button", { type: "button", className: "add-option", disabled: !!status, onClick: () => setMode('manual'), children: [_jsx(PenLine, { size: 26, strokeWidth: 1.5 }), _jsxs("span", { children: [_jsx("strong", { children: "Write it down" }), _jsx("span", { className: "muted small", children: "A book I read elsewhere, for my journal" })] })] }), status && _jsx("p", { className: "muted small center", children: status }), error && _jsx("p", { className: "warn small center", children: error })] }) }));
}
function ManualBook({ shelf, onClose }) {
    const [title, setTitle] = useState('');
    const [author, setAuthor] = useState('');
    const [originalTitle, setOriginalTitle] = useState('');
    const [language, setLanguage] = useState('en');
    const [where, setWhere] = useState(shelf);
    const [cover, setCover] = useState();
    async function save() {
        const now = Date.now();
        const picture = cover ? await toPicture(cover) : undefined;
        const base = {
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
    return (_jsx(Sheet, { title: "Write down a book", onClose: onClose, children: _jsxs("form", { className: "form", onSubmit: (e) => {
                e.preventDefault();
                if (title.trim())
                    void save();
            }, children: [_jsxs("label", { children: ["Title", _jsx("input", { autoFocus: true, required: true, value: title, onChange: (e) => setTitle(e.target.value) })] }), _jsxs("label", { children: ["Author", _jsx("input", { value: author, onChange: (e) => setAuthor(e.target.value) })] }), _jsxs("label", { children: ["Original title ", _jsx("span", { className: "muted small", children: "(optional, in the book's own language)" }), _jsx("input", { value: originalTitle, onChange: (e) => setOriginalTitle(e.target.value), lang: htmlLangOfText(originalTitle) })] }), _jsxs("div", { className: "row-2", children: [_jsxs("label", { children: ["Language", _jsx("select", { value: language, onChange: (e) => setLanguage(e.target.value), children: BOOK_LANGUAGES.map((l) => (_jsx("option", { value: l.id, children: l.label }, l.id))) })] }), _jsxs("label", { children: ["Shelf", _jsx("select", { value: where, onChange: (e) => setWhere(e.target.value), children: SHELVES.map((s) => (_jsx("option", { value: s.id, children: s.label }, s.id))) })] })] }), _jsxs("label", { className: "btn ghost", children: [cover ? 'Cover added ✓' : 'Add a cover photo (optional)', _jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: async (e) => {
                                const f = e.target.files?.[0];
                                if (f)
                                    setCover(await shrinkImage(f));
                            } })] }), _jsx("button", { className: "btn primary", type: "submit", disabled: !title.trim(), children: "Save book" })] }) }));
}
