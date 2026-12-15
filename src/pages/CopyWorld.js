import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Copy } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Sheet } from '../components';
import { db } from '../db';
import { needsTranslation } from '../logic';
import { copyWorld, latestRecap, passageFrom, sameNovel, sampleFrom, worldSources } from '../world/copyWorld';
/**
 * "Copy the world" sheet: pick the book to copy from (the same novel first), check the style sample and the story so
 * far, and copy. The book copied from is only read.
 */
export function CopyWorld({ book, onClose }) {
    const [sources, setSources] = useState();
    const [fromId, setFromId] = useState('');
    const [chinese, setChinese] = useState(needsTranslation(book));
    const [sample, setSample] = useState('');
    const [sampleChapter, setSampleChapter] = useState();
    const [story, setStory] = useState('');
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const [done, setDone] = useState();
    useEffect(() => {
        void worldSources(book).then((list) => {
            setSources(list);
            if (list[0])
                setFromId(list[0].book.id);
        });
    }, [book]);
    // A fresh suggestion for the sample and the story so far whenever the book to copy from changes.
    useEffect(() => {
        if (!fromId)
            return;
        let live = true;
        void Promise.all([sampleFrom(fromId), latestRecap(fromId)]).then(([s, recap]) => {
            if (!live)
                return;
            setSample(book.style?.sample || s.text);
            setSampleChapter(book.style?.sample ? undefined : s.chapter);
            setStory(book.storySoFar || recap || '');
        });
        return () => {
            live = false;
        };
    }, [fromId, book.style?.sample, book.storySoFar]);
    async function anotherPassage() {
        const chapters = (await db.chapters.where('bookId').equals(fromId).toArray());
        const withText = chapters.filter((c) => c.length && c.length > 2000);
        for (let tries = 0; tries < 8 && withText.length; tries++) {
            const c = withText[Math.floor(Math.random() * withText.length)];
            const text = (await db.texts.get(c.id))?.text ?? '';
            const passage = passageFrom(text);
            if (passage.length > 300) {
                setSample(passage);
                setSampleChapter(c);
                return;
            }
        }
    }
    async function copy() {
        setBusy('Copying…');
        setError('');
        try {
            setDone(await copyWorld(fromId, book.id, { sample, storySoFar: story, chinese }));
        }
        catch (e) {
            console.error(e);
            setError(e instanceof Error ? e.message : 'Could not copy the world.');
        }
        finally {
            setBusy('');
        }
    }
    const from = sources?.find((s) => s.book.id === fromId);
    return (_jsx(Sheet, { title: "Copy the world", locked: !!busy, onClose: onClose, children: _jsx("div", { className: "form", children: done ? (_jsxs(_Fragment, { children: [_jsxs("p", { className: "small", role: "status", children: [_jsx("b", { children: "Done." }), " ", done.names, " names copied", done.matched ? ` (${done.matched} were here already)` : '', ", ", done.links, " links and ", done.events, " events.", chinese ? ` ${done.chinese} names got their Chinese from the guide, and the guide added ${done.fromGuide} more.` : ''] }), _jsxs("p", { className: "muted small", children: [from?.book.title, " was not changed. The style sample and the story so far are saved with this book; change them later in this book's details."] }), _jsx("button", { type: "button", className: "pill-btn", onClick: onClose, children: _jsx("span", { children: "Close" }) })] })) : sources === undefined ? (_jsx("p", { className: "muted small", children: "Looking for books with a world\u2026" })) : !sources.length ? (_jsx("p", { className: "muted small", children: "No other book here has a glossary to copy." })) : (_jsxs(_Fragment, { children: [_jsxs("p", { className: "muted small", children: ["The cast, places, gods, groups, terms, links, events and pictures of another book are copied into ", _jsx("b", { children: book.title }), ". The other book stays as it is."] }), _jsxs("label", { children: ["Copy from", _jsx("select", { value: fromId, disabled: !!busy, onChange: (e) => setFromId(e.target.value), children: sources.map((s) => (_jsxs("option", { value: s.book.id, children: [s.book.title, " \u00B7 ", s.names, " names", sameNovel(book, s.book) ? ' · same novel' : ''] }, s.book.id))) })] }), _jsxs("label", { className: "row small", children: [_jsx("input", { type: "checkbox", className: "switch", checked: chinese, disabled: !!busy, onChange: (e) => setChinese(e.target.checked) }), _jsx("span", { children: "Add the Chinese names from the book's guide, so the translator finds them in the Chinese text" })] }), _jsxs("label", { children: ["Style sample", ' ', _jsxs("span", { className: "muted small", children: ["(the translator matches its rhythm and words", sampleChapter ? `; from ${sampleChapter.title}` : '', ")"] }), _jsx("textarea", { rows: 7, value: sample, disabled: !!busy, onChange: (e) => setSample(e.target.value) })] }), _jsx("button", { type: "button", className: "btn ghost wide", disabled: !!busy || !fromId, onClick: () => void anotherPassage(), children: "Take another passage" }), _jsxs("label", { children: ["The story so far ", _jsx("span", { className: "muted small", children: "(before this book's first chapter; used until a translated chapter has its own)" }), _jsx("textarea", { rows: 5, value: story, disabled: !!busy, placeholder: "Optional: a few lines on where the story stands.", onChange: (e) => setStory(e.target.value) })] }), !story && (_jsxs("p", { className: "muted small", children: ["Tip: on ", from?.book.title ?? 'the other book', ", The world \u2192 Recap \u2192 Ask the cat (Longer) writes one; it is picked up here next time."] })), error && _jsx("p", { className: "warn small", children: error }), _jsxs("button", { type: "button", className: "pill-btn", disabled: !!busy || !fromId, onClick: () => void copy(), children: [_jsx(Copy, { size: 18 }), _jsx("span", { children: busy || 'Copy the world' })] })] })) }) }));
}
