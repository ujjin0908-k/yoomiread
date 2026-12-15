import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { genreOf, kindLabel } from '../genres';
import { ChevronLeft, Eye, EyeOff, Maximize2, Pause, Play, Search, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { NeedAI, Sheet } from '../components';
import { db } from '../db';
import { go, useLive } from '../hooks';
import { motionOk } from '../motion';
import { usePictureUrl } from '../picture';
import { chapterBefore } from '../trail';
import { formatCost } from '../translate/prompt';
import { chaptersToSearch, readingTexts, searchCost, searchPlan, searchStory } from '../translate/profiles';
import { aiReady, loadSettings, modelFor } from '../translate/run';
import { toneOf } from '../world/graph';
import { loadWorldData, worldOf, worldSignature } from '../world/load';
import { PeopleWeb } from '../world/PeopleWeb';
import { PlacesMap } from '../world/PlacesMap';
import { Recap } from '../world/Recap';
import { Timeline } from '../world/Timeline';
import { GlossaryCard } from './GlossaryCard';
import { initials } from './Glossary';
import '../world/world.css';
const TABS = [
    { id: 'people', label: 'People' },
    { id: 'places', label: 'Places' },
    { id: 'timeline', label: 'Timeline' },
    { id: 'recap', label: 'Recap' },
];
const TONES = [
    { id: 'bond', label: 'Bonds' },
    { id: 'faith', label: 'Faith' },
    { id: 'conflict', label: 'Conflict' },
];
export function WorldPage({ bookId, tab: firstTab }) {
    // A failed load is shown, not left as an empty page (an error inside a live query is otherwise only logged).
    const loaded = useLive(async () => {
        try {
            return (await loadWorldData(bookId)) ?? null;
        }
        catch (e) {
            return { failed: e instanceof Error ? e.message : String(e) };
        }
    }, [bookId], 'world');
    const failed = loaded && 'failed' in loaded ? loaded.failed : undefined;
    const fresh = loaded && 'failed' in loaded ? undefined : loaded;
    // The same data object is kept until something the world shows really changes: saving a reading spot elsewhere
    // must not lay the web out again.
    const kept = useRef();
    if (fresh && kept.current?.sig !== worldSignature(fresh))
        kept.current = { sig: worldSignature(fresh), data: fresh };
    const data = fresh && kept.current ? kept.current.data : fresh;
    const [tab, setTab] = useState(TABS.some((t) => t.id === firstTab) ? firstTab : 'people');
    // The chapter the slider is on; undefined means "now" (my reading line).
    const [at, setAt] = useState();
    const [selected, setSelected] = useState();
    const [tones, setTones] = useState(() => new Set(['bond', 'faith', 'conflict', 'other']));
    const [refit, setRefit] = useState(0);
    const [searching, setSearching] = useState(false);
    const [menu, setMenu] = useState(false);
    const [detail, setDetail] = useState();
    // The stage fills the screen and must not scroll or bounce under a finger.
    useEffect(() => {
        document.body.dataset.world = tab;
        return () => {
            delete document.body.dataset.world;
        };
    }, [tab]);
    const full = useMemo(() => (data ? worldOf(data) : undefined), [data]);
    const world = useMemo(() => (data ? worldOf(data, at) : undefined), [data, at]);
    if (failed !== undefined || data === undefined) {
        // While the story is scanned for names (a few seconds the first time on a long book), or when that went wrong.
        return (_jsxs("main", { className: "world world-missing", children: [_jsx("a", { className: "round-btn", href: `#/book/${bookId}`, "aria-label": "Back", children: _jsx(ChevronLeft, { size: 20 }) }), failed !== undefined ? (_jsxs(_Fragment, { children: [_jsx("p", { children: "The world could not be opened." }), _jsx("p", { className: "world-error", children: failed })] })) : (_jsx("p", { className: "world-opening", children: "Opening the world\u2026" }))] }));
    }
    if (data === null || !full || !world) {
        return (_jsxs("main", { className: "world world-missing", children: [_jsx("a", { className: "round-btn", href: "#/library", "aria-label": "Back", children: _jsx(ChevronLeft, { size: 20 }) }), _jsx("p", { children: "This book is no longer here." })] }));
    }
    const back = chapterBefore(data.chapters.map((c) => c.id));
    const line = world.line;
    const entry = selected ? world.entries.find((e) => e.id === selected) : undefined;
    const staged = tab === 'people' || tab === 'places';
    const open = (id, where) => {
        setTab(where);
        setSelected(id);
    };
    return (_jsxs("main", { className: `world world-${tab}`, children: [tab === 'people' && _jsx(PeopleWeb, { full: full, world: world, selected: selected, onSelect: setSelected, tones: tones, refit: refit }), tab === 'places' && _jsx(PlacesMap, { full: full, world: world, selected: selected, onSelect: setSelected, refit: refit }), _jsxs("header", { className: "world-top", children: [_jsx("a", { className: "round-btn", href: back ? `#/chapter/${back}` : `#/book/${bookId}`, "aria-label": "Back", children: _jsx(ChevronLeft, { size: 20 }) }), _jsxs("div", { className: "world-title", children: [_jsxs("h1", { children: ["The world", _jsx("i", { className: "dot", children: "." })] }), _jsx("p", { children: data.book.title })] }), _jsx("button", { type: "button", className: "round-btn", "aria-label": "Spoilers and the story scan", onClick: () => setMenu(true), children: data.book.worldSpoilers ? _jsx(Eye, { size: 18 }) : _jsx(EyeOff, { size: 18 }) })] }), _jsx("nav", { className: "world-tabs", "aria-label": "Parts of the world", children: TABS.map((t) => (_jsx("button", { type: "button", className: t.id === tab ? 'on' : '', "aria-pressed": t.id === tab, onClick: () => {
                        setTab(t.id);
                        setSelected(undefined);
                    }, children: t.label }, t.id))) }), staged && (_jsxs("div", { className: "world-tools", children: [tab === 'people' &&
                        TONES.map((t) => (_jsxs("button", { type: "button", className: `world-tone tone-${t.id}${tones.has(t.id) ? ' on' : ''}`, "aria-pressed": tones.has(t.id), onClick: () => {
                                const next = new Set(tones);
                                if (next.has(t.id))
                                    next.delete(t.id);
                                else
                                    next.add(t.id);
                                setTones(next);
                            }, children: [_jsx("i", {}), t.label] }, t.id))), _jsx("span", { className: "world-tools-gap" }), _jsx("button", { type: "button", className: "world-tool", "aria-label": "Find a name", onClick: () => setSearching(true), children: _jsx(Search, { size: 16 }) }), _jsx("button", { type: "button", className: "world-tool", "aria-label": "Show everything", onClick: () => setRefit((n) => n + 1), children: _jsx(Maximize2, { size: 16 }) })] })), tab === 'people' && !world.entries.some((e) => e.kind === 'person') && (_jsxs("div", { className: "world-empty floating", children: [_jsx("h2", { children: "No one yet" }), _jsx("p", { children: "People appear here from the chapter the story first names them. Fill the cast from the book guide, or with \u201CNew in the story\u201D." })] })), tab === 'places' && !world.entries.some((e) => e.kind === 'place') && (_jsxs("div", { className: "world-empty floating", children: [_jsx("h2", { children: "Uncharted" }), _jsx("p", { children: "Places appear on the map from the chapter the story first reaches them. Add places to the glossary to chart them." })] })), tab === 'timeline' && _jsx(Timeline, { data: data, world: full, onOpen: open }), tab === 'recap' && _jsx(Recap, { data: data, world: full, onOpen: open }), staged && entry && _jsx(EntryCard, { entry: entry, genre: genreOf(data.book), world: world, tab: tab, onClose: () => setSelected(undefined), onHop: setSelected, onDetail: () => setDetail(entry), onOpen: open }), staged && _jsx(Scrubber, { reached: data.reached, line: line, at: at, setAt: setAt, world: world, tab: tab, lifted: !!entry }), searching && (_jsx(FindSheet, { world: world, kinds: tab === 'places' ? ['place'] : ['person', 'god', 'group'], onClose: () => setSearching(false), onPick: (id) => {
                    setSearching(false);
                    setSelected(id);
                } })), menu && _jsx(SpoilerSheet, { data: data, onClose: () => setMenu(false) }), detail && _jsx(GlossaryCard, { entry: detail, onClose: () => setDetail(undefined) })] }));
}
/** A face for the cards: the picture, or initials on a quiet ground. */
export function Face({ entry, size = 44 }) {
    const url = usePictureUrl(entry.picture, entry.id);
    return url ? (_jsx("img", { className: "world-face", src: url, alt: "", width: size, height: size })) : (_jsx("span", { className: `world-face world-face-${entry.kind}`, style: { width: size, height: size, fontSize: size * 0.36 }, "aria-hidden": "true", children: entry.kind === 'person' ? initials(entry.english) : { god: '✦', group: '⚑', term: '◆', place: '⌂' }[entry.kind] }));
}
/** The card for the name that is selected: who or what it is at this chapter, and its links, each one a hop away. */
function EntryCard({ entry, genre, world, tab, onClose, onHop, onDetail, onOpen, }) {
    const byId = new Map(world.entries.map((e) => [e.id, e]));
    const links = world.pairs
        .filter((p) => p.from === entry.id || p.to === entry.id)
        .map((p) => ({ pair: p, other: byId.get(p.from === entry.id ? p.to : p.from), out: p.from === entry.id }))
        .filter((l) => l.other)
        .sort((a, b) => (b.pair.current.chapter ?? 0) - (a.pair.current.chapter ?? 0));
    const lead = entry.profile?.line ?? entry.profile?.about[0]?.text ?? entry.profile?.status?.[0]?.text;
    const events = world.events.filter((e) => e.where === entry.id || e.who?.includes(entry.id));
    return (_jsxs("section", { className: "lb-card", "aria-label": entry.english, children: [_jsxs("header", { children: [_jsx(Face, { entry: entry, size: 52 }), _jsxs("div", { className: "lb-card-name", children: [_jsx("h2", { children: entry.english }), _jsxs("p", { children: [_jsx("span", { className: "chip", children: entry.role === 'main' ? 'Main' : kindLabel(genre, entry.kind) }), entry.firstChapter !== undefined && _jsxs("span", { className: "world-since", children: ["since Ch. ", entry.firstChapter] })] })] }), _jsx("button", { type: "button", className: "round-btn plain", "aria-label": "Close", onClick: onClose, children: _jsx(X, { size: 18 }) })] }), _jsxs("div", { className: "lb-card-body", children: [lead && _jsx("p", { className: "world-lead", children: lead }), links.length > 0 && (_jsx("ul", { className: "world-links", children: links.map(({ pair, other, out }) => (_jsx("li", { children: _jsxs("button", { type: "button", onClick: () => (other.kind === 'place' && tab === 'people' ? onOpen(other.id, 'places') : other.kind !== 'place' && tab === 'places' ? onOpen(other.id, 'people') : onHop(other.id)), children: [_jsx("i", { className: `tone-${toneOf(pair.current.label)}` }), _jsxs("span", { children: [out ? (_jsxs(_Fragment, { children: [pair.current.label, " ", _jsx("b", { children: other.english })] })) : (_jsxs(_Fragment, { children: [_jsx("b", { children: other.english }), " \u00B7 ", pair.current.label] })), pair.history.length > 0 && _jsxs("em", { children: [" (was: ", pair.history.map((h) => h.label).join(', '), ")"] })] }), _jsx("small", { children: pair.current.chapter ? `Ch. ${pair.current.chapter}` : pair.current.mine ? 'yours' : 'guide' })] }) }, `${pair.from}>${pair.to}`))) })), events.length > 0 && (_jsxs("p", { className: "lb-card-events", children: [events.length, " ", events.length === 1 ? 'event' : 'events', tab === 'places' ? ' here' : '', ": ", events.slice(-3).map((e) => `Ch. ${e.chapter ?? '?'}`).join(', '), events.length > 3 ? '…' : ''] })), !lead && !links.length && (_jsxs("p", { className: "muted small", children: [entry.firstChapter !== undefined ? `First named in chapter ${entry.firstChapter}. ` : '', "Nothing more is known yet at this chapter."] })), _jsx("button", { type: "button", className: "pill-btn small", onClick: onDetail, children: "Full card" })] })] }));
}
/**
 * The chapter slider: drag back to see the world as it was at an earlier chapter, or press play to watch it grow
 * from chapter 1. It can never go past my reading line.
 */
function Scrubber({ reached, line, at, setAt, world, tab, lifted, }) {
    const [playing, setPlaying] = useState(false);
    const timer = useRef(0);
    useEffect(() => {
        if (!playing)
            return;
        const ms = Math.max(3500, Math.min(9000, reached * 45));
        const start = performance.now();
        const tick = (now) => {
            const t = Math.min(1, (now - start) / ms);
            const chapter = Math.max(1, Math.round(t * reached));
            setAt(chapter >= reached ? undefined : chapter);
            if (t < 1)
                timer.current = requestAnimationFrame(tick);
            else
                setPlaying(false);
        };
        timer.current = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(timer.current);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [playing]);
    if (reached < 1)
        return null;
    const people = world.entries.filter((e) => e.kind === 'person').length;
    const places = world.entries.filter((e) => e.kind === 'place').length;
    return (_jsxs("div", { className: `world-scrub${lifted ? ' lifted' : ''}`, children: [_jsx("button", { type: "button", className: "world-play", "aria-label": playing ? 'Pause' : 'Watch the world grow from chapter 1', onClick: () => {
                    if (!motionOk() && !playing)
                        return setAt(undefined);
                    setPlaying(!playing);
                }, children: playing ? _jsx(Pause, { size: 16 }) : _jsx(Play, { size: 16 }) }), _jsxs("div", { className: "world-scrub-main", children: [_jsxs("div", { className: "world-scrub-label", children: [_jsxs("strong", { children: ["Ch. ", line] }), _jsx("span", { children: tab === 'places' ? `${places} ${places === 1 ? 'place' : 'places'}` : `${people} people · ${world.pairs.length} links` }), at !== undefined && (_jsx("button", { type: "button", onClick: () => {
                                    setPlaying(false);
                                    setAt(undefined);
                                }, children: "Now" }))] }), _jsx("input", { type: "range", min: 1, max: reached, value: line, "aria-label": "Chapter", style: { '--fill': `${reached > 1 ? ((line - 1) / (reached - 1)) * 100 : 100}%` }, onChange: (e) => {
                            setPlaying(false);
                            const n = Number(e.target.value);
                            setAt(n >= reached ? undefined : n);
                        } })] })] }));
}
function FindSheet({ world, kinds, onClose, onPick }) {
    const [q, setQ] = useState('');
    const needle = q.trim().toLowerCase();
    const list = world.entries
        .filter((e) => kinds.includes(e.kind))
        .filter((e) => !needle || [e.english, e.original, ...(e.aliases ?? [])].some((n) => n.toLowerCase().includes(needle)))
        .sort((a, b) => Number(b.role === 'main') - Number(a.role === 'main') || a.english.localeCompare(b.english))
        .slice(0, 60);
    return (_jsxs(Sheet, { title: "Find", onClose: onClose, children: [_jsx("input", { className: "search world-find", value: q, onChange: (e) => setQ(e.target.value), placeholder: "A name", autoFocus: true }), _jsxs("ul", { className: "world-find-list", children: [list.map((e) => (_jsx("li", { children: _jsxs("button", { type: "button", onClick: () => onPick(e.id), children: [_jsx(Face, { entry: e, size: 34 }), _jsx("span", { children: e.english }), _jsx("small", { children: e.firstChapter !== undefined ? `Ch. ${e.firstChapter}` : '' })] }) }, e.id))), !list.length && _jsx("li", { className: "muted small", children: "No one by that name has appeared yet." })] })] }));
}
function SpoilerSheet({ data, onClose }) {
    const on = !!data.book.worldSpoilers;
    const hidden = data.links.filter((l) => l.guide && !l.safe && l.chapter === undefined).length + data.events.filter((e) => e.guide && e.chapter === undefined).length;
    return (_jsx(Sheet, { title: "This world", onClose: onClose, children: _jsxs("div", { className: "world-spoilers", children: [_jsxs("p", { children: ["The world shows only what has happened up to ", _jsxs("b", { children: ["chapter ", data.reached] }), ", the furthest you have read. Faces, places, links and events from later chapters stay hidden."] }), _jsxs("label", { className: "world-switch", children: [_jsxs("span", { children: [_jsx("b", { children: "Show the guide\u2019s spoilers" }), _jsx("small", { children: hidden
                                        ? `The book guide knows ${hidden} more ${hidden === 1 ? 'thing' : 'things'} without a chapter number: twists, other names, later facts. They may spoil the story.`
                                        : 'Guide facts without a chapter number (twists, other names). There are none hidden for this book right now.' })] }), _jsx("input", { type: "checkbox", className: "switch", checked: on, onChange: (e) => void db.books.update(data.book.id, { worldSpoilers: e.target.checked }) })] }), _jsx(LinkScan, { data: data }), _jsx("button", { type: "button", className: "pill-btn", onClick: () => go(`glossary/${data.book.id}`), children: "Open the cast and glossary" })] }) }));
}
/**
 * Reads the chapters I have finished for links between names and for events, with their chapter numbers. It costs a
 * little, so it only runs on a button press, shows a price first, and carries on from where it last stopped.
 */
function LinkScan({ data }) {
    const { book, chapters } = data;
    const [settings, setSettings] = useState();
    const [texts, setTexts] = useState();
    const [status, setStatus] = useState('');
    const [result, setResult] = useState('');
    const stop = useRef();
    const from = book.linksUpTo ?? 0;
    const todo = chaptersToSearch(chapters, from);
    const todoKey = todo.map((c) => c.id).join();
    useEffect(() => {
        void loadSettings().then(setSettings);
        return () => stop.current?.abort();
    }, []);
    useEffect(() => {
        if (!todo.length)
            return;
        let live = true;
        void readingTexts(book, todo).then((t) => live && setTexts(t));
        return () => {
            live = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [book.id, todoKey]);
    const model = settings ? modelFor(settings, book.model).id : undefined;
    const ready = !!settings && !!texts;
    const cost = ready && model ? searchCost(searchPlan(chapters, texts, from), settings, model, data.entries.length) : undefined;
    const keyMissing = settings && !aiReady(settings);
    const span = todo.length ? `Ch. ${todo[0].number}${todo.length > 1 ? `–${todo[todo.length - 1].number}` : ''}` : '';
    async function run() {
        stop.current = new AbortController();
        setResult('');
        setStatus('Starting');
        try {
            const done = await searchStory({ book, chapters, settings: settings, model: model, signal: stop.current.signal, onStatus: setStatus, linksOnly: true });
            const parts = [`Found ${done.links} ${done.links === 1 ? 'link' : 'links'} and ${done.events} ${done.events === 1 ? 'event' : 'events'}.`];
            if (done.cost)
                parts.push(`Cost ${formatCost(done.cost)}.`);
            if (done.stopped)
                parts.push(done.stopped === 'Stopped.' ? 'Stopped; what was read is kept.' : `Stopped: ${done.stopped}`);
            setResult(parts.join(' '));
        }
        finally {
            setStatus('');
        }
    }
    return (_jsxs("section", { className: "world-scan", children: [_jsx("b", { children: "Links and events from the story" }), _jsxs("small", { children: [from ? `Read up to chapter ${from}.` : 'Not read yet.', " Who is what to whom, and what happened, with the chapter for each. Only chapters you have finished are sent."] }), !todo.length ? (_jsx("p", { className: "muted small", children: "Nothing new to read. Finish more chapters, then look again." })) : keyMissing ? (_jsx(NeedAI, {})) : status ? (_jsxs(_Fragment, { children: [_jsxs("p", { className: "small", role: "status", children: [status, "\u2026"] }), _jsx("button", { type: "button", className: "btn wide", onClick: () => stop.current?.abort(), children: "Stop" })] })) : (_jsxs("button", { type: "button", className: "pill-btn", disabled: !ready, onClick: () => void run(), children: ["Read ", span, " \u00B7 ", ready ? `about ${formatCost(cost)}` : '…'] })), result && (_jsx("p", { className: `small${result.includes('Stopped:') ? ' warn' : ''}`, role: "status", children: result }))] }));
}
