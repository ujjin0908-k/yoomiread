import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { useEffect, useState } from 'react';
import { Sheet } from '../components';
import { friendCards, postFeed } from './friends';
/**
 * Recommend a book to friends (from the book's page): pick friends, or all of them, and write a short note with no
 * spoilers. It lands in their activity feed. Only the title and the note are sent, never the book.
 */
export function RecommendSheet({ book, onClose }) {
    const [friends, setFriends] = useState();
    const [picked, setPicked] = useState(new Set());
    const [all, setAll] = useState(false);
    const [note, setNote] = useState('');
    const [status, setStatus] = useState('');
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        void friendCards()
            .then(setFriends)
            .catch((e) => setStatus(e instanceof Error ? e.message : 'Friends could not be loaded.'));
    }, []);
    const count = all ? friends?.length ?? 0 : picked.size;
    const toggle = (id) => {
        const next = new Set(picked);
        if (next.has(id))
            next.delete(id);
        else
            next.add(id);
        setPicked(next);
        setAll(false);
    };
    async function send() {
        setBusy(true);
        setStatus('');
        try {
            if (all)
                await postFeed({ kind: 'recommend', book_title: book.title, note, rating: null, to_user: null });
            else
                for (const id of picked)
                    await postFeed({ kind: 'recommend', book_title: book.title, note, rating: null, to_user: id });
            setStatus(`Sent to ${count === 1 ? 'your friend' : `${count} friends`}.`);
            setTimeout(onClose, 900);
        }
        catch (e) {
            setStatus(e instanceof Error ? e.message : 'It could not be sent.');
        }
        finally {
            setBusy(false);
        }
    }
    return (_jsx(Sheet, { title: "Recommend it", onClose: onClose, children: _jsxs("form", { className: "form", onSubmit: (e) => {
                e.preventDefault();
                if (count)
                    void send();
            }, children: [_jsxs("div", { className: "card-form-group", children: [_jsx("span", { className: "card-form-label", children: "To" }), friends && friends.length === 0 && _jsx("p", { className: "muted small", children: "Add friends first, on the Friends tab." }), _jsxs("div", { className: "rec-chips", children: [(friends ?? []).map((f) => (_jsx("button", { type: "button", className: `rec-chip${!all && picked.has(f.user_id) ? ' on' : ''}`, "aria-pressed": !all && picked.has(f.user_id), onClick: () => toggle(f.user_id), children: f.name }, f.user_id))), !!friends?.length && (_jsx("button", { type: "button", className: `rec-chip${all ? ' on' : ''}`, "aria-pressed": all, onClick: () => setAll(!all), children: "All friends" }))] })] }), _jsxs("label", { children: ["Why they\u2019ll love it (no spoilers)", _jsx("textarea", { rows: 3, maxLength: 280, value: note, placeholder: "Cosy, odd, and the best friendship.", onChange: (e) => setNote(e.target.value) })] }), _jsx("p", { className: "muted small", children: "They see the title and your note in their feed. Nothing from the book itself is sent." }), status && (_jsx("p", { className: "small", role: "status", children: status })), _jsx("button", { type: "submit", className: "pill-btn", disabled: !count || busy, children: busy ? 'Sending…' : count ? `Send to ${count === 1 ? '1 friend' : `${count} friends`}` : 'Pick a friend' })] }) }));
}
