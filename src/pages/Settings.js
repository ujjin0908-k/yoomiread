import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { TopBar } from '../components';
import { db } from '../db';
import { useLive } from '../hooks';
import { motionSetting, setMotionSetting } from '../motion';
import { parseBackup } from '../backup';
import { DEFAULT_BACKUP, loadBackupState, saveBackupState } from '../backupNow';
import { useBackupSave } from '../useBackupSave';
import { formatDate } from '../logic';
import { chat } from '../translate/api';
import { EMPTY_SETTINGS, fetchModels, hostedUsage, loadSettings, saveSettings, setAiMode } from '../translate/run';
import { accountsAvailable, deleteAccount, signInWith, signInWithEmail, signOut, useAccount } from '../account';
import { eraseThisPhone } from '../erase';
import { answerHeld, answerOtherAccount, setSyncOn, setSyncText, syncNow, syncOn, syncText, undoSync, useSyncStatus } from '../syncRun';
export function Settings() {
    const [tourNote, setTourNote] = useState('');
    const counts = useLive(async () => ({ books: await db.books.count(), chapters: await db.chapters.count(), notes: await db.notes.count() }), []);
    const backup = useLive(loadBackupState, []) ?? DEFAULT_BACKUP;
    const [persisted, setPersisted] = useState();
    const [message, setMessage] = useState('');
    const [motion, setMotion] = useState(motionSetting);
    useEffect(() => {
        void navigator.storage?.persisted?.().then(setPersisted);
    }, []);
    const backupSave = useBackupSave();
    async function exportBackup() {
        const how = await backupSave.save();
        if (how === 'shared')
            setMessage('Backup handed over. "Save to Files" keeps it safe outside the app.');
        if (how === 'downloaded')
            setMessage('Backup saved. Keep it somewhere safe (Files, iCloud Drive).');
    }
    async function importBackup(file) {
        try {
            const backup = parseBackup(await file.text());
            const ok = confirm(`Replace everything here with this backup? (${backup.books.length} books, ${backup.notes.length} notes)`);
            if (!ok)
                return;
            await db.restore(backup);
            setMessage('Backup restored.');
        }
        catch (e) {
            setMessage(e instanceof Error ? e.message : 'Could not read the backup.');
        }
    }
    async function keepData() {
        const ok = await navigator.storage?.persist?.();
        setPersisted(!!ok);
        setMessage(ok ? 'The browser will keep your data.' : 'The browser did not agree. Make backups often.');
    }
    return (_jsxs(_Fragment, { children: [_jsx(TopBar, { back: "", title: "Settings" }), _jsxs("main", { className: "page", children: [_jsxs("section", { className: "card", children: [_jsx("h3", { children: "Your data" }), _jsxs("p", { className: "muted", children: [counts ? `${counts.books} books, ${counts.chapters} chapters, ${counts.notes} notes and highlights.` : '…', ' ', "Everything is saved on this device only. Download a backup now and then: if the browser's data is cleared, the backup is the only copy of your books and notes."] }), _jsxs("div", { className: "stack", children: [_jsx("button", { type: "button", className: "btn primary", disabled: backupSave.saving, onClick: () => void exportBackup(), children: backupSave.saving ? 'Preparing backup…' : 'Download backup' }), _jsxs("label", { className: "btn", children: ["Restore from backup", _jsx("input", { type: "file", accept: "application/json,.json", hidden: true, onChange: (e) => {
                                                    const f = e.target.files?.[0];
                                                    if (f)
                                                        void importBackup(f);
                                                    e.target.value = '';
                                                } })] }), persisted === false && (_jsx("button", { type: "button", className: "btn", onClick: () => void keepData(), children: "Ask the browser to keep my data" }))] }), message && _jsx("p", { className: "small", children: message }), _jsx("p", { className: "muted small", children: backup.lastAt ? `Last backup: ${formatDate(backup.lastAt)}.` : 'No backup saved from this phone yet.' }), _jsxs("div", { className: "look-row", children: [_jsx("span", { children: "Remind me to back up" }), _jsx("div", { className: "seg", children: [
                                            { days: 7, label: 'Weekly' },
                                            { days: 30, label: 'Monthly' },
                                            { days: 0, label: 'Off' },
                                        ].map((o) => (_jsx("button", { type: "button", className: backup.every === o.days ? 'on' : '', onClick: () => void saveBackupState({ every: o.days }), children: o.label }, o.days))) })] })] }), accountsAvailable && _jsx(AccountCard, {}), _jsx(TranslationSettings, {}), _jsxs("section", { className: "card", children: [_jsx("h3", { children: "Look and feel" }), _jsxs("label", { className: "row between", children: [_jsxs("span", { children: ["Animations", _jsx("br", {}), _jsx("span", { className: "muted small", children: "Page slides, the cat's movement and other small touches." })] }), _jsx("input", { type: "checkbox", className: "switch", checked: motion, onChange: (e) => {
                                            setMotion(e.target.checked);
                                            setMotionSetting(e.target.checked);
                                        } })] })] }), _jsx(ReadingBackground, {}), _jsxs("section", { className: "card", children: [_jsx("h3", { children: "Dictionaries" }), _jsx("p", { className: "muted small", children: "Offline dictionaries for tapping a word, shortened from: WordNet 3.0, Copyright 2006 by Princeton University (English definitions, WordNet license) with ECDICT pronunciations (MIT License); CC-CEDICT (Chinese, CC BY-SA 4.0); JMdict from the Electronic Dictionaries Research Group (Japanese, CC BY-SA 4.0, used in accordance with the group's licence, edrdg.org); Wiktionary via Kaikki (Korean, CC BY-SA 4.0). Each loads the first time you look up a word in that language, then works offline." })] }), _jsxs("section", { className: "card", children: [_jsx("h3", { children: "Getting started" }), _jsx("p", { className: "muted", children: "A short tour of what the app does, shown after the welcome screen." }), _jsx("button", { type: "button", className: "btn", onClick: () => {
                                    void import('./Tour').then(({ setTourSeen }) => setTourSeen(false)).then(() => setTourNote('The tour shows the next time the app opens.'));
                                }, children: "Show the tour again" }), tourNote && _jsx("p", { className: "muted small", children: tourNote })] }), _jsxs("section", { className: "card", children: [_jsx("h3", { children: "On iPhone" }), _jsx("p", { className: "muted", children: "Open this page in Safari, tap Share, then \u201CAdd to Home Screen\u201D. It opens full screen like an app." })] })] })] }));
}
/** Provider address, API key and models. Saved on this device only, never in a backup. */
function TranslationSettings() {
    const [s, setS] = useState();
    const [showKey, setShowKey] = useState(false);
    const [note, setNote] = useState('');
    const [testing, setTesting] = useState(false);
    useEffect(() => {
        void loadSettings().then(setS);
    }, []);
    if (!s)
        return null;
    const update = (change) => {
        const next = { ...s, ...change };
        setS(next);
        void saveSettings(next);
        setNote('Saved on this phone.');
    };
    const setMode = (mode) => {
        // The model list belongs to the mode, so the settings are read again after the switch.
        void setAiMode(mode).then(loadSettings).then(setS);
        setNote('');
    };
    const setModel = (i, change) => update({ models: s.models.map((m, j) => (j === i ? { ...m, ...change } : m)) });
    const price = (v) => (v.trim() === '' ? undefined : Number(v));
    async function refreshModels() {
        try {
            const models = await fetchModels(s);
            update({ models });
            setNote(`Found ${models.length} models. Set their prices if they are missing.`);
        }
        catch (e) {
            setNote(e instanceof Error ? e.message : 'Could not refresh the models.');
        }
    }
    async function test() {
        setTesting(true);
        setNote('Testing…');
        try {
            const r = await chat(s, s.defaultModel, [{ role: 'user', content: 'Translate to English and reply with only the translation: 你好' }]);
            setNote(`It works: "${r.text.trim().slice(0, 40)}"`);
        }
        catch (e) {
            setNote(e instanceof Error ? e.message : 'The test failed.');
        }
        finally {
            setTesting(false);
        }
    }
    return (_jsxs("section", { className: "card form translate-settings", children: [_jsx("h3", { children: "AI" }), _jsx("p", { className: "muted small", children: "Translation, character profiles, the story search and the cat's chat use AI. Reading, notes, the dictionary and book guides work without it." }), accountsAvailable && (_jsxs("div", { className: "look-row", children: [_jsx("span", { children: "AI from" }), _jsxs("div", { className: "seg", children: [_jsx("button", { type: "button", className: s.mode === 'hosted' ? 'on' : '', onClick: () => setMode('hosted'), children: "YoomiRead" }), _jsx("button", { type: "button", className: s.mode !== 'hosted' ? 'on' : '', onClick: () => setMode('own'), children: "My own service" })] })] })), s.mode === 'hosted' ? (_jsx(HostedAI, { s: s, update: update })) : (_jsxs(_Fragment, { children: [_jsx("p", { className: "muted small", children: "Paste your AI service's address (it ends in /v1; any OpenAI-compatible service works) and your key. The key stays on this phone and is never put in a backup. Set a spending limit with the service." }), _jsxs("label", { children: ["Service address", _jsx("input", { inputMode: "url", autoCapitalize: "off", autoCorrect: "off", placeholder: "https://\u2026/v1", value: s.baseUrl, onChange: (e) => update({ baseUrl: e.target.value }) })] }), _jsxs("label", { children: ["API key", _jsxs("span", { className: "key-row", children: [_jsx("input", { type: showKey ? 'text' : 'password', autoCapitalize: "off", autoCorrect: "off", autoComplete: "off", value: s.apiKey, onChange: (e) => update({ apiKey: e.target.value }) }), _jsx("button", { type: "button", className: "round-btn plain", "aria-label": showKey ? 'Hide key' : 'Show key', onClick: () => setShowKey(!showKey), children: showKey ? _jsx(EyeOff, { size: 18 }) : _jsx(Eye, { size: 18 }) })] })] }), _jsxs("div", { className: "models", children: [_jsx("span", { className: "label", children: "Models and prices (US$ per million tokens)" }), s.models.map((m, i) => (_jsxs("div", { className: "model-row", children: [_jsx("label", { className: "radio", children: _jsx("input", { type: "radio", name: "default-model", checked: s.defaultModel === m.id, onChange: () => update({ defaultModel: m.id }), "aria-label": `Use ${m.label} by default` }) }), _jsxs("div", { className: "model-fields", children: [_jsx("input", { "aria-label": "Name", value: m.label, onChange: (e) => setModel(i, { label: e.target.value }) }), _jsx("input", { "aria-label": "Model id", className: "mono", autoCapitalize: "off", autoCorrect: "off", value: m.id, onChange: (e) => {
                                                    const wasDefault = s.defaultModel === m.id;
                                                    const models = s.models.map((x, j) => (j === i ? { ...x, id: e.target.value } : x));
                                                    update({ models, defaultModel: wasDefault ? e.target.value : s.defaultModel });
                                                } }), _jsxs("span", { className: "row-2", children: [_jsx("input", { "aria-label": "Input price", inputMode: "decimal", placeholder: "in", value: m.inputPrice ?? '', onChange: (e) => setModel(i, { inputPrice: price(e.target.value) }) }), _jsx("input", { "aria-label": "Output price", inputMode: "decimal", placeholder: "out", value: m.outputPrice ?? '', onChange: (e) => setModel(i, { outputPrice: price(e.target.value) }) })] })] }), s.models.length > 1 && (_jsx("button", { type: "button", className: "round-btn plain", "aria-label": `Remove ${m.label}`, onClick: () => {
                                            const models = s.models.filter((_, j) => j !== i);
                                            update({ models, defaultModel: s.defaultModel === m.id ? models[0].id : s.defaultModel });
                                        }, children: _jsx(Trash2, { size: 16 }) }))] }, i))), _jsxs("div", { className: "row between", children: [_jsxs("button", { type: "button", className: "link", onClick: () => update({ models: [...s.models, { id: '', label: 'New model' }] }), children: [_jsx(Plus, { size: 16 }), " Add model"] }), _jsx("button", { type: "button", className: "link", onClick: () => void refreshModels(), children: "Refresh from provider" }), _jsx("button", { type: "button", className: "link", onClick: () => update({ models: EMPTY_SETTINGS.models }), children: "Reset prices" })] })] })] })), _jsxs("div", { className: "look-row", children: [_jsx("span", { children: "Model thinking (on is slower, off is faster)" }), _jsxs("div", { className: "seg", children: [_jsx("button", { type: "button", className: !s.thinkingOff ? 'on' : '', onClick: () => update({ thinkingOff: false }), children: "On" }), _jsx("button", { type: "button", className: s.thinkingOff ? 'on' : '', onClick: () => update({ thinkingOff: true }), children: "Off" })] })] }), _jsxs("div", { className: "look-row", children: [_jsx("span", { children: "Translate ahead while reading" }), _jsx("div", { className: "seg", children: [0, 1, 2, 3].map((n) => (_jsx("button", { type: "button", className: (s.ahead ?? 1) === n ? 'on' : '', onClick: () => update({ ahead: n }), children: n === 0 ? 'Off' : `Next ${n}` }, n))) })] }), _jsxs("div", { className: "look-row", children: [_jsx("span", { children: "Translate when a book is added" }), _jsx("div", { className: "seg", children: [0, 1, 3, 5].map((n) => (_jsx("button", { type: "button", className: (s.onImport ?? 3) === n ? 'on' : '', onClick: () => update({ onImport: n }), children: n === 0 ? 'Off' : `First ${n}` }, n))) })] }), _jsxs("div", { className: "look-row", children: [_jsx("span", { children: "Fill the Living Book while translating" }), _jsxs("div", { className: "seg", children: [_jsx("button", { type: "button", className: s.worldNotes !== false ? 'on' : '', onClick: () => update({ worldNotes: true }), children: "On" }), _jsx("button", { type: "button", className: s.worldNotes === false ? 'on' : '', onClick: () => update({ worldNotes: false }), children: "Off" })] })] }), _jsx("p", { className: "muted small", children: "Each translation also notes who stands where with whom, and the chapter\u2019s big moments. It is the same request, so it adds only a little to each chapter\u2019s cost." }), _jsx("button", { type: "button", className: "btn", disabled: testing, onClick: () => void test(), children: "Test connection" }), note && _jsx("p", { className: "small", children: note })] }));
}
/** Backgrounds are set per book now; this says where. */
function ReadingBackground() {
    return (_jsxs("section", { className: "card", children: [_jsx("h3", { children: "Reading background" }), _jsx("p", { className: "muted small", children: "Each book can have its own picture behind the pages: open the book, then Edit details, or tap T while reading it." })] }));
}
/** YoomiRead AI: sign in (email link, Google or Apple), this month's use, and which model to use. */
function HostedAI({ s, update }) {
    const account = useAccount();
    const [said, setSaid] = useState('');
    const [usage, setUsage] = useState();
    useEffect(() => {
        if (!account.signedIn)
            return;
        void hostedUsage().then(setUsage).catch((e) => setSaid(e instanceof Error ? e.message : ''));
    }, [account.signedIn]);
    if (!account.signedIn) {
        return _jsx("p", { className: "muted small", children: "Sign in under Account above to use YoomiRead AI. No key or AI account of your own is needed." });
    }
    return (_jsxs("div", { className: "hosted-ai", children: [usage && (_jsxs("div", { className: "hosted-usage", children: [_jsx("span", { className: "small", children: "This month" }), _jsx("span", { className: "hosted-meter", "aria-hidden": "true", children: _jsx("i", { style: { width: `${Math.min(100, (usage.spent / Math.max(usage.limit, 0.0001)) * 100)}%` } }) }), _jsxs("span", { className: "muted small", children: [Math.round(Math.min(100, (usage.spent / Math.max(usage.limit, 0.0001)) * 100)), "% of your monthly AI used. It starts again on the 1st."] })] })), s.models.length > 1 && (_jsxs("label", { children: ["Model", _jsx("select", { value: s.defaultModel, onChange: (e) => update({ defaultModel: e.target.value }), children: s.models.map((m) => (_jsx("option", { value: m.id, children: m.label }, m.id))) })] })), !s.models.length && _jsx("p", { className: "warn small", children: "YoomiRead AI is not available right now. Try again later." }), said && _jsx("p", { className: "small", children: said })] }));
}
/** The reader's account: sign in (email link, Google or Apple), sync between devices, sign out. */
function AccountCard() {
    const account = useAccount();
    const sync = useSyncStatus();
    const [email, setEmail] = useState('');
    const [said, setSaid] = useState('');
    const on = useLive(() => syncOn(), [], 'syncOn');
    const text = useLive(() => syncText(), [], 'syncText');
    async function go(run, done) {
        setSaid('');
        try {
            await run();
            if (done)
                setSaid(done);
        }
        catch (e) {
            setSaid(e instanceof Error ? e.message : 'That did not work. Try again.');
        }
    }
    return (_jsxs("section", { className: "card form account-card", children: [_jsx("h3", { children: "Account" }), !account.signedIn ? (_jsxs("div", { className: "hosted-ai", children: [_jsx("p", { className: "muted small", children: "Sign in to keep your library in step on all your devices and to use YoomiRead AI. Without an account, everything stays on this phone." }), _jsx("button", { type: "button", className: "btn wide", onClick: () => void go(() => signInWith('apple')), children: "Continue with Apple" }), _jsx("button", { type: "button", className: "btn wide", onClick: () => void go(() => signInWith('google')), children: "Continue with Google" }), _jsxs("form", { className: "row-2", onSubmit: (e) => {
                            e.preventDefault();
                            void go(() => signInWithEmail(email), `A sign-in link is on its way to ${email.trim()}. Open it on this phone.`);
                        }, children: [_jsx("input", { type: "email", required: true, autoComplete: "email", placeholder: "you@example.com", value: email, onChange: (e) => setEmail(e.target.value), "aria-label": "Email" }), _jsx("button", { type: "submit", className: "btn", children: "Email me a link" })] })] })) : (_jsxs("div", { className: "hosted-ai", children: [_jsxs("div", { className: "row between", children: [_jsxs("span", { className: "small", children: ["Signed in as ", _jsx("b", { children: account.email ?? 'you' })] }), _jsx("button", { type: "button", className: "link small", onClick: () => void go(signOut), children: "Sign out" })] }), _jsxs("label", { className: "row between", children: [_jsxs("span", { children: ["Sync this phone", _jsx("br", {}), _jsx("span", { className: "muted small", children: "Books, chapters, notes, highlights, progress, translations and the world. Keys and settings stay here." })] }), _jsx("input", { type: "checkbox", className: "switch", checked: on ?? true, onChange: (e) => void setSyncOn(e.target.checked) })] }), sync.askText && _jsx(AskBookText, {}), (on ?? true) && !sync.askText && (_jsxs("label", { className: "row between", children: [_jsxs("span", { children: ["Include book text", _jsx("br", {}), _jsx("span", { className: "muted small", children: "Chapters and translations. Off keeps them on this phone; notes and progress still sync." })] }), _jsx("input", { type: "checkbox", className: "switch", checked: text ?? true, onChange: (e) => void setSyncText(e.target.checked) })] })), sync.otherAccount && (_jsxs("div", { className: "sync-ask", role: "alert", children: [_jsxs("p", { className: "small", children: [_jsx("b", { children: "This phone's library was synced with a different account." }), " Add it to ", account.email ?? 'this account', " too, or keep it off this account?"] }), _jsxs("div", { className: "row-btns", children: [_jsx("button", { type: "button", className: "btn", onClick: () => void answerOtherAccount(true), children: "Add it to this account" }), _jsx("button", { type: "button", className: "btn", onClick: () => void answerOtherAccount(false), children: "Don't sync this phone" })] })] })), sync.held && (_jsxs("div", { className: "sync-ask", role: "alert", children: [_jsxs("p", { className: "small", children: [_jsxs("b", { children: ["Sync wants to remove ", sync.held.length, " books from this phone"] }), ' ', "because they were deleted on another device: ", sync.held.slice(0, 4).map((b) => b.title).join(', '), sync.held.length > 4 ? '…' : '', ". Nothing has been removed yet."] }), _jsxs("div", { className: "row-btns", children: [_jsx("button", { type: "button", className: "btn", onClick: () => void answerHeld(false), children: "Keep them" }), _jsx("button", { type: "button", className: "btn danger", onClick: () => void answerHeld(true), children: "Remove them" })] })] })), (on ?? true) && (_jsxs("div", { className: "row between", children: [_jsx("span", { className: sync.error ? 'warn small' : 'muted small', children: sync.running ? 'Syncing…' : sync.error ? `Sync stopped: ${sync.error}` : sync.lastAt ? `Last synced ${formatAgo(sync.lastAt)}.` : 'Not synced yet.' }), _jsx("button", { type: "button", className: "link small", disabled: sync.running, onClick: () => void syncNow(), children: "Sync now" })] })), !!sync.tooLarge && !sync.running && (_jsxs("span", { className: "muted small", children: [sync.tooLarge === 1 ? '1 item is' : `${sync.tooLarge} items are`, " too large to sync (very big pictures) and stay on this phone."] })), sync.undoAt && !sync.running && (_jsxs("div", { className: "row between", children: [_jsxs("span", { className: "muted small", children: ["The last sync changed this phone ", formatAgo(sync.undoAt), "."] }), _jsx("button", { type: "button", className: "link small", onClick: () => void go(async () => void (await undoSync()), 'Put back what the last sync changed. The other devices get it back on their next sync.'), children: "Undo last sync" })] }))] })), account.signedIn && _jsx(DeleteAccount, { onDone: setSaid }), said && _jsx("p", { className: "small", children: said })] }));
}
/**
 * Asked once, before the first sync of the public app: does book text sync too? "Off" is preselected, so nothing but
 * notes and progress leaves the phone unless the reader chooses it.
 */
function AskBookText() {
    const [text, setText] = useState(false);
    return (_jsxs("div", { className: "sync-ask", role: "region", "aria-label": "Sync book text?", children: [_jsxs("p", { className: "small", children: [_jsx("b", { children: "Also sync your books' text?" }), " Your notes, highlights and progress always sync. With book text, your books open on your other devices without importing them again, and a private copy is kept on YoomiRead's server. Without it, the text stays on this phone; on another device you pick the same file once to fill it in."] }), _jsxs("label", { className: "row between", children: [_jsx("span", { className: "small", children: "Sync book text and translations" }), _jsx("input", { id: "ask-book-text", type: "checkbox", className: "switch", checked: text, onChange: (e) => setText(e.target.checked) })] }), _jsx("button", { type: "button", className: "btn primary", onClick: () => void setSyncText(text), children: "Start syncing" })] }));
}
/**
 * "Delete my account": removes the sign-in, the synced library and the AI cost records from the server. The reader
 * types DELETE to confirm, and can also erase this phone's library (off by default; a backup is offered first).
 */
function DeleteAccount({ onDone }) {
    const [open, setOpen] = useState(false);
    const [typed, setTyped] = useState('');
    const [erase, setErase] = useState(false);
    const [busy, setBusy] = useState(false);
    const backup = useBackupSave();
    const [said, setSaid] = useState('');
    async function run() {
        setBusy(true);
        setSaid('');
        try {
            await deleteAccount();
            if (erase) {
                await eraseThisPhone(db);
                window.location.replace(window.location.pathname);
                return;
            }
            // The card switches to signed out, so the message is shown by the card, not by this panel.
            onDone('Your account is deleted, with its synced library and AI records on the server. Your library is still on this phone.');
        }
        catch (e) {
            setSaid(e instanceof Error ? e.message : 'The account could not be deleted.');
        }
        finally {
            setBusy(false);
        }
    }
    if (!open) {
        return (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "link small danger-link", onClick: () => setOpen(true), children: "Delete my account" }), said && _jsx("p", { className: "small", children: said })] }));
    }
    return (_jsxs("div", { className: "sync-ask delete-account", role: "region", "aria-label": "Delete my account", children: [_jsxs("p", { className: "small", children: [_jsx("b", { children: "Delete your account?" }), " This removes your sign-in, your synced library on the server and your AI use records. Other devices stop syncing. It cannot be undone."] }), _jsx("button", { type: "button", className: "btn", disabled: backup.saving, onClick: () => void backup.save(), children: backup.saving ? 'Preparing backup…' : 'Download a backup first' }), _jsxs("label", { className: "row between", children: [_jsx("span", { className: "small", children: "Also erase everything on this phone" }), _jsx("input", { id: "erase-phone", type: "checkbox", className: "switch", checked: erase, onChange: (e) => setErase(e.target.checked) })] }), _jsx("label", { className: "small", htmlFor: "delete-typed", children: "Type DELETE to confirm" }), _jsx("input", { id: "delete-typed", autoCapitalize: "characters", autoComplete: "off", value: typed, onChange: (e) => setTyped(e.target.value) }), _jsxs("div", { className: "row-btns", children: [_jsx("button", { type: "button", className: "btn", disabled: busy, onClick: () => setOpen(false), children: "Cancel" }), _jsx("button", { type: "button", className: "btn danger", disabled: busy || typed.trim() !== 'DELETE', onClick: () => void run(), children: busy ? 'Deleting…' : erase ? 'Delete account and this phone’s library' : 'Delete my account' })] }), said && _jsx("p", { className: "warn small", children: said })] }));
}
/** "just now", "5 minutes ago", "at 14:05" (today) or the date. */
function formatAgo(at, now = Date.now()) {
    const min = Math.round((now - at) / 60_000);
    if (min < 1)
        return 'just now';
    if (min < 60)
        return `${min} minute${min === 1 ? '' : 's'} ago`;
    const d = new Date(at);
    return d.toDateString() === new Date(now).toDateString() ? `at ${d.toTimeString().slice(0, 5)}` : formatDate(at);
}
