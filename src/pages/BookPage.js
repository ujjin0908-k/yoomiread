import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { BOOK_LANGUAGES, htmlLangOf, htmlLangOfText, ANY_SOURCE, sourceOf, targetOf, TARGETS } from '../languages';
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
import { SHELVES, bookProgress, continueChapter, dropBook, finishBook, formatDate, isRead, moveToShelf, needsTranslation, titleOf, newId, nextChapterNumber, progress, } from '../logic';
import { costOf, estimateTokens, formatCost } from '../translate/prompt';
import { keepTranslation, aiReady, worldNotesOn, loadSettings, modelFor, translateChapter, translateTitle, translateTitles } from '../translate/run';
import { GENRES, guessGenre } from '../genres';
import { parseSources, sourcesText, webLink } from '../sources';
export function BookPage({ id, sub }) {
    const book = useLive(async () => (await db.books.get(id)) ?? null, [id], 'book');
    const chapters = useLive(() => db.chapters.where('bookId').equals(id).sortBy('number'), [id], 'book-chapters');
    const [order, setOrder] = useChapterOrder(id);
    const notes = useLive(() => db.notes.where('bookId').equals(id).toArray(), [id], 'book-notes');
    const translated = useLive(async () => new Set(await db.translations.where('bookId').equals(id).primaryKeys()), [id], 'book-translated');
    const chapterCosts = useLive(async () => (await db.translations.where('bookId').equals(id).toArray()).map((t) => t.cost).filter((c) => c !== undefined), [id]);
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
        if (!b || b.worldFrom)
            return null;
        const list = await worldSources(b);
        const same = list.find((s) => sameNovel(b, s.book));
        // No same novel found by title: still offer a copy from another book while this one has (almost) no glossary.
        if (same)
            return { ...same, same: true };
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
    const [picked, setPicked] = useState(new Set());
    const [onlyPicked, setOnlyPicked] = useState(false);
    const finishing = sub === 'finish';
    // Moving a book to Dropped asks for a rating and the reason first, the same way finishing asks for a review.
    const dropping = sub === 'drop';
    // Right after a contents page was pasted as a new book: its chapters are listed to pick from.
    const batching = sub === 'chapters';
    // Right after a PDF import: offer to fix the title.
    const justImported = sub === 'imported' || sub === 'scanned';
    const job = useImportJob(id);
    if (book === undefined)
        return _jsx(TopBar, { back: "library" });
    if (!book) {
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: "library" }), _jsx("p", { className: "empty", children: "This book was deleted." })] }));
    }
    const list = chapters ?? [];
    const p = progress(list);
    const pct = bookProgress(book, list);
    const next = continueChapter(book, list);
    const notesFor = (chapterId) => (notes ?? []).filter((n) => n.chapterId === chapterId && n.kind !== 'theory').length;
    const theories = (notes ?? []).filter((n) => n.kind === 'theory');
    const openTheories = theories.filter((n) => !n.verdict).length;
    const highlights = (notes ?? []).filter((n) => n.kind === 'highlight').length;
    const quoteCount = (notes ?? []).filter((n) => n.kind === 'highlight' && n.quote).length;
    async function setShelf(shelf) {
        if (shelf === 'finished')
            return go(`book/${id}/finish`);
        if (shelf === 'dropped')
            return go(`book/${id}/drop`);
        await db.books.put(moveToShelf(book, shelf));
    }
    /** Takes the novel's cover picture from the first of its links that has one. */
    async function getCover() {
        setCoverBusy(true);
        setCoverError('');
        const links = [...(book.sources ?? []).map((s) => s.url), ...list.map((c) => c.url).filter(Boolean)];
        let reason = 'This book has no link to get a cover from.';
        try {
            for (const link of links) {
                try {
                    await db.books.update(id, { cover: await toPicture(await coverFromLink(link)), updatedAt: Date.now() });
                    return;
                }
                catch (e) {
                    reason = e instanceof Error ? e.message : 'Could not get a cover.';
                }
            }
            setCoverError(reason);
        }
        finally {
            setCoverBusy(false);
        }
    }
    async function changeCover(file) {
        await db.books.update(id, { cover: await toPicture(await shrinkImage(file)), updatedAt: Date.now() });
    }
    async function remove() {
        if (!confirm(`Delete "${book.title}" with all its chapters, translations, notes and glossary? This cannot be undone.`))
            return;
        await db.deleteBook(id);
        go('library');
    }
    const facts = [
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
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: "library", title: SHELVES.find((s) => s.id === book.shelf)?.label, right: _jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "round-btn", "aria-label": "Edit details", onClick: () => setEditingDetails(true), children: _jsx(PenLine, { size: 17 }) }), _jsxs("label", { className: "round-btn", "aria-label": "Change cover", children: [_jsx(ImagePlus, { size: 18 }), _jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: (e) => {
                                        const f = e.target.files?.[0];
                                        if (f)
                                            void changeCover(f);
                                        e.target.value = '';
                                    } })] })] }) }), _jsxs("main", { className: "page", children: [_jsxs("section", { className: "book-hero", children: [_jsx(Book3D, { book: book, size: "lg" }), _jsx("h1", { lang: htmlLangOf(book.language), children: book.title }), (book.shelf === 'finished' || book.shelf === 'dropped') && book.rating ? _jsx(Stars, { value: book.rating }) : null, book.shelf !== 'finished' && list.length > 0 && (_jsxs("div", { className: "hero-progress", children: [_jsx(ProgressBar, { value: pct, label: "Book progress" }), _jsxs("span", { className: "small muted", children: [Math.round(pct * 100), "%"] })] }))] }), job && (!job.finished || job.failed) && (_jsx("div", { className: `card small${job.failed ? ' warn-card' : ''}`, role: "status", children: job.failed
                            ? `Translated ${job.done} of the first ${job.total} chapters, then stopped: ${job.failed}`
                            : `Translating the first ${job.total === 1 ? 'chapter' : `${job.total} chapters`} in the background: ${job.done} done.` })), book.ao3 && _jsx(Ao3Card, { work: book.ao3, notice: sub === 'updated' || sub === 'uptodate' ? sub : undefined }), sub === 'scanned' && (_jsx("div", { className: "card warn-card", children: "This PDF is made of scanned pictures, so there is no text to read yet. The cover was saved. Text recognition (OCR) is planned." })), _jsx("dl", { className: "facts", children: facts
                            .filter(([, v]) => v)
                            .map(([k, v]) => (_jsxs("div", { children: [_jsx("dt", { children: k }), _jsx("dd", { lang: k === 'Original' ? htmlLangOfText(v, book.language) : undefined, children: v })] }, k))) }), features.links && !book.cover && ((book.sources?.length ?? 0) > 0 || list.some((c) => c.url)) && (_jsxs("div", { className: "sources", children: [_jsx("button", { type: "button", className: "btn ghost", disabled: coverBusy, onClick: () => void getCover(), children: coverBusy ? 'Getting the cover…' : 'Get cover from the link' }), coverError && _jsx("p", { className: "warn small", children: coverError })] })), ((features.novelUpdates && book.novelUpdatesUrl) || (book.sources?.length ?? 0) > 0) && (_jsxs("div", { className: "sources", children: [features.novelUpdates && book.novelUpdatesUrl && (_jsx("a", { className: "btn ghost", href: book.novelUpdatesUrl, target: "_blank", rel: "noopener noreferrer", children: "Novel Updates" })), book.sources?.map((src) => (_jsxs("a", { className: "btn ghost", href: src.url, target: "_blank", rel: "noopener noreferrer", children: ["Read on ", src.name] }, src.url)))] })), _jsx("div", { className: "actions", children: next && (_jsxs("button", { type: "button", className: "pill-btn", onClick: () => go(`chapter/${next.id}`), children: [_jsx("span", { children: book.lastChapterId ? 'Continue Reading' : 'Start Reading' }), _jsx(ChevronRight, { size: 18 })] })) }), _jsxs("div", { className: "filter-row shelf-pick", role: "group", "aria-label": "Shelf", children: [_jsx("span", { className: "filter-label", children: "Shelf" }), SHELVES.map((s) => (_jsx("button", { type: "button", className: `filter-chip${s.id === book.shelf ? ' on' : ''}`, "aria-pressed": s.id === book.shelf, onClick: () => s.id !== book.shelf && void setShelf(s.id), children: s.label }, s.id)))] }), twin && (_jsxs("section", { className: "card copy-world-card", children: [_jsxs("p", { className: "small", children: [twin.same ? 'The same novel is already here: ' : 'Is this the same story as another book? ', _jsx("b", { children: twin.book.title }), " has ", twin.names, " names, with its places, links and events."] }), _jsx("button", { type: "button", className: "btn wide", onClick: () => setCopyingWorld(true), children: twin.same ? `Copy the world from ${twin.book.title}` : 'Copy the world from another book' })] })), _jsxs("div", { className: "tool-row", children: [_jsxs("button", { type: "button", className: "tool", onClick: () => go(`glossary/${id}`), children: [_jsx(BookMarked, { size: 18 }), _jsx("span", { children: "Glossary" }), _jsxs("span", { className: "muted small", children: [glossaryCount?.all ? `${glossaryCount.all} names` : 'empty', glossaryCount?.review ? ` · ${glossaryCount.review} to check` : ''] })] }), needsTranslation(book) ? (_jsxs("button", { type: "button", className: "tool", disabled: !list.length, onClick: () => setTranslating(true), children: [_jsx(Languages, { size: 18 }), _jsx("span", { children: "Translate" }), _jsx("span", { className: "muted small", children: list.length ? `${list.length - (translated?.size ?? 0)} left` : 'no chapters' })] })) : (_jsxs("div", { className: "tool", "aria-disabled": "true", children: [_jsx(Languages, { size: 18 }), _jsx("span", { children: "English book" }), _jsx("span", { className: "muted small", children: "Nothing to translate" })] })), _jsxs("button", { type: "button", className: "tool", onClick: () => go(`quotes/${id}`), children: [_jsx(Quote, { size: 18 }), _jsx("span", { children: "Quotes" }), _jsx("span", { className: "muted small", children: quoteCount ? `${quoteCount} kept` : 'none yet' })] }), _jsxs("button", { type: "button", className: "tool", onClick: () => go(`theories/${id}`), children: [_jsx(Lightbulb, { size: 18 }), _jsx("span", { children: "Theories" }), _jsx("span", { className: "muted small", children: theories.length ? `${openTheories} open · ${theories.length - openTheories} settled` : 'Make a guess' })] }), _jsxs("button", { type: "button", className: "tool tool-world", onClick: () => go(`world/${id}`), children: [_jsx(Orbit, { size: 20 }), _jsx("span", { children: "The world" }), _jsx("span", { className: "muted small", children: "Who is who, the map, the timeline and a recap, up to where you are" })] })] }), _jsx(BuddyCard, { book: book, chapters: chapters }), book.shelf === 'finished' || book.shelf === 'dropped' ? (_jsxs("section", { className: "card review-card", children: [_jsxs("div", { className: "section-head", children: [_jsx("h2", { children: book.shelf === 'dropped' ? 'Why I dropped it' : 'My review' }), _jsx("button", { type: "button", className: "link", onClick: () => setEditingReview(true), children: "Edit" })] }), book.review ? (_jsx("p", { className: "review", children: book.review })) : (_jsx("p", { className: "muted", children: book.shelf === 'dropped' ? 'No reason written.' : 'No review written.' }))] })) : (_jsx("button", { type: "button", className: "btn ghost wide", onClick: () => go(`book/${id}/finish`), children: "I finished this book" })), canShare && (_jsxs("button", { type: "button", className: "btn ghost wide", onClick: () => setRecommending(true), children: [_jsx(Send, { size: 16 }), " Recommend to friends"] })), recommending && _jsx(RecommendSheet, { book: book, onClose: () => setRecommending(false) }), _jsx(FillText, { bookId: id }), _jsxs("section", { children: [_jsxs("div", { className: "section-head", children: [_jsx("h2", { children: "Chapters" }), _jsxs("div", { className: "row", children: [list.length > 1 && _jsx(OrderToggle, { order: order, onChange: setOrder }), needsTranslation(book) && list.some((c) => !c.titleEn && ANY_SOURCE.test(c.title)) && (_jsxs("button", { type: "button", className: "link", disabled: !!titling && !titling.startsWith('Done') && !titling.startsWith('Could'), onClick: async () => {
                                                    setTitling(`Putting titles into ${targetOf(book).name}…`);
                                                    try {
                                                        const done = await translateTitles(id, (at, total) => setTitling(`Putting titles into ${targetOf(book).name}: ${at} of ${total}…`));
                                                        setTitling(`Done: ${done} titles in ${targetOf(book).name}.`);
                                                    }
                                                    catch (e) {
                                                        setTitling(`Could not translate the titles: ${e instanceof Error ? e.message : 'failed'}`);
                                                    }
                                                }, children: [targetOf(book).name, " titles"] })), features.links && (_jsx("button", { type: "button", className: "link", onClick: () => setAddingMany(true), children: "Many from a link" })), _jsx("button", { type: "button", className: "link", onClick: () => setAddingFile(true), children: "From a file" }), _jsxs("button", { type: "button", className: "link", onClick: () => setAddingChapter(true), children: [_jsx(Plus, { size: 16 }), " Chapter"] })] })] }), titling && _jsx("p", { className: `small${titling.startsWith('Could') ? ' warn' : ' muted'}`, children: titling }), chapters && chapters.length === 0 && (_jsx("p", { className: "muted", children: "Add chapters one by one, or paste a novel's contents page link to add many at once." })), _jsx("ul", { className: "chapter-list", children: inOrder(list, order).map((c) => (_jsxs("li", { children: [_jsx("button", { type: "button", className: picked.has(c.id) ? 'check on' : 'check', "aria-pressed": picked.has(c.id), "aria-label": picked.has(c.id) ? `Unselect ${c.title}` : `Select ${c.title} to download`, onClick: () => setPicked((prev) => {
                                                const next = new Set(prev);
                                                if (next.has(c.id))
                                                    next.delete(c.id);
                                                else
                                                    next.add(c.id);
                                                return next;
                                            }), children: picked.has(c.id) ? '✓' : '' }), _jsxs("a", { href: `#/chapter/${c.id}`, className: "chapter-link", children: [_jsxs("span", { className: "chapter-name", children: [_jsx("span", { className: "muted", children: c.number }), _jsx("span", { lang: !c.titleEn ? htmlLangOf(book.language) : undefined, children: titleOf(c) })] }), _jsxs("span", { className: "chips", children: [isRead(c) ? (_jsx("span", { className: "chip", children: "read" })) : (c.position ?? 0) > 0.02 ? (_jsxs("span", { className: "chip", children: [Math.round((c.position ?? 0) * 100), "%"] })) : null, needsTranslation(book) && translated?.has(c.id) && _jsx("span", { className: "chip", children: targetOf(book).short }), notesFor(c.id) > 0 && (_jsxs("span", { className: "chip", children: [_jsx(MessageCircle, { size: 12 }), " ", notesFor(c.id)] }))] })] })] }, c.id))) })] }), _jsxs("button", { type: "button", className: "btn danger wide", onClick: () => void remove(), children: [_jsx(Trash2, { size: 16 }), " Delete book"] })] }), features.links && (addingMany || batching) && (_jsx(ChapterLinks, { book: book, chapters: list, initialLink: batching ? book.sources?.[0]?.url : undefined, onClose: () => {
                    setAddingMany(false);
                    // Replace the step in history so Back does not open it again.
                    if (batching)
                        window.location.replace(`#/book/${id}`);
                } })), copyingWorld && _jsx(CopyWorld, { book: book, onClose: () => setCopyingWorld(false) }), addingFile && _jsx(ChapterFile, { book: book, chapters: list, onClose: () => setAddingFile(false) }), addingChapter && (_jsx(AddChapter, { bookId: id, next: nextChapterNumber(list), onClose: () => setAddingChapter(false) })), (editingDetails || justImported) && (_jsx(DetailsSheet, { book: book, justImported: justImported, onClose: () => {
                    setEditingDetails(false);
                    // Replace the import step in history so Back does not ask again.
                    if (justImported)
                        window.location.replace(`#/book/${id}`);
                } })), picked.size > 0 && (_jsxs("div", { className: "pick-bar", role: "region", "aria-label": "Selected chapters", children: [_jsxs("span", { children: [picked.size, " selected"] }), _jsx("button", { type: "button", className: "link", onClick: () => setPicked(new Set()), children: "Clear" }), _jsx("button", { type: "button", className: "pill-btn small", onClick: () => {
                            setOnlyPicked(true);
                            setTranslating(true);
                        }, children: _jsxs("span", { children: ["Download ", picked.size] }) })] })), translating && (_jsx(TranslateSheet, { book: book, chapters: onlyPicked ? list.filter((c) => picked.has(c.id)) : list, done: translated ?? new Set(), onClose: () => {
                    setTranslating(false);
                    setOnlyPicked(false);
                    setPicked(new Set());
                } })), (finishing || dropping || editingReview) && (_jsx(FinishSheet, { book: book, drop: dropping || (editingReview && book.shelf === 'dropped'), onClose: () => {
                    setEditingReview(false);
                    // Replace the finish or drop step in history so Back does not open it again.
                    if (finishing || dropping)
                        window.location.replace(`#/book/${id}`);
                } }))] }));
}
/** Rating and a few words when a book leaves the reading pile: a review when finished, the reason when dropped. */
function FinishSheet({ book, drop, onClose }) {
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
    return (_jsx(Sheet, { title: drop ? (already ? 'Why I dropped it' : 'Dropping this one?') : already ? 'Edit review' : 'Finished!', onClose: onClose, children: _jsxs("form", { className: "form", onSubmit: (e) => {
                e.preventDefault();
                if (ready)
                    void save();
            }, children: [_jsxs("div", { className: "rating-pick", children: [_jsx(Cover, { book: book, size: "sm" }), _jsx("span", { className: "serif", children: drop ? 'How was it, as far as you got?' : 'How was it?' }), _jsx(Stars, { value: rating, onChange: setRating }), _jsx("span", { className: "muted small", children: rating ? `${rating} / 5 · tap a star again for half` : drop ? 'Tap to rate, or leave it empty' : 'Tap to rate' })] }), _jsxs("label", { children: [drop ? 'Why did you drop it?' : 'Review', _jsx("textarea", { rows: drop ? 5 : 7, placeholder: drop
                                ? 'Too slow, the translation, the main character, just not in the mood? Would you try it again later?'
                                : 'What stayed with you? Favorite characters, the ending, would you reread it?', value: review, onChange: (e) => setReview(e.target.value) })] }), _jsx("button", { className: "pill-btn", type: "submit", disabled: !ready, children: _jsx("span", { children: drop ? (already ? 'Save' : 'Move to Dropped') : 'Save to my read list' }) })] }) }));
}
function AddChapter({ bookId, next, onClose }) {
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
    return (_jsx(Sheet, { title: "Add chapter", onClose: onClose, children: _jsxs("form", { className: "form", onSubmit: (e) => {
                e.preventDefault();
                void save();
            }, children: [_jsxs("div", { className: "row-2", children: [_jsxs("label", { children: ["Number", _jsx("input", { type: "number", min: 1, value: number, onChange: (e) => setNumber(Number(e.target.value) || 1) })] }), _jsxs("label", { children: ["Title", _jsx("input", { value: title, placeholder: `Chapter ${number}`, onChange: (e) => setTitle(e.target.value) })] })] }), _jsxs("label", { children: ["Text ", _jsx("span", { className: "muted small", children: "(optional: paste it to highlight lines)" }), _jsx("textarea", { rows: 8, value: text, onChange: (e) => setText(e.target.value) })] }), _jsx("button", { className: "pill-btn", type: "submit", children: _jsx("span", { children: "Add chapter" }) })] }) }));
}
function plural(n, word) {
    return `${n} ${word}${n === 1 ? '' : 's'}`;
}
/** Turns the form's style fields into a BookStyle, or nothing when all are empty. */
function styleFrom(input) {
    const style = {};
    if (input.tone)
        style.tone = input.tone;
    if (input.honorifics)
        style.honorifics = input.honorifics;
    if (input.notes.trim())
        style.notes = input.notes.trim();
    if (input.sample.trim())
        style.sample = input.sample.trim();
    return Object.keys(style).length ? style : undefined;
}
/** What each kind holds, as the label over its rename box. */
const GENRE_DEFAULTS = {
    place: 'Places',
    god: 'Gods and great powers',
    group: 'Groups',
    term: 'Terms and things',
};
/** The reader's kind names, trimmed; undefined when none is set. */
function cleanKindNames(names) {
    const kept = Object.entries(names)
        .map(([k, v]) => [k, (v ?? '').trim()])
        .filter(([k, v]) => k !== 'person' && v);
    return kept.length ? Object.fromEntries(kept) : undefined;
}
/** A free guess at the genre from the first chapters, made on the phone. Undefined while loading or when unclear. */
function useGenreGuess(bookId) {
    const [guess, setGuess] = useState();
    useEffect(() => {
        let live = true;
        void (async () => {
            const first = (await db.chapters.where('bookId').equals(bookId).sortBy('number')).slice(0, 5);
            const texts = await db.texts.bulkGet(first.map((c) => c.id));
            const found = guessGenre(texts.map((t) => t?.text ?? '').join('\n'));
            if (live)
                setGuess(found);
        })();
        return () => {
            live = false;
        };
    }, [bookId]);
    return guess;
}
/** Rename a book and fix its details. After an import it asks "Keep this title?". */
function DetailsSheet({ book, justImported, onClose }) {
    const [title, setTitle] = useState(book.title);
    const [author, setAuthor] = useState(book.author);
    const [originalTitle, setOriginalTitle] = useState(book.originalTitle ?? '');
    const [language, setLanguage] = useState(book.language);
    const [target, setTarget] = useState(book.target ?? 'en');
    const [aiOk, setAiOk] = useState(!!book.aiOk);
    const [genre, setGenre] = useState(book.genre ?? 'general');
    const guess = useGenreGuess(book.id);
    const [kindNames, setKindNames] = useState(book.kindNames ?? {});
    const [novelUpdates, setNovelUpdates] = useState(book.novelUpdatesUrl ?? '');
    const [sources, setSources] = useState(sourcesText(book.sources));
    const [tone, setTone] = useState(book.style?.tone ?? '');
    const [honorifics, setHonorifics] = useState(book.style?.honorifics ?? '');
    const [styleNotes, setStyleNotes] = useState(book.style?.notes ?? '');
    const [styleSample, setStyleSample] = useState(book.style?.sample ?? '');
    const [storySoFar, setStorySoFar] = useState(book.storySoFar ?? '');
    const [narrator, setNarrator] = useState(book.narrator ?? '');
    const cast = useLive(async () => (await db.glossary.where('bookId').equals(book.id).toArray()).filter((g) => g.kind === 'person' && g.status === 'ok').sort((a, b) => a.english.localeCompare(b.english)), [book.id]);
    const [naming, setNaming] = useState('');
    const hasChinese = ANY_SOURCE.test(title);
    async function englishTitle() {
        setNaming('Translating the title…');
        try {
            const settings = await loadSettings();
            const english = await translateTitle(settings, modelFor(settings, book.model).id, title.trim(), author.trim() || undefined, book.id);
            // Keep the Chinese title as the original, so nothing is lost.
            if (!originalTitle.trim())
                setOriginalTitle(title.trim());
            setTitle(english);
            setNaming('Done. Check it, then Save.');
        }
        catch (e) {
            setNaming(e instanceof Error ? e.message : 'Could not translate the title.');
        }
    }
    async function remove() {
        if (!confirm(`Delete "${book.title}" with all its chapters, translations, notes and glossary? This cannot be undone.`))
            return;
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
    return (_jsx(Sheet, { title: justImported ? 'Keep this title?' : 'Edit details', onClose: onClose, children: _jsxs("form", { className: "form", onSubmit: (e) => {
                e.preventDefault();
                void save();
            }, children: [justImported && _jsx("p", { className: "muted small", children: "The title was taken from the file. Fix it now if it has a strange name." }), !justImported && _jsx(BackdropPicker, { book: book }), _jsxs("label", { children: ["Title", _jsx("input", { autoFocus: justImported && !hasChinese, required: true, value: title, onChange: (e) => setTitle(e.target.value) })] }), hasChinese && (_jsxs("button", { type: "button", className: "btn ghost", disabled: naming.endsWith('…'), onClick: () => void englishTitle(), children: [_jsx(Languages, { size: 16 }), " Translate title to English"] })), naming && _jsx("p", { className: "small", children: naming }), _jsxs("label", { children: ["Author", _jsx("input", { value: author, onChange: (e) => setAuthor(e.target.value) })] }), _jsxs("label", { children: ["Original title ", _jsx("span", { className: "muted small", children: "(optional)" }), _jsx("input", { lang: htmlLangOfText(originalTitle, language), value: originalTitle, onChange: (e) => setOriginalTitle(e.target.value) })] }), _jsxs("label", { children: ["Language", _jsx("select", { value: language, onChange: (e) => setLanguage(e.target.value), children: BOOK_LANGUAGES.map((l) => (_jsx("option", { value: l.id, children: l.label }, l.id))) })] }), _jsxs("label", { children: ["Genre ", _jsx("span", { className: "muted small", children: "(names the world and guides the story search)" }), _jsx("select", { value: genre, onChange: (e) => setGenre(e.target.value), children: GENRES.map((g) => (_jsx("option", { value: g.id, children: g.name }, g.id))) }), _jsx("span", { className: "muted small", children: GENRES.find((g) => g.id === genre).blurb })] }), !!cast?.length && (_jsxs("label", { children: ["Who is \u201CI\u201D? ", _jsx("span", { className: "muted small", children: "(for a book told in the first person)" }), _jsxs("select", { value: narrator, onChange: (e) => setNarrator(e.target.value), children: [_jsx("option", { value: "", children: "Nobody: not told as \u201CI\u201D" }), cast.map((g) => (_jsx("option", { value: g.id, children: g.english }, g.id)))] }), _jsx("span", { className: "muted small", children: "Lines like \u201CI said\u201D then show this person\u2019s face." })] })), _jsxs("details", { className: "kind-names", children: [_jsx("summary", { className: "small", children: "Your own names for the kinds" }), _jsx("p", { className: "muted small", children: "Leave a box empty to keep the genre's name. Naming a kind the genre leaves out turns it on." }), ['place', 'god', 'group', 'term'].map((k) => (_jsxs("label", { children: [GENRE_DEFAULTS[k], _jsx("input", { value: kindNames[k] ?? '', maxLength: 24, placeholder: GENRES.find((g) => g.id === genre).label[k][1], onChange: (e) => setKindNames({ ...kindNames, [k]: e.target.value }) })] }, k)))] }), guess && guess !== genre && (_jsxs("button", { type: "button", className: "link small", onClick: () => setGenre(guess), children: ["The first chapters read like ", GENRES.find((g) => g.id === guess).name, ". Use it"] })), features.novelUpdates && (_jsxs("label", { children: ["Novel Updates link ", _jsx("span", { className: "muted small", children: "(optional)" }), _jsx("input", { inputMode: "url", autoCapitalize: "off", value: novelUpdates, onChange: (e) => setNovelUpdates(e.target.value) })] })), _jsxs("label", { children: ["Where to read ", _jsx("span", { className: "muted small", children: "(one per line: name | link)" }), _jsx("textarea", { rows: 3, value: sources, onChange: (e) => setSources(e.target.value) })] }), book.ao3 && (_jsxs("label", { className: "row between", children: [_jsxs("span", { children: ["Allow AI for this fan work", _jsx("br", {}), _jsx("span", { className: "muted small", children: "Off by default: many fan authors do not want their work sent to AI. On allows translation, profiles, the story search and the cat's chat for this work." })] }), _jsx("input", { id: "ai-ok", type: "checkbox", className: "switch", checked: aiOk, onChange: (e) => setAiOk(e.target.checked) })] })), sourceOf({ language }) && (_jsxs("label", { children: ["Translate into", _jsx("select", { value: target, onChange: (e) => setTarget(e.target.value), children: Object.values(TARGETS).map((t) => (_jsx("option", { value: t.id, children: t.name }, t.id))) }), _jsx("span", { className: "muted small", children: "Chapters translated before keep their language; translate one again to change it." })] })), _jsxs("fieldset", { className: "style-fields", children: [_jsxs("legend", { children: ["How it should read in ", TARGETS[target].name] }), _jsxs("label", { children: ["Tone", _jsxs("select", { value: tone, onChange: (e) => setTone(e.target.value), children: [_jsx("option", { value: "", children: "Default (natural)" }), _jsx("option", { value: "natural", children: "Natural, easy and modern" }), _jsx("option", { value: "literary", children: "Literary, richer wording" }), _jsx("option", { value: "punchy", children: "Punchy, fast action" }), _jsx("option", { value: "formal", children: "Formal, measured" })] })] }), _jsxs("label", { children: ["Titles of respect", _jsxs("select", { value: honorifics, onChange: (e) => setHonorifics(e.target.value), children: [_jsx("option", { value: "", children: "Default" }), _jsx("option", { value: "romanised", children: "Keep as in the original (Senior Brother, -san, sunbae)" }), _jsxs("option", { value: "english", children: ["Translate into ", TARGETS[target].name] })] })] }), _jsxs("label", { children: ["Notes ", _jsx("span", { className: "muted small", children: "(optional, e.g. keep cultivation terms in pinyin)" }), _jsx("textarea", { rows: 2, value: styleNotes, onChange: (e) => setStyleNotes(e.target.value) })] }), _jsxs("label", { children: ["Style sample ", _jsxs("span", { className: "muted small", children: ["(optional: one or two paragraphs of ", TARGETS[target].name, " you like; stays on this phone)"] }), _jsx("textarea", { rows: 4, value: styleSample, onChange: (e) => setStyleSample(e.target.value) })] }), _jsxs("label", { children: ["The story so far ", _jsx("span", { className: "muted small", children: "(optional: before this book's first chapter, for a book that carries on from another)" }), _jsx("textarea", { rows: 3, value: storySoFar, onChange: (e) => setStorySoFar(e.target.value) })] })] }), _jsxs("div", { className: "row between", children: [justImported ? (_jsx("button", { type: "button", className: "btn", onClick: onClose, children: "Keep it" })) : (_jsx("span", {})), _jsx("button", { className: "pill-btn small", type: "submit", disabled: !title.trim(), children: _jsx("span", { children: "Save" }) })] }), _jsxs("button", { type: "button", className: "btn danger", onClick: () => void remove(), children: [_jsx(Trash2, { size: 16 }), " Delete this book"] })] }) }));
}
/** Translate several chapters in a row, with a cost estimate first and a Stop button. */
function TranslateSheet({ book, chapters, done, onClose }) {
    const [settings, setSettings] = useState();
    const [count, setCount] = useState(5);
    const [model, setModel] = useState(book.model ?? '');
    const [lengths, setLengths] = useState();
    const [status, setStatus] = useState('');
    // The English as it streams in, so you can see progress.
    const [peek, setPeek] = useState('');
    const [running, setRunning] = useState(false);
    const stop = useRef();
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
        void Promise.all(batch.map(async (c) => [c.id, (await db.texts.get(c.id))?.text ?? ''])).then((rows) => setLengths(new Map(rows)));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [batchKey]);
    if (!settings)
        return null;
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
        if (model !== book.model)
            await db.books.update(book.id, { model });
        // Up to three chapters at once: each one spends most of its time waiting on the provider.
        const CONCURRENCY = 3;
        const queue = [...batch];
        const finished = [];
        const failed = [];
        let started = 0;
        const worker = async () => {
            while (queue.length && !signal.aborted) {
                const c = queue.shift();
                started++;
                setStatus(`Translating ${started} of ${batch.length}: ${c.title}…`);
                try {
                    finished.push(await translateChapter(c, {
                        settings: settings,
                        model: option.id,
                        signal,
                        save: false,
                        onText: (piece) => setPeek((p) => (p + piece).slice(-400)),
                    }));
                }
                catch (e) {
                    if (signal.aborted)
                        return;
                    failed.push(`${c.title} (${e instanceof Error ? e.message : 'failed'})`);
                }
            }
        };
        let newTerms = 0;
        let spent = 0;
        try {
            await Promise.all(Array.from({ length: Math.min(CONCURRENCY, batch.length) }, worker));
        }
        finally {
            // Save in chapter order, one at a time, so the same new name is never written twice.
            const order = (r) => batch.findIndex((c) => c.id === r.translation.chapterId);
            finished.sort((a, b) => order(a) - order(b));
            for (const r of finished) {
                newTerms += await keepTranslation(r);
                spent += r.translation.cost ?? 0;
            }
            const parts = [`Done: ${plural(finished.length, 'chapter')}.`];
            if (spent)
                parts.push(`Cost ${formatCost(spent)}.`);
            if (newTerms)
                parts.push(`${plural(newTerms, 'new name')} to check in the glossary.`);
            if (failed.length)
                parts.push(`Not translated: ${failed.join('; ')}.`);
            if (signal.aborted)
                parts.push('Stopped.');
            setStatus(parts.join(' '));
            setRunning(false);
        }
    }
    return (_jsx(Sheet, { title: "Translate chapters", locked: running, onClose: onClose, children: _jsxs("div", { className: "form", children: [!ready && (_jsxs("p", { className: "warn small", children: ["Set up AI in ", _jsx("a", { href: "#/settings", children: "Settings" }), " first."] })), _jsxs("label", { children: ["Model for this book", _jsx("select", { value: option.id, disabled: running, onChange: (e) => setModel(e.target.value), children: settings.models.map((m) => (_jsx("option", { value: m.id, children: m.label }, m.id))) })] }), _jsxs("label", { children: ["How many", _jsx("select", { value: count, disabled: running, onChange: (e) => setCount(Number(e.target.value)), children: [1, 5, 10, 25, 1000].map((n) => (_jsx("option", { value: n, children: n === 1000 ? `All ${todo.length} left` : `Next ${Math.min(n, todo.length)}` }, n))) })] }), _jsxs("p", { className: "small", children: [plural(batch.length, 'chapter'), " \u00B7 about ", formatCost(costOf(option, input, output)), " (estimate)"] }), _jsx("p", { className: "muted small", children: "The glossary is used for every chapter. New names are added for you to check, not used until approved." }), status && _jsx("p", { className: "small", children: status }), running ? (_jsxs(_Fragment, { children: [_jsx(Working, { label: status || 'Starting', peek: peek }), _jsx("button", { type: "button", className: "btn", onClick: () => stop.current?.abort(), children: "Stop after this" })] })) : (_jsx("button", { type: "button", className: "pill-btn", disabled: !ready || !batch.length, onClick: () => void run(), children: _jsxs("span", { children: ["Translate ", plural(batch.length, 'chapter')] }) }))] }) }));
}
