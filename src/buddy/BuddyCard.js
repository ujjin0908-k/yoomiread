import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { useCallback, useEffect, useRef, useState } from 'react';
import { Copy, Share2, Users } from 'lucide-react';
import { useAccount } from '../account';
import { Sheet } from '../components';
import { go } from '../hooks';
import { motionOk } from '../motion';
import { buddyAvailable, buddyMembers, cleanCode, inviteLink, joinBuddyRead, leaveBuddyRead, myLine, removeMember, savedName, shareLine, showCode, standing, startBuddyRead, waitingComments, waitingText, } from './buddy';
/** One of the owner's cat pictures, animated unless animations are off. */
export function CatPic({ pose, size = 72 }) {
    return _jsx("img", { className: "buddy-cat", src: `/mascot/cat-${pose}.${motionOk() ? 'gif' : 'png'}`, alt: "", width: size, height: size, draggable: false });
}
/** The book page's buddy read: start or join one, or see who is reading along and how far they are. */
export function BuddyCard({ book, chapters: loaded }) {
    const ready = !!loaded;
    const chapters = loaded ?? [];
    const { signedIn } = useAccount();
    const [sheet, setSheet] = useState();
    const [members, setMembers] = useState();
    const [waiting, setWaiting] = useState([]);
    const [error, setError] = useState('');
    const [copied, setCopied] = useState(false);
    const link = book.buddy;
    const line = myLine(book, chapters);
    // Only the newest load may show: an older one (from before the chapters were read) can finish last.
    const latest = useRef(0);
    const load = useCallback(async () => {
        if (!link || !signedIn || !ready)
            return;
        const run = ++latest.current;
        const stale = () => run !== latest.current;
        try {
            let list = await buddyMembers(link);
            // Tell the others how far I am, when that has changed.
            const me = list.find((m) => m.me);
            if (me && me.line !== line) {
                await shareLine(link, line);
                list = list.map((m) => (m.me ? { ...m, line } : m));
            }
            if (stale())
                return;
            if (!me) {
                if (stale())
                    return;
                // Removed by the owner, or the buddy read was ended.
                setError('This buddy read has ended, or you were removed from it.');
                setMembers([]);
                return;
            }
            const waits = await waitingComments(link);
            if (stale())
                return;
            setMembers(list);
            setWaiting(waits);
            setError('');
        }
        catch (e) {
            setError(e instanceof Error ? e.message : 'Could not reach the buddy read.');
        }
    }, [link, signedIn, line, ready]);
    useEffect(() => {
        void load();
    }, [load]);
    if (!buddyAvailable())
        return null;
    if (!link) {
        return (_jsxs("section", { className: "card buddy-card", children: [_jsxs("div", { className: "buddy-head", children: [_jsx(Users, { size: 18 }), _jsx("h3", { children: "Read it with friends" })] }), _jsx("p", { className: "muted small", children: "Comments on a chapter stay locked for each friend until they finish that chapter. No spoilers, ever." }), signedIn ? (_jsxs("div", { className: "row", children: [_jsx("button", { type: "button", className: "btn", onClick: () => setSheet('start'), children: "Start a buddy read" }), _jsx("button", { type: "button", className: "btn ghost", onClick: () => setSheet('join'), children: "Join with a code" })] })) : (_jsx("button", { type: "button", className: "btn ghost", onClick: () => go('settings'), children: "Sign in to read with friends" })), sheet === 'start' && _jsx(StartSheet, { book: book, onClose: () => setSheet(undefined) }), sheet === 'join' && _jsx(JoinSheet, { bookId: book.id, onClose: () => setSheet(undefined) })] }));
    }
    const me = members?.find((m) => m.me);
    const where = members ? standing(members) : undefined;
    const total = Math.max(chapters.length, ...(members ?? []).map((m) => m.line), 1);
    // Phones have a share menu; most computers do not, so the invite is copied instead.
    const canShare = typeof navigator.share === 'function';
    const share = async () => {
        const url = inviteLink(link.code);
        const text = `Read ${link.title} with me on YoomiRead. Code: ${showCode(link.code)}`;
        try {
            if (canShare)
                await navigator.share({ title: 'Buddy read', text, url });
            else {
                await navigator.clipboard.writeText(`${text}\n${url}`);
                setCopied(true);
            }
        }
        catch {
            // Closing the share menu is not an error.
        }
    };
    return (_jsxs("section", { className: "card buddy-card", children: [_jsxs("div", { className: "buddy-head", children: [_jsx(Users, { size: 18 }), _jsx("h3", { children: "Buddy read" }), _jsxs("span", { className: "muted small buddy-code", children: ["Code ", showCode(link.code)] })] }), !signedIn ? (_jsx("p", { className: "muted small", children: "Sign in (Settings) to see your buddies and their comments." })) : error ? (_jsx("p", { className: "small", children: error })) : !members ? (_jsx("p", { className: "muted small", children: "Finding your buddies\u2026" })) : (_jsxs(_Fragment, { children: [_jsx("ul", { className: "buddy-members", children: members.map((m) => (_jsxs("li", { children: [_jsxs("span", { className: "buddy-name", children: [m.name, m.me ? ' (you)' : ''] }), _jsx("span", { className: "buddy-bar", "aria-hidden": "true", children: _jsx("span", { style: { width: `${Math.min(100, (m.line / total) * 100)}%` } }) }), _jsx("span", { className: "muted small", children: m.line ? `ch. ${m.line}` : 'not started' }), me?.owner && !m.me && (_jsx("button", { type: "button", className: "link small", onClick: () => {
                                        if (confirm(`Remove ${m.name} from this buddy read?`))
                                            void removeMember(link, m.userId).then(load);
                                    }, children: "Remove" }))] }, m.userId))) }), where?.text && (_jsxs("div", { className: "buddy-note", children: [where.ahead && _jsx(CatPic, { pose: "resting", size: 64 }), _jsx("p", { className: "small", children: where.text })] })), waiting.length > 0 && (_jsxs("div", { className: "buddy-note", children: [_jsx(CatPic, { pose: "sly", size: 64 }), _jsx("p", { className: "small", children: waitingText(waiting) })] }))] })), _jsxs("div", { className: "row", children: [_jsxs("button", { type: "button", className: "btn ghost", onClick: () => void share(), children: [canShare ? _jsx(Share2, { size: 16 }) : _jsx(Copy, { size: 16 }), " ", copied ? 'Copied' : 'Invite friends'] }), _jsx("button", { type: "button", className: "link small", onClick: () => setSheet('leave'), children: me?.owner ? 'End buddy read' : 'Leave' })] }), sheet === 'leave' && (_jsxs(Sheet, { title: me?.owner ? 'End this buddy read?' : 'Leave this buddy read?', onClose: () => setSheet(undefined), children: [_jsx("p", { className: "small", children: me?.owner
                            ? 'Everyone’s comments in it are deleted, for everyone. Your book, notes and highlights stay.'
                            : 'Your comments in it are kept for the others until you delete them. Your book stays as it is.' }), _jsx("button", { type: "button", className: "btn danger wide", onClick: () => void leaveBuddyRead(book, !!me?.owner)
                            .then(() => setSheet(undefined))
                            .catch((e) => setError(e instanceof Error ? e.message : 'Could not leave.')), children: me?.owner ? 'End it for everyone' : 'Leave' })] }))] }));
}
/** The name friends see. Remembered on this phone; never the email address. */
function NameField({ name, setName }) {
    useEffect(() => {
        void savedName().then((n) => n && setName(n));
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);
    return (_jsxs("label", { className: "form", children: ["Your name for your buddies", _jsx("input", { value: name, maxLength: 40, onChange: (e) => setName(e.target.value), placeholder: "e.g. Yoomi", autoComplete: "nickname" })] }));
}
function StartSheet({ book, onClose }) {
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    return (_jsxs(Sheet, { title: "Start a buddy read", onClose: onClose, locked: busy, children: [_jsxs("p", { className: "small", children: ["You get a code to send to friends. They join with their own copy of ", book.title, ", and each sees a comment only after finishing its chapter."] }), _jsx(NameField, { name: name, setName: setName }), error && _jsx("p", { className: "warn small", children: error }), _jsx("button", { type: "button", className: "btn wide", disabled: busy || !name.trim(), onClick: () => {
                    setBusy(true);
                    void startBuddyRead(book, name)
                        .then(onClose)
                        .catch((e) => setError(e instanceof Error ? e.message : 'Could not start it.'))
                        .finally(() => setBusy(false));
                }, children: busy ? 'Starting…' : 'Start' })] }));
}
export function JoinSheet({ bookId, code: given = '', onClose, onJoined }) {
    const [code, setCode] = useState(given);
    const [name, setName] = useState('');
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState('');
    const clean = cleanCode(code);
    return (_jsxs(Sheet, { title: "Join a buddy read", onClose: onClose, locked: busy, children: [_jsxs("label", { className: "form", children: ["Code (or the whole invite link)", _jsx("input", { value: code, onChange: (e) => setCode(e.target.value), placeholder: "HK3M 9QR2", autoCapitalize: "characters", autoComplete: "off" })] }), _jsx(NameField, { name: name, setName: setName }), error && _jsx("p", { className: "warn small", children: error }), _jsx("button", { type: "button", className: "btn wide", disabled: busy || !clean || !name.trim(), onClick: () => {
                    setBusy(true);
                    void joinBuddyRead(clean, bookId, name)
                        .then(() => (onJoined ?? onClose)())
                        .catch((e) => setError(e instanceof Error ? e.message : 'Could not join.'))
                        .finally(() => setBusy(false));
                }, children: busy ? 'Joining…' : 'Join' })] }));
}
