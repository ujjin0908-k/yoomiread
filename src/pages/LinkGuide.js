import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { Check, X } from 'lucide-react';
import { LINK_SITES } from '../import/sites';
/** What to do and what not to do with a web link, shown every time a link screen opens. */
export const LINK_DOS = [
    "Paste a novel's contents page to add many chapters, or one chapter's link.",
    'Use a site from the list below.',
    'Check the chapter opens in your browser without logging in.',
    'Keep the app open while it reads.',
];
export const LINK_DONTS = [
    "Paste locked or paid chapters: they can't be read.",
    'Paste links from other sites.',
    'Add hundreds at once: 20 at a time is kinder to the site.',
    'Share or post what you add: it is for your own reading.',
];
export function LinkGuide() {
    const group = (title, lines, kind) => (_jsxs("div", { className: kind, children: [_jsx("strong", { children: title }), _jsx("ul", { children: lines.map((line) => (_jsxs("li", { children: [kind === 'do' ? _jsx(Check, { size: 14, "aria-hidden": true }) : _jsx(X, { size: 14, "aria-hidden": true }), " ", _jsx("span", { children: line })] }, line))) })] }));
    return (_jsxs("div", { className: "link-guide small", "aria-label": "How to use a web link", children: [group('Do', LINK_DOS, 'do'), group("Don't", LINK_DONTS, 'dont')] }));
}
/** The sites the link import can read, as links with a short note each. */
export function LinkSites() {
    return (_jsxs("div", { className: "link-sites", children: [_jsx("p", { className: "small", children: _jsx("strong", { children: "Sites YoomiRead can read" }) }), _jsx("ul", { className: "small", children: LINK_SITES.map((site) => (_jsxs("li", { children: [_jsx("a", { href: `https://${site.host}/`, target: "_blank", rel: "noopener noreferrer", children: site.name }), ' ', _jsxs("span", { className: "muted", children: ["\u00B7 ", site.note] })] }, site.host))) })] }));
}
