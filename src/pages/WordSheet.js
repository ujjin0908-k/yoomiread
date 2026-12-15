import { jsxs as _jsxs, jsx as _jsx } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Sheet } from '../components';
import { db } from '../db';
import { newId } from '../logic';
import { lookup } from '../dictionary';
async function wikiSummary(word, lang) {
    const res = await fetch(`https://${lang}.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(word)}`);
    if (!res.ok)
        return undefined;
    const body = (await res.json());
    return body.extract || undefined;
}
/** A word tapped in the reader: its meaning from a dictionary and Wikipedia, and a way to keep it. */
export function WordSheet({ word, bookId, lang, onClose }) {
    const [defs, setDefs] = useState();
    const [wiki, setWiki] = useState();
    const [english, setEnglish] = useState('');
    const [saved, setSaved] = useState(false);
    useEffect(() => {
        let live = true;
        setDefs(undefined);
        setWiki(undefined);
        lookup(lang, word)
            .then((e) => live && setDefs(e ?? null))
            .catch(() => live && setDefs(null));
        wikiSummary(word, lang).then((w) => live && setWiki(w ?? '')).catch(() => live && setWiki(''));
        return () => {
            live = false;
        };
    }, [word, lang]);
    async function keep() {
        const now = Date.now();
        await db.glossary.add({
            id: newId(),
            bookId,
            original: word,
            english: english.trim(),
            kind: 'term',
            locked: false,
            status: 'ok',
            createdAt: now,
            updatedAt: now,
        });
        setSaved(true);
    }
    const wikiPage = `https://${lang}.wikipedia.org/wiki/${encodeURIComponent(word)}`;
    const mdbg = `https://www.mdbg.net/chinese/dictionary?page=worddict&wdrst=0&wdqb=${encodeURIComponent(word)}`;
    return (_jsx(Sheet, { title: word, onClose: onClose, children: _jsxs("div", { className: "form", children: [_jsxs("p", { className: "small muted", children: ["Dictionary", defs?.headword ? ` · ${defs.headword}` : '', defs?.pron ? ` · ${defs.pron}` : ''] }), defs === undefined && _jsx("p", { className: "small", children: "Looking up\u2026" }), defs === null && (_jsx("p", { className: "small", children: lang === 'es' ? 'No offline Spanish dictionary yet.' : lang === 'fr' ? 'No offline French dictionary yet.' : 'Not in the dictionary.' })), defs?.text.split('\n').map((line, i) => (_jsx("p", { className: "small", children: line }, i))), lang === 'zh' && (_jsx("a", { className: "btn ghost", href: mdbg, target: "_blank", rel: "noopener noreferrer", children: "Open in MDBG dictionary" })), lang === 'ja' && (_jsx("a", { className: "btn ghost", href: `https://jisho.org/search/${encodeURIComponent(word)}`, target: "_blank", rel: "noopener noreferrer", children: "Open in Jisho dictionary" })), lang === 'es' && (_jsx("a", { className: "btn ghost", href: `https://dle.rae.es/${encodeURIComponent(word)}`, target: "_blank", rel: "noopener noreferrer", children: "Open in the RAE dictionary" })), lang === 'fr' && (_jsx("a", { className: "btn ghost", href: `https://www.larousse.fr/dictionnaires/francais/${encodeURIComponent(word)}`, target: "_blank", rel: "noopener noreferrer", children: "Open in Larousse" })), lang === 'ko' && (_jsx("a", { className: "btn ghost", href: `https://en.dict.naver.com/#/search?query=${encodeURIComponent(word)}`, target: "_blank", rel: "noopener noreferrer", children: "Open in Naver dictionary" })), _jsx("p", { className: "small muted", children: "Wikipedia" }), wiki === undefined && _jsx("p", { className: "small", children: "Looking up\u2026" }), wiki === '' && _jsx("p", { className: "small", children: "No Wikipedia article found." }), wiki && _jsx("p", { className: "small", children: wiki }), _jsx("a", { className: "btn ghost", href: wikiPage, target: "_blank", rel: "noopener noreferrer", children: "Open on Wikipedia" }), _jsx("p", { className: "small muted", children: "Keep it in the glossary" }), saved ? (_jsx("p", { className: "small", children: "Saved to the glossary." })) : (_jsxs("form", { className: "form", onSubmit: (e) => {
                        e.preventDefault();
                        void keep();
                    }, children: [_jsxs("label", { children: ["English", _jsx("input", { value: english, onChange: (e) => setEnglish(e.target.value), required: true })] }), _jsx("button", { className: "btn primary", type: "submit", disabled: !english.trim(), children: "Add to glossary" })] }))] }) }));
}
/**
 * Kindle-style: the meaning of a selected word, shown at once above the selection bar (headword, pronunciation, first
 * sense). Tapping it opens the full sheet. Says nothing for a word the dictionary does not have.
 */
export function QuickDefinition({ word, lang, onMore }) {
    const [entry, setEntry] = useState();
    useEffect(() => {
        let live = true;
        setEntry(undefined);
        lookup(lang, word)
            .then((e) => live && setEntry(e ?? null))
            .catch(() => live && setEntry(null));
        return () => {
            live = false;
        };
    }, [word, lang]);
    if (!entry)
        return null;
    const first = entry.text.split('\n')[0];
    return (_jsxs("button", { type: "button", className: "quick-def", 
        // Keep the selection on iPhone while reading the card.
        onPointerDown: (e) => e.preventDefault(), onClick: onMore, "aria-label": `More about ${word}`, children: [_jsxs("span", { className: "quick-def-head", children: [_jsx("b", { children: entry.headword ?? word }), entry.pron && !entry.pron.startsWith('=') && _jsxs("span", { className: "muted", children: [" ", entry.pron] })] }), _jsx("span", { className: "quick-def-text", children: first }), _jsx("span", { className: "quick-def-more muted", children: "More" })] }));
}
