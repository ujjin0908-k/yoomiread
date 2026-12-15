import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useRef, useState } from 'react';
import { Sheet } from '../components';
import { db } from '../db';
import { guessLanguage, newId, nextChapterNumber } from '../logic';
import { toPicture } from '../picture';
import { fetchCover } from '../import/cover';
import { chapterNumber, extractChapter, extractChapterLinks, failedReadReason, fetchPage, lockedChapter, findContentsChapter, findContentsLink, findNextLink, scriptOnlyReason } from '../import/web';
import { guessNumbers, inRange } from '../import/range';
import { webLink } from '../sources';
import { LinkGuide, LinkSites } from './LinkGuide';
/** Chapters are fetched one at a time with this pause between them, so the site is not hammered. */
const PAUSE_MS = 700;
const DEFAULT_BATCH = 20;
/** Failures in a row before a batch stops. */
const STOP_AFTER = 3;
function wait(ms, signal) {
    return new Promise((done) => {
        const timer = window.setTimeout(done, ms);
        signal.addEventListener('abort', () => {
            window.clearTimeout(timer);
            done();
        }, { once: true });
    });
}
/** Waits until the app is on screen again (it is straight away when it already is). */
function whenVisible(signal) {
    if (typeof document === 'undefined' || document.visibilityState !== 'hidden')
        return Promise.resolve();
    return new Promise((resolve) => {
        const done = () => {
            document.removeEventListener('visibilitychange', check);
            signal.removeEventListener('abort', done);
            resolve();
        };
        const check = () => {
            if (document.visibilityState !== 'hidden')
                done();
        };
        document.addEventListener('visibilitychange', check);
        signal.addEventListener('abort', done, { once: true });
    });
}
/** Reads one chapter: its text, its title and the page. Tries a second time after a short wait when the site hiccups. */
async function readChapter(url, signal) {
    for (let attempt = 0;; attempt++) {
        try {
            const page = await fetchPage(url);
            const { text, title } = extractChapter(page.html);
            if (!text && lockedChapter(page.html))
                throw new Error('locked on the site');
            if (!text)
                throw new Error('No story text was found.');
            return { text, title, html: page.html, url: page.url };
        }
        catch (e) {
            if (attempt >= 1 || signal.aborted || (e instanceof Error && e.message === 'locked on the site'))
                throw e;
            // A phone that put the app in the background drops its connections: try again once the app is back on screen.
            await whenVisible(signal);
            await wait(1500, signal);
        }
    }
}
const same = (a, b) => a.replace(/\s+/g, ' ').trim().toLowerCase() === b.replace(/\s+/g, ' ').trim().toLowerCase();
/**
 * Adds many chapters to a book from the novel's contents page: paste its link, tick the chapters, and they are
 * read one after another and saved on this phone. Chapters already in the book are shown as added.
 */
export function ChapterLinks({ book, chapters, initialLink, onClose, }) {
    const [link, setLink] = useState(initialLink ?? book.sources?.[0]?.url ?? '');
    const [found, setFound] = useState();
    const [picked, setPicked] = useState(new Set());
    const [stray, setStray] = useState();
    const [removeStray, setRemoveStray] = useState(true);
    const [status, setStatus] = useState('');
    const [error, setError] = useState('');
    const [running, setRunning] = useState(false);
    // "From chapter … to …": starts after the last chapter in the book, so a book imported up to 520 offers 521 on.
    const [from, setFrom] = useState(() => String(nextChapterNumber(chapters)));
    const [to, setTo] = useState('');
    const [summary, setSummary] = useState('');
    const stop = useRef();
    const started = useRef(false);
    // The contents page as read, kept so its cover picture can be taken when chapters are added.
    const contents = useRef();
    // What is in the book already, by address and by title (a chapter pasted earlier has no address).
    const have = (l) => chapters.some((c) => c.url === l.url || same(c.title, l.title));
    // Chapters the site marks as locked (they must be bought there) are not ticked for you: they would only fail.
    const toTick = (l) => !have(l) && !/\(Locked\)/.test(l.title);
    async function find(raw) {
        setError('');
        setSummary('');
        const url = webLink(raw);
        if (!url)
            return setError('Paste a web address that starts with https://');
        const blocked = scriptOnlyReason(url);
        if (blocked)
            return setError(blocked);
        setStatus('Reading the contents page…');
        try {
            let page = await fetchPage(url);
            let links = extractChapterLinks(page.html, page.url);
            if (!links.length) {
                // A single chapter was pasted: if the page says where its novel's contents page is, go there.
                const up = findContentsLink(page.html, page.url);
                if (up) {
                    page = await fetchPage(up);
                    links = extractChapterLinks(page.html, page.url);
                }
            }
            if (!links.length) {
                // A chapter whose novel page could not be found, but which links to the next chapter: start from it, and
                // "Read on" follows the Next links from there.
                const pasted = await fetchPage(url);
                const chapter = extractChapter(pasted.html);
                if (chapter.text && findNextLink(pasted.html, pasted.url)) {
                    page = pasted;
                    links = [{ title: chapter.title, url: pasted.url }];
                }
            }
            if (!links.length)
                throw new Error("No chapter links were found on that page. Paste the novel's contents page, the one that lists all its chapters.");
            contents.current = { html: page.html, url: page.url };
            setLink(page.url);
            setFound(links);
            setPicked(new Set(links.filter(toTick).slice(0, DEFAULT_BATCH).map((l) => l.url)));
            // The contents page itself may have been saved as a "chapter" by an earlier import.
            const rows = await Promise.all(chapters.map(async (c) => ({ id: c.id, url: c.url, title: c.title, text: (await db.texts.get(c.id))?.text ?? '' })));
            const id = findContentsChapter(rows, links, extractChapter(page.html));
            setStray(chapters.find((c) => c.id === id));
        }
        catch (e) {
            setError(failedReadReason(url) ?? (e instanceof Error ? e.message : 'Could not read that page.'));
        }
        finally {
            setStatus('');
        }
    }
    useEffect(() => {
        if (initialLink && !started.current) {
            started.current = true;
            void find(initialLink);
        }
        return () => stop.current?.abort();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    async function add() {
        const todo = (found ?? []).filter((l) => picked.has(l.url) && !have(l));
        if (!todo.length)
            return;
        setRunning(true);
        setError('');
        setSummary('');
        const controller = new AbortController();
        stop.current = controller;
        // Keeps the screen on while it reads: a phone that falls asleep stops the page.
        const awake = await navigator.wakeLock?.request('screen').catch(() => undefined);
        let added = 0;
        const failed = [];
        // Several failures in a row mean the connection is gone, not that those chapters are bad: stop instead of failing
        // every chapter left, so the reader can try again in one tap.
        let inARow = 0;
        let gaveUp = false;
        let lastText = '';
        try {
            if (stray && removeStray) {
                await db.deleteChapter(stray.id);
                setStray(undefined);
            }
            let existing = (await db.chapters.where('bookId').equals(book.id).toArray());
            for (let i = 0; i < todo.length && !controller.signal.aborted; i++) {
                const l = todo[i];
                setStatus(`Reading ${i + 1} of ${todo.length}: ${l.title}`);
                try {
                    const { text } = await readChapter(l.url, controller.signal);
                    const n = numbers[(found ?? []).indexOf(l)] ?? chapterNumber(l.title);
                    const taken = new Set(existing.map((c) => c.number));
                    const row = {
                        id: newId(),
                        bookId: book.id,
                        number: n !== undefined && !taken.has(n) ? n : nextChapterNumber(existing),
                        title: l.title,
                        url: l.url,
                        read: false,
                        createdAt: Date.now(),
                    };
                    // Saved as it arrives, so stopping (or the phone sleeping) never loses what is done.
                    await db.addChapters([{ chapter: row, text }]);
                    existing = [...existing, row];
                    lastText = text;
                    added++;
                    setPicked((p) => {
                        const next = new Set(p);
                        next.delete(l.url);
                        return next;
                    });
                    inARow = 0;
                }
                catch (e) {
                    if (controller.signal.aborted)
                        break;
                    failed.push(`${l.title} (${e instanceof Error ? e.message : 'failed'})`);
                    if (++inARow >= STOP_AFTER) {
                        gaveUp = true;
                        break;
                    }
                }
                if (i < todo.length - 1)
                    await wait(PAUSE_MS, controller.signal);
            }
            // Remember the contents page on the book, so next time the link is already there.
            const sources = book.sources ?? [];
            const change = { updatedAt: Date.now() };
            if (link && !sources.some((s) => s.url === link))
                change.sources = [...sources, { name: new URL(link).hostname.replace(/^www\./, ''), url: link }];
            if (book.language === 'other' && lastText)
                change.language = guessLanguage(lastText);
            // A book without a cover takes the novel's own, once, and never replaces one chosen by hand.
            if (!book.cover && contents.current) {
                const cover = await fetchCover(contents.current.html, contents.current.url).catch(() => undefined);
                if (cover)
                    change.cover = await toPicture(cover);
            }
            await db.books.update(book.id, change);
        }
        finally {
            await awake?.release().catch(() => { });
            const parts = [`Added ${added} ${added === 1 ? 'chapter' : 'chapters'}.`];
            if (controller.signal.aborted)
                parts.push('Stopped.');
            if (gaveUp) {
                parts.push(`Stopped after ${STOP_AFTER} chapters in a row could not be read (${failed[failed.length - 1]?.replace(/^.*\((.*)\)$/, '$1').replace(/\.$/, '').toLowerCase() ?? 'failed'}). This is usually the connection, or the app going to the background. Keep YoomiRead open on the screen and tap Add to carry on: the chapters not read yet are still ticked.`);
            }
            else if (failed.length)
                parts.push(`Not read: ${failed.join('; ')}. They are still ticked, so tap Add again to try them.`);
            setSummary(parts.join(' '));
            setStatus('');
            setRunning(false);
        }
    }
    /**
     * Some sites do not list every chapter on the novel's page (awanderingpotato.com lists the first few). From the
     * book's last chapter on this site (or the last one listed), each chapter's own "Next" link is followed, up to
     * DEFAULT_BATCH new chapters, and each is saved as it arrives.
     */
    async function readOn() {
        const host = (u) => {
            try {
                return new URL(u).hostname;
            }
            catch {
                return '';
            }
        };
        const site = host(link);
        const own = chapters.filter((c) => c.url && host(c.url) === site).sort((a, b) => a.number - b.number || a.createdAt - b.createdAt);
        const startUrl = own[own.length - 1]?.url ?? found?.[found.length - 1]?.url;
        if (!startUrl)
            return;
        setRunning(true);
        setError('');
        setSummary('');
        const controller = new AbortController();
        stop.current = controller;
        const awake = await navigator.wakeLock?.request('screen').catch(() => undefined);
        let added = 0;
        let end = '';
        try {
            let existing = (await db.chapters.where('bookId').equals(book.id).toArray());
            const seen = new Set(existing.map((c) => c.url).filter(Boolean));
            const save = async (page) => {
                const n = chapterNumber(page.title);
                const taken = new Set(existing.map((c) => c.number));
                const row = {
                    id: newId(),
                    bookId: book.id,
                    number: n !== undefined && !taken.has(n) ? n : nextChapterNumber(existing),
                    title: page.title,
                    url: page.url,
                    read: false,
                    createdAt: Date.now(),
                };
                await db.addChapters([{ chapter: row, text: page.text }]);
                existing = [...existing, row];
                seen.add(page.url);
                added++;
            };
            setStatus('Reading the last chapter to find its Next link…');
            let page = await readChapter(startUrl, controller.signal);
            // The start is a listed chapter not in the book yet: it is added too.
            if (!seen.has(startUrl))
                await save(page);
            while (added < DEFAULT_BATCH && !controller.signal.aborted) {
                const next = findNextLink(page.html, page.url);
                if (!next || seen.has(next)) {
                    end = `“${page.title}” has no Next link to a new chapter: it is the latest one on the site.`;
                    break;
                }
                await wait(PAUSE_MS, controller.signal);
                if (controller.signal.aborted)
                    break;
                setStatus(`Reading on: ${added + 1} of up to ${DEFAULT_BATCH}`);
                page = await readChapter(next, controller.signal);
                await save(page);
            }
            if (added)
                await db.books.update(book.id, { updatedAt: Date.now() });
        }
        catch (e) {
            if (!controller.signal.aborted)
                end = `Stopped: ${e instanceof Error ? e.message : 'a chapter could not be read.'} Tap Read on to carry on.`;
        }
        finally {
            await awake?.release().catch(() => { });
            const parts = [`Added ${added} ${added === 1 ? 'chapter' : 'chapters'}.`];
            if (controller.signal.aborted)
                parts.push('Stopped.');
            if (end)
                parts.push(end);
            setSummary(parts.join(' '));
            setStatus('');
            setRunning(false);
        }
    }
    const list = found ?? [];
    const numbers = guessNumbers(list.map((l) => l.title));
    const added = list.filter(have).length;
    const pickRange = () => {
        const lo = from.trim() ? Number(from) : undefined;
        const hi = to.trim() ? Number(to) : undefined;
        setPicked(new Set(inRange(numbers, lo, hi).map((i) => list[i]).filter((l) => !have(l)).map((l) => l.url)));
    };
    const toAdd = list.filter((l) => picked.has(l.url) && !have(l)).length;
    return (_jsx(Sheet, { title: "Add chapters", locked: running, onClose: onClose, children: !found ? (_jsxs("form", { className: "form", onSubmit: (e) => {
                e.preventDefault();
                void find(link);
            }, children: [_jsx("p", { className: "muted small", children: "Chapters are read one after another and saved on this phone." }), _jsx(LinkGuide, {}), _jsxs("label", { children: ["Contents page link", _jsx("input", { inputMode: "url", autoCapitalize: "off", autoCorrect: "off", required: true, value: link, onChange: (e) => setLink(e.target.value) })] }), status && _jsx("p", { className: "small", children: status }), error && _jsx("p", { className: "warn small", children: error }), _jsx("button", { className: "btn primary", type: "submit", disabled: !link.trim() || !!status, children: "Find chapters" }), _jsx(LinkSites, {})] })) : (_jsxs("div", { className: "form", children: [_jsxs("p", { className: "small", children: [_jsxs("b", { children: [list.length, " chapters found"] }), added ? `, ${added} already in this book` : '', ". Chapters are read one at a time, with a short pause. Keep the app open while it works."] }), stray && (_jsxs("label", { className: "row small batch-stray", children: [_jsx("input", { type: "checkbox", className: "switch", checked: removeStray, disabled: running, onChange: (e) => setRemoveStray(e.target.checked) }), _jsxs("span", { children: ["Remove \u201C", stray.title, "\u201D: it is the contents page, saved as a chapter earlier."] })] })), _jsxs("div", { className: "filter-row", role: "group", "aria-label": "Choose chapters", children: [_jsxs("button", { type: "button", className: "filter-chip", disabled: running, onClick: () => setPicked(new Set(list.filter(toTick).slice(0, DEFAULT_BATCH).map((l) => l.url))), children: ["Next ", DEFAULT_BATCH] }), _jsx("button", { type: "button", className: "filter-chip", disabled: running, onClick: () => setPicked(new Set(list.filter(toTick).map((l) => l.url))), children: "All" }), _jsx("button", { type: "button", className: "filter-chip", disabled: running, onClick: () => setPicked(new Set()), children: "None" })] }), _jsxs("form", { className: "range-row", "aria-label": "Choose a range of chapters", onSubmit: (e) => {
                        e.preventDefault();
                        pickRange();
                    }, children: [_jsx("span", { className: "small", children: "From" }), _jsx("input", { type: "number", inputMode: "numeric", min: 1, "aria-label": "From chapter", value: from, disabled: running, onChange: (e) => setFrom(e.target.value) }), _jsx("span", { className: "small", children: "to" }), _jsx("input", { type: "number", inputMode: "numeric", min: 1, "aria-label": "To chapter", placeholder: list.length ? String(Math.max(...numbers)) : 'end', value: to, disabled: running, onChange: (e) => setTo(e.target.value) }), _jsx("button", { type: "submit", className: "filter-chip", disabled: running, children: "Tick these" })] }), _jsx("ul", { className: "batch-list", children: list.map((l) => {
                        const done = have(l);
                        const on = picked.has(l.url);
                        return (_jsxs("li", { children: [_jsx("button", { type: "button", className: `check${on || done ? ' on' : ''}`, disabled: done || running, "aria-pressed": on || done, "aria-label": `${done ? 'Already added: ' : on ? 'Unselect ' : 'Select '}${l.title}`, onClick: () => setPicked((p) => {
                                        const next = new Set(p);
                                        if (next.has(l.url))
                                            next.delete(l.url);
                                        else
                                            next.add(l.url);
                                        return next;
                                    }), children: on || done ? '✓' : '' }), _jsx("span", { className: done ? 'muted' : '', children: l.title })] }, l.url));
                    }) }), _jsxs("div", { className: "read-on", children: [_jsxs("p", { className: "small muted", children: ["Not every chapter listed? Read on follows each chapter's Next link from the last chapter in this book, ", DEFAULT_BATCH, " at a time."] }), _jsx("button", { type: "button", className: "filter-chip", disabled: running, onClick: () => void readOn(), children: "Read on by Next links" })] }), status && (_jsx("p", { className: "small", role: "status", children: status })), summary && (_jsx("p", { className: `small${summary.includes('Not read') ? ' warn' : ''}`, role: "status", children: summary })), error && _jsx("p", { className: "warn small", children: error }), running ? (_jsx("button", { type: "button", className: "btn wide", onClick: () => stop.current?.abort(), children: "Stop" })) : (_jsx("button", { type: "button", className: "pill-btn", disabled: !toAdd, onClick: () => void add(), children: _jsx("span", { children: toAdd ? `Add ${toAdd} ${toAdd === 1 ? 'chapter' : 'chapters'}` : 'Tick the chapters to add' }) }))] })) }));
}
