import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { ArrowDownUp, MapPin, MessageSquare, Quote, Sparkles } from 'lucide-react';
import { useMemo, useState } from 'react';
import { Face } from '../pages/World';
import { buildTimeline } from './timeline';
/** The timeline page: sections by arc, newest first by default (where I am in the story is what I came for). */
export function Timeline({ data, world, onOpen }) {
    const [oldestFirst, setOldestFirst] = useState(false);
    const sections = useMemo(() => buildTimeline(world), [world]);
    const byId = useMemo(() => new Map(world.entries.map((e) => [e.id, e])), [world]);
    const chapterId = useMemo(() => new Map(data.chapters.map((c) => [c.number, c.id])), [data]);
    const shown = oldestFirst ? sections : [...sections].reverse().map((s) => ({ ...s, rows: [...s.rows].reverse() }));
    const count = world.events.length;
    return (_jsxs("div", { className: "world-scroll world-timeline", children: [_jsxs("div", { className: "world-tl-head", children: [_jsxs("p", { children: [_jsx("b", { children: count }), " ", count === 1 ? 'event' : 'events', " up to chapter ", _jsx("b", { children: world.line })] }), _jsxs("button", { type: "button", className: "world-tool wide", onClick: () => setOldestFirst(!oldestFirst), children: [_jsx(ArrowDownUp, { size: 14 }), oldestFirst ? 'First to last' : 'Last to first'] })] }), !sections.length && (_jsxs("div", { className: "world-empty", children: [_jsx("h2", { children: "Nothing yet" }), _jsx("p", { children: "Events, first appearances and your highlights will gather here as you read." })] })), shown.map((section) => (_jsxs("section", { className: "world-arc", children: [_jsxs("header", { children: [_jsx("h2", { children: section.title }), _jsxs("span", { children: ["Ch. ", section.from, section.to !== section.from ? `–${section.to}` : ''] })] }), _jsx("ol", { children: section.rows.map((row, i) => {
                            const link = chapterId.get(row.chapter);
                            const chip = (_jsx("a", { className: "world-tl-ch", href: link ? `#/chapter/${link}` : undefined, "aria-label": `Open chapter ${row.chapter}`, children: row.chapter }));
                            if (row.kind === 'event') {
                                const who = (row.event.who ?? []).map((id) => byId.get(id)).filter((e) => !!e);
                                const where = row.event.where ? byId.get(row.event.where) : undefined;
                                return (_jsxs("li", { className: "world-tl-row world-tl-event", children: [chip, _jsxs("div", { className: "world-tl-card", children: [_jsx("h3", { children: row.event.title }), row.event.detail && _jsx("p", { children: row.event.detail }), (who.length > 0 || where) && (_jsxs("div", { className: "world-tl-tags", children: [who.map((e) => (_jsxs("button", { type: "button", onClick: () => onOpen(e.id, 'people'), children: [_jsx(Face, { entry: e, size: 22 }), e.english] }, e.id))), where && (_jsxs("button", { type: "button", className: "place", onClick: () => onOpen(where.id, 'places'), children: [_jsx(MapPin, { size: 13 }), where.english] }))] }))] })] }, `e${row.event.id}`));
                            }
                            if (row.kind === 'arrivals') {
                                return (_jsxs("li", { className: "world-tl-row world-tl-arrivals", children: [chip, _jsxs("div", { children: [_jsxs("span", { className: "world-tl-kicker", children: [_jsx(Sparkles, { size: 12 }), " First appear"] }), _jsx("div", { className: "world-tl-tags", children: row.entries.map((e) => (_jsxs("button", { type: "button", className: e.kind === 'place' ? 'place' : '', onClick: () => onOpen(e.id, e.kind === 'place' ? 'places' : 'people'), children: [e.kind === 'place' ? _jsx(MapPin, { size: 13 }) : _jsx(Face, { entry: e, size: 22 }), e.english] }, e.id))) })] })] }, `a${row.chapter}-${i}`));
                            }
                            return (_jsxs("li", { className: "world-tl-row world-tl-note", children: [chip, _jsxs("a", { className: "world-tl-mine", href: link ? `#/chapter/${link}` : undefined, children: [_jsxs("span", { className: "world-tl-kicker", children: [row.note.kind === 'highlight' ? _jsx(Quote, { size: 12 }) : _jsx(MessageSquare, { size: 12 }), " ", row.note.kind === 'highlight' ? 'You kept' : 'You wrote'] }), row.note.quote && _jsx("q", { children: row.note.quote }), row.note.body && _jsx("p", { children: row.note.body })] })] }, `n${row.note.id}`));
                        }) })] }, `${section.title}-${section.from}`)))] }));
}
