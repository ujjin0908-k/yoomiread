import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useState } from 'react';
/**
 * A reader's name card in the zine look (the Wrapped style): dark page, pink burst, striped page edge, a badge, what
 * they're reading, a line they kept, and a few numbers. `mini` is the smaller card in the friends list.
 * A line that could spoil a book I'm reading is blurred until tapped (`spoils`).
 */
export function ZineCard({ card, mini, spoils, code }) {
    const [shown, setShown] = useState(false);
    const chips = [
        card.hours ? `${card.hours}h this year` : '',
        card.streak ? `${card.streak}-day streak` : '',
        card.genres ?? '',
        card.theories ? `Theories: ${card.theories}` : '',
        card.wrapped ?? '',
    ].filter(Boolean);
    const progress = card.now_total ? Math.min(1, (card.now_chapter ?? 0) / card.now_total) : 0;
    return (_jsxs("article", { className: `zine-card${mini ? ' mini' : ''}`, "aria-label": `${card.name}’s reader card`, children: [_jsx("span", { className: "zine-edge", "aria-hidden": "true" }), _jsx("svg", { className: "zine-burst", viewBox: "0 0 120 120", "aria-hidden": "true", children: _jsx("polygon", { points: "60,4 70,38 104,22 88,54 118,64 86,74 100,108 68,92 60,118 50,92 18,108 34,74 2,64 32,54 16,22 50,38" }) }), _jsx("img", { className: "zine-cat", src: "/mascot/cat-sly.png", alt: "", width: 120, height: 120, draggable: false }), _jsxs("div", { className: "zine-head", children: [_jsx("span", { className: "zine-kicker", children: "READER CARD" }), _jsx("h3", { className: "zine-name", children: card.name }), card.badge && _jsx("span", { className: "zine-badge", children: card.badge.toUpperCase() })] }), card.now_title && (_jsxs("div", { className: "zine-now", children: [_jsx("span", { className: "zine-kicker", children: "NOW READING" }), _jsx("span", { className: "zine-title", children: card.now_title }), !!card.now_total && (_jsxs(_Fragment, { children: [_jsxs("span", { className: "zine-small", children: ["Chapter ", card.now_chapter ?? 0, " of ", card.now_total] }), _jsx("span", { className: "zine-bar", children: _jsx("span", { style: { width: `${Math.round(progress * 100)}%` } }) })] }))] })), card.line && !mini && (_jsx("div", { className: "zine-line", children: spoils && !shown ? (_jsxs("button", { type: "button", className: "zine-spoiler", onClick: () => setShown(true), children: [_jsxs("span", { className: "zine-blur", "aria-hidden": "true", children: ["\u201C", card.line, "\u201D"] }), _jsxs("span", { className: "zine-small", children: ["Might spoil ", card.line_book, card.line_chapter ? `, chapter ${card.line_chapter}` : '', ". Tap to show."] })] })) : (_jsxs(_Fragment, { children: [_jsx("q", { children: card.line }), card.line_book && _jsxs("span", { className: "zine-small", children: ["A line I kept \u00B7 ", card.line_book] })] })) })), chips.length > 0 && (_jsx("div", { className: "zine-chips", children: (mini ? chips.slice(0, 2) : chips).map((c) => (_jsx("span", { children: c }, c))) })), !mini && (_jsxs("div", { className: "zine-foot", children: [_jsx("span", { children: "YOOMIREAD" }), code && _jsxs("span", { children: ["CODE ", code.slice(0, 4), " ", code.slice(4)] })] }))] }));
}
