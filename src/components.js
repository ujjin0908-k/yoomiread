import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { htmlLangOf } from './languages';
import { BarChart3, Cat, ChevronLeft, Home, LibraryBig, Users, X } from 'lucide-react';
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePictureUrl } from './picture';
import { motionOk } from './motion';
import { go } from './hooks';
import { withoutSpeakerTags } from './translate/prompt';
export function Stars({ value, onChange, size = 'md' }) {
    const v = value ?? 0;
    return (_jsx("span", { className: `stars stars-${size}`, role: onChange ? 'radiogroup' : 'img', "aria-label": `${v} of 5 stars`, children: [1, 2, 3, 4, 5].map((i) => {
            const fill = v >= i ? 'full' : v >= i - 0.5 ? 'half' : 'empty';
            const star = _jsx("span", { className: `star star-${fill}`, children: "\u2605" });
            if (!onChange)
                return _jsx("span", { children: star }, i);
            // Tap once for a full star, tap the same star again for a half star.
            return (_jsx("button", { type: "button", className: "star-btn", "aria-label": `${i} stars`, onClick: () => onChange(v === i ? i - 0.5 : i), children: star }, i));
        }) }));
}
/**
 * A sheet that rises from the bottom. It slides away when closed, and can be dragged down by its top edge.
 * `locked` keeps it open (while a translation is running, for example).
 */
export function Sheet({ title, onClose, locked, children }) {
    const [closing, setClosing] = useState(false);
    const sheet = useRef(null);
    const drag = useRef();
    const latest = useRef({ onClose, locked });
    latest.current = { onClose, locked };
    const close = useCallback(() => {
        if (latest.current.locked)
            return;
        if (motionOk())
            setClosing(true);
        else
            latest.current.onClose();
    }, []);
    useEffect(() => {
        if (!closing)
            return;
        const t = window.setTimeout(() => latest.current.onClose(), 200);
        return () => window.clearTimeout(t);
    }, [closing]);
    useEffect(() => {
        const onKey = (e) => e.key === 'Escape' && close();
        window.addEventListener('keydown', onKey);
        return () => window.removeEventListener('keydown', onKey);
    }, [close]);
    function dragStart(e) {
        if (locked || e.target.closest('button, a, input'))
            return;
        drag.current = { y: e.clientY, moved: 0 };
        e.currentTarget.setPointerCapture(e.pointerId);
    }
    function dragMove(e) {
        if (!drag.current || !sheet.current)
            return;
        drag.current.moved = Math.max(0, e.clientY - drag.current.y);
        sheet.current.style.transition = 'none';
        sheet.current.style.transform = `translateY(${drag.current.moved}px)`;
    }
    function dragEnd() {
        if (!drag.current || !sheet.current)
            return;
        const far = drag.current.moved > 90;
        drag.current = undefined;
        sheet.current.style.transition = '';
        if (far)
            close();
        else
            sheet.current.style.transform = '';
    }
    return (_jsx("div", { className: `sheet-backdrop${closing ? ' closing' : ''}`, onClick: close, children: _jsxs("div", { ref: sheet, className: "sheet", role: "dialog", "aria-modal": "true", "aria-label": title, onClick: (e) => e.stopPropagation(), children: [_jsxs("div", { className: "sheet-handle", onPointerDown: dragStart, onPointerMove: dragMove, onPointerUp: dragEnd, onPointerCancel: dragEnd, children: [_jsx("div", { className: "sheet-grip", "aria-hidden": "true" }), _jsxs("div", { className: "sheet-head", children: [_jsx("h2", { children: title }), _jsx("button", { type: "button", className: "round-btn", "aria-label": "Close", onClick: close, children: _jsx(X, { size: 18 }) })] })] }), children] }) }));
}
/** Top bar for inner pages: round back button, centered title, actions on the right. */
export function TopBar({ back, title, right, away }) {
    return (_jsxs("header", { className: `topbar${away ? ' away' : ''}`, children: [_jsx("a", { className: "round-btn", href: `#/${back}`, "aria-label": "Back", children: _jsx(ChevronLeft, { size: 20 }) }), _jsx("span", { className: "topbar-title", children: title }), _jsx("div", { className: "topbar-right", children: right })] }));
}
/** Big serif page title used on the tab pages. */
export function PageTitle({ title, sub, right, icon }) {
    return (_jsxs("header", { className: "page-title", children: [icon && _jsx("img", { className: "app-icon", src: "/icon-192.png", alt: "", width: 52, height: 52 }), _jsxs("div", { className: "page-title-text", children: [_jsxs("h1", { children: [title, _jsx("i", { className: "dot", "aria-hidden": "true", children: "." })] }), sub && _jsx("p", { children: sub })] }), right] }));
}
const TABS = [
    { href: '', label: 'Home', icon: Home },
    { href: 'library', label: 'Library', icon: LibraryBig },
    { href: 'friends', label: 'Friends', icon: Users },
    { href: 'ask', label: 'Ask', icon: Cat },
    { href: 'stats', label: 'Stats', icon: BarChart3 },
];
// Remembered between pages, so the marker slides from the tab you left to the one you opened.
let lastTab = 0;
export function TabBar({ active }) {
    const index = Math.max(0, TABS.findIndex((t) => t.href === active));
    const [at, setAt] = useState(lastTab);
    useLayoutEffect(() => {
        lastTab = index;
        const frame = requestAnimationFrame(() => setAt(index));
        return () => cancelAnimationFrame(frame);
    }, [index]);
    return (_jsxs("nav", { className: "tabbar", "aria-label": "Main", children: [_jsx("span", { className: "tab-pill", "aria-hidden": "true", style: { transform: `translateX(calc(${at} * (100% + 2px)))` } }), TABS.map(({ href, label, icon: Icon }) => (_jsxs("a", { href: `#/${href}`, className: active === href ? 'on' : '', "aria-current": active === href ? 'page' : undefined, children: [_jsx(Icon, { size: 21, strokeWidth: 1.7 }), _jsx("span", { children: label })] }, label)))] }));
}
// Fallback covers: a few paper tones, chosen from the title so a book keeps its color.
const TONES = ['olive', 'ink', 'clay', 'sage', 'night'];
function tone(title) {
    let h = 0;
    for (const c of title)
        h = (h * 31 + c.charCodeAt(0)) >>> 0;
    return TONES[h % TONES.length];
}
/** Book cover: the real image if there is one, else a made-up cover with the title. */
export function Cover({ book, shape = 'rect', size = 'md' }) {
    const url = usePictureUrl(book.cover, book.id);
    // A picture the phone cannot show falls back to the made-up cover, not a broken-image icon.
    const [failed, setFailed] = useState();
    return (_jsx("div", { className: `cover cover-${shape} cover-${size}`, "aria-hidden": "true", children: url && url !== failed ? (_jsx("img", { src: url, alt: "", onError: () => setFailed(url) })) : (_jsxs("div", { className: `cover-made tone-${tone(book.title)}`, children: [_jsx("span", { className: "cover-rule" }), _jsx("span", { className: "cover-name", lang: htmlLangOf(book.language), children: book.title }), _jsx("span", { className: "cover-orn", children: "\u2766" }), book.author && _jsx("span", { className: "cover-author", children: book.author })] })) }));
}
export function ProgressBar({ value, label }) {
    const pct = Math.round(Math.min(1, Math.max(0, value)) * 100);
    return (_jsx("div", { className: "bar", role: "progressbar", "aria-valuenow": pct, "aria-valuemin": 0, "aria-valuemax": 100, "aria-label": label, children: _jsx("span", { style: { width: `${pct}%` } }) }));
}
/** The one message for features that need AI before it is set up, with a way to Settings. */
export function NeedAI({ to, className = 'warn small' }) {
    return (_jsxs("p", { className: className, children: ["Set up AI in ", _jsx("a", { href: "#/settings", children: "Settings" }), " first", to ? ` to ${to}` : '', "."] }));
}
/** A button that adds the free sample book and opens it. */
export function SampleButton({ className = 'btn' }) {
    const [state, setState] = useState('');
    return (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: className, disabled: state === 'busy', onClick: () => {
                    setState('busy');
                    void import('./sample')
                        .then(({ addSampleBook }) => addSampleBook())
                        .then((id) => go(`book/${id}`))
                        .catch((e) => setState(e instanceof Error ? e.message : 'The sample book could not be added.'));
                }, children: state === 'busy' ? 'Adding the sample…' : 'Try a free sample book' }), state && state !== 'busy' && _jsx("p", { className: "warn small center", children: state })] }));
}
export function Empty({ title, children }) {
    return (_jsxs("div", { className: "empty", children: [_jsx("span", { className: "empty-orn", "aria-hidden": "true", children: "\u2766" }), _jsx("h3", { children: title }), children && _jsx("p", { children: children })] }));
}
/**
 * Shown while translating: the cat in the wizard hat works his wand (the owner's own animated picture) and the English
 * streams in beneath him. A still copy of the same picture shows when animations are off.
 */
export function Working({ label, peek }) {
    return (_jsxs("div", { className: "working", role: "status", "aria-live": "polite", children: [_jsx("div", { className: "working-figure", "aria-hidden": "true", children: _jsx("img", { src: `/mascot/cat-working.${motionOk() ? 'gif' : 'png'}`, alt: "", width: 132, height: 132, draggable: false }) }), _jsxs("p", { className: "working-label", children: [label, _jsxs("span", { className: "dots", "aria-hidden": "true", children: [_jsx("i", {}), _jsx("i", {}), _jsx("i", {})] })] }), peek ? (_jsxs("p", { className: "peek", lang: "en", children: [withoutSpeakerTags(peek).slice(-260), _jsx("span", { className: "caret", "aria-hidden": "true" })] })) : null] }));
}
/** A book with thickness: front cover, spine and page edges. It sways and floats a little. */
export function Book3D({ book, size = 'md' }) {
    return (_jsxs("div", { className: `book3d book3d-${size}`, children: [_jsx("div", { className: "book3d-float", children: _jsxs("div", { className: "book3d-body", children: [_jsx("span", { className: "book3d-back" }), _jsx("span", { className: "book3d-spine" }), _jsx("span", { className: "book3d-pages" }), _jsxs("div", { className: "book3d-front", children: [_jsx(Cover, { book: book, size: "lg" }), _jsx("span", { className: "book3d-shine" })] })] }) }), _jsx("span", { className: "book3d-shadow" })] }));
}
/**
 * A frosted pocket with a few covers tucked in. Open, the covers fan up and out.
 * With `href` it is a link; with `onClick` a button that reports whether it is open.
 */
export function Pocket({ label, count, books, tint, open, href, onClick, children, }) {
    const shown = books.slice(0, 4);
    const inside = (_jsxs(_Fragment, { children: [shown.map((b, i) => (_jsx("span", { className: "pocket-cv", style: { ['--k']: i - (shown.length - 1) / 2 }, children: _jsx(Cover, { book: b, size: "sm" }) }, b.id))), _jsx("span", { className: "pocket-front" }), children, _jsxs("span", { className: "pocket-label", children: [_jsx("b", { children: label }), _jsxs("span", { children: [count, " ", count === 1 ? 'book' : 'books'] })] })] }));
    const className = `pocket tint-${tint}${open ? ' open' : ''}`;
    return href ? (_jsx("a", { className: className, href: href, children: inside })) : (_jsx("button", { type: "button", className: className, "aria-pressed": open, onClick: onClick, children: inside }));
}
/** "Start → end" or "End → start" for a chapter list. */
export function OrderToggle({ order, onChange }) {
    return (_jsx("button", { type: "button", className: "link order-toggle", "aria-label": order === 'start' ? 'Chapters from the start. Tap to show the newest first.' : 'Newest chapters first. Tap to show from the start.', onClick: () => onChange(order === 'start' ? 'end' : 'start'), children: order === 'start' ? '↓ First to last' : '↑ Last to first' }));
}
