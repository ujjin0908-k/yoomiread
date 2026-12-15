import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { ChevronLeft, ChevronRight, Download, Share2, X } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useLive } from '../hooks';
import { wrapInput } from '../queries';
import { parsePeriod, periodId, periodName, wrapFor } from '../wrapped/data';
import { loadAssets, pagePng, savePicture, sharePicture } from '../wrapped/exportImage';
import { accountsAvailable, signedIn } from '../account';
import { postFeed } from '../friends/friends';
import { hours } from '../stats';
import { readerType } from '../wrapped/data';
import { Users } from 'lucide-react';
import { PAGE_H, PAGE_W, pagesFor } from '../wrapped/Pages';
/**
 * Reading Wrapped: a month or a year as a little book of pages to swipe through (src/wrapped/Pages.tsx), each one
 * saved as a picture or shared to a story. Opened from the Stats tab at #/wrapped/2026 or #/wrapped/2026-11.
 */
export function WrappedPage({ id }) {
    const period = parsePeriod(id);
    const input = useLive(wrapInput, [], 'wrap-input');
    const wrap = useMemo(() => (input && period ? wrapFor(input, period) : undefined), [input, id]); // eslint-disable-line react-hooks/exhaustive-deps
    const pages = useMemo(() => (wrap ? pagesFor(wrap) : []), [wrap]);
    const [assets, setAssets] = useState();
    const [index, setIndex] = useState(0);
    const [busy, setBusy] = useState();
    const [note, setNote] = useState('');
    const scroller = useRef(null);
    const svgs = useRef([]);
    // The covers on the pages and the cat's pictures, loaded once as data so saved pictures carry them.
    useEffect(() => {
        if (!wrap)
            return;
        const books = [wrap.top?.book, ...wrap.finished, ...wrap.started].filter((b) => !!b);
        let live = true;
        void loadAssets(books).then((a) => live && setAssets(a));
        return () => {
            live = false;
        };
    }, [wrap]);
    if (!period) {
        return (_jsxs("main", { className: "wrapped-page", children: [_jsx("p", { className: "wrapped-empty", children: "That Wrapped doesn't exist." }), _jsx("a", { className: "pill-btn", href: "#/stats", children: "Back to Stats" })] }));
    }
    const name = periodName(period);
    const go = (i) => {
        const el = scroller.current;
        if (!el)
            return;
        const clamped = Math.max(0, Math.min(pages.length - 1, i));
        const target = el.children[clamped];
        target?.scrollIntoView({ behavior: 'smooth', inline: 'center', block: 'nearest' });
    };
    const onScroll = () => {
        const el = scroller.current;
        if (!el)
            return;
        const centre = el.scrollLeft + el.clientWidth / 2;
        let best = 0;
        [...el.children].forEach((c, i) => {
            const box = c;
            if (Math.abs(box.offsetLeft + box.offsetWidth / 2 - centre) < Math.abs(el.children[best].offsetLeft + el.children[best].offsetWidth / 2 - centre))
                best = i;
        });
        setIndex(best);
    };
    async function picture(kind) {
        const svg = svgs.current[index];
        if (!svg || !assets)
            return;
        setBusy(kind);
        setNote('');
        try {
            const png = await pagePng(svg);
            const file = `yoomiread-wrapped-${periodId(period)}-${index + 1}.png`;
            if (kind === 'save') {
                savePicture(png, file);
                setNote('Picture saved.');
            }
            else {
                const how = await sharePicture(png, file);
                if (how === 'saved')
                    setNote('Sharing pictures isn’t possible here, so it was saved instead.');
            }
        }
        catch (e) {
            setNote(e instanceof Error ? e.message : 'The picture could not be made.');
        }
        finally {
            setBusy(undefined);
        }
    }
    const empty = wrap && wrap.totalMinutes === 0;
    return (_jsxs("main", { className: "wrapped-page", children: [_jsxs("header", { className: "wrapped-top", children: [_jsx("a", { className: "round-btn", href: "#/stats", "aria-label": "Close", children: _jsx(X, { size: 20 }) }), _jsxs("span", { className: "wrapped-title", children: [name, " Wrapped"] }), _jsx("span", { className: "wrapped-count", "aria-live": "polite", children: pages.length && !empty ? `${index + 1} / ${pages.length}` : '' })] }), empty ? (_jsxs("div", { className: "wrapped-empty", children: [_jsx("img", { src: "/mascot/cat-resting.png", alt: "", width: 160, height: 160 }), _jsxs("p", { children: ["No reading in ", name, " yet. Open a book and the cat will start keeping count."] })] })) : (_jsxs(_Fragment, { children: [_jsx("div", { className: "wrapped-book", ref: scroller, onScroll: onScroll, role: "region", "aria-roledescription": "carousel", "aria-label": `${name} Wrapped`, children: pages.map((p, i) => (_jsx("div", { className: "wrapped-sheet", "aria-roledescription": "page", "aria-label": `${p.label}, page ${i + 1} of ${pages.length}`, children: assets ? (_jsx("svg", { ref: (el) => (svgs.current[i] = el), viewBox: `0 0 ${PAGE_W} ${PAGE_H}`, role: "img", "aria-label": p.label, children: p.draw(assets, i + 1, pages.length) })) : (_jsx("div", { className: "wrapped-loading" })) }, p.key))) }), _jsx("button", { type: "button", className: "wrapped-turn prev", "aria-label": "Previous page", disabled: index === 0, onClick: () => go(index - 1), children: _jsx(ChevronLeft, { size: 22 }) }), _jsx("button", { type: "button", className: "wrapped-turn next", "aria-label": "Next page", disabled: index >= pages.length - 1, onClick: () => go(index + 1), children: _jsx(ChevronRight, { size: 22 }) }), _jsxs("footer", { className: "wrapped-bar", children: [_jsx("div", { className: "wrapped-dots", "aria-hidden": "true", children: pages.map((p, i) => (_jsx("i", { className: i === index ? 'on' : '' }, p.key))) }), _jsxs("div", { className: "wrapped-actions", children: [_jsxs("button", { type: "button", className: "pill-btn", disabled: !assets || !!busy, onClick: () => void picture('share'), children: [_jsx(Share2, { size: 18 }), " ", busy === 'share' ? 'Making it…' : 'Share'] }), _jsxs("button", { type: "button", className: "pill-btn ghost", disabled: !assets || !!busy, onClick: () => void picture('save'), children: [_jsx(Download, { size: 18 }), " ", busy === 'save' ? 'Making it…' : 'Save picture'] })] }), accountsAvailable && signedIn() && wrap && (_jsxs("button", { type: "button", className: "link small wrapped-post", onClick: async () => {
                                    try {
                                        const type = readerType(wrap.peak);
                                        await postFeed({
                                            kind: 'wrapped',
                                            book_title: name,
                                            note: [hours(wrap.totalMinutes), type, wrap.genres[0]?.label].filter(Boolean).join(' · '),
                                            rating: null,
                                            to_user: null,
                                        });
                                        setNote('Posted to your friends’ feed.');
                                    }
                                    catch (e) {
                                        setNote(e instanceof Error ? e.message : 'It could not be posted.');
                                    }
                                }, children: [_jsx(Users, { size: 15 }), " Post to friends"] })), note && (_jsx("p", { className: "wrapped-note", role: "status", children: note }))] })] }))] }));
}
