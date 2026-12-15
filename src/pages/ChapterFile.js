import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { FileUp } from 'lucide-react';
import { useState } from 'react';
import { Sheet } from '../components';
import { db } from '../db';
import { guessNumbers, inRange, placeNumbers, rangeLabel } from '../import/range';
import { newId, nextChapterNumber } from '../logic';
/**
 * Adds chapters from an ePub or PDF to a book that is already here, so they join its cast, places, links and
 * reading line instead of starting a new book. Pick the file, choose "from chapter … to …", and add.
 */
export function ChapterFile({ book, chapters, onClose }) {
    const [found, setFound] = useState();
    const [from, setFrom] = useState(() => String(nextChapterNumber(chapters)));
    const [to, setTo] = useState('');
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [done, setDone] = useState('');
    async function open(file) {
        setError('');
        setDone('');
        setFound(undefined);
        try {
            let drafts;
            if (/\.pdf$/i.test(file.name) || file.type === 'application/pdf') {
                setStatus('Opening the PDF…');
                const { importPdf } = await import('../import/pdf');
                const pdf = await importPdf(file, (page, pages) => setStatus(`Reading page ${page} of ${pages}…`));
                if (pdf.scanned)
                    throw new Error('This PDF is made of pictures, so it has no text to add.');
                drafts = pdf.chapters;
            }
            else {
                setStatus('Opening the ePub…');
                const { readEpub } = await import('../import/epub');
                drafts = readEpub(new Uint8Array(await file.arrayBuffer())).chapters;
            }
            drafts = drafts.filter((d) => d.text.trim());
            if (!drafts.length)
                throw new Error('No chapters with text were found in that file.');
            const numbers = guessNumbers(drafts.map((d) => d.title));
            setFound({ name: file.name, drafts, numbers });
        }
        catch (e) {
            console.error(e);
            setError(e instanceof Error && e.message ? e.message : 'Could not read that file.');
        }
        finally {
            setStatus('');
        }
    }
    const lo = from.trim() ? Number(from) : undefined;
    const hi = to.trim() ? Number(to) : undefined;
    const picked = found ? inRange(found.numbers, lo, hi) : [];
    async function add() {
        if (!found || !picked.length)
            return;
        setStatus(`Adding ${picked.length} chapters…`);
        setError('');
        try {
            const now = Date.now();
            const existing = (await db.chapters.where('bookId').equals(book.id).toArray());
            const numbers = placeNumbers(picked.map((i) => found.numbers[i]), existing.map((c) => c.number));
            const rows = picked.map((i, k) => {
                const d = found.drafts[i];
                const chapter = { id: newId(), bookId: book.id, number: numbers[k], title: d.title, url: d.url, read: false, createdAt: now + k };
                return { chapter, text: d.text };
            });
            await db.transaction('rw', db.books, db.chapters, db.texts, async () => {
                await db.addChapters(rows);
                await db.books.update(book.id, { updatedAt: now });
            });
            setDone(`Added ${rangeLabel(numbers)} to ${book.title}. The cast, places and glossary carry on as they are.`);
            setFound(undefined);
        }
        catch (e) {
            console.error(e);
            setError('Could not save the chapters. Nothing was added.');
        }
        finally {
            setStatus('');
        }
    }
    const first = picked.length ? found.drafts[picked[0]] : undefined;
    const last = picked.length ? found.drafts[picked[picked.length - 1]] : undefined;
    return (_jsx(Sheet, { title: "Chapters from a file", locked: !!status, onClose: onClose, children: _jsxs("div", { className: "form", children: [_jsxs("p", { className: "muted small", children: ["Add chapters from an ePub or PDF to ", _jsx("b", { children: book.title }), ". They join this book, so its cast, places, links and glossary are used for them too. The book has ", chapters.length, " chapters now."] }), !found && (_jsxs("label", { className: `pill-btn file-pick${status ? ' disabled' : ''}`, children: [_jsx(FileUp, { size: 18 }), _jsx("span", { children: status || 'Choose an ePub or PDF' }), _jsx("input", { type: "file", accept: "application/epub+zip,.epub,application/pdf,.pdf", disabled: !!status, onChange: (e) => {
                                const file = e.target.files?.[0];
                                e.target.value = '';
                                if (file)
                                    void open(file);
                            } })] })), found && (_jsxs(_Fragment, { children: [_jsxs("p", { className: "small", children: [_jsxs("b", { children: [found.drafts.length, " chapters"] }), " in ", found.name, " (", rangeLabel(found.numbers), ")."] }), _jsxs("div", { className: "range-row", role: "group", "aria-label": "Choose a range of chapters", children: [_jsx("span", { className: "small", children: "From" }), _jsx("input", { type: "number", inputMode: "numeric", min: 1, "aria-label": "From chapter", value: from, onChange: (e) => setFrom(e.target.value) }), _jsx("span", { className: "small", children: "to" }), _jsx("input", { type: "number", inputMode: "numeric", min: 1, "aria-label": "To chapter", placeholder: String(Math.max(...found.numbers)), value: to, onChange: (e) => setTo(e.target.value) })] }), first && last && (_jsxs("p", { className: "muted small", children: ["First: ", first.title, picked.length > 1 && (_jsxs(_Fragment, { children: [_jsx("br", {}), "Last: ", last.title] }))] })), !picked.length && _jsx("p", { className: "warn small", children: "No chapters in the file are in that range." }), _jsx("button", { type: "button", className: "pill-btn", disabled: !picked.length || !!status, onClick: () => void add(), children: _jsx("span", { children: status || (picked.length ? `Add ${picked.length} ${picked.length === 1 ? 'chapter' : 'chapters'}` : 'Choose a range') }) }), _jsx("button", { type: "button", className: "btn ghost wide", disabled: !!status, onClick: () => setFound(undefined), children: "Choose another file" })] })), done && (_jsx("p", { className: "small", role: "status", children: done })), error && _jsx("p", { className: "warn small", children: error })] }) }));
}
