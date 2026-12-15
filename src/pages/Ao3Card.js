import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useState } from 'react';
/**
 * An AO3 work's details on its book page, the way AO3 shows them: rating, warnings, fandoms, relationships, characters
 * and tags, the summary, and how far the work has got. Warnings show up front, as on AO3. Links go to the work on AO3.
 */
export function Ao3Card({ work, notice }) {
    const [allTags, setAllTags] = useState(false);
    const tags = allTags ? work.tags : work.tags.slice(0, 8);
    const row = (label, values) => values && values.length > 0 && (_jsxs("div", { className: "ao3-row", children: [_jsx("dt", { children: label }), _jsx("dd", { children: values.map((v) => (_jsx("span", { className: "ao3-tag", children: v }, v))) })] }));
    return (_jsxs("section", { className: "ao3-card glass", "aria-label": "Archive of Our Own", children: [notice && (_jsx("p", { className: "small", role: "status", children: notice === 'updated' ? 'New chapters added from the newer download. Your notes and progress are as they were.' : 'This download has no new chapters.' })), _jsxs("div", { className: "row between", children: [_jsx("strong", { children: "Archive of Our Own" }), _jsx("span", { className: "muted small", children: [work.words ? `${work.words.toLocaleString()} words` : '', work.chapters ? `${work.chapters} chapters` : '', work.complete === false ? 'in progress' : work.complete ? 'complete' : '']
                            .filter(Boolean)
                            .join(' · ') })] }), work.summary && _jsx("p", { className: "ao3-summary", children: work.summary }), _jsxs("dl", { className: "ao3-tags", children: [row('Rating', work.rating ? [work.rating] : []), row('Warnings', work.warnings), row('Fandom', work.fandoms), row('Relationships', work.relationships), row('Characters', work.characters), row('Tags', tags)] }), work.tags.length > 8 && (_jsx("button", { type: "button", className: "link small", onClick: () => setAllTags(!allTags), children: allTags ? 'Fewer tags' : `All ${work.tags.length} tags` })), work.url && (_jsxs("div", { className: "row-btns", children: [_jsx("a", { className: "btn ghost", href: work.url, target: "_blank", rel: "noopener noreferrer", children: "Open on AO3" }), work.complete === false && (_jsx("a", { className: "btn ghost", href: work.url, target: "_blank", rel: "noopener noreferrer", children: "New chapters? Download again" }))] })), work.complete === false && (_jsx("p", { className: "muted small", children: "For new chapters, download the EPUB again on AO3 and import it: only the new chapters are added." }))] }));
}
