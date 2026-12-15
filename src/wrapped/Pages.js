import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { hours } from '../stats';
import { DAY_NAMES, PEAK_WORDS, periodName, readerType } from './data';
/**
 * Reading Wrapped's pages, the zine flip-book look the owner picked (2026-11-23): grainy peach, pink and black pages,
 * spiky bursts behind the big numbers, stars, comic panels and a striped page edge. Every page is one SVG at story size
 * (1080 × 1920) so the same drawing is shown on screen and saved as a picture (src/wrapped/exportImage.ts).
 * Pictures come in as data addresses so a saved picture carries them.
 */
export const PAGE_W = 1080;
export const PAGE_H = 1920;
const INK = '#14121f';
const CREAM = '#fbf3ea';
const PINK = '#f2a7a0';
const PEACH = '#f7c48d';
const LILAC = '#8f7bd6';
const DISPLAY = "'Bricolage Grotesque', 'Noto Serif SC', sans-serif";
const SERIF = "'Instrument Serif', 'Noto Serif SC', Georgia, serif";
const SANS = "Inter, -apple-system, 'PingFang SC', sans-serif";
/** The same random numbers every time for the same seed, so a page looks the same on screen and saved. */
function rng(seed) {
    let s = seed % 2147483647 || 1;
    return () => {
        s = (s * 16807) % 2147483647;
        return s / 2147483647;
    };
}
function burst(seed, cx, cy, r1, r2, n, sx = 1) {
    const r = rng(seed);
    const pts = [];
    for (let i = 0; i < n * 2; i++) {
        const a = (Math.PI * i) / n;
        const len = (i % 2 ? r2 : r1) * (0.8 + r() * 0.4);
        pts.push(`${(cx + Math.cos(a) * len * sx).toFixed(1)},${(cy + Math.sin(a) * len).toFixed(1)}`);
    }
    return pts.join(' ');
}
function Stars({ seed, n, x = 0, y = 0, w = PAGE_W, h = PAGE_H, colors }) {
    const r = rng(seed);
    return (_jsx("g", { "aria-hidden": "true", children: Array.from({ length: n }, (_, i) => {
            const cx = Math.round(x + r() * w);
            const cy = Math.round(y + r() * h);
            const s = 6 + Math.round(r() * 16);
            const fill = colors[Math.floor(r() * colors.length)];
            return _jsx("path", { d: `M${cx} ${cy - s}Q${cx} ${cy} ${cx + s} ${cy}Q${cx} ${cy} ${cx} ${cy + s}Q${cx} ${cy} ${cx - s} ${cy}Q${cx} ${cy} ${cx} ${cy - s}Z`, fill: fill }, i);
        }) }));
}
/** Paper grain over the whole page. */
function Grain({ id, opacity, freq = 0.8 }) {
    return (_jsxs(_Fragment, { children: [_jsxs("filter", { id: `grain-${id}`, x: "0", y: "0", width: "100%", height: "100%", children: [_jsx("feTurbulence", { type: "fractalNoise", baseFrequency: freq, numOctaves: 2, stitchTiles: "stitch" }), _jsx("feColorMatrix", { type: "saturate", values: "0" })] }), _jsx("rect", { width: PAGE_W, height: PAGE_H, filter: `url(#grain-${id})`, opacity: opacity })] }));
}
/** The striped edge of the pages, down the left side. */
function Edge({ x = 0, y = 0, h = PAGE_H, w = 30 }) {
    const colors = [PINK, '#2a2233', PEACH, LILAC];
    const rows = [];
    for (let i = 0, yy = y; yy < y + h; i++) {
        const hh = [18, 9, 18, 9][i % 4];
        rows.push(_jsx("rect", { x: x, y: yy, width: w, height: Math.min(hh, y + h - yy), fill: colors[i % 4] }, i));
        yy += hh;
    }
    return _jsx("g", { "aria-hidden": "true", children: rows });
}
function Footer({ n, total, dark }) {
    const fill = dark ? '#c9c2d9' : INK;
    return (_jsxs("g", { fontFamily: SANS, fontSize: 34, fill: fill, children: [_jsx("text", { x: 96, y: PAGE_H - 66, fontWeight: 600, letterSpacing: 3, children: "YOOMIREAD" }), _jsxs("text", { x: PAGE_W - 72, y: PAGE_H - 66, textAnchor: "end", children: [n, " / ", total] })] }));
}
/** Lines of text that fit a width, measured roughly: CJK characters are as wide as the font size, others about half. */
export function wrap(text, width, size, factor = 0.5, maxLines = 6) {
    const w = (s) => [...s].reduce((n, ch) => n + (/[⺀-￿]/.test(ch) ? size : ch === ' ' ? size * 0.28 : size * factor), 0);
    const words = /[⺀-￿]/.test(text) && !/\s/.test(text.trim()) ? [...text] : text.split(/\s+/);
    const join = (a, b) => (a ? (/[⺀-￿]$/.test(a) && /^[⺀-￿]/.test(b) ? a + b : `${a} ${b}`) : b);
    const lines = [];
    let line = '';
    for (const word of words) {
        const next = join(line, word);
        if (line && w(next) > width) {
            lines.push(line);
            line = word;
        }
        else
            line = next;
    }
    if (line)
        lines.push(line);
    if (lines.length > maxLines) {
        const cut = lines.slice(0, maxLines);
        cut[maxLines - 1] = `${cut[maxLines - 1].replace(/[\s.,;:!?]*$/, '')}…`;
        return cut;
    }
    return lines;
}
function Lines({ lines, x, y, size, lh, ...rest }) {
    return (_jsx("text", { x: x, y: y, fontSize: size, ...rest, children: lines.map((l, i) => (_jsx("tspan", { x: x, dy: i ? lh : 0, children: l }, i))) }));
}
/** A book's cover in a comic panel: its picture, or its title on a dark block. */
function Panel({ book, cover, x, y, w, h, rotate }) {
    const title = wrap(book.title, w - 60, 54, 0.52, 4);
    return (_jsxs("g", { transform: `rotate(${rotate} ${x + w / 2} ${y + h / 2})`, children: [_jsx("rect", { x: x, y: y, width: w, height: h, fill: CREAM, stroke: INK, strokeWidth: 9 }), cover ? (_jsx("image", { href: cover, x: x + 4.5, y: y + 4.5, width: w - 9, height: h - 9, preserveAspectRatio: "xMidYMid slice" })) : (_jsxs(_Fragment, { children: [_jsx("rect", { x: x + 4.5, y: y + 4.5, width: w - 9, height: h - 9, fill: "#2a2233" }), _jsx(Lines, { lines: title, x: x + 30, y: y + 90, size: 54, lh: 62, fill: CREAM, fontFamily: DISPLAY, fontWeight: 700 })] }))] }));
}
const dateWords = (ms) => new Date(ms).toLocaleDateString('en', { month: 'short', day: 'numeric' });
const timeWords = (m) => (m >= 60 ? { big: String(Math.round(m / 60)), small: Math.round(m / 60) === 1 ? 'HOUR' : 'HOURS' } : { big: String(Math.max(1, Math.round(m))), small: 'MINUTES' });
/** The pages for a wrap, skipping any with nothing to show. */
export function pagesFor(w) {
    const name = periodName(w.period);
    const short = periodName(w.period, true);
    const year = w.period.kind === 'year';
    const pages = [];
    pages.push({
        key: 'cover',
        label: 'Cover',
        draw: (a, n, total) => (_jsxs(_Fragment, { children: [_jsx("defs", { children: _jsxs("linearGradient", { id: "cover-bg", x1: "0", y1: "0", x2: "0.3", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: PEACH }), _jsx("stop", { offset: "0.55", stopColor: PINK }), _jsx("stop", { offset: "1", stopColor: "#e9a3b8" })] }) }), _jsx("rect", { width: PAGE_W, height: PAGE_H, fill: "url(#cover-bg)" }), _jsx(Grain, { id: "cover", opacity: 0.3, freq: 0.9 }), [
                    ['#fbf3ea', -9],
                    ['#f5e6f2', -4],
                    ['#fff7e8', 3],
                ].map(([fill, r]) => (_jsx("rect", { x: 174, y: 288, width: 732, height: 990, rx: 18, fill: fill, transform: `rotate(${r} 540 783)` }, r))), _jsxs("g", { children: [_jsx("rect", { x: 174, y: 288, width: 732, height: 990, rx: 24, fill: "#1b1522" }), _jsx(Edge, { x: 174, y: 300, h: 966, w: 36 }), _jsx(Stars, { seed: 3, n: 16, x: 220, y: 320, w: 660, h: 900, colors: [PEACH, PINK, LILAC] }), _jsx("polygon", { points: burst(5, 540, 740, 300, 205, 13), fill: PINK, stroke: INK, strokeWidth: 9 }), _jsx("text", { x: 540, y: year ? 800 : 770, textAnchor: "middle", fontFamily: DISPLAY, fontWeight: 800, fontSize: year ? 200 : 128, letterSpacing: year ? -10 : -5, fill: INK, children: year ? short : short.slice(0, 3).toUpperCase() }), !year && (_jsx("text", { x: 540, y: 850, textAnchor: "middle", fontFamily: DISPLAY, fontWeight: 800, fontSize: 64, fill: INK, children: w.period.year })), _jsx(Lines, { lines: [year ? 'My year' : 'My month', 'in books'], x: 244, y: 1150, size: 76, lh: 74, fill: CREAM, fontFamily: SERIF, fontStyle: "italic" })] }), _jsx("image", { href: a.cat.sly, x: 672, y: 990, width: 360, height: 360, transform: "rotate(6 852 1170)" }), _jsxs("text", { x: 540, y: 1440, textAnchor: "middle", fontFamily: DISPLAY, fontWeight: 800, fontSize: 66, fill: INK, children: [total, " pages"] }), _jsxs("text", { x: 540, y: 1500, textAnchor: "middle", fontFamily: SANS, fontSize: 38, fill: "#3b3752", children: [name, " in books, from YoomiRead"] }), _jsx(Footer, { n: n, total: total })] })),
    });
    if (w.totalMinutes > 0) {
        pages.push({
            key: 'time',
            label: 'Time',
            draw: (_a, n, total) => {
                const t = timeWords(w.totalMinutes);
                const max = Math.max(1, ...w.daily);
                const step = (PAGE_W - 100) / Math.max(1, w.daily.length - 1);
                const pts = w.daily.map((m, i) => `${(50 + i * step).toFixed(1)},${(1080 + (m / max) * 150 * (i % 2 ? 1 : -1)).toFixed(1)}`).join(' ');
                const days = w.totalMinutes / 1440;
                const line = days >= 1.5 ? `That's almost ${Math.round(days)} days spent inside stories.` : `${w.daysRead} ${w.daysRead === 1 ? 'day' : 'days'} with a book open.`;
                const note = `The line is your ${year ? 'year' : 'month'}: every spike is a day you read.${w.busiest ? ` Busiest: ${hours(w.busiest.minutes)} on ${dateWords(w.busiest.day)}.` : ''}`;
                return (_jsxs(_Fragment, { children: [_jsx("rect", { width: PAGE_W, height: PAGE_H, fill: "#17121c" }), _jsx(Grain, { id: "time", opacity: 0.12 }), _jsx(Edge, {}), _jsx(Stars, { seed: 7, n: 34, colors: ['#6b6078', PEACH, LILAC, '#4f4660'] }), _jsx("polygon", { points: burst(9, 540, 520, 400, 285, 15), fill: PINK }), _jsx("text", { x: 540, y: 560, textAnchor: "middle", fontFamily: DISPLAY, fontWeight: 800, fontSize: t.big.length > 3 ? 200 : 276, letterSpacing: -14, fill: INK, children: t.big }), _jsx("text", { x: 540, y: 660, textAnchor: "middle", fontFamily: DISPLAY, fontWeight: 800, fontSize: 78, letterSpacing: 8, fill: INK, children: t.small }), _jsx("defs", { children: _jsxs("linearGradient", { id: "wave", x1: "0", x2: "1", children: [_jsx("stop", { offset: "0", stopColor: LILAC }), _jsx("stop", { offset: "0.6", stopColor: PINK }), _jsx("stop", { offset: "1", stopColor: PEACH })] }) }), _jsx("polyline", { points: pts, fill: "none", stroke: "url(#wave)", strokeWidth: 6, strokeLinejoin: "round" }), _jsx(Lines, { lines: wrap(line, 900, 96, 0.42, 3), x: 96, y: 1390, size: 96, lh: 98, fill: CREAM, fontFamily: SERIF, fontStyle: "italic" }), _jsx(Lines, { lines: wrap(note, 880, 38, 0.52, 3), x: 96, y: 1690, size: 38, lh: 50, fill: "#c9c2d9", fontFamily: SANS }), _jsx(Footer, { n: n, total: total, dark: true })] }));
            },
        });
    }
    if (w.peak) {
        const type = readerType(w.peak);
        const mostly = `Mostly ${DAY_NAMES[w.peak.weekday]}s ${PEAK_WORDS[w.peak.band]}`;
        pages.push({
            key: 'rhythm',
            label: 'When',
            draw: (a, n, total) => (_jsxs(_Fragment, { children: [_jsx("defs", { children: _jsxs("linearGradient", { id: "rhythm-bg", x1: "0", y1: "0", x2: "0.2", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: "#c9a9c8" }), _jsx("stop", { offset: "1", stopColor: PEACH })] }) }), _jsx("rect", { width: PAGE_W, height: PAGE_H, fill: "url(#rhythm-bg)" }), _jsx(Grain, { id: "rhythm", opacity: 0.26, freq: 0.75 }), _jsx(Edge, {}), _jsx("path", { d: "M-30 330 C 240 260, 480 500, 1140 300", stroke: "#7d6a86", strokeWidth: 54, fill: "none", opacity: 0.3 }), _jsx("text", { x: 96, y: 210, fontFamily: SERIF, fontStyle: "italic", fontSize: 84, fill: INK, children: "You are a\u2026" }), _jsx("polygon", { points: burst(13, 540, 640, 370, 250, 16, 1.05), fill: INK }), _jsx(Lines, { lines: wrap(type.toUpperCase(), 640, 128, 0.62, 2), x: 540, y: type.length > 11 ? 600 : 680, size: 128, lh: 124, textAnchor: "middle", fontFamily: DISPLAY, fontWeight: 800, fill: CREAM }), _jsx("rect", { x: 96, y: 1040, width: 300, height: 300, fill: "#fff1c9", stroke: INK, strokeWidth: 9, transform: "rotate(-4 246 1190)" }), _jsx("image", { href: a.cat.idle, x: 110, y: 1054, width: 272, height: 272, transform: "rotate(-4 246 1190)" }), _jsx(Lines, { lines: wrap(mostly, 520, 56, 0.5, 4), x: 450, y: 1120, size: 56, lh: 64, fill: INK, fontFamily: DISPLAY, fontWeight: 700 }), _jsxs("g", { fontFamily: SANS, fill: INK, children: [_jsx("text", { x: 96, y: 1500, fontSize: 40, children: "Reading days" }), _jsx("text", { x: PAGE_W - 96, y: 1500, fontSize: 90, textAnchor: "end", fontFamily: DISPLAY, fontWeight: 800, children: w.daysRead }), _jsx("text", { x: 96, y: 1630, fontSize: 40, children: "Longest streak" }), _jsxs("text", { x: PAGE_W - 96, y: 1630, fontSize: 90, textAnchor: "end", fontFamily: DISPLAY, fontWeight: 800, children: [w.bestStreak, " ", w.bestStreak === 1 ? 'day' : 'days'] })] }), _jsx(Footer, { n: n, total: total })] })),
        });
    }
    if (w.top) {
        const top = w.top;
        pages.push({
            key: 'top',
            label: 'Top book',
            draw: (a, n, total) => (_jsxs(_Fragment, { children: [_jsx("rect", { width: PAGE_W, height: PAGE_H, fill: "#fbeee4" }), _jsx(Grain, { id: "top", opacity: 0.22 }), _jsx(Edge, {}), _jsx(Stars, { seed: 17, n: 14, colors: [PINK, PEACH, INK] }), _jsx("text", { x: 96, y: 220, fontFamily: DISPLAY, fontWeight: 800, fontSize: 110, letterSpacing: -5, fill: INK, children: year ? 'Book of the year' : 'Book of the month' }), _jsx(Panel, { book: top.book, cover: a.covers[top.book.id], x: 250, y: 340, w: 560, h: 800, rotate: -3 }), _jsx("image", { href: a.cat.happy, x: 690, y: 950, width: 330, height: 330 }), _jsx(Lines, { lines: wrap(top.book.title, 880, 76, 0.52, 2), x: 96, y: 1330, size: 76, lh: 84, fill: INK, fontFamily: DISPLAY, fontWeight: 800 }), _jsx("text", { x: 96, y: 1530, fontFamily: DISPLAY, fontWeight: 800, fontSize: 120, letterSpacing: -5, fill: "#e8320e", children: hours(top.minutes) }), _jsxs("text", { x: 96, y: 1610, fontFamily: SANS, fontSize: 40, fill: "#3b3752", children: [top.chapters, " ", top.chapters === 1 ? 'chapter' : 'chapters', " read", top.book.author ? ` · ${top.book.author}` : ''] }), _jsx(Footer, { n: n, total: total })] })),
        });
    }
    if (w.genres.length) {
        const total = w.genres.reduce((s, g) => s + g.minutes, 0);
        const three = w.genres.slice(0, 3);
        const pct = (m) => `${Math.round((m / total) * 100)}%`;
        const comets = [
            { d: 'M-60 1680 C 270 1410, 660 1260, 1200 900', color: '#ffd23f', width: 138 },
            { d: 'M-60 1830 C 330 1620, 690 1500, 1200 1260', color: '#ff8a3d', width: 84 },
            { d: 'M-60 1950 C 360 1800, 750 1740, 1200 1560', color: '#d63cc4', width: 78 },
        ];
        pages.push({
            key: 'genres',
            label: 'Genres',
            draw: (a, n, t) => (_jsxs(_Fragment, { children: [_jsx("defs", { children: _jsxs("linearGradient", { id: "genres-bg", x1: "0", y1: "0", x2: "0.3", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: "#c9a9c8" }), _jsx("stop", { offset: "0.5", stopColor: "#e9a3b8" }), _jsx("stop", { offset: "1", stopColor: "#b9a2c9" })] }) }), _jsx("rect", { width: PAGE_W, height: PAGE_H, fill: "url(#genres-bg)" }), _jsx(Grain, { id: "genres", opacity: 0.22 }), three.map((g, i) => (_jsx("path", { d: comets[i].d, stroke: comets[i].color, strokeWidth: comets[i].width, fill: "none", strokeLinecap: "round", opacity: 0.92 }, g.id))), _jsx(Stars, { seed: 21, n: 14, y: 0, h: 900, colors: ['#fff7e8', '#ffd23f', INK] }), _jsx(Edge, {}), _jsx(Lines, { lines: wrap(`You lived in ${three[0].label}.`, 900, 120, 0.56, 3), x: 90, y: 200, size: 120, lh: 116, fill: INK, fontFamily: DISPLAY, fontWeight: 800, letterSpacing: -4 }), _jsx("rect", { x: 640, y: 1000, width: 340, height: 340, fill: "#fff1c9", stroke: INK, strokeWidth: 9, transform: "rotate(4 810 1170)" }), _jsx("image", { href: a.cat.happy, x: 658, y: 1018, width: 304, height: 304, transform: "rotate(4 810 1170)" }), _jsx("g", { fontFamily: SANS, fontSize: 52, fill: INK, children: three.map((g, i) => (_jsxs("g", { children: [_jsx("text", { x: 250, y: 620 + i * 100, textAnchor: "end", fontFamily: DISPLAY, fontWeight: 800, fontSize: 64, children: pct(g.minutes) }), _jsx("text", { x: 290, y: 620 + i * 100, fontWeight: 600, children: g.label })] }, g.id))) }), w.languages.length > 0 && (_jsx(Lines, { lines: wrap(`Read from ${w.languages.map((l) => l.label).join(', ')}.`, 860, 38, 0.5, 3), x: 96, y: 930, size: 38, lh: 50, fill: "#3b3752", fontFamily: SANS })), _jsx(Footer, { n: n, total: t })] })),
        });
    }
    if (w.finished.length || w.started.length) {
        const shown = (w.finished.length ? w.finished : w.started).slice(-4);
        const few = shown.length <= 2;
        const pw = few ? 430 : 360;
        const ph = few ? 620 : 500;
        const spots = few
            ? [
                { x: 90, y: 560, r: -5 },
                { x: 560, y: 900, r: 5 },
            ]
            : [
                { x: 110, y: 600, r: -5 },
                { x: 580, y: 660, r: 5 },
                { x: 150, y: 1120, r: 3 },
                { x: 600, y: 1160, r: -4 },
            ];
        pages.push({
            key: 'books',
            label: 'Books',
            draw: (a, n, total) => (_jsxs(_Fragment, { children: [_jsx("rect", { width: PAGE_W, height: PAGE_H, fill: "#17121c" }), _jsx(Grain, { id: "books", opacity: 0.1 }), _jsx(Edge, {}), _jsx(Stars, { seed: 31, n: 24, colors: ['#6b6078', PEACH, LILAC] }), _jsxs("text", { x: 96, y: 230, fontFamily: DISPLAY, fontWeight: 800, fontSize: 150, letterSpacing: -6, fill: CREAM, children: [w.finished.length, " finished"] }), _jsxs("text", { x: 96, y: 330, fontFamily: DISPLAY, fontWeight: 800, fontSize: 80, letterSpacing: -3, fill: PINK, children: [w.started.length, " started"] }), shown.map((b, i) => (_jsxs("g", { children: [_jsx(Panel, { book: b, cover: a.covers[b.id], x: spots[i].x, y: spots[i].y, w: pw, h: ph, rotate: spots[i].r }), _jsx("rect", { x: spots[i].x + pw / 2 - 65, y: spots[i].y - 24, width: 130, height: 44, fill: "rgba(247,196,141,0.85)", transform: `rotate(${spots[i].r * 2} ${spots[i].x + pw / 2} ${spots[i].y})` })] }, b.id))), _jsx(Footer, { n: n, total: total, dark: true })] })),
        });
    }
    if (w.quote) {
        const q = w.quote;
        const size = q.text.length > 110 ? 76 : q.text.length > 60 ? 92 : 112;
        pages.push({
            key: 'quote',
            label: 'Quote',
            draw: (a, n, total) => (_jsxs(_Fragment, { children: [_jsx("rect", { width: PAGE_W, height: PAGE_H, fill: "#fff7e8" }), _jsx(Grain, { id: "quote", opacity: 0.2 }), _jsx(Edge, {}), _jsx("text", { x: 96, y: 210, fontFamily: DISPLAY, fontWeight: 800, fontSize: 96, letterSpacing: -4, fill: INK, children: "A line you kept" }), _jsx("polygon", { points: burst(41, 170, 420, 110, 70, 11), fill: PINK, stroke: INK, strokeWidth: 7 }), _jsx("text", { x: 170, y: 470, textAnchor: "middle", fontFamily: SERIF, fontSize: 150, fill: INK, children: "\u201C" }), _jsx(Lines, { lines: wrap(q.text, 860, size, 0.44, 8), x: 110, y: 640, size: size, lh: size * 1.08, fill: INK, fontFamily: SERIF, fontStyle: "italic" }), _jsx(Lines, { lines: wrap(`${q.book.title}${q.chapter ? `, chapter ${q.chapter}` : ''}`, 600, 40, 0.52, 3), x: 110, y: 1500, size: 40, lh: 52, fill: "#3b3752", fontFamily: SANS }), _jsx("text", { x: 110, y: 1700, fontFamily: DISPLAY, fontWeight: 800, fontSize: 90, fill: "#e8320e", children: w.highlights }), _jsxs("text", { x: 110, y: 1760, fontFamily: SANS, fontSize: 36, fill: INK, children: [w.highlights === 1 ? 'line highlighted' : 'lines highlighted', " ", year ? 'this year' : 'this month'] }), _jsx("image", { href: a.cat.resting, x: 660, y: 1380, width: 380, height: 380 }), _jsx(Footer, { n: n, total: total })] })),
        });
    }
    const next = w.period.kind === 'year' ? String(w.period.year + 1) : 'next month';
    pages.push({
        key: 'end',
        label: 'The end',
        draw: (a, n, total) => (_jsxs(_Fragment, { children: [_jsx("defs", { children: _jsxs("linearGradient", { id: "end-bg", x1: "0", y1: "0", x2: "0.3", y2: "1", children: [_jsx("stop", { offset: "0", stopColor: "#e9a3b8" }), _jsx("stop", { offset: "1", stopColor: PEACH })] }) }), _jsx("rect", { width: PAGE_W, height: PAGE_H, fill: "url(#end-bg)" }), _jsx(Grain, { id: "end", opacity: 0.28, freq: 0.9 }), _jsx(Edge, {}), _jsx(Stars, { seed: 53, n: 18, colors: ['#fff7e8', INK, '#ff4fa3'] }), _jsxs("text", { x: 540, y: 300, textAnchor: "middle", fontFamily: SERIF, fontStyle: "italic", fontSize: 96, fill: INK, children: ["That was ", short, "."] }), _jsx("polygon", { points: burst(57, 540, 760, 420, 290, 15), fill: INK }), _jsx("image", { href: a.cat.sly, x: 340, y: 560, width: 400, height: 400 }), _jsxs("g", { fontFamily: DISPLAY, fontWeight: 800, fill: INK, textAnchor: "middle", children: [_jsxs("text", { x: 540, y: 1260, fontSize: 92, letterSpacing: -3, children: [hours(w.totalMinutes), " \u00B7 ", w.daysRead, " days"] }), _jsxs("text", { x: 540, y: 1370, fontSize: 64, children: [w.finished.length, " finished \u00B7 ", w.highlights, " lines kept"] })] }), _jsxs("text", { x: 540, y: 1520, textAnchor: "middle", fontFamily: SERIF, fontStyle: "italic", fontSize: 70, fill: INK, children: ["See you in ", next, "."] }), _jsx(Footer, { n: n, total: total })] })),
    });
    return pages;
}
