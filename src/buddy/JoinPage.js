import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { useAccount } from '../account';
import { TopBar } from '../components';
import { db } from '../db';
import { go, useLive } from '../hooks';
import { CatPic, JoinSheet } from './BuddyCard';
import { buddyAvailable, cleanCode, peekBuddyRead, showCode } from './buddy';
const squash = (s) => s.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** Opened from an invite link: say which book it is, then pick my own copy of it to read along in. */
export function JoinPage({ code: raw }) {
    const { signedIn } = useAccount();
    const code = cleanCode(raw);
    const books = useLive(() => db.books.toArray(), []);
    const [peek, setPeek] = useState();
    const [error, setError] = useState('');
    const [picked, setPicked] = useState();
    useEffect(() => {
        if (!code || !signedIn)
            return;
        void peekBuddyRead(code)
            .then((p) => setPeek(p ?? null))
            .catch((e) => setError(e instanceof Error ? e.message : 'Could not look up the code.'));
    }, [code, signedIn]);
    // The same title first: most friends add the same book under the same name.
    const list = [...(books ?? [])].filter((b) => !b.buddy).sort((a, b) => Number(peek && squash(b.title) === squash(peek.title)) - Number(peek && squash(a.title) === squash(peek.title)) || a.title.localeCompare(b.title));
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { title: "Buddy read", back: "" }), _jsxs("main", { className: "page join-page", children: [_jsx(CatPic, { pose: "sly", size: 120 }), !buddyAvailable() ? (_jsx("p", { children: "This copy of YoomiRead has no accounts, so it cannot join buddy reads." })) : !code ? (_jsx("p", { children: "That invite link looks broken. Ask your friend for the code instead." })) : !signedIn ? (_jsxs(_Fragment, { children: [_jsxs("p", { children: ["You\u2019re invited to a buddy read (code ", _jsx("b", { children: showCode(code) }), "). Sign in first, then open the link again."] }), _jsx("button", { type: "button", className: "btn", onClick: () => go('settings'), children: "Sign in" })] })) : error ? (_jsx("p", { children: error })) : peek === undefined ? (_jsx("p", { className: "muted", children: "Looking up the code\u2026" })) : peek === null ? (_jsx("p", { children: "No buddy read has that code. It may have ended." })) : (_jsxs(_Fragment, { children: [_jsx("h2", { children: peek.title }), _jsxs("p", { className: "muted small", children: [peek.members, " ", peek.members === 1 ? 'reader' : 'readers', " so far. Pick your own copy of the book to read along in. Comments on each chapter stay locked until you finish it."] }), list.length ? (_jsx("ul", { className: "join-books", children: list.map((b) => (_jsx("li", { children: _jsx("button", { type: "button", className: "btn ghost wide", onClick: () => setPicked(b.id), children: b.title }) }, b.id))) })) : (_jsx("p", { className: "small", children: "Add the book to your library first, then open the link again." }))] }))] }), picked && code && _jsx(JoinSheet, { bookId: picked, code: code, onClose: () => setPicked(undefined), onJoined: () => go(`book/${picked}`) })] }));
}
