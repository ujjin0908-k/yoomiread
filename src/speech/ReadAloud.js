import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Pause, Play, SkipBack, SkipForward, X } from 'lucide-react';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { Sheet } from '../components';
import { changeVoice, confirmSpend, englishVoices, loadReadAloud, loadVoices, pause, playerState, resume, sayOnce, skip, stop, subscribe, voiceRank } from './player';
import { audioKey, clearSavedAudio, elevenCredits, silentUrl, speakPart } from './eleven';
import './speech.css';
/** What a voice says when tried out in the picker. */
const SAMPLE_LINE = 'Once upon a time, in a house at the edge of the woods, there lived a girl who loved to read.';
/** The player's state, kept up to date in a component. */
export function usePlayer() {
    return useSyncExternalStore(subscribe, playerState);
}
/** A voice's name without the quality tag, and the tag on its own. */
function voiceLabel(v) {
    const rank = voiceRank(v);
    return { name: v.name.replace(/\s*\((premium|enhanced)\)\s*/i, ''), tag: rank === 0 ? 'Premium' : rank === 1 ? 'Enhanced' : 'Standard' };
}
/** The bar at the bottom of the reader while a chapter is read aloud. */
export function ReadAloudBar({ chapterId }) {
    const p = usePlayer();
    const [picking, setPicking] = useState(false);
    const [prefs, setPrefs] = useState();
    const [voices, setVoices] = useState([]);
    useEffect(() => {
        void loadReadAloud().then(setPrefs);
        void loadVoices().then(setVoices);
    }, [picking]);
    if (p.status === 'idle' && !p.error)
        return null;
    if (p.chapterId && p.chapterId !== chapterId && p.status !== 'idle')
        return null;
    const english = englishVoices(voices);
    const voice = english.find((v) => v.voiceURI === prefs?.voice) ?? english[0];
    const who = prefs?.engine === 'eleven' ? 'ElevenLabs' : voice ? voiceLabel(voice).name : 'Voice';
    const line = p.error ??
        (p.status === 'asking'
            ? p.ask ?? 'This uses ElevenLabs credits.'
            : p.status === 'waiting'
                ? 'ElevenLabs is making the voice…'
                : p.status === 'ended'
                    ? 'End of the chapter'
                    : `${who} · ${prefs?.speed ?? 1}×`);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { className: "read-aloud", role: "region", "aria-label": "Read aloud", children: [_jsx("button", { type: "button", className: "round-btn plain", "aria-label": "Back one sentence", disabled: !p.total, onClick: () => skip(-1), children: _jsx(SkipBack, { size: 18 }) }), p.status === 'asking' ? (_jsx("button", { type: "button", className: "pill-btn small read-aloud-go", onClick: confirmSpend, children: _jsx("span", { children: "Listen" }) })) : p.status === 'playing' || p.status === 'waiting' ? (_jsx("button", { type: "button", className: "round-btn", "aria-label": "Pause", onClick: pause, children: _jsx(Pause, { size: 20 }) })) : (_jsx("button", { type: "button", className: "round-btn", "aria-label": "Play", disabled: p.status !== 'paused', onClick: resume, children: _jsx(Play, { size: 20 }) })), _jsx("button", { type: "button", className: "round-btn plain", "aria-label": "Forward one sentence", disabled: !p.total, onClick: () => skip(1), children: _jsx(SkipForward, { size: 18 }) }), _jsxs("button", { type: "button", className: "read-aloud-line", onClick: () => setPicking(true), children: [_jsx("span", { className: p.error ? 'warn small' : 'small', children: line }), p.total > 0 && !p.error && p.status !== 'asking' && (_jsxs("span", { className: "muted small", children: [p.index + 1, " / ", p.total, " \u00B7 tap for voices"] }))] }), _jsx("button", { type: "button", className: "round-btn plain", "aria-label": "Stop reading aloud", onClick: stop, children: _jsx(X, { size: 18 }) })] }), picking && _jsx(VoiceSheet, { onClose: () => setPicking(false) })] }));
}
const SPEEDS = [0.8, 0.9, 1, 1.1, 1.2, 1.35, 1.5];
/** Choose the voice and speed from the phone's own English voices. Each can be heard first. */
export function VoiceSheet({ onClose }) {
    const [prefs, setPrefs] = useState();
    const [voices, setVoices] = useState();
    useEffect(() => {
        void loadReadAloud().then(setPrefs);
        void loadVoices().then((all) => setVoices(englishVoices(all)));
    }, []);
    async function choose(change) {
        setPrefs((p) => (p ? { ...p, ...change } : p));
        await changeVoice(change);
    }
    if (!prefs)
        return null;
    // A saved voice that is no longer listed (a novelty voice) counts as the first one, which is what plays.
    const chosen = voices?.some((v) => v.voiceURI === prefs.voice) ? prefs.voice : voices?.[0]?.voiceURI;
    const good = (voices ?? []).filter((v) => voiceRank(v) < 2).length;
    return (_jsx(Sheet, { title: "Voice", onClose: onClose, children: _jsxs("div", { className: "form", children: [_jsxs("div", { className: "filter-row", role: "group", "aria-label": "Speed", children: [_jsx("span", { className: "filter-label", children: "Speed" }), SPEEDS.map((s) => (_jsxs("button", { type: "button", className: `filter-chip${prefs.speed === s ? ' on' : ''}`, "aria-pressed": prefs.speed === s, onClick: () => void choose({ speed: s }), children: [s, "\u00D7"] }, s)))] }), _jsxs("label", { className: "row small", children: [_jsx("input", { type: "checkbox", className: "switch", checked: prefs.autoNext, onChange: (e) => void choose({ autoNext: e.target.checked }) }), _jsx("span", { children: "Go on to the next chapter" })] }), _jsxs("div", { className: "filter-row", role: "group", "aria-label": "Who reads", children: [_jsx("button", { type: "button", className: `filter-chip${prefs.engine !== 'eleven' ? ' on' : ''}`, "aria-pressed": prefs.engine !== 'eleven', onClick: () => void choose({ engine: 'phone' }), children: "iPhone voice (free)" }), _jsx("button", { type: "button", className: `filter-chip${prefs.engine === 'eleven' ? ' on' : ''}`, "aria-pressed": prefs.engine === 'eleven', onClick: () => void choose({ engine: 'eleven' }), children: "ElevenLabs" })] }), prefs.engine === 'eleven' ? (_jsx(ElevenPanel, { prefs: prefs, choose: choose })) : (_jsxs(_Fragment, { children: [_jsxs("p", { className: "muted small", children: ["These are the voices on this phone. ", good ? '' : 'Only standard voices are here so far. ', "For much better ones, open the iPhone's Settings \u2192 Accessibility \u2192 Read & Speak (Spoken Content on older iOS) \u2192 Voices \u2192 English, and download a Premium or Enhanced voice (Ava, Zoe, Evan, Nathan\u2026). Then close and reopen YoomiRead, and it shows up here at the top."] }), voices === undefined ? (_jsx("p", { className: "muted small", children: "Looking for voices\u2026" })) : !voices.length ? (_jsx("p", { className: "warn small", children: "No English voices were found on this phone." })) : (_jsx("ul", { className: "voice-list", children: voices.map((v) => {
                                const { name, tag } = voiceLabel(v);
                                return (_jsxs("li", { className: chosen === v.voiceURI ? 'on' : undefined, children: [_jsxs("button", { type: "button", className: "voice-pick", "aria-pressed": chosen === v.voiceURI, onClick: () => void choose({ voice: v.voiceURI }), children: [_jsx("b", { children: name }), _jsxs("span", { className: "muted small", children: [tag, " \u00B7 ", v.lang] })] }), _jsx("button", { type: "button", className: "round-btn plain", "aria-label": `Hear ${name}`, onClick: () => sayOnce(SAMPLE_LINE, v.voiceURI, prefs.speed), children: _jsx(Play, { size: 16 }) })] }, v.voiceURI));
                            }) }))] }))] }) }));
}
/** ElevenLabs: the owner's key and voice (both stay on this phone), credits left, saved audio. */
function ElevenPanel({ prefs, choose }) {
    const [key, setKey] = useState(prefs.elevenKey);
    const [voice, setVoice] = useState(prefs.elevenVoice);
    const [status, setStatus] = useState('');
    const [trying, setTrying] = useState(false);
    const sample = useRef();
    async function check() {
        await choose({ elevenKey: key.trim(), elevenVoice: voice.trim() });
        setStatus('Checking…');
        try {
            const { used, limit } = await elevenCredits(key.trim());
            setStatus(`Key works. ${(limit - used).toLocaleString()} of ${limit.toLocaleString()} credits left this month (Flash uses half a credit a character, about 4,500–5,000 a chapter).`);
        }
        catch (e) {
            setStatus(e instanceof Error ? e.message : 'Could not check.');
        }
    }
    async function hear() {
        sample.current ??= new Audio();
        // Unlock sound inside the tap.
        sample.current.src = silentUrl();
        void sample.current.play().catch(() => { });
        setTrying(true);
        setStatus('');
        try {
            await choose({ elevenKey: key.trim(), elevenVoice: voice.trim() });
            const blob = await speakPart({
                key: key.trim(),
                voiceId: voice.trim(),
                speed: prefs.speed,
                text: SAMPLE_LINE,
                cacheKey: audioKey('sample', voice.trim(), prefs.speed, SAMPLE_LINE),
            });
            sample.current.src = URL.createObjectURL(blob);
            await sample.current.play();
        }
        catch (e) {
            setStatus(e instanceof Error ? e.message : 'Could not play the sample.');
        }
        finally {
            setTrying(false);
        }
    }
    return (_jsxs(_Fragment, { children: [_jsx("p", { className: "muted small", children: "Reads with your own ElevenLabs account, using Flash (their cheaper model). Your key stays on this phone. Each chapter's audio is saved, so a chapter is paid for once. Speed is limited to 0.7\u00D7 to 1.2\u00D7 here." }), _jsxs("label", { children: ["API key ", _jsx("span", { className: "muted small", children: "(elevenlabs.io \u2192 your profile \u2192 API keys)" }), _jsx("input", { type: "password", autoComplete: "off", value: key, placeholder: "sk_\u2026", onChange: (e) => setKey(e.target.value), onBlur: () => void choose({ elevenKey: key.trim() }) })] }), _jsxs("label", { children: ["Voice ID ", _jsx("span", { className: "muted small", children: "(from the voice's page in their Voice Library)" }), _jsx("input", { autoCapitalize: "off", autoCorrect: "off", value: voice, onChange: (e) => setVoice(e.target.value), onBlur: () => void choose({ elevenVoice: voice.trim() }) })] }), _jsxs("div", { className: "row-2", children: [_jsx("button", { type: "button", className: "btn ghost", disabled: !key.trim(), onClick: () => void check(), children: "Check key" }), _jsxs("button", { type: "button", className: "pill-btn", disabled: !key.trim() || !voice.trim() || trying, onClick: () => void hear(), children: [_jsx(Play, { size: 16 }), _jsx("span", { children: trying ? 'Making…' : 'Hear it' })] })] }), _jsxs("label", { className: "row small", children: [_jsx("input", { type: "checkbox", className: "switch", checked: prefs.askFirst, onChange: (e) => void choose({ askFirst: e.target.checked }) }), _jsx("span", { children: "Show the cost and ask before a chapter uses credits" })] }), status && _jsx("p", { className: `small${/works/.test(status) ? '' : ' warn'}`, children: status }), _jsx("button", { type: "button", className: "btn ghost wide", onClick: async () => {
                    if (!confirm('Delete all saved ElevenLabs audio from this phone? Chapters would be paid for again if played.'))
                        return;
                    const n = await clearSavedAudio();
                    setStatus(`Deleted ${n} saved audio files.`);
                }, children: "Delete saved audio" })] }));
}
