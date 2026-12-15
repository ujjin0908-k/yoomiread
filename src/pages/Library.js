import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Plus, Search, Sticker, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Cover, Empty, PageTitle, Pocket, ProgressBar, SampleButton, Stars, TabBar } from '../components';
import { useLive } from '../hooks';
import { LIBRARY_SORTS, SHELVES, bookProgress, sortBooks } from '../logic';
import { StickerLayer, StickerTray, useStickers } from '../stickers';
import { allBooks, allChapters } from '../queries';
import { AddBook } from './AddBook';
const LANGUAGES = [
    { id: 'zh', label: 'Chinese' },
    { id: 'ja', label: 'Japanese' },
    { id: 'ko', label: 'Korean' },
    { id: 'en', label: 'English' },
    { id: 'other', label: 'Other' },
];
const PREFS_KEY = 'yoomiread.library';
const POCKET_TINT = { reading: 'lilac', want: 'peach', finished: 'lime', dropped: 'sky' };
const DEFAULT_PREFS = { shelf: 'reading', sort: 'recent', lang: 'all' };
function loadPrefs() {
    try {
        const saved = JSON.parse(localStorage.getItem(PREFS_KEY) ?? '{}');
        return {
            shelf: SHELVES.some((s) => s.id === saved.shelf) ? saved.shelf : DEFAULT_PREFS.shelf,
            sort: LIBRARY_SORTS.some((s) => s.id === saved.sort) ? saved.sort : DEFAULT_PREFS.sort,
            lang: saved.lang === 'all' || LANGUAGES.some((l) => l.id === saved.lang) ? saved.lang : DEFAULT_PREFS.lang,
        };
    }
    catch {
        return DEFAULT_PREFS;
    }
}
export function Library() {
    const books = useLive(allBooks, [], 'books');
    const chapters = useLive(allChapters, [], 'chapters');
    const [prefs, setPrefs] = useState(loadPrefs);
    const [searching, setSearching] = useState(false);
    const [search, setSearch] = useState('');
    const [adding, setAdding] = useState(false);
    // Placing stickers on the shelf pockets.
    const [stickering, setStickering] = useState(false);
    const stickers = useStickers();
    const { shelf, sort, lang } = prefs;
    useEffect(() => {
        try {
            localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
        }
        catch {
            // Private mode: the choice lasts for this visit only.
        }
    }, [prefs]);
    const change = (next) => setPrefs((p) => ({ ...p, ...next }));
    const all = books ?? [];
    const chaptersByBook = useMemo(() => {
        const byBook = new Map();
        for (const c of chapters ?? []) {
            const list = byBook.get(c.bookId);
            if (list)
                list.push(c);
            else
                byBook.set(c.bookId, [c]);
        }
        return byBook;
    }, [chapters]);
    const progressOf = (b) => bookProgress(b, chaptersByBook.get(b.id) ?? []);
    const q = search.trim().toLowerCase();
    const matches = (b) => !q || [b.title, b.author, b.originalTitle ?? ''].some((s) => s.toLowerCase().includes(q));
    const inLang = (b) => lang === 'all' || b.language === lang;
    const shown = sortBooks(all.filter((b) => (q ? true : b.shelf === shelf) && inLang(b) && matches(b)), sort, progressOf);
    // Only offer the language filter when the library really has more than one language.
    const languagesHere = LANGUAGES.filter((l) => all.some((b) => b.language === l.id));
    return (_jsxs(_Fragment, { children: [_jsxs("main", { className: "page tabs-page", children: [_jsx(PageTitle, { title: "Library", right: _jsxs("div", { className: "row", children: [!q && all.length > 0 && (_jsx("button", { type: "button", className: `round-btn${stickering ? ' on' : ''}`, "aria-label": "Stickers", "aria-pressed": stickering, onClick: () => setStickering(!stickering), children: _jsx(Sticker, { size: 18 }) })), _jsx("button", { type: "button", className: "round-btn", "aria-label": searching ? 'Close search' : 'Search', onClick: () => {
                                        setSearching(!searching);
                                        setSearch('');
                                    }, children: searching ? _jsx(X, { size: 18 }) : _jsx(Search, { size: 18 }) })] }) }), searching && (_jsx("input", { className: "search", type: "search", autoFocus: true, placeholder: "Title, author or \u4E2D\u6587\u4E66\u540D", value: search, onChange: (e) => setSearch(e.target.value) })), !q && (_jsx("nav", { className: "pockets", "aria-label": "Shelves", children: SHELVES.map((s) => {
                            const inside = sortBooks(all.filter((b) => b.shelf === s.id && inLang(b)), 'recent', progressOf);
                            return (_jsxs("div", { className: "pocket-slot", children: [_jsx(Pocket, { label: s.label, count: inside.length, books: inside, tint: POCKET_TINT[s.id], open: s.id === shelf, onClick: () => change({ shelf: s.id }) }), _jsx(StickerLayer, { shelf: s.id, stickers: stickers, editing: stickering })] }, s.id));
                        }) })), all.length > 0 && (_jsxs("div", { className: "lib-controls", children: [_jsxs("div", { className: "filter-row", role: "group", "aria-label": "Sort books", children: [_jsx("span", { className: "filter-label", children: "Sort" }), LIBRARY_SORTS.map((s) => (_jsx("button", { type: "button", className: `filter-chip${s.id === sort ? ' on' : ''}`, "aria-pressed": s.id === sort, onClick: () => change({ sort: s.id }), children: s.label }, s.id)))] }), (languagesHere.length > 1 || lang !== 'all') && (_jsxs("div", { className: "filter-row", role: "group", "aria-label": "Filter by language", children: [_jsx("span", { className: "filter-label", children: "Language" }), [{ id: 'all', label: 'All' }, ...languagesHere].map((l) => (_jsx("button", { type: "button", className: `filter-chip${l.id === lang ? ' on' : ''}`, "aria-pressed": l.id === lang, onClick: () => change({ lang: l.id }), children: l.label }, l.id)))] }))] })), books && shown.length === 0 && (_jsx(Empty, { title: q ? 'No books match' : lang !== 'all' ? 'No books in this language' : 'Nothing here yet', children: q ? 'Try another word.' : lang !== 'all' ? 'Tap All to see every book.' : 'Tap + to import a PDF or ePub, or write a book down.' })), books && !books.length && !q && (_jsx("div", { className: "center", children: _jsx(SampleButton, { className: "btn ghost" }) })), _jsx("ul", { className: "arch-grid", children: shown.map((b) => {
                            const p = progressOf(b);
                            const hasChapters = (chaptersByBook.get(b.id)?.length ?? 0) > 0;
                            return (_jsx("li", { children: _jsxs("a", { href: `#/book/${b.id}`, children: [_jsx(Cover, { book: b, shape: "arch" }), _jsx("strong", { children: b.title }), (b.shelf === 'finished' || b.shelf === 'dropped') && b.rating ? (_jsx(Stars, { value: b.rating, size: "sm" })) : (_jsx("span", { className: "muted small", children: b.author || ' ' })), b.shelf === 'reading' && hasChapters && (_jsxs("span", { className: "arch-progress", children: [_jsx(ProgressBar, { value: p, label: `${b.title}: read` }), _jsxs("span", { className: "small muted", children: [Math.round(p * 100), "% read"] })] })), q && _jsx("span", { className: "chip", children: SHELVES.find((s) => s.id === b.shelf)?.label })] }) }, b.id));
                        }) }, shelf)] }), stickering && !q ? (_jsx(StickerTray, { shelf: shelf, shelfLabel: SHELVES.find((s) => s.id === shelf)?.label ?? '', count: stickers.filter((s) => s.shelf === shelf).length, onDone: () => setStickering(false) })) : (_jsx("button", { type: "button", className: "fab", "aria-label": "Add book", onClick: () => setAdding(true), children: _jsx(Plus, { size: 22 }) })), _jsx(TabBar, { active: "library" }), adding && _jsx(AddBook, { shelf: shelf, onClose: () => setAdding(false) })] }));
}
