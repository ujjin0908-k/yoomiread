import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Check, Copy, Share2, UserPlus } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { accountsAvailable, onAccountChange, signedIn } from '../account';
import { Empty, PageTitle, Sheet, TabBar } from '../components';
import { useLive } from '../hooks';
import { wrapInput } from '../queries';
import { CARD_ITEMS, VISIBILITY, cardFrom, lineMightSpoil, updatedWords } from '../friends/card';
import { addFriend, cardByCode, cleanFriendCode, friendCards, friendFeed, friendLink, loadPrefs, publishCard, removeFriend, savePrefs, showCode } from '../friends/friends';
import { ago, buildFeed } from '../friends/feed';
import { currentUserId } from '../account';
import { ZineCard } from '../friends/ZineCard';
/** Signed in, and the app has accounts at all. Follows sign-in and sign-out. */
function useOnline() {
    const [on, setOn] = useState(() => accountsAvailable && signedIn());
    useEffect(() => onAccountChange(() => setOn(accountsAvailable && signedIn())), []);
    return on;
}
/**
 * The Friends tab (owner's picks, 2026-11-24: the zine card, an activity feed next): my name card, which I design and
 * show to the public, to friends or to nobody; friends added by code; their cards. Needs an account, like buddy reads;
 * without one, my card is shown here as a preview.
 */
export function Friends() {
    const input = useLive(wrapInput, [], 'wrap-input');
    const online = useOnline();
    const [prefs, setPrefs] = useState();
    const [code, setCode] = useState();
    const [friends, setFriends] = useState();
    const [rows, setRows] = useState([]);
    const [sheet, setSheet] = useState();
    const [status, setStatus] = useState('');
    const [copied, setCopied] = useState(false);
    useEffect(() => {
        void loadPrefs().then(setPrefs);
    }, []);
    const card = useMemo(() => (input && prefs ? cardFrom(input, prefs) : undefined), [input, prefs]);
    const cardKey = JSON.stringify(card ?? null);
    // My card is sent whenever it changes, then my friends' cards are read.
    useEffect(() => {
        if (!online || !card)
            return;
        let live = true;
        void (async () => {
            try {
                const saved = await publishCard(card);
                if (live)
                    setCode(saved.code);
                const [list, feed] = await Promise.all([friendCards(), friendFeed()]);
                if (live) {
                    setFriends(list);
                    setRows(feed);
                }
            }
            catch (e) {
                if (live)
                    setStatus(e instanceof Error ? e.message : 'Friends could not be loaded.');
            }
        })();
        return () => {
            live = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [online, cardKey]);
    async function share() {
        if (!code)
            return;
        const url = friendLink(code);
        const nav = navigator;
        if (nav.share) {
            await nav.share({ title: 'Add me on YoomiRead', text: `My YoomiRead code: ${showCode(code)}`, url }).catch(() => undefined);
        }
        else {
            await navigator.clipboard?.writeText(url).catch(() => undefined);
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
        }
    }
    const refresh = async () => {
        const [list, feed] = await Promise.all([friendCards(), friendFeed()]);
        setFriends(list);
        setRows(feed);
    };
    const feed = friends ? buildFeed(friends, rows, currentUserId()) : [];
    return (_jsxs(_Fragment, { children: [_jsxs("main", { className: "page tabs-page friends-page", children: [_jsx(PageTitle, { title: "Friends", sub: "Your reader card, and the friends you read with" }), online && feed.length > 0 && (_jsxs("section", { className: "feed", children: [_jsx("h2", { children: "What friends are up to" }), _jsx("ul", { className: "feed-list", children: feed.map((e) => (_jsx("li", { children: _jsx(FeedCard, { entry: e, onOpen: () => setSheet(e.who) }) }, e.key))) })] })), card && (_jsxs("section", { className: "my-card", children: [_jsx("h2", { className: "my-card-head", children: "Your card" }), _jsx(ZineCard, { card: card, code: code }), _jsxs("div", { className: "my-card-actions", children: [_jsx("button", { type: "button", className: "pill-btn small", onClick: () => setSheet('edit'), children: "Edit card" }), online && code && (_jsxs("button", { type: "button", className: "btn ghost", onClick: () => void share(), children: [copied ? _jsx(Check, { size: 16 }) : 'share' in navigator ? _jsx(Share2, { size: 16 }) : _jsx(Copy, { size: 16 }), " ", copied ? 'Link copied' : 'Share my code'] }))] }), _jsx("p", { className: "muted small", children: VISIBILITY.find((v) => v.id === card.visibility).note })] })), !online ? (_jsxs("section", { className: "card friends-offline", children: [_jsx("h2", { children: "Read with friends" }), _jsx("p", { className: "muted small", children: accountsAvailable
                                    ? 'Sign in to share your card, add friends with their code and see theirs.'
                                    : 'Friends arrive with accounts. Until then, this is how your card will look.' }), accountsAvailable && (_jsx("a", { className: "pill-btn small", href: "#/settings", children: "Sign in" }))] })) : (_jsxs("section", { className: "friends-list", children: [_jsxs("div", { className: "section-head", children: [_jsx("h2", { children: "Your friends" }), _jsxs("button", { type: "button", className: "btn ghost", onClick: () => setSheet('add'), children: [_jsx(UserPlus, { size: 16 }), " Add a friend"] })] }), status && (_jsx("p", { className: "small", role: "status", children: status })), friends && friends.length === 0 && _jsx(Empty, { title: "No friends yet", children: "Share your code, or add a friend with theirs." }), _jsx("div", { className: "friend-grid", children: (friends ?? []).map((f) => (_jsxs("button", { type: "button", className: "friend-tile", onClick: () => setSheet(f), "aria-label": `Open ${f.name}’s card`, children: [_jsx(ZineCard, { card: f, mini: true }), _jsx("span", { className: "muted small", children: updatedWords(f.updated_at) })] }, f.user_id))) })] }))] }), _jsx(TabBar, { active: "friends" }), sheet === 'edit' && prefs && (_jsx(EditCard, { prefs: prefs, onClose: () => setSheet(undefined), onSave: async (p) => {
                    await savePrefs(p);
                    setPrefs(p);
                    setSheet(undefined);
                } })), sheet === 'add' && _jsx(AddFriend, { onClose: () => setSheet(undefined), onAdded: () => void refresh() }), sheet && typeof sheet === 'object' && (_jsxs(Sheet, { title: sheet.name, onClose: () => setSheet(undefined), children: [_jsx(ZineCard, { card: sheet, spoils: !!input && lineMightSpoil(sheet, input.books, input.chapters) }), _jsx("button", { type: "button", className: "link small friend-remove", onClick: async () => {
                            if (!sheet.user_id || !confirm(`Remove ${sheet.name} from your friends? You both stop seeing each other’s cards.`))
                                return;
                            await removeFriend(sheet.user_id);
                            setSheet(undefined);
                            await refresh();
                        }, children: "Remove friend" })] }))] }));
}
/** Edit my card: my name, who can see it, and what's on it. */
function EditCard({ prefs, onClose, onSave }) {
    const [p, setP] = useState(prefs);
    return (_jsx(Sheet, { title: "Your card", onClose: onClose, children: _jsxs("form", { className: "form card-form", onSubmit: (e) => {
                e.preventDefault();
                void onSave(p);
            }, children: [_jsxs("label", { children: ["Your name on the card", _jsx("input", { value: p.name, maxLength: 40, placeholder: "e.g. Yoomi", autoComplete: "nickname", onChange: (e) => setP({ ...p, name: e.target.value }) })] }), _jsxs("div", { className: "card-form-group", children: [_jsx("span", { className: "card-form-label", children: "Who can see it" }), _jsx("div", { className: "seg card-vis", role: "group", "aria-label": "Who can see your card", children: VISIBILITY.map((v) => (_jsx("button", { type: "button", className: p.visibility === v.id ? 'on' : '', "aria-pressed": p.visibility === v.id, onClick: () => setP({ ...p, visibility: v.id }), children: v.label }, v.id))) }), _jsx("span", { className: "muted small", children: VISIBILITY.find((v) => v.id === p.visibility).note })] }), _jsxs("div", { className: "card-form-group", children: [_jsx("span", { className: "card-form-label", children: "On your card" }), _jsx("div", { className: "card-switches", children: CARD_ITEMS.map((it) => (_jsxs("label", { className: "row between card-switch", children: [_jsx("span", { children: it.label }), _jsx("input", { type: "checkbox", role: "switch", checked: p.show[it.id], onChange: (e) => setP({ ...p, show: { ...p.show, [it.id]: e.target.checked } }) })] }, it.id))) }), _jsx("span", { className: "muted small", children: "Your books stay on your phone. Only what\u2019s switched on is shared." })] }), _jsxs("div", { className: "card-form-group", children: [_jsx("span", { className: "card-form-label", children: "In your friends\u2019 feed" }), _jsx("div", { className: "card-switches", children: _jsxs("label", { className: "row between card-switch", children: [_jsx("span", { children: "Tell friends when I finish a book" }), _jsx("input", { type: "checkbox", role: "switch", checked: p.tellFinished, onChange: (e) => setP({ ...p, tellFinished: e.target.checked }) })] }) })] }), _jsx("button", { type: "submit", className: "pill-btn", children: "Save card" })] }) }));
}
/** Add a friend with their code (or link). */
function AddFriend({ onClose, onAdded }) {
    const [typed, setTyped] = useState('');
    const [status, setStatus] = useState('');
    const [busy, setBusy] = useState(false);
    const code = cleanFriendCode(typed);
    return (_jsx(Sheet, { title: "Add a friend", onClose: onClose, children: _jsxs("form", { className: "form", onSubmit: async (e) => {
                e.preventDefault();
                if (!code)
                    return;
                setBusy(true);
                try {
                    const name = await addFriend(code);
                    setStatus(`${name} is your friend now.`);
                    onAdded();
                }
                catch (err) {
                    setStatus(err instanceof Error ? err.message : 'That code didn’t work.');
                }
                finally {
                    setBusy(false);
                }
            }, children: [_jsxs("label", { children: ["Their code or link", _jsx("input", { value: typed, placeholder: "HK3M 9QR2", autoCapitalize: "characters", autoComplete: "off", onChange: (e) => setTyped(e.target.value) })] }), _jsx("p", { className: "muted small", children: "You both become friends, and see each other\u2019s cards (unless one is private)." }), status && (_jsx("p", { className: "small", role: "status", children: status })), _jsx("button", { type: "submit", className: "pill-btn", disabled: !code || busy, children: busy ? 'Adding…' : 'Add friend' })] }) }));
}
/** Opened from a friend's link (#/friend/<code>): their card if I may see it, and a button to add them. */
export function FriendLinkPage({ code }) {
    const online = useOnline();
    const clean = cleanFriendCode(code);
    const [card, setCard] = useState();
    const [status, setStatus] = useState('');
    useEffect(() => {
        if (!online || !clean)
            return;
        void cardByCode(clean)
            .then((c) => setCard(c ?? null))
            .catch((e) => setStatus(e instanceof Error ? e.message : 'That code didn’t work.'));
    }, [online, clean]);
    return (_jsxs("main", { className: "page friends-page", children: [_jsx(PageTitle, { title: "Add a friend", sub: clean ? `Code ${showCode(clean)}` : 'That link has no code in it.' }), !online ? (_jsx("p", { className: "muted", children: accountsAvailable ? 'Sign in first (Settings › Account), then open the link again.' : 'Friends arrive with accounts, coming soon.' })) : (_jsxs(_Fragment, { children: [card && _jsx(ZineCard, { card: card, code: card.code }), card === null && _jsx("p", { className: "muted small", children: "Their card is for friends only. Add them to see it." }), status && (_jsx("p", { className: "small", role: "status", children: status })), clean && (_jsxs("button", { type: "button", className: "pill-btn", onClick: async () => {
                            try {
                                const name = await addFriend(clean);
                                setStatus(`${name} is your friend now.`);
                                setTimeout(() => (location.hash = '#/friends'), 900);
                            }
                            catch (e) {
                                setStatus(e instanceof Error ? e.message : 'That code didn’t work.');
                            }
                        }, children: ["Add ", card?.name ?? 'them', " as a friend"] }))] }))] }));
}
/** Stars as text: 4.5 → ★★★★½. */
export function starText(r) {
    return '★'.repeat(Math.floor(r)) + (r % 1 ? '½' : '');
}
/** Two letters for a cover: the first two CJK characters, or the initials of the main words ("The Wonderful Wizard" → WW). */
export function initials(title) {
    if (/^[\u2e80-\uffff]/.test(title.trim()))
        return [...title.trim()].slice(0, 2).join('');
    const words = title.split(/\s+/).filter((w) => w && !/^(the|a|an|of)$/i.test(w));
    return (words.slice(0, 2).map((w) => w[0]).join('') || title.slice(0, 2)).toUpperCase();
}
/** A cover-coloured tile for a book only known by its title. */
function TitleTile({ title }) {
    let h = 0;
    for (const c of title)
        h = (h * 31 + c.charCodeAt(0)) >>> 0;
    const tones = ['#6a3d5c', '#2d6a8a', '#b3471f', '#4f6b3a', '#5b4a8f'];
    return (_jsx("span", { className: "feed-cover", style: { background: `linear-gradient(160deg, #2a2233, ${tones[h % tones.length]})` }, "aria-hidden": "true", children: initials(title) }));
}
/** One line of the activity feed. Tapping it opens that friend's card. */
function FeedCard({ entry: e, onOpen }) {
    const when = _jsx("span", { className: "feed-when", children: ago(e.at) });
    if (e.kind === 'recommend') {
        return (_jsxs("button", { type: "button", className: "feed-item feed-rec", onClick: onOpen, children: [_jsx("span", { className: "feed-kicker", children: e.forMe ? 'RECOMMENDED TO YOU' : 'RECOMMENDS' }), _jsxs("span", { className: "feed-row", children: [_jsx(TitleTile, { title: e.title }), _jsxs("span", { className: "feed-text", children: [_jsxs("span", { children: [_jsx("b", { children: e.who.name }), " recommends ", _jsx("b", { children: e.title })] }), e.note && _jsx("q", { className: "feed-note", children: e.note }), when] })] })] }));
    }
    return (_jsx("button", { type: "button", className: `feed-item${e.kind === 'wrapped' ? ' feed-wrap' : ''}`, onClick: onOpen, children: _jsxs("span", { className: "feed-row", children: [e.kind === 'wrapped' ? _jsx("span", { className: "feed-cover wrap", "aria-hidden": "true", children: e.title.slice(0, 3) }) : _jsx(TitleTile, { title: e.title }), _jsxs("span", { className: "feed-text", children: [e.kind === 'reading' && (_jsxs(_Fragment, { children: [_jsxs("span", { children: [_jsx("b", { children: e.who.name }), " is reading ", _jsx("b", { children: e.title })] }), !!e.total && (_jsxs(_Fragment, { children: [_jsx("span", { className: "feed-bar", children: _jsx("span", { style: { width: `${Math.round(Math.min(1, (e.chapter ?? 0) / e.total) * 100)}%` } }) }), _jsxs("span", { className: "muted small", children: ["Chapter ", e.chapter ?? 0, " of ", e.total] })] }))] })), e.kind === 'finished' && (_jsxs("span", { children: [_jsx("b", { children: e.who.name }), " finished ", _jsx("b", { children: e.title }), e.rating ? _jsxs("span", { className: "feed-stars", children: [" ", starText(e.rating)] }) : null] })), e.kind === 'wrapped' && (_jsxs(_Fragment, { children: [_jsxs("span", { children: [_jsx("b", { children: e.who.name }), " shared their ", e.title, " Wrapped"] }), e.note && _jsx("span", { className: "muted small", children: e.note })] })), when] })] }) }));
}
