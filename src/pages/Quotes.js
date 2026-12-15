import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { htmlLangOf } from '../languages';
import { ArrowRight } from 'lucide-react';
import { useState } from 'react';
import { Empty, PageTitle, TopBar } from '../components';
import { db } from '../db';
import { useLive } from '../hooks';
import { folderNames, formatDate } from '../logic';
import { allQuotes } from '../queries';
function useQuotes() {
    return useLive(allQuotes, [], 'quotes');
}
/**
 * A book's quotes, on a page of their own (opened from the Quotes tile on the book's page): the lines I highlighted
 * in it, newest first, with their folders and a search. (Until 2026-11-23 they sat at the bottom of the book page.)
 */
export function BookQuotesPage({ bookId }) {
    const book = useLive(async () => (await db.books.get(bookId)) ?? null, [bookId], 'book');
    const chapters = useLive(() => db.chapters.where('bookId').equals(bookId).toArray(), [bookId], 'book-chapters-any');
    const notes = useLive(() => db.notes.where('bookId').equals(bookId).toArray(), [bookId], 'book-notes');
    const [search, setSearch] = useState('');
    // undefined: every folder; '': lines with no folder; otherwise one folder.
    const [folder, setFolder] = useState();
    if (book === undefined)
        return _jsx(TopBar, { back: `book/${bookId}` });
    if (!book) {
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: "library" }), _jsx("p", { className: "empty", children: "This book was deleted." })] }));
    }
    const quotes = (notes ?? []).filter((n) => n.kind === 'highlight' && n.quote).sort((a, b) => b.createdAt - a.createdAt);
    const number = new Map((chapters ?? []).map((c) => [c.id, c.number]));
    const folders = folderNames(quotes);
    const q = search.trim().toLowerCase();
    const shown = quotes.filter((n) => (folder === undefined || (n.folder ?? '') === folder) && (!q || [n.quote ?? '', n.body].some((x) => x.toLowerCase().includes(q))));
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: `book/${bookId}`, title: book.title }), _jsxs("main", { className: "page book-quotes", children: [_jsx(PageTitle, { title: "Quotes", sub: quotes.length ? `${quotes.length} ${quotes.length === 1 ? 'line' : 'lines'} kept from this book` : undefined }), !quotes.length && _jsx(Empty, { title: "No quotes yet", children: "Highlight a line while reading and it is kept here." }), quotes.length > 4 && (_jsx("input", { className: "search", type: "search", placeholder: "Search this book\u2019s quotes", value: search, onChange: (e) => setSearch(e.target.value) })), folders.length > 0 && (_jsxs("div", { className: "folder-chips", children: [_jsx("button", { type: "button", className: folder === undefined ? 'on' : '', onClick: () => setFolder(undefined), children: "All" }), folders.map((f) => (_jsx("button", { type: "button", className: folder === f ? 'on' : '', onClick: () => setFolder(f), children: f }, f))), _jsx("button", { type: "button", className: folder === '' ? 'on' : '', onClick: () => setFolder(''), children: "No folder" })] })), quotes.length > 0 && !shown.length && _jsx("p", { className: "muted small", children: "No quotes match." }), _jsx("ul", { className: "quote-list", children: shown.map((note) => (_jsx("li", { children: _jsxs("a", { href: `#/quote/${note.id}`, children: [_jsxs("span", { className: "quote-where", children: ["Ch.", number.get(note.chapterId) ?? '?', " ", _jsx("span", { "aria-hidden": "true", children: "|" }), " ", formatDate(note.createdAt)] }), _jsx("span", { className: "quote-text", lang: htmlLangOf(book.language), children: note.quote }), note.body && _jsx("span", { className: "quote-note", children: note.body })] }) }, note.id))) })] })] }));
}
/** One quote, big, like a card I could screenshot. */
export function QuoteCard({ id }) {
    const quotes = useQuotes();
    const item = quotes?.find((x) => x.note.id === id);
    if (!quotes)
        return _jsx(TopBar, { back: "" });
    // Loaded, but this quote is gone.
    if (!item) {
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: "" }), _jsx("p", { className: "empty", children: "This quote was deleted." })] }));
    }
    const { note, book, chapter } = item;
    const text = note.quote ?? '';
    // The last word gets the marker stroke.
    const cut = Math.max(text.trimEnd().lastIndexOf(' '), htmlLangOf(book.language) ? text.length - 2 : -1);
    const head = cut > 0 ? text.slice(0, cut + 1) : '';
    const tail = cut > 0 ? text.slice(cut + 1) : text;
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: `quotes/${book.id}` }), _jsxs("main", { className: "page quote-card", children: [_jsx("span", { className: "quote-orn", "aria-hidden": "true", children: "\u2766" }), _jsxs("blockquote", { lang: htmlLangOf(book.language), children: ["\u201C", head, _jsxs("mark", { children: [tail, "\u201D"] })] }), _jsxs("p", { className: "quote-by", children: ["\u2013 ", book.title, chapter && _jsxs("span", { className: "muted", children: [", chapter ", chapter.number] })] }), note.body && _jsx("p", { className: "quote-mynote", children: note.body }), chapter && (_jsxs("a", { className: "quote-open", href: `#/chapter/${chapter.id}`, children: ["Open in chapter ", _jsx(ArrowRight, { size: 22, strokeWidth: 1.3 })] }))] })] }));
}
