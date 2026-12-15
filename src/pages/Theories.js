import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { Check, RotateCcw, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { Empty, PageTitle, TopBar } from '../components';
import { db } from '../db';
import { useLive } from '../hooks';
import { formatDate, newId } from '../logic';
import { checkTheories } from '../mascot/theories';
/**
 * The Theory board (owner's pick, 2026-11-23: "cute, but don't overdo it"): write a guess about the story, sealed
 * with the chapter you're at; mark it yourself, or let the cat check all open ones in one short request.
 * Theories are notes of kind 'theory', so they back up and sync like highlights. #/theories/<book>[/<chapter>].
 */
export function TheoriesPage({ bookId, chapterId }) {
    const book = useLive(async () => (await db.books.get(bookId)) ?? null, [bookId], 'book');
    const chapters = useLive(() => db.chapters.where('bookId').equals(bookId).sortBy('number'), [bookId], 'book-chapters');
    const notes = useLive(() => db.notes.where('bookId').equals(bookId).toArray(), [bookId], 'book-notes');
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const [status, setStatus] = useState('');
    if (book === undefined)
        return _jsx(TopBar, { back: `book/${bookId}` });
    if (!book) {
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: "library" }), _jsx("p", { className: "empty", children: "This book was deleted." })] }));
    }
    const list = chapters ?? [];
    const numberOf = new Map(list.map((c) => [c.id, c.number]));
    // The chapter a new theory is sealed with: the one it was written from, else the one last opened.
    const here = list.find((c) => c.id === chapterId) ?? list.find((c) => c.id === book.lastChapterId) ?? list[0];
    const theories = (notes ?? []).filter((n) => n.kind === 'theory').sort((a, b) => b.createdAt - a.createdAt);
    const open = theories.filter((t) => !t.verdict);
    const settled = theories.filter((t) => t.verdict);
    const right = settled.filter((t) => t.verdict === 'right').length;
    async function add() {
        const body = text.trim();
        if (!body || !here)
            return;
        const now = Date.now();
        await db.notes.add({ id: newId(), bookId, chapterId: here.id, kind: 'theory', body, createdAt: now, updatedAt: now });
        setText('');
    }
    async function mark(t, verdict) {
        await db.notes.update(t.id, { verdict, settledChapter: verdict ? here?.number : undefined, updatedAt: Date.now() });
    }
    async function remove(t) {
        if (confirm('Delete this theory?'))
            await db.notes.delete(t.id);
    }
    async function check() {
        setBusy(true);
        setStatus('The cat is reading your theories…');
        try {
            const r = await checkTheories(book, theories);
            setStatus(`${r.settled ? `${r.settled} settled.` : 'Nothing settled yet: the story hasn’t answered them.'} ${r.note}`.trim());
        }
        catch (e) {
            setStatus(e instanceof Error ? e.message : 'The cat could not check right now.');
        }
        finally {
            setBusy(false);
        }
    }
    const row = (t) => (_jsxs("li", { className: `theory${t.verdict ? ` ${t.verdict}` : ''}`, children: [_jsx("p", { className: "theory-text", children: t.body }), _jsxs("p", { className: "theory-meta", children: ["Written at chapter ", numberOf.get(t.chapterId) ?? '?', " \u00B7 ", formatDate(t.createdAt), t.verdict && (_jsxs(_Fragment, { children: [' · ', _jsx("b", { children: t.verdict === 'right' ? 'Came true' : 'Wrong' }), t.settledChapter ? ` at chapter ${t.settledChapter}` : ''] }))] }), t.catSays && _jsxs("p", { className: "theory-cat", children: ["\u201C", t.catSays, "\u201D"] }), _jsxs("div", { className: "theory-actions", children: [t.verdict ? (_jsxs("button", { type: "button", className: "link small", onClick: () => void mark(t, undefined), children: [_jsx(RotateCcw, { size: 14 }), " Reopen"] })) : (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: "link small", onClick: () => void mark(t, 'right'), children: [_jsx(Check, { size: 14 }), " Came true"] }), _jsxs("button", { type: "button", className: "link small", onClick: () => void mark(t, 'wrong'), children: [_jsx(X, { size: 14 }), " Wrong"] })] })), _jsx("button", { type: "button", className: "link small", "aria-label": "Delete theory", onClick: () => void remove(t), children: _jsx(Trash2, { size: 14 }) })] })] }, t.id));
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: chapterId ? `chapter/${chapterId}` : `book/${bookId}`, title: book.title }), _jsxs("main", { className: "page theories-page", children: [_jsx(PageTitle, { title: "Theories", sub: settled.length ? `${right} of ${settled.length} came true` : 'Guess what happens next. The cat keeps score.' }), _jsxs("form", { className: "form theory-new", onSubmit: (e) => {
                            e.preventDefault();
                            void add();
                        }, children: [_jsxs("label", { children: ["Your theory", _jsx("textarea", { rows: 3, maxLength: 400, value: text, placeholder: "e.g. The kind mentor is hiding who he really is.", onChange: (e) => setText(e.target.value) })] }), _jsxs("div", { className: "row between", children: [_jsx("span", { className: "muted small", children: here ? `Sealed with chapter ${here.number}` : 'Add chapters to this book first' }), _jsx("button", { type: "submit", className: "pill-btn small", disabled: !text.trim() || !here, children: "Save theory" })] })] }), theories.length === 0 && _jsx(Empty, { title: "No theories yet", children: "Write a guess above. When the story answers it, mark it, or ask the cat." }), open.length > 0 && (_jsxs("section", { className: "theory-group", children: [_jsxs("div", { className: "section-head", children: [_jsx("h2", { children: "Open" }), _jsx("button", { type: "button", className: "btn ghost", disabled: busy, onClick: () => void check(), children: busy ? 'Checking…' : `Ask the cat to check ${open.length === 1 ? 'it' : `all ${open.length}`}` })] }), _jsx("p", { className: "muted small", children: "One short AI request for all of them, from the chapters you\u2019ve read only. Nothing runs unless you tap." }), status && (_jsx("p", { className: "small", role: "status", children: status })), _jsx("ul", { className: "theory-list", children: open.map(row) })] })), settled.length > 0 && (_jsxs("section", { className: "theory-group", children: [_jsxs("div", { className: "section-head", children: [_jsx("h2", { children: "Settled" }), _jsxs("span", { className: "muted small", children: [right, " came true \u00B7 ", settled.length - right, " wrong"] })] }), _jsx("ul", { className: "theory-list", children: settled.map(row) })] }))] })] }));
}
