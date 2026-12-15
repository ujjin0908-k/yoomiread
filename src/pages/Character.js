import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { htmlLangOfText } from '../languages';
import { LookBox } from './GlossaryCard';
import { cameFromChapter, chapterBefore } from '../trail';
import { ImagePlus, ShieldCheck, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { NeedAI, Sheet, TopBar, Working } from '../components';
import { db } from '../db';
import { useLive } from '../hooks';
import { shrinkImage } from '../images';
import { toPicture, usePictureUrl } from '../picture';
import { stageAt, tidyStages } from '../stages';
import { readingLine } from '../world/visible';
import { isRead, needsTranslation } from '../logic';
import { chaptersToRead, chaptersToSearch, planCost, planReading, readingTexts, searchCost, searchedTo, searchKinds, searchPlan, searchStory, updateProfiles } from '../translate/profiles';
import { genreOf, kindLabel } from '../genres';
import { formatCost } from '../translate/prompt';
import { aiReady, loadSettings, modelFor } from '../translate/run';
import { EntrySheet, Face } from './Glossary';
const PRONOUN = {
    he: { label: 'he / him', subject: 'he', possessive: 'his' },
    she: { label: 'she / her', subject: 'she', possessive: 'her' },
    they: { label: 'they / them', subject: 'they', possessive: 'their' },
    it: { label: 'it', subject: 'it', possessive: 'its' },
};
/** "Ch. 2" or "Ch. 2–4". */
function span(chapters) {
    if (!chapters.length)
        return '';
    const first = chapters[0].number;
    const last = chapters[chapters.length - 1].number;
    return first === last ? `Ch. ${first}` : `Ch. ${first}–${last}`;
}
function summary(result) {
    const parts = [];
    if (result.updated.length)
        parts.push(`Updated: ${result.updated.join(', ')}.`);
    if (result.unchanged.length)
        parts.push(`Nothing new for ${result.unchanged.join(', ')}.`);
    if (result.added)
        parts.push(`${result.added} new ${result.added === 1 ? 'person' : 'people'} to check in the cast.`);
    if (result.cost)
        parts.push(`Cost ${formatCost(result.cost)}.`);
    if (result.stopped)
        parts.push(result.stopped === 'Stopped.' ? 'Stopped; what was read is kept.' : `Stopped: ${result.stopped} What was read before that is kept.`);
    return parts.join(' ');
}
/**
 * Works out what updating these people would read and cost, before anything is sent. Reads the chapter texts once
 * and keeps them while the sheet is open, so ticking boxes is instant.
 */
function useEstimate(book, chapters, picked, findNew, model) {
    const [settings, setSettings] = useState();
    const [texts, setTexts] = useState();
    const needed = chapters.filter((c) => picked.some((p) => chaptersToRead(chapters, p).includes(c)));
    const neededKey = needed.map((c) => c.id).join();
    useEffect(() => {
        void loadSettings().then(setSettings);
    }, []);
    useEffect(() => {
        if (!book || !needed.length)
            return;
        let live = true;
        void readingTexts(book, needed).then((t) => live && setTexts((had) => new Map([...(had ?? []), ...t])));
        return () => {
            live = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [book?.id, neededKey]);
    if (!settings || !book)
        return { settings, cost: undefined, chapters: needed, ready: false };
    const id = model ?? modelFor(settings, book.model).id;
    if (!needed.length)
        return { settings, cost: 0, chapters: needed, ready: true, model: id };
    if (!texts || needed.some((c) => !texts.has(c.id)))
        return { settings, cost: undefined, chapters: needed, ready: false, model: id };
    const plan = planReading(chapters, picked, (cid) => texts.get(cid) ?? '', findNew);
    return { settings, cost: planCost(plan, settings, id, picked.length), chapters: needed, ready: true, model: id, empty: !plan.parts.length };
}
/** One character's card: who they are, their powers and status, and one quote, from the chapters the owner has read. */
export function CharacterPage({ id }) {
    const entry = useLive(async () => (await db.glossary.get(id)) ?? null, [id]);
    const book = useLive(async () => (entry ? await db.books.get(entry.bookId) : undefined), [entry?.bookId]);
    const chapters = useLive(async () => (entry ? db.chapters.where('bookId').equals(entry.bookId).sortBy('number') : []), [entry?.bookId]) ?? [];
    const [editing, setEditing] = useState(false);
    const [status, setStatus] = useState('');
    const [result, setResult] = useState('');
    const stop = useRef();
    const estimate = useEstimate(book ?? undefined, chapters, entry ? [entry] : [], false, undefined);
    useEffect(() => () => stop.current?.abort(), []);
    if (entry === undefined || (entry && book === undefined))
        return _jsx(TopBar, { back: "library" });
    if (!entry || !book) {
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: "library" }), _jsx("p", { className: "empty", children: "This character was removed." })] }));
    }
    const p = entry.profile;
    const words = PRONOUN[entry.gender ?? 'they'];
    const fresh = chaptersToRead(chapters, entry);
    const readTo = chapters.filter(isRead).reduce((n, c) => Math.max(n, c.number), 0);
    const line = readingLine(book, chapters);
    const running = !!status;
    const keyMissing = estimate.settings && !aiReady(estimate.settings);
    async function save(change) {
        await db.glossary.update(id, { ...change, updatedAt: Date.now() });
    }
    async function saveProfile(change) {
        await save({ profile: { looks: [], about: [], ...entry.profile, ...change } });
    }
    async function update() {
        const settings = estimate.settings;
        stop.current = new AbortController();
        setResult('');
        setStatus('Starting');
        try {
            const done = await updateProfiles({
                book: book,
                chapters,
                picked: [entry],
                findNew: false,
                settings,
                model: estimate.model ?? modelFor(settings, book.model).id,
                signal: stop.current.signal,
                onStatus: setStatus,
            });
            setResult(summary(done));
        }
        finally {
            setStatus('');
        }
    }
    return (_jsxs("div", { className: "character-page", children: [_jsx(TopBar
            // Opened from a face or a name in the reader: back goes to that chapter, otherwise to the cast.
            , { 
                // Opened from a face or a name in the reader: back goes to that chapter, otherwise to the cast.
                back: (() => {
                    const ch = cameFromChapter() ? chapterBefore(chapters.map((c) => c.id)) : undefined;
                    return ch ? `chapter/${ch}` : `glossary/${book.id}`;
                })(), title: "The cast", right: _jsx("button", { type: "button", className: "round-btn", "aria-label": "Edit name and details", onClick: () => setEditing(true), children: _jsx("svg", { width: "17", height: "17", viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: "2.2", strokeLinecap: "round", strokeLinejoin: "round", "aria-hidden": "true", children: _jsx("path", { d: "M4 20h4L19 9l-4-4L4 16z" }) }) }) }), _jsxs("main", { className: "page", children: [_jsxs("section", { className: "char-hero", children: [_jsxs("div", { className: "char-card", children: [_jsx("span", { className: "foil", "aria-hidden": "true" }), _jsxs("span", { className: "char-card-in", children: [_jsx(Face, { entry: entry, className: "char-face", line: line }), _jsx("span", { className: "char-shine", "aria-hidden": "true" }), _jsxs("label", { className: "char-pic", children: [_jsx(ImagePlus, { size: 13 }), " ", entry.picture ? 'Change' : 'Add a picture', _jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: async (e) => {
                                                            const f = e.target.files?.[0];
                                                            e.target.value = '';
                                                            if (!f)
                                                                return;
                                                            const picture = await toPicture(await shrinkImage(f, 480));
                                                            // A look is showing for this chapter: the new picture replaces that look, and is the owner's now.
                                                            const active = stageAt(entry, line);
                                                            if (active)
                                                                await save({ stages: (entry.stages ?? []).map((s) => (s.from === active.from ? { from: s.from, label: s.label, picture } : s)) });
                                                            else
                                                                await save({ picture });
                                                        } })] })] })] }), _jsxs("div", { className: "char-meta", children: [_jsx("h1", { children: entry.english }), needsTranslation(book) && entry.original !== entry.english && (_jsx("span", { className: "muted", lang: htmlLangOfText(entry.original), children: entry.original })), _jsxs("div", { className: "seg char-role", role: "group", "aria-label": "Main or side character", children: [_jsx("button", { type: "button", className: entry.role === 'main' ? 'on' : '', "aria-pressed": entry.role === 'main', onClick: () => void save({ role: 'main' }), children: "Main" }), _jsx("button", { type: "button", className: entry.role !== 'main' ? 'on' : '', "aria-pressed": entry.role !== 'main', onClick: () => void save({ role: 'side' }), children: "Side" })] }), entry.gender && _jsx("span", { className: "chip-outline", children: PRONOUN[entry.gender].label }), _jsxs("span", { className: "small char-upto", children: [p?.upTo ? (_jsxs(_Fragment, { children: ["Profile up to ", _jsxs("b", { children: ["Ch. ", p.upTo] })] })) : ('No profile yet'), _jsx("br", {}), readTo ? `You have read to Ch. ${readTo}` : 'No chapters read yet'] })] })] }), _jsxs("p", { className: "spoiler-bar", children: [_jsx(ShieldCheck, { size: 16 }), ' ', [...(p?.about ?? []), ...(p?.powers ?? []), ...(p?.status ?? [])].some((f) => f.guide)
                                ? 'Lines marked "guide" come from the book guide and can spoil; the rest is from chapters you have read'
                                : 'No spoilers: built only from chapters you have read'] }), p?.line && _jsx("p", { className: "char-line", children: p.line }), p && p.v !== 2 && (_jsxs("p", { className: "char-note small", children: ["Profiles now show who ", words.subject, " ", entry.gender === 'they' || !entry.gender ? 'are' : 'is', ", ", words.possessive, " powers and status. The next update rebuilds this one from Ch. 1; lines you wrote are kept."] })), _jsx(Facts, { title: `Who ${words.subject} ${entry.gender === 'they' || !entry.gender ? 'are' : 'is'}`, facts: p?.about ?? [], onChange: (about) => void saveProfile({ about }) }), _jsx(Facts, { title: "Powers", facts: p?.powers ?? [], onChange: (powers) => void saveProfile({ powers }) }), _jsx(Facts, { title: "Status", facts: p?.status ?? [], onChange: (status) => void saveProfile({ status }) }), p?.quote ? (_jsxs("section", { className: "char-quote", children: [_jsxs("h2", { children: ["In ", words.possessive, " own words"] }), _jsxs("blockquote", { children: ["\u201C", p.quote.text, "\u201D"] }), _jsxs("div", { className: "row between", children: [_jsx("span", { className: "small", children: p.quote.chapter ? `Ch. ${p.quote.chapter}` : 'Added by you' }), _jsx("button", { type: "button", className: "link", onClick: () => void saveProfile({ quote: undefined }), children: "Remove" })] })] })) : null, _jsx(StagesBox, { entry: entry, line: line, onSave: (stages) => save({ stages }) }), entry.look && _jsx(LookBox, { entry: entry }), !p && (_jsxs("p", { className: "muted center small", children: ["Nothing here yet. Update to build ", words.possessive, " profile from the chapters you have read, or add lines by hand."] })), running && _jsx(Working, { label: status }), result && (_jsx("p", { className: `small center${result.includes('Stopped:') ? ' warn' : ''}`, role: "status", children: result }))] }), _jsx("div", { className: "char-bar", children: running ? (_jsx("button", { type: "button", className: "btn wide", onClick: () => stop.current?.abort(), children: "Stop" })) : keyMissing ? (_jsx(NeedAI, { to: "update profiles", className: "small center muted" })) : (_jsxs("button", { type: "button", className: "update-btn", disabled: !fresh.length || !estimate.ready, onClick: () => void update(), children: [_jsxs("span", { children: [fresh.length ? `Update ${entry.english}` : `Up to date with Ch. ${p?.upTo ?? readTo}`, fresh.length > 0 && (_jsxs("small", { children: ["from ", span(fresh), ", ", words.possessive, " parts only"] }))] }), fresh.length > 0 && _jsx("em", { children: estimate.ready ? (estimate.empty ? 'not named there' : `about ${formatCost(estimate.cost)}`) : '…' })] })) }), editing && _jsx(EntrySheet, { bookId: book.id, plain: !needsTranslation(book), entry: entry, onClose: () => setEditing(false) })] }));
}
/** A list of profile lines, each with its chapter. Lines can be removed, and the owner can add their own. */
function Facts({ title, facts, onChange }) {
    const [draft, setDraft] = useState('');
    const [adding, setAdding] = useState(false);
    return (_jsxs("section", { className: "fact-box glass", children: [_jsxs("div", { className: "row between", children: [_jsx("h2", { children: title }), _jsx("button", { type: "button", className: "link", onClick: () => setAdding(!adding), children: adding ? 'Cancel' : '+ Add' })] }), facts.length === 0 && !adding && _jsx("p", { className: "muted small", children: "Nothing yet." }), _jsx("ul", { children: facts.map((f, i) => (_jsxs("li", { children: [_jsxs("span", { children: [f.text, " ", _jsxs("span", { className: "fact-ch", children: ["\u00B7 ", f.chapter ? `Ch. ${f.chapter}` : f.guide ? 'guide' : 'yours'] })] }), _jsx("button", { type: "button", className: "fact-x", "aria-label": `Remove "${f.text}"`, onClick: () => onChange(facts.filter((_, n) => n !== i)), children: _jsx(X, { size: 14 }) })] }, `${i}-${f.text}`))) }), adding && (_jsxs("form", { className: "fact-add", onSubmit: (e) => {
                    e.preventDefault();
                    if (!draft.trim())
                        return;
                    onChange([...facts, { text: draft.trim(), mine: true }]);
                    setDraft('');
                    setAdding(false);
                }, children: [_jsx("input", { autoFocus: true, value: draft, placeholder: "Your own line, never changed by an update", onChange: (e) => setDraft(e.target.value) }), _jsx("button", { type: "submit", className: "pill-btn small", disabled: !draft.trim(), children: _jsx("span", { children: "Add" }) })] }))] }));
}
/** "Who to update?": tick the characters to update; only they are read for, and only from their new chapters. */
export function UpdateSheet({ book, chapters, people, onClose }) {
    const [ticked, setTicked] = useState(new Set());
    const [findNew, setFindNew] = useState(false);
    const [model, setModel] = useState();
    const [status, setStatus] = useState('');
    const [result, setResult] = useState('');
    const stop = useRef();
    const sorted = [...people].sort((a, b) => (a.role === 'main' ? 0 : 1) - (b.role === 'main' ? 0 : 1) || a.english.localeCompare(b.english));
    const picked = sorted.filter((p) => ticked.has(p.id));
    const estimate = useEstimate(book, chapters, picked, findNew, model);
    const running = !!status;
    const settings = estimate.settings;
    const keyMissing = settings && !aiReady(settings);
    useEffect(() => () => stop.current?.abort(), []);
    async function run() {
        stop.current = new AbortController();
        setResult('');
        setStatus('Starting');
        try {
            const done = await updateProfiles({ book, chapters, picked, findNew, settings: settings, model: estimate.model, signal: stop.current.signal, onStatus: setStatus });
            setResult(summary(done));
            setTicked(new Set());
        }
        finally {
            setStatus('');
        }
    }
    return (_jsx(Sheet, { title: "Who to update?", locked: running, onClose: onClose, children: _jsxs("div", { className: "form", children: [_jsx("p", { className: "muted small", children: "Only the characters you tick are updated, from the chapters you have read since their last update. Only the parts where they appear are read." }), _jsx("ul", { className: "pick-list", children: sorted.map((p) => {
                        const n = chaptersToRead(chapters, p).length;
                        const on = ticked.has(p.id);
                        return (_jsx("li", { children: _jsxs("label", { className: `pick-row${on ? ' on' : ''}${n ? '' : ' done'}`, children: [_jsx("input", { type: "checkbox", checked: on, disabled: !n || running, onChange: () => setTicked((t) => {
                                            const next = new Set(t);
                                            if (next.has(p.id))
                                                next.delete(p.id);
                                            else
                                                next.add(p.id);
                                            return next;
                                        }) }), _jsx(Face, { entry: p, className: "pick-face" }), _jsxs("span", { className: "g-names", children: [_jsxs("strong", { children: [p.english, " ", _jsx("em", { className: p.role === 'main' ? 'tag-main' : 'tag-side', children: p.role === 'main' ? 'Main' : 'Side' })] }), _jsx("span", { className: "muted small", children: n ? `${p.profile?.upTo ? `Up to Ch. ${p.profile.upTo}` : 'No profile yet'} · ${n} new ${n === 1 ? 'chapter' : 'chapters'}` : 'Up to date' })] })] }) }, p.id));
                    }) }), _jsxs("label", { className: "row small", children: [_jsx("input", { type: "checkbox", checked: findNew, disabled: running, onChange: (e) => setFindNew(e.target.checked) }), _jsxs("span", { children: ["Also look for new people ", _jsx("span", { className: "muted", children: "(reads whole chapters, costs a little more)" })] })] }), settings && (_jsxs("label", { children: ["Model", _jsx("select", { value: estimate.model, disabled: running, onChange: (e) => setModel(e.target.value), children: settings.models.map((m) => (_jsx("option", { value: m.id, children: m.label }, m.id))) })] })), running && _jsx(Working, { label: status }), result && (_jsx("p", { className: `small${result.includes('Stopped:') ? ' warn' : ''}`, role: "status", children: result })), keyMissing ? (_jsx(NeedAI, {})) : running ? (_jsx("button", { type: "button", className: "btn wide", onClick: () => stop.current?.abort(), children: "Stop" })) : (_jsxs("button", { type: "button", className: "update-btn", disabled: !picked.length || !estimate.ready, onClick: () => void run(), children: [_jsx("span", { children: picked.length ? `Update ${picked.length} ${picked.length === 1 ? 'character' : 'characters'}` : 'Tick who to update' }), picked.length > 0 && _jsx("em", { children: estimate.ready ? `about ${formatCost(estimate.cost)}` : '…' })] }))] }) }));
}
/** For the reader's small character sheet: a button to the full card. */
export function ProfileLink({ entry }) {
    return (_jsx("a", { className: "pill-btn small", href: `#/character/${entry.id}`, children: _jsxs("span", { children: ["Open ", entry.english, "'s card"] }) }));
}
/**
 * "New in the story" on the cast: reads the chapters finished since the last search, shows the price first, puts new
 * people, places, gods, groups and terms under "To check", and adds new facts to the world entries already there.
 * Nobody's character profile is changed.
 */
export function NewPeopleSearch({ book, chapters, known }) {
    const [settings, setSettings] = useState();
    const [texts, setTexts] = useState();
    const [status, setStatus] = useState('');
    const [result, setResult] = useState('');
    const stop = useRef();
    const genre = genreOf(book);
    const from = searchedTo(book);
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
    const running = !!status;
    const model = settings ? modelFor(settings, book.model).id : undefined;
    const ready = !!settings && (!todo.length || (!!texts && todo.every((c) => texts.has(c.id))));
    const cost = ready && settings && model && texts ? searchCost(searchPlan(chapters, texts, from), settings, model, known) : undefined;
    const keyMissing = settings && !aiReady(settings);
    async function run() {
        stop.current = new AbortController();
        setResult('');
        setStatus('Starting');
        try {
            const done = await searchStory({ book, chapters, settings: settings, model: model, signal: stop.current.signal, onStatus: setStatus });
            const parts = [];
            if (done.added.length) {
                const by = ['person', 'place', 'god', 'group', 'term']
                    .map((k) => [k, done.added.filter((g) => g.kind === k).length])
                    .filter(([, n]) => n)
                    .map(([k, n]) => `${n} ${kindLabel(genre, k, n !== 1).toLowerCase()}`);
                parts.push(`Found ${by.join(', ')}: check them under "To check" at the top.`);
            }
            if (done.updated)
                parts.push(`Added details to ${done.updated} ${done.updated === 1 ? 'entry' : 'entries'}.`);
            if (done.links || done.events)
                parts.push(`The world gained ${done.links} ${done.links === 1 ? 'link' : 'links'} and ${done.events} ${done.events === 1 ? 'event' : 'events'}.`);
            if (!parts.length)
                parts.push(`Nothing new in ${span(todo)}.`);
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
    return (_jsxs("section", { className: "new-people glass", children: [_jsxs("div", { className: "row between", children: [_jsx("strong", { children: "New in the story" }), _jsx("span", { className: "muted small", children: from ? `Searched up to Ch. ${from}` : 'Not searched yet' })] }), !todo.length ? (_jsx("p", { className: "muted small", children: "Nothing new to read yet. Finish more chapters, then look again." })) : keyMissing ? (_jsx(NeedAI, { to: "search the story" })) : running ? (_jsxs(_Fragment, { children: [_jsx(Working, { label: status }), _jsx("button", { type: "button", className: "btn wide", onClick: () => stop.current?.abort(), children: "Stop" })] })) : (_jsxs("button", { type: "button", className: "update-btn", disabled: !ready, onClick: () => void run(), children: [_jsxs("span", { children: ["Look for new names and places", _jsxs("small", { children: [searchKinds(book, []).map((k) => kindLabel(genre, k, true).toLowerCase()).join(', '), ", links and events in ", span(todo)] })] }), _jsx("em", { children: ready ? `about ${formatCost(cost)}` : '…' })] })), result && (_jsx("p", { className: `small${result.includes('Stopped:') ? ' warn' : ''}`, role: "status", children: result }))] }));
}
/**
 * A character's look over the story: a picture from a chapter on (src/stages.ts). Looks past my reading line are
 * counted, not shown, so a later disguise is no spoiler.
 */
function StagesBox({ entry, line, onSave }) {
    const stages = tidyStages(entry.stages ?? []);
    const [from, setFrom] = useState('');
    const [label, setLabel] = useState('');
    const seen = stages.filter((s) => s.from <= line);
    const later = stages.length - seen.length;
    const at = Math.floor(Number(from));
    const save = (next) => onSave(next.length ? tidyStages(next) : undefined);
    return (_jsxs("details", { className: "look-box stages-box", open: stages.length > 0 || undefined, children: [_jsx("summary", { children: "Looks over the story" }), _jsx("p", { className: "muted small", children: "A picture from a chapter on, for a new look or a disguise. The cast and the reader show the one for where you are." }), seen.length > 0 && (_jsx("ul", { className: "stages", children: seen.map((s) => (_jsxs("li", { children: [_jsx(StageThumb, { stage: s }), _jsxs("span", { children: [_jsx("strong", { children: s.label || 'New look' }), _jsxs("span", { className: "muted small", children: ["From Ch. ", s.from] })] }), _jsx("button", { type: "button", className: "round-btn plain", "aria-label": `Remove the look from chapter ${s.from}`, onClick: () => save(stages.filter((x) => x !== s)), children: _jsx(X, { size: 15 }) })] }, s.from))) })), later > 0 && (_jsxs("p", { className: "small", children: [later, " more ", later === 1 ? 'look' : 'looks', " from later chapters, hidden until you get there."] })), _jsxs("div", { className: "stage-add", children: [_jsx("input", { type: "number", inputMode: "numeric", min: 1, placeholder: "From Ch.", value: from, onChange: (e) => setFrom(e.target.value), "aria-label": "From chapter" }), _jsx("input", { type: "text", placeholder: "Name it (optional)", value: label, onChange: (e) => setLabel(e.target.value), "aria-label": "Name of the look" }), _jsxs("label", { className: `pill-btn small ${at >= 1 ? '' : 'disabled'}`, "aria-disabled": at < 1, children: [_jsx(ImagePlus, { size: 14 }), " Add picture", _jsx("input", { type: "file", accept: "image/*", hidden: true, disabled: at < 1, onChange: async (e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!f || at < 1)
                                        return;
                                    const picture = await toPicture(await shrinkImage(f, 480));
                                    save([...stages, { from: at, label: label.trim() || undefined, picture }]);
                                    setFrom('');
                                    setLabel('');
                                } })] })] })] }));
}
function StageThumb({ stage }) {
    const url = usePictureUrl(stage.picture);
    return url ? _jsx("img", { className: "stage-thumb", src: url, alt: "" }) : _jsx("span", { className: "stage-thumb" });
}
