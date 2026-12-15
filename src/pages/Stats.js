import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useMemo, useState } from 'react';
import { Cover, PageTitle, TabBar } from '../components';
import { useLive } from '../hooks';
import { useCountUp } from '../motion';
import { aiSpent, statsInput } from '../queries';
import { formatCost } from '../translate/prompt';
import { lineFor } from '../mascot/lines';
import { useMood } from '../mascot/useMood';
import { Wizard } from '../mascot/Wizard';
import { periodId, periodName, wrapsOffered } from '../wrapped/data';
import { BAND_HOURS, BANDS, calendar, hours, RANGES, readingReport, WEEKDAYS } from '../stats';
const RANGE_KEY = 'stats-range';
const savedRange = () => {
    try {
        const r = localStorage.getItem(RANGE_KEY);
        return RANGES.some((x) => x.id === r) ? r : 'week';
    }
    catch {
        return 'week';
    }
};
/** The words for "this week", "last week" and so on. */
const PERIOD = {
    week: { now: 'Last 7 days', before: 'the 7 days before' },
    month: { now: 'Last 30 days', before: 'the 30 days before' },
    year: { now: 'Last 12 months', before: 'the 12 months before' },
    all: { now: 'Since your first session', before: '' },
};
export function Stats() {
    const input = useLive(statsInput, [], 'stats-input');
    const spent = useLive(aiSpent, [], 'spent');
    const [range, setRangeState] = useState(savedRange);
    const setRange = (r) => {
        setRangeState(r);
        try {
            localStorage.setItem(RANGE_KEY, r);
        }
        catch {
            // Only a convenience.
        }
    };
    const report = useMemo(() => (input ? readingReport(input, range) : undefined), [input, range]);
    const cal = useMemo(() => (input ? calendar(input.sessions) : undefined), [input]);
    const { mood, trouble } = useMood();
    return (_jsxs(_Fragment, { children: [_jsxs("main", { className: "page tabs-page stats-page", children: [_jsx(PageTitle, { title: "Stats", sub: "Time spent with my books" }), mood && (_jsxs("section", { className: "wizard-card", children: [_jsx(Wizard, { mood: mood, size: 120 }), _jsx("p", { children: lineFor(mood, new Date().toDateString(), trouble) })] })), input && _jsx(WrapEntry, { sessions: input.sessions }), _jsx("div", { className: "seg stats-range", role: "group", "aria-label": "Time range", children: RANGES.map((r) => (_jsx("button", { type: "button", className: r.id === range ? 'on' : '', "aria-pressed": r.id === range, onClick: () => setRange(r.id), children: r.label }, r.id))) }), report && cal && (_jsxs(_Fragment, { children: [_jsx(Hero, { report: report }), _jsxs("section", { className: "tiles", children: [_jsx(Tile, { label: "Day streak", value: _jsx(Count, { value: report.streak }) }), _jsx(Tile, { label: "Best streak", value: _jsx(Count, { value: report.bestStreak }) }), _jsx(Tile, { label: "Books finished", value: _jsx(Count, { value: report.finished }) })] }), _jsxs("section", { className: "tiles quiet", children: [_jsx(Tile, { label: "Chapters opened", value: _jsx(Count, { value: report.chapters }) }), _jsx(Tile, { label: "Chapters per hour", value: report.chaptersPerHour !== undefined ? _jsx(Count, { value: report.chaptersPerHour, show: (v) => v.toFixed(1) }) : '–' }), _jsx(Tile, { label: "Sessions", value: _jsx(Count, { value: report.sessions }) })] }), _jsx(TimeChart, { report: report }), _jsx(YearCalendar, { weeks: cal.weeks, firstDay: cal.firstDay }), _jsx(Rhythm, { report: report }), _jsx(WhatYouRead, { genres: report.genres, languages: report.languages }), _jsx(BookList, { report: report }), spent && spent.total > 0 && (_jsx("section", { className: "tiles one", children: _jsx(Tile, { label: `Spent on AI translation, all time${spent.estimated ? ' (partly estimated)' : ''}`, value: formatCost(spent.total) }) }))] }))] }), _jsx(TabBar, { active: "stats" })] }));
}
/** A number that counts up when it first shows. */
function Count({ value, show = (v) => String(Math.round(v)) }) {
    const now = useCountUp(value);
    return (_jsxs(_Fragment, { children: [_jsx("span", { "aria-hidden": "true", children: show(now) }), _jsx("span", { className: "sr-only", children: show(value) })] }));
}
function Tile({ label, value }) {
    return (_jsxs("div", { className: "tile", children: [_jsx("span", { className: "tile-num", children: value }), _jsx("span", { className: "tile-label", children: label })] }));
}
function Hero({ report }) {
    const p = PERIOD[report.range];
    const before = report.previousMinutes;
    let compare;
    if (before !== undefined && (before > 0 || report.totalMinutes > 0)) {
        if (!before)
            compare = `Nothing in ${p.before}`;
        else {
            const change = Math.round(((report.totalMinutes - before) / before) * 100);
            compare = change === 0 ? `Same as ${p.before}` : `${change > 0 ? '▲' : '▼'} ${Math.abs(change)}% vs ${p.before}`;
        }
    }
    return (_jsxs("section", { className: "hero-stats stats-hero", children: [_jsxs("div", { className: "stats-hero-main", children: [_jsxs("span", { className: "hero-label", children: ["Reading time \u00B7 ", p.now] }), _jsx("span", { className: "hero-num big", children: _jsx(Count, { value: report.totalMinutes, show: (v) => hours(v) }) }), compare && _jsx("span", { className: "hero-compare", children: compare })] }), _jsxs("div", { children: [_jsx("span", { className: "hero-label", children: "Days read" }), _jsx("span", { className: "hero-num", children: _jsx(Count, { value: report.daysRead }) })] }), _jsxs("div", { children: [_jsx("span", { className: "hero-label", children: "On a reading day" }), _jsx("span", { className: "hero-num", children: _jsx(Count, { value: report.perReadingDay, show: (v) => hours(v) }) })] })] }));
}
function ChartCard({ title, note, children, table }) {
    return (_jsxs("section", { className: "chart-card", children: [_jsxs("div", { className: "section-head", children: [_jsx("h2", { children: title }), note && _jsx("span", { className: "muted small", children: note })] }), children, table && (_jsxs("details", { className: "chart-table", children: [_jsx("summary", { children: "Show as table" }), table] }))] }));
}
const W = 340;
const H = 150;
const PAD = { top: 12, right: 4, bottom: 22, left: 30 };
function niceMax(v) {
    if (v <= 10)
        return 10;
    const step = v <= 60 ? 15 : v <= 180 ? 30 : v <= 600 ? 60 : v <= 1800 ? 300 : 600;
    return Math.ceil(v / step) * step;
}
function bucketLabel(b, long = false) {
    const d = new Date(b.start);
    if (b.unit === 'year')
        return String(d.getFullYear());
    if (b.unit === 'month')
        return d.toLocaleDateString(undefined, long ? { month: 'long', year: 'numeric' } : { month: 'short' });
    return d.toLocaleDateString(undefined, long ? { weekday: 'short', month: 'short', day: 'numeric' } : { month: 'short', day: 'numeric' });
}
/** Axis minutes: plain minutes under 2 hours, else hours. */
const axisLabel = (m, max) => (max >= 120 ? `${Math.round(m / 60)}h` : String(m));
/** Reading time per day (week, month) or per month (year, all time). One series: no legend; tap a bar for its value. */
function TimeChart({ report }) {
    const [hover, setHover] = useState();
    const list = report.buckets;
    const max = niceMax(Math.max(...list.map((b) => b.minutes)));
    const innerW = W - PAD.left - PAD.right;
    const innerH = H - PAD.top - PAD.bottom;
    const slot = innerW / list.length;
    const gap = list.length > 20 ? 2 : 6;
    const barW = Math.max(3, slot - gap);
    const y = (m) => PAD.top + innerH - (m / max) * innerH;
    const active = hover !== undefined ? list[hover] : undefined;
    const unit = list[0]?.unit ?? 'day';
    const average = report.totalMinutes / Math.max(1, list.length);
    const labelled = new Set([0, Math.floor((list.length - 1) / 2), list.length - 1]);
    return (_jsx(ChartCard, { title: "Reading time", note: report.totalMinutes > 0 ? `per ${unit} · average ${hours(average)} (dashed)` : `per ${unit}`, table: _jsxs("table", { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: unit === 'day' ? 'Day' : unit === 'month' ? 'Month' : 'Year' }), _jsx("th", { children: "Time" })] }) }), _jsx("tbody", { children: [...list].reverse().map((b) => (_jsxs("tr", { children: [_jsx("td", { children: bucketLabel(b, true) }), _jsx("td", { children: hours(b.minutes) })] }, b.start))) })] }), children: _jsxs("div", { className: "chart-wrap", onPointerLeave: () => setHover(undefined), children: [active && (_jsxs("div", { className: "chart-tip", style: { left: `${((PAD.left + slot * hover + slot / 2) / W) * 100}%` }, children: [_jsx("strong", { children: hours(active.minutes) }), _jsx("span", { children: bucketLabel(active, true) })] })), _jsxs("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `Reading time per ${unit}, ${PERIOD[report.range].now.toLowerCase()}`, children: [[0, max / 2, max].map((t) => (_jsxs("g", { children: [_jsx("line", { className: "grid", x1: PAD.left, x2: W - PAD.right, y1: y(t), y2: y(t) }), _jsx("text", { className: "axis", x: PAD.left - 6, y: y(t) + 3.5, textAnchor: "end", children: axisLabel(t, max) })] }, t))), list.map((b, i) => {
                            const x = PAD.left + slot * i + (slot - barW) / 2;
                            const h = Math.max(0, y(0) - y(b.minutes));
                            const r = Math.min(4, barW / 2, h);
                            const last = i === list.length - 1;
                            return (_jsxs("g", { children: [h > 0 && (_jsx("path", { className: `bar-mark${hover === i ? ' on' : ''}${last ? ' now' : ''}`, style: { '--i': i }, d: `M${x},${y(0)} V${y(0) - h + r} Q${x},${y(0) - h} ${x + r},${y(0) - h} H${x + barW - r} Q${x + barW},${y(0) - h} ${x + barW},${y(0) - h + r} V${y(0)} Z` })), labelled.has(i) && (_jsx("text", { className: "axis", x: x + barW / 2, y: H - 6, textAnchor: i === 0 ? 'start' : last ? 'end' : 'middle', children: last && unit === 'day' ? 'Today' : bucketLabel(b) })), _jsx("rect", { className: "hit", x: PAD.left + slot * i, y: PAD.top, width: slot, height: innerH, onPointerEnter: () => setHover(i), onPointerDown: () => setHover(i) })] }, b.start));
                        }), report.totalMinutes > 0 && list.length > 1 && (_jsx("g", { className: "avg-line", children: _jsx("line", { x1: PAD.left, x2: W - PAD.right, y1: y(average), y2: y(average) }) }))] })] }) }));
}
/** Five steps of one hue, light to dark: 0 = nothing, then quarters of the busiest. */
function level(m, max) {
    if (!m)
        return 0;
    return Math.min(4, Math.max(1, Math.ceil((m / Math.max(1, max)) * 4)));
}
function Legend() {
    return (_jsxs("div", { className: "heat-legend", "aria-hidden": "true", children: [_jsx("span", { children: "Less" }), [0, 1, 2, 3, 4].map((l) => (_jsx("i", { className: `heat l${l}` }, l))), _jsx("span", { children: "More" })] }));
}
/** The last 12 months, a square per day, darker the more was read: two rows of half a year, so the squares stay big enough to tap. */
function YearCalendar({ weeks, firstDay }) {
    const [picked, setPicked] = useState();
    const max = Math.max(...weeks.flat().map((m) => m ?? 0));
    const half = Math.ceil(weeks.length / 2);
    const step = 12.4;
    const cell = 10.4;
    const left = 16;
    const blockH = 14 + 7 * step;
    const dayMs = (w, d) => new Date(firstDay).setDate(new Date(firstDay).getDate() + w * 7 + d);
    const days = weeks.flat().filter((m) => m && m > 0).length;
    const block = (from, to, y0) => {
        const cols = weeks.slice(from, to);
        return (_jsxs("g", { children: [cols.map((_, i) => {
                    const d = new Date(dayMs(from + i, 0));
                    return d.getDate() <= 7 ? (_jsx("text", { className: "axis", x: left + i * step, y: y0 + 9, children: d.toLocaleDateString(undefined, { month: 'short' }) }, i)) : null;
                }), ['M', 'W', 'F'].map((l, i) => (_jsx("text", { className: "axis", x: 0, y: y0 + 14 + i * 2 * step + cell - 2, children: l }, l))), cols.map((col, i) => col.map((m, d) => m === null ? null : (_jsx("rect", { className: `heat l${level(m, max)}${picked?.day === dayMs(from + i, d) ? ' picked' : ''}`, x: left + i * step, y: y0 + 14 + d * step, width: cell, height: cell, rx: "2", onPointerDown: () => setPicked({ day: dayMs(from + i, d), minutes: m }) }, `${i}-${d}`))))] }, from));
    };
    return (_jsxs(ChartCard, { title: "Your year", note: `${days} reading ${days === 1 ? 'day' : 'days'}`, children: [_jsxs("svg", { className: "heat-svg", viewBox: `0 0 ${left + half * step} ${2 * blockH + 8}`, role: "img", "aria-label": `Reading days over the last 12 months: ${days} days with reading`, children: [block(0, half, 0), block(half, weeks.length, blockH + 8)] }), _jsxs("div", { className: "heat-foot", children: [_jsx("span", { className: "small muted", children: picked
                            ? `${new Date(picked.day).toLocaleDateString(undefined, { weekday: 'short', month: 'short', day: 'numeric' })}: ${picked.minutes ? hours(picked.minutes) : 'no reading'}`
                            : 'Tap a day to see it' }), _jsx(Legend, {})] })] }));
}
const PEAK_WORDS = ['at night', 'early in the morning', 'in the morning', 'in the afternoon', 'in the evening', 'late in the evening'];
const DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
/** When the reading happens: weekday × time of day. */
function Rhythm({ report }) {
    const [picked, setPicked] = useState();
    const max = Math.max(...report.rhythm.flat());
    const left = 44;
    const top = 26;
    const cw = (W - left - 4) / BANDS.length;
    const ch = 22;
    const p = report.peak;
    return (_jsxs(ChartCard, { title: "When you read", note: p ? `Mostly ${DAY_NAMES[p.weekday]}s ${PEAK_WORDS[p.band]}` : undefined, table: _jsxs("table", { children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", {}), BANDS.map((b) => (_jsx("th", { children: b }, b)))] }) }), _jsx("tbody", { children: WEEKDAYS.map((d, w) => (_jsxs("tr", { children: [_jsx("td", { children: d }), report.rhythm[w].map((m, b) => (_jsx("td", { children: m ? hours(m) : '–' }, b)))] }, d))) })] }), children: [_jsxs("svg", { viewBox: `0 0 ${W} ${top + 7 * ch + 4}`, role: "img", "aria-label": p ? `Reading by weekday and time of day: mostly ${DAY_NAMES[p.weekday]}s ${PEAK_WORDS[p.band]}` : 'Reading by weekday and time of day', children: [BANDS.map((b, i) => (_jsxs("g", { children: [_jsx("text", { className: "axis", x: left + i * cw + cw / 2, y: 10, textAnchor: "middle", children: b }), _jsx("text", { className: "axis tiny", x: left + i * cw + cw / 2, y: 20, textAnchor: "middle", children: BAND_HOURS[i] })] }, b))), WEEKDAYS.map((d, w) => (_jsxs("g", { children: [_jsx("text", { className: "axis", x: 0, y: top + w * ch + ch / 2 + 3, children: d }), report.rhythm[w].map((m, b) => (_jsx("rect", { className: `heat l${level(m, max)}${picked?.w === w && picked.b === b ? ' picked' : ''}`, x: left + b * cw + 1.5, y: top + w * ch + 1.5, width: cw - 3, height: ch - 3, rx: "4", onPointerDown: () => setPicked({ w, b }) }, b)))] }, d)))] }), _jsxs("div", { className: "heat-foot", children: [_jsx("span", { className: "small muted", children: picked
                            ? `${DAY_NAMES[picked.w]}, ${BANDS[picked.b].toLowerCase()} (${BAND_HOURS[picked.b]}): ${report.rhythm[picked.w][picked.b] ? hours(report.rhythm[picked.w][picked.b]) : 'no reading'}`
                            : 'Tap a square to see it' }), _jsx(Legend, {})] })] }));
}
/** Time per genre and per language: one measure each, bars sorted biggest first, values written beside them. */
function Bars({ list }) {
    const max = Math.max(1, ...list.map((s) => s.minutes));
    const total = list.reduce((n, s) => n + s.minutes, 0);
    return (_jsx("ul", { className: "hbars", children: list.map((s) => (_jsxs("li", { children: [_jsx("span", { className: "hbar-label", children: s.label }), _jsx("span", { className: "hbar-track", children: _jsx("span", { className: "hbar", style: { width: `${(s.minutes / max) * 100}%` } }) }), _jsxs("span", { className: "hbar-value", children: [hours(s.minutes), " ", _jsxs("span", { className: "muted", children: ["\u00B7 ", Math.round((s.minutes / Math.max(1, total)) * 100), "%"] })] })] }, s.id))) }));
}
function WhatYouRead({ genres, languages }) {
    if (!genres.length)
        return null;
    return (_jsxs(ChartCard, { title: "What you read", note: "by reading time", children: [_jsx("h3", { className: "hbars-head", children: "Genres" }), _jsx(Bars, { list: genres }), _jsx("h3", { className: "hbars-head", children: "Languages" }), _jsx(Bars, { list: languages })] }));
}
function BookList({ report }) {
    const [all, setAll] = useState(false);
    if (!report.books.length)
        return null;
    const list = all ? report.books : report.books.slice(0, 5);
    return (_jsxs(ChartCard, { title: "Books", note: "by reading time", children: [_jsx("ul", { className: "stat-books", children: list.map((r) => (_jsx("li", { children: _jsxs("a", { href: `#/book/${r.book.id}`, children: [_jsx(Cover, { book: r.book, size: "xs" }), _jsxs("span", { className: "stat-book-text", children: [_jsx("span", { className: "stat-book-title", children: r.book.title }), _jsxs("span", { className: "small muted", children: [hours(r.minutes), r.total ? ` · ${r.read} of ${r.total} chapters` : ''] }), r.total > 0 && (_jsx("span", { className: "progress-track", "aria-hidden": "true", children: _jsx("span", { className: "progress-fill", style: { width: `${(r.read / r.total) * 100}%` } }) })), r.daysLeft !== undefined && (_jsx("span", { className: "small muted", children: r.daysLeft <= 1 ? 'Done in about a day at your pace' : `Done in about ${forecast(r.daysLeft)} at your pace` }))] })] }) }, r.book.id))) }), report.books.length > 5 && !all && (_jsxs("button", { type: "button", className: "btn ghost wide", onClick: () => setAll(true), children: ["Show all ", report.books.length] }))] }));
}
function forecast(days) {
    if (days < 14)
        return `${days} days`;
    if (days < 60)
        return `${Math.round(days / 7)} weeks`;
    if (days < 730)
        return `${Math.round(days / 30)} months`;
    return `${Math.round(days / 365)} years`;
}
/** The way into Reading Wrapped: this year, this month and last month, when they have reading. */
function WrapEntry({ sessions }) {
    const offered = wrapsOffered(sessions);
    if (!offered.length)
        return null;
    return (_jsxs("section", { className: "wrap-entry", children: [_jsxs("div", { className: "wrap-entry-text", children: [_jsx("span", { className: "wrap-entry-kicker", children: "Reading Wrapped" }), _jsx("span", { className: "wrap-entry-title", children: "Flip through your reading" }), _jsx("span", { className: "wrap-entry-sub", children: "Save the pages as pictures, or share them to your story." })] }), _jsx("div", { className: "wrap-entry-links", children: offered.map((p) => (_jsx("a", { className: "wrap-entry-link", href: `#/wrapped/${periodId(p)}`, children: periodName(p, true) }, periodId(p)))) })] }));
}
