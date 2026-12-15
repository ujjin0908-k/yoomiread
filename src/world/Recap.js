import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { BookOpen, MapPin, MessageSquare, Quote } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useLive, useOnline } from '../hooks';
import { Wizard } from '../mascot/Wizard';
import { Face } from '../pages/World';
import { formatCost } from '../translate/prompt';
import { askCatRecap, freeRecap, savedCatRecap } from './recap';
/** "Previously on…": the cat reminds me where the story stands, with nothing past my reading line. */
export function Recap({ data, world, onOpen }) {
    const recap = useLive(() => freeRecap(data, world), [data, world]);
    const online = useOnline();
    const [long, setLong] = useState(false);
    const [cat, setCat] = useState();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    useEffect(() => {
        let live = true;
        void savedCatRecap(data.book.id, world.line, long).then((saved) => live && setCat(saved));
        return () => {
            live = false;
        };
    }, [data.book.id, world.line, long]);
    async function ask() {
        setBusy(true);
        setError('');
        try {
            setCat(await askCatRecap(data, world, long));
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'He could not tell it just now.');
        }
        finally {
            setBusy(false);
        }
    }
    if (!recap)
        return _jsx("div", { className: "world-scroll world-recap" });
    const away = recap.daysAway;
    const greeting = away === undefined ? 'Here is where things stand.' : away >= 3 ? `It has been ${away} days. Here is where we were.` : away >= 1 ? 'Back so soon. Here is where we were.' : 'Here is where things stand.';
    const told = cat?.text ?? recap.soFar?.text;
    return (_jsxs("div", { className: "world-scroll world-recap", children: [_jsxs("header", { className: "world-recap-head", children: [_jsx(Wizard, { mood: away !== undefined && away >= 3 ? 'happy' : 'idle', size: 104 }), _jsxs("div", { children: [_jsxs("span", { className: "world-tl-kicker", children: ["Up to chapter ", recap.line] }), _jsxs("h2", { children: ["Previously ", _jsx("i", { children: "on\u2026" })] }), _jsx("p", { children: greeting })] })] }), recap.line < 1 && (_jsxs("div", { className: "world-empty", children: [_jsx("h2", { children: "Not started" }), _jsx("p", { children: "Read a chapter and the cat will keep track of the story for you." })] })), recap.chapter && (_jsxs("a", { className: "world-recap-stop", href: `#/chapter/${recap.chapter.id}`, children: [_jsx(BookOpen, { size: 18 }), _jsxs("span", { children: [_jsx("small", { children: "You stopped in" }), _jsxs("b", { children: ["Chapter ", recap.chapter.number, recap.chapter.title && !/^chapter \d+$/i.test(recap.chapter.title) ? ` · ${recap.chapter.title}` : ''] })] }), _jsx("em", { children: "Continue" })] })), recap.line >= 1 && (_jsxs("section", { className: "world-recap-told", children: [told ? (_jsxs(_Fragment, { children: [told.split(/\n{2,}/).map((para, i) => (_jsx("p", { children: para }, i))), _jsx("small", { children: cat
                                    ? `The cat's telling${cat.cost !== undefined ? `, ${formatCost(cat.cost)}${cat.estimated ? ' (estimate)' : ''}` : ''}. Kept on the phone.`
                                    : `The story so far, saved with the translation of chapter ${recap.soFar.chapter}.` })] })) : (_jsx("p", { className: "quiet", children: "The cat can tell you where the story stands, from the last chapters you read. Nothing ahead of you is sent or told." })), _jsxs("div", { className: "world-recap-ask", children: [!cat && (_jsx("button", { type: "button", className: "pill-btn", disabled: busy || !online, onClick: () => void ask(), children: busy ? 'He is thinking…' : told ? 'Ask the cat to tell it' : 'Ask the cat' })), (cat || long) && (_jsx("button", { type: "button", className: "world-tool wide", disabled: busy, onClick: () => setLong(!long), children: long ? 'Shorter' : 'Longer' })), !cat && _jsx("small", { children: online ? 'Uses your AI key: a fraction of a cent.' : 'Needs internet.' })] }), error && _jsx("p", { className: "warn small", children: error })] })), recap.events.length > 0 && (_jsxs("section", { className: "world-recap-block", children: [_jsx("h3", { children: "Lately" }), _jsx("ol", { className: "world-recap-events", children: recap.events.map((e) => (_jsxs("li", { children: [_jsx("span", { children: e.chapter }), e.title] }, e.id))) })] })), recap.onPage.length > 0 && (_jsxs("section", { className: "world-recap-block", children: [_jsx("h3", { children: "On the page in the last chapters" }), _jsx("div", { className: "world-tl-tags", children: recap.onPage.map((e) => (_jsxs("button", { type: "button", className: e.kind === 'place' ? 'place' : '', onClick: () => onOpen(e.id, e.kind === 'place' ? 'places' : 'people'), children: [e.kind === 'place' ? _jsx(MapPin, { size: 13 }) : _jsx(Face, { entry: e, size: 22 }), e.english] }, e.id))) })] })), recap.newFaces.length > 0 && (_jsxs("section", { className: "world-recap-block", children: [_jsxs("h3", { children: ["New since chapter ", Math.max(1, recap.line - 14)] }), _jsx("div", { className: "world-tl-tags", children: recap.newFaces.map((e) => (_jsxs("button", { type: "button", className: e.kind === 'place' ? 'place' : '', onClick: () => onOpen(e.id, e.kind === 'place' ? 'places' : 'people'), children: [e.kind === 'place' ? _jsx(MapPin, { size: 13 }) : _jsx(Face, { entry: e, size: 22 }), e.english, _jsxs("small", { children: ["Ch. ", e.firstChapter] })] }, e.id))) })] })), recap.marks.length > 0 && (_jsxs("section", { className: "world-recap-block", children: [_jsx("h3", { children: "Your last marks" }), recap.marks.map((n) => (_jsxs("a", { className: "world-tl-mine", href: `#/chapter/${n.chapterId}`, children: [_jsxs("span", { className: "world-tl-kicker", children: [n.kind === 'highlight' ? _jsx(Quote, { size: 12 }) : _jsx(MessageSquare, { size: 12 }), " Chapter ", n.chapter] }), n.quote && _jsx("q", { children: n.quote }), n.body && _jsx("p", { children: n.body })] }, n.id)))] }))] }));
}
