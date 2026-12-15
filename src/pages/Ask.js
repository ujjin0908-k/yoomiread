import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { ArrowUp } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Cover, Empty, PageTitle, TabBar } from '../components';
import { db } from '../db';
import { useLive } from '../hooks';
import { motionOk } from '../motion';
import { askTheCat } from '../mascot/ask';
import { bareTitle, leftOff } from '../mascot/leftOff';
/** Questions to start from, for someone who does not know what to ask. */
const STARTERS = ['What just happened?', 'Who are the main people?', 'Where are we now?', 'What is everyone after?'];
/** The books worth asking about: ones I have opened or am reading, most recently read first. Book rows only. */
async function booksToAsk() {
    const books = await db.books.toArray();
    return books
        .filter((b) => b.lastChapterId || b.shelf === 'reading')
        .sort((a, b) => (b.lastReadAt ?? b.updatedAt) - (a.lastReadAt ?? a.updatedAt));
}
/** This visit's conversation per book, so leaving the tab and coming back keeps it. */
const talks = new Map();
let lastBook;
const cat = (pose) => `/mascot/cat-${pose}.${motionOk() ? 'gif' : 'png'}`;
/**
 * The Ask tab: talk to the cat about a book. He only knows what I have read (src/mascot/askContext.ts), and he
 * remembers where I left off. Opening the tab reads book rows only; the rest loads for the one book shown.
 */
export function Ask() {
    const books = useLive(booksToAsk, [], 'ask-books');
    const [bookId, setBookId] = useState(lastBook);
    const book = books?.find((b) => b.id === bookId) ?? books?.[0];
    const [turns, setTurns] = useState([]);
    const [question, setQuestion] = useState('');
    const [busy, setBusy] = useState(false);
    const [where, setWhere] = useState();
    const end = useRef(null);
    useEffect(() => {
        if (!book)
            return;
        lastBook = book.id;
        setTurns(talks.get(book.id) ?? []);
        setWhere(undefined);
        let live = true;
        void leftOff(book).then((w) => live && setWhere(w));
        return () => {
            live = false;
        };
    }, [book?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        if (turns.length)
            end.current?.scrollIntoView({ block: 'nearest', behavior: motionOk() ? 'smooth' : 'auto' });
    }, [turns.length, busy]);
    async function ask(text) {
        const q = text.trim();
        if (!book || !q || busy)
            return;
        const id = book.id;
        const add = (t) => {
            talks.set(id, t);
            if (lastBook === id)
                setTurns(t);
        };
        const before = talks.get(id) ?? [];
        add([...before, { q }]);
        setQuestion('');
        setBusy(true);
        try {
            const { text: a, note } = await askTheCat({ book, question: q });
            add([...before, { q, a, note }]);
        }
        catch (e) {
            add([...before, { q, a: e instanceof Error ? e.message : 'He could not answer just now.', error: true }]);
        }
        finally {
            setBusy(false);
        }
    }
    return (_jsxs(_Fragment, { children: [_jsxs("main", { className: "page tabs-page ask-page", children: [_jsx(PageTitle, { title: "Ask", sub: "The cat has read what you\u2019ve read. Nothing more." }), books && !books.length ? (_jsx(Empty, { title: "Nothing to ask about yet", children: "Open a book and start reading. The cat reads along with you." })) : (_jsxs(_Fragment, { children: [books && books.length > 1 && (_jsx("div", { className: "ask-shelf", role: "radiogroup", "aria-label": "Which book", children: books.map((b) => (_jsxs("button", { type: "button", role: "radio", "aria-checked": b.id === book?.id, className: b.id === book?.id ? 'on' : '', onClick: () => setBookId(b.id), children: [_jsx(Cover, { book: b, size: "xs" }), _jsx("span", { children: b.title })] }, b.id))) })), book && (_jsxs("section", { className: "ask-chat", "aria-live": "polite", children: [_jsxs("div", { className: "ask-turn cat", children: [_jsx("img", { className: "ask-face", src: cat(busy ? 'working' : 'sly'), alt: "", width: 96, height: 96, draggable: false }), _jsxs("div", { className: "ask-bubble", children: [_jsxs("p", { children: [where?.chapter
                                                                ? `You’re in chapter ${where.chapter.number}${bareTitle(where.chapter) ? `, “${bareTitle(where.chapter)}”` : ''} of ${book.title}.`
                                                                : `Ask me anything about ${book.title}.`, where?.daysAway && where.daysAway > 1 ? ` It’s been ${where.daysAway} days.` : ''] }), where && (where.soFar || where.moments.length > 0) && (_jsx("p", { className: "ask-sofar", children: where.soFar ?? `${where.moments.join('. ')}.` })), _jsx("a", { className: "ask-link", href: `#/world/${book.id}/recap`, children: "Full recap" })] })] }), turns.map((t, i) => (_jsxs("div", { className: "ask-pair", children: [_jsx("div", { className: "ask-turn me", children: _jsx("p", { className: "ask-bubble", children: t.q }) }), t.a !== undefined ? (_jsxs("div", { className: "ask-turn cat", children: [_jsx("span", { className: "ask-face-gap", "aria-hidden": "true" }), _jsxs("div", { className: `ask-bubble${t.error ? ' warn' : ''}`, children: [_jsx("p", { children: t.a }), t.note && _jsx("p", { className: "ask-note", children: t.note })] })] })) : (_jsxs("div", { className: "ask-turn cat", children: [_jsx("span", { className: "ask-face-gap", "aria-hidden": "true" }), _jsxs("p", { className: "ask-bubble ask-typing", children: [_jsx("span", {}), _jsx("span", {}), _jsx("span", {}), _jsx("span", { className: "sr-only", children: "The cat is thinking" })] })] }))] }, i))), _jsx("div", { ref: end })] })), book && (_jsxs("div", { className: "ask-bottom", children: [!turns.length && (_jsx("div", { className: "ask-starters", children: STARTERS.map((s) => (_jsx("button", { type: "button", onClick: () => void ask(s), disabled: busy, children: s }, s))) })), _jsxs("form", { className: "ask-compose", onSubmit: (e) => {
                                            e.preventDefault();
                                            void ask(question);
                                        }, children: [_jsx("input", { value: question, onChange: (e) => setQuestion(e.target.value), placeholder: "Who is this again?", "aria-label": `Ask about ${book.title}`, enterKeyHint: "send" }), _jsx("button", { type: "submit", "aria-label": "Ask", disabled: busy || !question.trim(), children: _jsx(ArrowUp, { size: 20 }) })] })] }))] }))] }), _jsx(TabBar, { active: "ask" })] }));
}
