import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { htmlLangOfText } from '../languages';
import { useState } from 'react';
import { picturePrompt } from '../art';
import { genreOf, kindLabel } from '../genres';
import { Sheet } from '../components';
import { db } from '../db';
import { useLive } from '../hooks';
import { usePictureUrl } from '../picture';
import { ProfileLink } from './Character';
/** A short explanation of a glossary name, opened from the reader: what it is, without leaving the chapter. */
export function GlossaryCard({ entry, onClose }) {
    const book = useLive(() => db.books.get(entry.bookId), [entry.bookId]);
    const p = entry.profile;
    const person = entry.kind === 'person';
    const lead = p?.line ?? entry.note;
    const lists = person
        ? [
            ['Who', p?.about ?? []],
            ['Powers', p?.powers ?? []],
            ['Status', p?.status ?? []],
        ]
        : [['', (p?.about ?? []).filter((f) => f.text !== entry.note)]];
    const empty = !lead && lists.every(([, l]) => !l.length);
    const scene = usePictureUrl(person ? undefined : entry.picture, entry.id);
    // A person's face, big: cropped to the face at first, tap to see the whole picture.
    const face = usePictureUrl(person ? entry.picture : undefined, `card-${entry.id}`);
    const [whole, setWhole] = useState(false);
    return (_jsx(Sheet, { title: entry.english, onClose: onClose, children: _jsxs("div", { className: "g-card", children: [scene && _jsx("img", { className: "g-card-art", src: scene, alt: entry.english }), face && (_jsx("button", { type: "button", className: `g-card-portrait${whole ? ' whole' : ''}`, "aria-label": whole ? 'Show the face' : 'Show the whole picture', onClick: () => setWhole(!whole), children: _jsx("img", { src: face, alt: entry.english }) })), _jsx("div", { className: "g-card-head", children: _jsxs("div", { children: [_jsx("span", { className: "chip", children: kindLabel(genreOf(book), entry.kind) }), entry.gender && _jsx("span", { className: "chip", children: entry.gender }), entry.original !== entry.english && (_jsx("p", { className: "muted small", lang: htmlLangOfText(entry.original, book?.language), children: entry.original }))] }) }), lead && _jsx("p", { className: "g-card-lead", children: lead }), lists.map(([title, facts]) => facts.length ? (_jsxs("section", { children: [title && _jsx("h3", { children: title }), _jsx("ul", { children: facts.slice(0, 6).map((f, i) => (_jsxs("li", { children: [f.text, _jsxs("em", { children: [" \u00B7 ", f.chapter ? `Ch. ${f.chapter}` : f.guide ? 'guide' : 'yours'] })] }, i))) })] }, title || 'about')) : null), empty && _jsx("p", { className: "muted small", children: "No explanation yet. \"New in the story\" or the book guide on the cast can fill it in." }), entry.aliases?.length ? _jsxs("p", { className: "muted small", children: ["Also: ", entry.aliases.join(', ')] }) : null, entry.look && _jsx(LookBox, { entry: entry }), person && _jsx(ProfileLink, { entry: entry })] }) }));
}
/** How it looks, with a button that copies the whole picture prompt (description and the book's art style). */
export function LookBox({ entry }) {
    const book = useLive(async () => (await db.books.get(entry.bookId)) ?? null, [entry.bookId]);
    const [copied, setCopied] = useState(false);
    return (_jsxs("details", { className: "look-box", children: [_jsxs("summary", { children: ["How it looks", entry.picture ? '' : ' (for a picture)'] }), _jsx("p", { children: entry.look }), _jsx("button", { type: "button", className: "pill-btn small", onClick: () => void navigator.clipboard?.writeText(picturePrompt(entry, book?.artStyle)).then(() => setCopied(true)), children: _jsx("span", { children: copied ? 'Copied: paste it into ChatGPT' : 'Copy picture prompt' }) }), _jsx("p", { className: "muted small", children: "Then add the picture with Edit on the cast page." })] }));
}
/** A big picture in the chapter, after the paragraph that first names the place, god or group. Tap for its card. */
export function StoryPicture({ entry, onOpen }) {
    const url = usePictureUrl(entry.picture, entry.id);
    if (!url)
        return null;
    return (_jsxs("figure", { className: "story-art", onClick: (e) => (e.stopPropagation(), onOpen()), children: [_jsx("img", { src: url, alt: entry.english, loading: "lazy" }), _jsx("figcaption", { children: entry.english })] }));
}
