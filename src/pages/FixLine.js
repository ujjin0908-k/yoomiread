import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { db } from '../db';
import { useLive } from '../hooks';
import { LANGUAGES, sourceOf } from '../languages';
import { Search } from 'lucide-react';
import { useRef, useState } from 'react';
import { Sheet } from '../components';
import { askOriginal, pairAt, saveFix } from '../translate/fixLine';
/**
 * "Check the original": shows the Chinese paragraph behind a selected English line, finds the exact words (one small
 * call, or select them by hand), and fixes them in this chapter and in the glossary for later chapters.
 */
export function FixLine({ bookId, chapterId, original, english, selection, onClose, }) {
    const pair = pairAt(original, english, selection.start);
    const book = useLive(() => db.books.get(bookId), [bookId]);
    const src = sourceOf(book) ?? LANGUAGES.zh;
    const [answer, setAnswer] = useState();
    const [zh, setZh] = useState('');
    const [better, setBetter] = useState('');
    const [note, setNote] = useState('');
    const [kind, setKind] = useState('term');
    const [here, setHere] = useState(true);
    const [later, setLater] = useState(true);
    const [busy, setBusy] = useState('');
    const [error, setError] = useState('');
    const zhRef = useRef(null);
    async function find() {
        if (!pair)
            return;
        setBusy('Looking…');
        setError('');
        try {
            const a = await askOriginal(bookId, pair, selection.quote);
            setAnswer(a);
            setZh(a.original);
            setBetter(a.suggestion ?? '');
            setNote([a.literal && `Literally “${a.literal}”`, a.meaning].filter(Boolean).join('. '));
            setKind(a.kind ?? 'term');
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Could not ask.');
        }
        finally {
            setBusy('');
        }
    }
    function useSelected() {
        const sel = window.getSelection();
        const text = sel?.toString().trim();
        if (text && zhRef.current && sel && sel.rangeCount && zhRef.current.contains(sel.getRangeAt(0).commonAncestorContainer)) {
            setZh(text);
            setError('');
        }
        else {
            setError(`Select the ${src.name} words in the paragraph above first (press and hold, then drag).`);
        }
    }
    async function save() {
        setBusy('Saving…');
        try {
            await saveFix({
                chapterId,
                bookId,
                start: selection.start,
                end: selection.end,
                replacement: here && better.trim() ? better.trim() : undefined,
                entry: later && zh.trim() && better.trim() ? { original: zh, english: better, note, kind } : undefined,
            });
            onClose();
        }
        catch (e) {
            console.error(e);
            setError('Could not save the fix.');
            setBusy('');
        }
    }
    // The selected words in bold inside their English paragraph.
    const at = pair ? pair.english.indexOf(selection.quote) : -1;
    return (_jsx(Sheet, { title: "Check the original", locked: !!busy, onClose: onClose, children: _jsx("div", { className: "form fix-line", children: !pair ? (_jsx("p", { className: "muted small", children: "This chapter has no original text to compare with." })) : (_jsxs(_Fragment, { children: [_jsx("p", { className: "small fix-en", children: at >= 0 ? (_jsxs(_Fragment, { children: [pair.english.slice(0, at), _jsx("mark", { children: selection.quote }), pair.english.slice(at + selection.quote.length)] })) : (pair.english) }), _jsx("p", { className: "fix-zh", lang: src.htmlLang, ref: zhRef, children: zh && pair.original.includes(zh) ? (_jsxs(_Fragment, { children: [pair.original.slice(0, pair.original.indexOf(zh)), _jsx("mark", { children: zh }), pair.original.slice(pair.original.indexOf(zh) + zh.length)] })) : (pair.original) }), !pair.exact && _jsx("p", { className: "muted small", children: "The two versions have a different number of paragraphs, so this may be the line before or after." }), !answer && (_jsxs("div", { className: "row-2", children: [_jsxs("button", { type: "button", className: "pill-btn", disabled: !!busy, onClick: () => void find(), children: [_jsx(Search, { size: 16 }), _jsx("span", { children: busy || `Find the ${src.name}` })] }), _jsx("button", { type: "button", className: "btn ghost", disabled: !!busy, onPointerDown: (e) => e.preventDefault(), onClick: useSelected, children: "Use my selection" })] })), answer?.meaning && (_jsxs("p", { className: "small", children: [_jsx("b", { lang: src.htmlLang, children: answer.original }), answer.literal ? ` (literally “${answer.literal}”)` : '', ": ", answer.meaning] })), _jsxs("div", { className: "row-2", children: [_jsxs("label", { children: [src.name, _jsx("input", { lang: src.htmlLang, value: zh, disabled: !!busy, onChange: (e) => setZh(e.target.value) })] }), _jsxs("label", { children: ["English instead", _jsx("input", { value: better, disabled: !!busy, placeholder: selection.quote, onChange: (e) => setBetter(e.target.value) })] })] }), _jsxs("label", { children: ["Note ", _jsx("span", { className: "muted small", children: "(goes to the translator with the name)" }), _jsx("input", { value: note, disabled: !!busy, onChange: (e) => setNote(e.target.value) })] }), _jsxs("label", { className: "row small", children: [_jsx("input", { type: "checkbox", className: "switch", checked: here, disabled: !!busy, onChange: (e) => setHere(e.target.checked) }), _jsxs("span", { children: ["Change \u201C", selection.quote.slice(0, 30), "\u201D in this chapter now"] })] }), _jsxs("label", { className: "row small", children: [_jsx("input", { type: "checkbox", className: "switch", checked: later, disabled: !!busy, onChange: (e) => setLater(e.target.checked) }), _jsx("span", { children: "Add to the glossary, so later chapters use it" })] }), error && _jsx("p", { className: "warn small", children: error }), _jsx("button", { type: "button", className: "pill-btn", disabled: !!busy || !better.trim() || (!here && !(later && zh.trim())), onClick: () => void save(), children: _jsx("span", { children: busy === 'Saving…' ? busy : 'Save the fix' }) })] })) }) }));
}
