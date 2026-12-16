import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "react/jsx-runtime";
import { ANY_SOURCE, htmlLangOfText } from '../languages';
import { picturePrompt } from '../art';
import { genreOf, kindLabel, kindsShown } from '../genres';
import { applyGuide, guideFileText, guideFor, guideInfo, parseGuide } from '../guides';
import { chapterBefore } from '../trail';
import { pictureAt } from '../stages';
import { readingLine } from '../world/visible';
import { Check, Copy, ImagePlus, Lock, Plus, Search, Sparkles, Trash2, Unlock, X } from 'lucide-react';
import { searchGlossary } from '../glossarySearch';
import { useRef, useState } from 'react';
import { Empty, Sheet, TopBar } from '../components';
import { db } from '../db';
import { useLive } from '../hooks';
import { shrinkImage } from '../images';
import { toPicture, usePictureUrl } from '../picture';
import { useNearScreen } from '../nearScreen';
import { needsTranslation, newId } from '../logic';
import { chaptersToRead } from '../translate/profiles';
import { NewPeopleSearch, UpdateSheet } from './Character';
import { loadSettings, modelFor, scanGlossary } from '../translate/run';
/** A round face for a glossary person; nothing at all when there is no picture. */
export function Avatar({ entry, size = 32, onClick, line }) {
    const url = usePictureUrl(line === undefined ? entry.picture : pictureAt(entry, line));
    if (!url)
        return null;
    const img = _jsx("img", { className: "avatar", src: url, alt: "", width: size, height: size });
    return onClick ? (_jsx("button", { type: "button", className: "avatar-btn", "aria-label": entry.english, onClick: onClick, children: img })) : (img);
}
/** Initials for a face without a picture: "Song Zang" gives SZ, 林梅 gives 林. */
export function initials(name) {
    const words = name.trim().split(/\s+/).filter(Boolean);
    if (!words.length)
        return '?';
    if (/[^\x00-\x7f]/.test(words[0][0]))
        return words[0][0];
    return (words[0][0] + (words[1]?.[0] ?? '')).toUpperCase();
}
const TONES = ['olive', 'ink', 'clay', 'sage', 'night'];
/** A colour for a character, always the same for the same name. */
export function toneOf(name) {
    let h = 0;
    for (const c of name)
        h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return `tone-${TONES[h % TONES.length]}`;
}
/** A character's face: their picture (the one for `line`, when given), or their initials on their own colour. */
export function Face({ entry, className = '', line }) {
    const url = usePictureUrl(line === undefined ? entry.picture : pictureAt(entry, line));
    return (_jsx("span", { className: `face ${url ? '' : toneOf(entry.english)} ${className}`, "aria-hidden": "true", children: url ? _jsx("img", { src: url, alt: "" }) : _jsx("b", { children: initials(entry.english) }) }));
}
export function GlossaryPage({ bookId }) {
    const book = useLive(async () => (await db.books.get(bookId)) ?? null, [bookId]);
    const entries = useLive(() => db.glossary.where('bookId').equals(bookId).toArray(), [bookId]);
    const chapters = useLive(() => db.chapters.where('bookId').equals(bookId).toArray(), [bookId]);
    const [open, setOpen] = useState();
    const [kind, setKind] = useState('person');
    const [updating, setUpdating] = useState(false);
    const [scan, setScan] = useState('');
    // Search in every kind at once, by any name (src/glossarySearch.ts).
    const [searching, setSearching] = useState(false);
    const [query, setQuery] = useState('');
    if (book === undefined)
        return _jsx(TopBar, { back: "library" });
    if (!book) {
        return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: "library" }), _jsx("p", { className: "empty", children: "This book was deleted." })] }));
    }
    // An English book has no Chinese names and nothing to translate: the page is simply its cast.
    const plain = !needsTranslation(book);
    const list = (entries ?? []).sort((a, b) => a.english.localeCompare(b.english));
    const review = list.filter((g) => g.status === 'review');
    const approved = list.filter((g) => g.status === 'ok');
    const people = approved.filter((g) => g.kind === 'person');
    const main = people.filter((g) => g.role === 'main');
    const side = people.filter((g) => g.role !== 'main');
    const others = approved.filter((g) => g.kind === kind);
    const newFor = (g) => chaptersToRead(chapters ?? [], g).length;
    // Faces show each character's look at my reading line (src/stages.ts).
    const line = readingLine(book, chapters ?? []);
    async function runScan() {
        setScan('Reading the first chapters…');
        try {
            const settings = await loadSettings();
            const added = await scanGlossary(bookId, settings, modelFor(settings, book.model).id);
            setScan(added ? `Found ${added} ${plain ? 'characters' : 'names and terms'}. Check them below, then approve.` : 'No new names found.');
        }
        catch (e) {
            setScan(e instanceof Error ? e.message : 'The scan failed.');
        }
    }
    async function approveAll() {
        await db.glossary.bulkUpdate(review.map((g) => ({ key: g.id, changes: { status: 'ok', updatedAt: Date.now() } })));
    }
    // Entries from before the stricter rules: English words that are not from the Chinese text.
    async function removeEnglishOnly() {
        const junk = review.filter((g) => !ANY_SOURCE.test(g.original));
        if (!junk.length || !confirm(`Remove ${junk.length} entries that are not written in the book's own language?`))
            return;
        await db.glossary.bulkDelete(junk.map((g) => g.id));
    }
    const count = (k) => approved.filter((g) => g.kind === k).length;
    const genre = genreOf(book);
    const kinds = kindsShown(genre, list.map((g) => g.kind));
    return (_jsxs(_Fragment, { children: [_jsx(TopBar
            // Back to the chapter being read, when the cast was opened from it.
            , { 
                // Back to the chapter being read, when the cast was opened from it.
                back: (() => {
                    const ch = chapterBefore((chapters ?? []).map((c) => c.id));
                    return ch ? `chapter/${ch}` : `book/${bookId}`;
                })(), title: book.title, right: _jsxs(_Fragment, { children: [list.length > 0 && (_jsx("button", { type: "button", className: `round-btn${searching ? ' on' : ''}`, "aria-label": searching ? 'Close search' : 'Search', onClick: () => {
                                setSearching(!searching);
                                setQuery('');
                            }, children: searching ? _jsx(X, { size: 18 }) : _jsx(Search, { size: 18 }) })), _jsx("button", { type: "button", className: "round-btn", "aria-label": "Add a name", onClick: () => setOpen('new'), children: _jsx(Plus, { size: 18 }) })] }) }), _jsxs("main", { className: `page cast${people.length ? ' has-bar' : ''}`, children: [_jsx("header", { className: "page-title", children: _jsxs("div", { className: "page-title-text", children: [_jsxs("h1", { children: ["The cast", _jsx("i", { className: "dot", "aria-hidden": "true", children: "." })] }), _jsx("p", { children: plain
                                        ? 'Who is who in this book. Profiles are built only from chapters you have read.'
                                        : 'Names the translator keeps the same, and who is who. Only approved entries are used.' })] }) }), searching && (_jsx("input", { className: "search", type: "search", autoFocus: true, placeholder: plain ? 'A name, nickname or place' : 'A name, nickname, place or 中文名', value: query, onChange: (e) => setQuery(e.target.value) })), query.trim() ? (_jsx(SearchResults, { found: searchGlossary(list, query), genre: genre, line: line, plain: plain, onOpen: setOpen })) : (_jsxs(_Fragment, { children: [_jsx("div", { className: "filter-row", role: "group", "aria-label": "Kind", children: kinds.map((k) => (_jsxs("button", { type: "button", className: `filter-chip${kind === k ? ' on' : ''}`, "aria-pressed": kind === k, onClick: () => setKind(k), children: [kindLabel(genre, k, true), " ", count(k)] }, k))) }), review.length > 0 && (_jsxs("section", { className: "glossary-group review", children: [_jsxs("div", { className: "section-head", children: [_jsx("h2", { children: "To check" }), _jsxs("button", { type: "button", className: "link", onClick: () => void approveAll(), children: [_jsx(Check, { size: 16 }), " Approve all"] }), !plain && (_jsx("button", { type: "button", className: "link", onClick: () => void removeEnglishOnly(), children: "Remove English-only" }))] }), _jsx(EntryList, { entries: review, onOpen: setOpen })] })), kind === 'person' ? (_jsxs(_Fragment, { children: [main.length > 0 && (_jsxs("section", { children: [_jsx("h2", { className: "cast-label", children: "Main characters" }), _jsx("ul", { className: "cast-grid", children: main.map((g) => (_jsx("li", { children: _jsx("a", { className: "cast-card", href: `#/character/${g.id}`, children: _jsxs("span", { className: "cast-card-in", children: [_jsx(Face, { entry: g, className: "cast-face", line: line }), newFor(g) > 0 && _jsxs("span", { className: "cast-new", children: [newFor(g), " new ch."] }), _jsx("strong", { children: g.english })] }) }) }, g.id))) })] })), side.length > 0 && (_jsxs("section", { children: [_jsx("h2", { className: "cast-label", children: "Side characters" }), _jsx("ul", { className: "cast-rows", children: side.map((g) => (_jsx("li", { children: _jsxs("a", { className: "cast-row glass", href: `#/character/${g.id}`, children: [_jsx(Face, { entry: g, className: "cast-row-face", line: line }), _jsxs("span", { className: "g-names", children: [_jsx("strong", { children: g.english }), _jsx("span", { className: "muted small", children: g.profile?.line ?? g.note ?? (plain ? 'No profile yet' : g.original) })] }), newFor(g) > 0 && g.profile && _jsxs("span", { className: "chip", children: [newFor(g), " new"] })] }) }, g.id))) })] }))] })) : (_jsx("section", { className: "glossary-group", children: others.length > 0 ? (_jsx(WorldList, { entries: others, onOpen: setOpen })) : (_jsxs("p", { className: "muted small center", children: ["No ", kindLabel(genre, kind, true).toLowerCase(), " yet. \"Look for new names and places\" below finds them in the chapters you have read."] })) }))] })), entries && !list.length && _jsx(Empty, { title: "Nobody here yet", children: "Find the cast in the first chapters, or add names by hand with +." }), _jsx(GuideBox, { book: book }), list.length > 0 ? (_jsx(NewPeopleSearch, { book: book, chapters: chapters ?? [], known: list.length })) : (_jsxs(_Fragment, { children: [_jsxs("button", { type: "button", className: "btn ghost wide", disabled: scan.endsWith('…'), onClick: () => void runScan(), children: [_jsx(Sparkles, { size: 16 }), " ", plain ? 'Find the cast in the first chapters' : 'Build glossary from the first chapters'] }), scan && _jsx("p", { className: "small center", children: scan })] }))] }), people.length > 0 && (_jsx("button", { type: "button", className: "cast-bar", onClick: () => setUpdating(true), children: "Choose who to update" })), updating && _jsx(UpdateSheet, { book: book, chapters: chapters ?? [], people: people, onClose: () => setUpdating(false) }), open && _jsx(EntrySheet, { bookId: bookId, plain: plain, entry: open === 'new' ? undefined : open, onClose: () => setOpen(undefined) })] }));
}
/** What the search found, in every kind: a person opens their page, anything else its card to edit. */
function SearchResults({ found, genre, line, plain, onOpen }) {
    if (!found.length)
        return _jsx("p", { className: "muted small center", children: "Nothing by that name." });
    return (_jsxs("section", { children: [_jsxs("h2", { className: "cast-label", children: [found.length, " found"] }), _jsx("ul", { className: "cast-rows search-results", children: found.map((g) => {
                    const inside = (_jsxs(_Fragment, { children: [_jsx(Face, { entry: g, className: "cast-row-face", line: line }), _jsxs("span", { className: "g-names", children: [_jsx("strong", { children: g.english }), _jsxs("span", { className: "muted small", children: [kindLabel(genre, g.kind, false), g.status === 'review' ? ' · to check' : '', !plain && g.original !== g.english ? ` · ${g.original}` : '', g.profile?.line || g.note ? ` · ${g.profile?.line ?? g.note}` : ''] })] })] }));
                    return (_jsx("li", { children: g.kind === 'person' && g.status === 'ok' ? (_jsx("a", { className: "cast-row glass", href: `#/character/${g.id}`, children: inside })) : (_jsx("button", { type: "button", className: "cast-row glass", onClick: () => onOpen(g), children: inside })) }, g.id));
                }) })] }));
}
/**
 * Fills the glossary from a guide written in advance: the one that comes with the app for this book, or a guide file.
 * Free: nothing is sent to the provider.
 */
function GuideBox({ book }) {
    const builtIn = guideFor(book);
    const info = guideInfo(book);
    const [result, setResult] = useState('');
    const [busy, setBusy] = useState(false);
    const file = useRef(null);
    async function fill(load) {
        setBusy(true);
        setResult('');
        try {
            const guide = await load();
            const { added, filled } = await applyGuide(book.id, guide);
            const parts = guide.volumes?.length ? ` The book's ${guide.volumes.length} volumes are set: each starts with a title page.` : '';
            setResult(`From the ${guide.book} guide: added ${added}, filled in ${filled} already here.${parts} Free, nothing was sent.`);
        }
        catch (e) {
            setResult(e instanceof Error ? e.message : 'Could not read the guide.');
        }
        finally {
            setBusy(false);
        }
    }
    return (_jsxs("section", { className: "new-people glass guide-box", children: [_jsxs("div", { className: "row between", children: [_jsx("strong", { children: "Book guide" }), _jsx("span", { className: "muted small", children: info && !info.spoilers ? 'free · no spoilers' : 'free · may have spoilers' })] }), builtIn && (_jsxs("button", { type: "button", className: "update-btn", disabled: busy, onClick: () => void fill(builtIn), children: [_jsxs("span", { children: ["Fill in from the book guide", _jsx("small", { children: info?.blurb })] }), _jsx("em", { children: "free" })] })), _jsx("button", { type: "button", className: "link small", disabled: busy, onClick: () => file.current?.click(), children: "Import a guide file (.json or .json.gz)" }), _jsx("input", { ref: file, type: "file", accept: "application/json,.json,application/gzip,.gz", hidden: true, onChange: (e) => {
                    const f = e.target.files?.[0];
                    e.target.value = '';
                    if (f)
                        void fill(async () => parseGuide(await guideFileText(f)));
                } }), result && (_jsx("p", { className: "small", role: "status", children: result }))] }));
}
/** Places, gods, groups and terms: each with what it is, line by line, with the chapter it was read in. */
function WorldList({ entries, onOpen }) {
    return (_jsx("ul", { className: "world-list", children: entries.map((g) => {
            const facts = g.profile?.about ?? [];
            return (_jsx("li", { children: _jsxs("button", { type: "button", className: "world-card glass", onClick: () => onOpen(g), children: [_jsx(WorldArt, { entry: g }), _jsx("strong", { children: g.english }), g.original !== g.english && (_jsx("span", { className: "muted small", lang: htmlLangOfText(g.original), children: g.original })), g.note && !facts.some((f) => f.text === g.note) && _jsx("span", { className: "world-note", children: g.note }), facts.length > 0 && (_jsx("ul", { children: facts.map((f, i) => (_jsxs("li", { children: [f.text, f.chapter ? _jsxs("em", { children: [" \u00B7 Ch. ", f.chapter] }) : null] }, i))) }))] }) }, g.id));
        }) }));
}
/** A place's, god's or group's picture on its card, or a hint that a description is ready for one. */
function WorldArt({ entry }) {
    // Only pictures near the screen are made and decoded, and each is let go again once it is far away: a guide's
    // Lore tab holds 100+ large pictures, and drawing them all at once crashed the page on iPhone.
    const [slot, near] = useNearScreen();
    const url = usePictureUrl(near ? entry.picture : undefined);
    if (entry.picture)
        return _jsx("span", { ref: slot, className: "world-art", children: url && _jsx("img", { src: url, alt: "", decoding: "async" }) });
    return entry.look ? _jsx("span", { className: "world-hint", children: "Picture description ready \u00B7 open to copy it" }) : null;
}
function EntryList({ entries, onOpen }) {
    return (_jsx("ul", { className: "glossary-list", children: entries.map((g) => (_jsx("li", { children: _jsxs("button", { type: "button", onClick: () => onOpen(g), children: [_jsx("span", { className: "avatar-slot", children: g.picture ? _jsx(Avatar, { entry: g, size: 36 }) : _jsx("span", { className: "avatar-empty", children: g.english.slice(0, 1) }) }), _jsxs("span", { className: "g-names", children: [_jsx("strong", { children: g.english }), g.original !== g.english && (_jsx("span", { className: "muted", lang: htmlLangOfText(g.original), children: g.original }))] }), g.gender && _jsx("span", { className: "chip", children: g.gender }), g.locked && _jsx(Lock, { size: 14, className: "muted", "aria-label": "Locked" })] }) }, g.id))) }));
}
export function EntrySheet({ bookId, entry, plain, onClose }) {
    const [original, setOriginal] = useState(entry?.original ?? '');
    const [english, setEnglish] = useState(entry?.english ?? '');
    const [kind, setKind] = useState(entry?.kind ?? 'person');
    const [gender, setGender] = useState(entry?.gender ?? '');
    const [note, setNote] = useState(entry?.note ?? '');
    const [role, setRole] = useState(entry?.role ?? 'side');
    const [aliases, setAliases] = useState((entry?.aliases ?? []).join(', '));
    const [locked, setLocked] = useState(entry?.locked ?? false);
    const [picture, setPicture] = useState(entry?.picture);
    const [look, setLook] = useState(entry?.look ?? '');
    const [copied, setCopied] = useState(false);
    const [error, setError] = useState('');
    const book = useLive(async () => (await db.books.get(bookId)) ?? null, [bookId]);
    const pictureUrl = usePictureUrl(picture);
    const genre = genreOf(book);
    async function save(approve) {
        // An English book has one name: it is kept in both places.
        const first = plain && !ANY_SOURCE.test(original) ? english.trim() : original.trim();
        if (!first || !english.trim())
            return setError(plain ? 'A name is needed.' : 'Both names are needed.');
        const clash = await db.glossary.where('[bookId+original]').equals([bookId, first]).first();
        if (clash && clash.id !== entry?.id)
            return setError(`"${first}" is already in the glossary.`);
        const now = Date.now();
        const next = {
            ...entry,
            id: entry?.id ?? newId(),
            bookId,
            original: first,
            english: english.trim(),
            kind,
            gender: kind === 'person' && gender ? gender : undefined,
            note: note.trim() || undefined,
            locked,
            // Anything I edit or add by hand counts as checked.
            status: approve || !entry ? 'ok' : entry.status,
            picture,
            look: look.trim() || undefined,
            role: kind === 'person' ? role : undefined,
            aliases: aliases.trim() ? aliases.split(',').map((a) => a.trim()).filter(Boolean) : undefined,
            createdAt: entry?.createdAt ?? now,
            updatedAt: now,
        };
        await db.glossary.put(next);
        onClose();
    }
    async function remove() {
        if (entry)
            await db.glossary.delete(entry.id);
        onClose();
    }
    return (_jsx(Sheet, { title: entry ? (entry.status === 'review' ? 'Check this name' : 'Edit name') : 'Add a name', onClose: onClose, children: _jsxs("form", { className: "form", onSubmit: (e) => {
                e.preventDefault();
                void save(true);
            }, children: [kind !== 'person' && (_jsxs("div", { className: "scene-pick", children: [pictureUrl ? _jsx("img", { src: pictureUrl, alt: "" }) : _jsx("span", { className: "scene-empty", children: "No picture yet" }), _jsxs("div", { className: "row", children: [_jsxs("label", { className: "link", children: [_jsx(ImagePlus, { size: 16 }), " ", picture ? 'Change picture' : 'Add picture', _jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: async (e) => {
                                                const f = e.target.files?.[0];
                                                // Kept large enough for a full-width picture in the reader, small enough for the phone.
                                                if (f)
                                                    setPicture(await toPicture(await shrinkImage(f, 1600)));
                                                e.target.value = '';
                                            } })] }), picture && (_jsx("button", { type: "button", className: "link", onClick: () => setPicture(undefined), children: "Remove" }))] })] })), kind === 'person' && (_jsxs("div", { className: "picture-pick", children: [pictureUrl ? _jsx("img", { className: "avatar", src: pictureUrl, alt: "", width: 64, height: 64 }) : _jsx("span", { className: "avatar-empty big", children: english.slice(0, 1) || '?' }), _jsxs("label", { className: "link", children: [_jsx(ImagePlus, { size: 16 }), " ", picture ? 'Change picture' : 'Add picture (optional)', _jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: async (e) => {
                                        const f = e.target.files?.[0];
                                        if (f)
                                            setPicture(await toPicture(await shrinkImage(f, 200)));
                                        e.target.value = '';
                                    } })] }), picture && (_jsx("button", { type: "button", className: "link", onClick: () => setPicture(undefined), children: "Remove" }))] })), plain ? (_jsxs("label", { children: ["Name", _jsx("input", { value: english, disabled: entry?.locked && locked, onChange: (e) => setEnglish(e.target.value) })] })) : (_jsxs("div", { className: "row-2", children: [_jsxs("label", { children: ["Original", _jsx("input", { lang: htmlLangOfText(original, book?.language), value: original, disabled: entry?.locked && locked, onChange: (e) => setOriginal(e.target.value) })] }), _jsxs("label", { children: ["English", _jsx("input", { value: english, disabled: entry?.locked && locked, onChange: (e) => setEnglish(e.target.value) })] })] })), kind === 'person' && (_jsx(_Fragment, { children: _jsxs("div", { className: "look-row", children: [_jsx("span", { children: "Character" }), _jsxs("div", { className: "seg", children: [_jsx("button", { type: "button", className: role === 'main' ? 'on' : '', "aria-pressed": role === 'main', onClick: () => setRole('main'), children: "Main" }), _jsx("button", { type: "button", className: role === 'side' ? 'on' : '', "aria-pressed": role === 'side', onClick: () => setRole('side'), children: "Side" })] })] }) })), _jsxs("label", { children: ["Other names ", _jsxs("span", { className: "muted small", children: ["(optional, with commas", kind === 'person' ? ': nicknames, titles' : '', ")"] }), _jsx("input", { value: aliases, placeholder: kind === 'person' ? 'e.g. Granny, the captain, the boss' : 'e.g. other spellings', onChange: (e) => setAliases(e.target.value) })] }), _jsxs("div", { className: "row-2", children: [_jsxs("label", { children: ["Kind", _jsx("select", { value: kind, onChange: (e) => setKind(e.target.value), children: kindsShown(genre, entry ? [entry.kind] : []).map((k) => (_jsx("option", { value: k, children: kindLabel(genre, k) }, k))) })] }), kind === 'person' && (_jsxs("label", { children: ["Pronouns", _jsxs("select", { value: gender, onChange: (e) => setGender(e.target.value), children: [_jsx("option", { value: "", children: "Not set" }), _jsx("option", { value: "he", children: "he / him" }), _jsx("option", { value: "she", children: "she / her" }), _jsx("option", { value: "they", children: "they / them" }), _jsx("option", { value: "it", children: "it" })] })] }))] }), _jsxs("label", { children: ["Note ", _jsx("span", { className: "muted small", children: plain ? '(optional)' : '(optional, also sent to the translator)' }), _jsx("input", { value: note, placeholder: "e.g. always call him Senior Brother", onChange: (e) => setNote(e.target.value) })] }), _jsxs("label", { children: ["How it looks ", _jsx("span", { className: "muted small", children: "(a picture description to paste into an image app)" }), _jsx("textarea", { rows: kind === 'person' ? 3 : 5, value: look, placeholder: "What you would see: shape, size, colours, light, mood", onChange: (e) => setLook(e.target.value) })] }), look.trim() && (_jsxs("button", { type: "button", className: "btn ghost", onClick: () => {
                        void navigator.clipboard?.writeText(picturePrompt({ ...entry, english: english.trim(), kind, look }, book?.artStyle)).then(() => setCopied(true));
                    }, children: [_jsx(Copy, { size: 16 }), " ", copied ? 'Copied: paste it into ChatGPT' : 'Copy picture prompt'] })), _jsxs("label", { className: "look-row", children: [_jsxs("span", { children: [locked ? _jsx(Lock, { size: 14 }) : _jsx(Unlock, { size: 14 }), " Lock (never change this name)"] }), _jsx("input", { type: "checkbox", className: "switch", checked: locked, onChange: (e) => setLocked(e.target.checked) })] }), error && _jsx("p", { className: "warn small", children: error }), _jsxs("div", { className: "row between", children: [entry ? (_jsxs("button", { type: "button", className: "btn danger", onClick: () => void remove(), children: [_jsx(Trash2, { size: 16 }), " ", entry.status === 'review' ? 'Reject' : 'Delete'] })) : (_jsx("span", {})), _jsx("button", { className: "pill-btn small", type: "submit", children: _jsx("span", { children: entry?.status === 'review' ? 'Approve' : 'Save' }) })] })] }) }));
}
