import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { htmlLangOf } from '../languages';
import { ChevronRight, Plus, Settings as Gear } from 'lucide-react';
import { useState } from 'react';
import { Book3D, Empty, Pocket, SampleButton, TabBar } from '../components';
import { backupDue, loadBackupState, snoozeBackup } from '../backupNow';
import { useBackupSave } from '../useBackupSave';
import { accountsAvailable, signedIn } from '../account';
import { hideKeepDataNote, keepDataNote } from '../keepData';
import { db } from '../db';
import { go, useLive, useOnline } from '../hooks';
import { bookProgress, computeStats, titleOf, continueChapter, estimateMinutes, formatDuration } from '../logic';
import { useMood } from '../mascot/useMood';
import { Wizard } from '../mascot/Wizard';
import { AddBook } from './AddBook';
import '../world/world.css';
/** `openAdd`: open the add-a-book sheet straight away (from the tour's "Add my own book"). */
export function Home({ openAdd = false } = {}) {
    const data = useLive(async () => {
        const books = await db.books.toArray();
        const chapters = await db.chapters.toArray();
        const sessions = await db.sessions.toArray();
        const lines = await db.notes.where('kind').equals('highlight').count();
        const byBook = new Map();
        for (const c of chapters) {
            const list = byBook.get(c.bookId);
            if (list)
                list.push(c);
            else
                byBook.set(c.bookId, [c]);
        }
        const keep = books.length
            ? await keepDataNote(async () => accountsAvailable && signedIn() && (await import('../syncRun')).syncOn())
            : { show: false, apple: false };
        return { books, byBook, sessions, lines, backup: await loadBackupState(), keep };
    }, [], 'home');
    const [adding, setAdding] = useState(openAdd);
    const [keepHidden, setKeepHidden] = useState(false);
    const backup = useBackupSave();
    const online = useOnline();
    const { mood } = useMood();
    const books = data?.books ?? [];
    const recent = [...books].sort((a, b) => (b.lastReadAt ?? b.updatedAt) - (a.lastReadAt ?? a.updatedAt));
    const current = recent.find((b) => b.shelf === 'reading');
    const others = recent.filter((b) => b !== current);
    // The strip of small facts that runs across the page. Only real numbers; nothing shows until there is one.
    const stats = data ? computeStats(data.books, data.sessions) : undefined;
    const facts = [];
    if (stats && stats.streak > 0)
        facts.push(`${stats.streak} day streak`);
    if (stats && stats.totalMs > 0)
        facts.push(`${formatDuration(stats.totalMs)} read`);
    if (data && data.lines > 0)
        facts.push(`${data.lines} ${data.lines === 1 ? 'line' : 'lines'} kept`);
    if (stats && stats.finishedThisYear > 0)
        facts.push(`${stats.finishedThisYear} finished in ${new Date().getFullYear()}`);
    if (!facts.length)
        facts.push('Read any world');
    // A weekly nudge to save a backup file: everything lives on this phone only.
    const firstBookAt = books.length ? Math.min(...books.map((b) => b.createdAt)) : undefined;
    const backupDays = data ? backupDue(data.backup, firstBookAt, Date.now()) : undefined;
    // Back after a few days away: an offer to be reminded where the story stood.
    const daysAway = current?.lastReadAt ? Math.floor((Date.now() - current.lastReadAt) / 86_400_000) : undefined;
    return (_jsxs(_Fragment, { children: [_jsxs("main", { className: "page tabs-page home", children: [_jsxs("header", { className: "home-top", children: [_jsx("span", { className: "brand", children: "YoomiRead" }), _jsx("a", { className: "round-btn", href: "#/settings", "aria-label": "Settings", children: _jsx(Gear, { size: 18 }) })] }), current ? (_jsxs("h1", { className: "loud", children: ["Keep", _jsx("span", { className: "slot", children: _jsxs("span", { className: "slot-reel", children: [_jsx("i", { children: "reading." }), _jsx("i", { "aria-hidden": "true", children: "dreaming." }), _jsx("i", { "aria-hidden": "true", children: "going." }), _jsx("i", { "aria-hidden": "true", children: "reading." })] }) })] })) : (_jsxs("h1", { className: "loud", children: ["Start", _jsx("span", { className: "slot", children: _jsx("i", { children: "something." }) })] })), !online && (_jsx("p", { className: "offline-note", role: "status", children: "Offline: your books are here. Translating needs internet." })), backupDays !== undefined && (_jsxs("div", { className: "backup-note glass", role: "status", children: [_jsxs("p", { children: [_jsx("b", { children: data.backup.lastAt ? `Last backup: ${backupDays} days ago.` : 'No backup yet.' }), " Your books live on this phone only."] }), _jsxs("div", { className: "row", children: [_jsx("button", { type: "button", className: "pill-btn small", disabled: backup.saving, onClick: () => void backup.save(), children: backup.saving ? 'Saving…' : 'Save a backup' }), _jsx("button", { type: "button", className: "link", onClick: () => void snoozeBackup(), children: "Later" })] })] })), data?.keep.show && !keepHidden && (_jsxs("div", { className: "backup-note glass", role: "status", children: [_jsxs("p", { children: [_jsx("b", { children: "Keep your books safe." }), ' ', data.keep.apple
                                        ? 'Safari can clear what a website saves after 7 days without a visit. Add YoomiRead to your Home Screen (Share, then Add to Home Screen)'
                                        : 'Your browser may clear what this site saves when space runs low. Install YoomiRead from the browser menu', accountsAvailable ? ', or turn on sync.' : ', and save a backup now and then.'] }), _jsx("div", { className: "row", children: _jsx("button", { type: "button", className: "link", onClick: () => {
                                        setKeepHidden(true);
                                        void hideKeepDataNote();
                                    }, children: "Got it" }) })] })), daysAway !== undefined && daysAway >= 3 && current && (_jsxs("a", { className: "recap-note glass", href: `#/world/${current.id}/recap`, children: [_jsx("img", { src: "/mascot/cat-idle.png", alt: "", width: 44, height: 44 }), _jsxs("span", { children: [_jsx("b", { children: "Previously on\u2026" }), _jsxs("small", { children: [daysAway, " days since ", titleOf(current), ". See where you were."] })] }), _jsx(ChevronRight, { size: 18 })] })), data && !books.length && (_jsxs("div", { className: "home-empty", children: [_jsx("img", { src: "/mascot/cat-closeup.gif", alt: "", width: 180, height: 180 }), _jsx(Empty, { title: "Your shelves are empty", children: "Import a PDF or ePub, write down a book you have read, or start with a free classic." }), _jsx(SampleButton, {})] })), current && _jsx(NowReading, { book: current, chapters: data.byBook.get(current.id) ?? [] }), data && books.length > 0 && (_jsx("div", { className: "ticker", "aria-label": facts.join(', '), children: _jsx("div", { className: "ticker-run", "aria-hidden": "true", children: [0, 1].map((half) => (_jsx("span", { children: [0, 1, 2, 3].flatMap((n) => facts.map((f) => _jsxs("b", { children: [f, " \u2726"] }, `${n}-${f}`))) }, half))) }) })), others.length > 0 && (_jsx(Pocket, { label: "The shelf", count: books.length, books: others, tint: "lilac", href: "#/library", children: _jsx("span", { className: "sticker pocket-sticker", children: _jsx(Wizard, { mood: mood ?? 'idle', size: 64 }) }) }))] }), _jsx("button", { type: "button", className: "fab", "aria-label": "Add book", onClick: () => setAdding(true), children: _jsx(Plus, { size: 22 }) }), _jsx(TabBar, { active: "" }), adding && _jsx(AddBook, { onClose: () => setAdding(false) })] }));
}
/** The book being read, as a 3D book, beside a glass card with how far along it is. */
function NowReading({ book, chapters }) {
    const next = continueChapter(book, chapters);
    const pct = Math.round(bookProgress(book, chapters) * 100);
    const left = next?.length ? estimateMinutes(next.length, book.language, next.position ?? 0) : undefined;
    // The ring is 264 units round; the part not yet read is left empty.
    const ring = 264;
    return (_jsxs("section", { className: "now", children: [_jsxs("a", { className: "now-book", href: `#/book/${book.id}`, "aria-label": `${book.title}: book page`, children: [_jsx(Book3D, { book: book }), _jsx("span", { className: "sticker star-sticker", "aria-hidden": "true", children: _jsx("svg", { viewBox: "0 0 24 24", width: "30", height: "30", children: _jsx("path", { d: "M12 1l3.2 6.9 7.5.9-5.5 5.2 1.4 7.5L12 17.8 5.4 21.5l1.4-7.5L1.3 8.8l7.5-.9z", fill: "#ffd23f" }) }) })] }), _jsxs("div", { className: "now-card glass", children: [_jsxs("div", { className: "now-pct", children: [_jsxs("svg", { viewBox: "0 0 100 100", width: "50", height: "50", role: "img", "aria-label": `${pct}% read`, children: [_jsx("circle", { className: "ring-track", cx: "50", cy: "50", r: "42" }), _jsx("circle", { className: "ring-fill", cx: "50", cy: "50", r: "42", strokeDasharray: ring, strokeDashoffset: ring - (ring * pct) / 100, transform: "rotate(-90 50 50)" })] }), _jsxs("span", { className: "now-num", "aria-hidden": "true", children: [pct, _jsx("small", { children: "%" })] })] }), _jsx("h3", { lang: htmlLangOf(book.language), children: book.title }), _jsx("span", { className: "muted small", children: next ? `${titleOf(next)}${left ? ` · ${left} min left` : ''}` : 'No chapters yet' }), _jsxs("button", { type: "button", className: "pill-btn", onClick: () => go(next ? `chapter/${next.id}` : `book/${book.id}`), children: [_jsx("span", { children: next ? 'Continue' : 'Open book' }), _jsx(ChevronRight, { size: 18 })] })] })] }));
}
