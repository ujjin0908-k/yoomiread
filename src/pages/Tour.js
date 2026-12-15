import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "react/jsx-runtime";
import { Check } from 'lucide-react';
import { useState } from 'react';
import { db } from '../db';
import { go } from '../hooks';
import { motionOk } from '../motion';
const KEY = 'tourSeen';
/**
 * Whether to show the tour when the app opens: always when asked for again from Settings; otherwise only on a device
 * that never saw it and has no books yet (so someone who already uses the app is never shown it).
 */
export async function showTour() {
    try {
        const value = (await db.settings.get(KEY))?.value;
        if (value === 'again')
            return true;
        return !value && (await db.books.count()) === 0;
    }
    catch {
        return false;
    }
}
/** Marks the tour seen, or asks for it again the next time the app opens. */
export async function setTourSeen(seen) {
    await db.settings.put({ key: KEY, value: seen ? true : 'again' });
}
/**
 * The cat pitches the app: what he says in his bubble, a title, and three selling points. Everything he claims is
 * something the app does (checked against the code when written, 2026-11-23; buddy reads, Stats and Wrapped added the
 * same day).
 */
const STEPS = [
    {
        cat: 'closeup',
        says: 'Oh. A reader. Excellent. I run this library. Give me thirty seconds and I will show you why you need me.',
        title: 'Your reading companion',
        points: ['Every book, every name, every place, kept for you', 'Works offline, on your phone', 'No account needed to start'],
    },
    {
        cat: 'happy',
        says: 'Bring me anything. Fan fiction, light novels, that PDF you have been meaning to read. I sort it all.',
        title: 'Bring any book',
        points: [
            'PDF and ePub, with covers, titles and chapters filled in',
            'AO3 fan works arrive with their tags, cast and ships already sorted',
            'Paste a chapter, or start with a free classic',
        ],
    },
    {
        cat: 'high',
        says: 'Forgot who that is? Ask me. I know everyone you have met so far, and I never tell what happens next.',
        title: 'The world, without spoilers',
        points: [
            'Who is who and how they are linked, and a face beside each line showing who speaks',
            'Places on a map, events on a timeline, a recap when you come back',
            'Ask the cat about the story: only from the pages you have read',
        ],
    },
    {
        cat: 'working',
        says: 'Six languages. I read them all, and I am very good at names.',
        title: 'Read across languages',
        points: [
            'Translate novels from Chinese, Japanese or Korean into English, Spanish or French',
            'Names stay the same in every chapter, thanks to the glossary',
            'Tap any word for its meaning, like Kindle: offline in four languages',
        ],
    },
    {
        cat: 'resting',
        says: 'Bring a friend. I will hide their gasps until you reach the same chapter.',
        title: 'Read together, no spoilers',
        points: [
            'Start a buddy read and invite a friend with a link',
            'See how far along they are in the book',
            'Their comments open only when you reach that chapter',
        ],
    },
    {
        cat: 'idle',
        says: 'You read. I take notes. It is a very good arrangement.',
        title: 'Your reading life, kept',
        points: [
            'Highlights and quotes on each book, notes and reviews',
            'Stats with charts: your streaks, your genres, when you read',
            'Backups, and sync across your devices when you sign in',
        ],
    },
    {
        cat: 'sly',
        says: 'Every month I make you a little book about your reading. You may share it. I insist.',
        title: 'Your year, wrapped',
        points: [
            'Reading Wrapped for every month and every year',
            'Your hours, your night-owl habits, your book of the year',
            'Save the pages as pictures, or share them to your story',
        ],
    },
    {
        cat: 'happy',
        says: 'Shall we? I suggest the one about a wizard. I may be biased.',
        title: 'Let’s read',
        points: ['The Wonderful Wizard of Oz is free and ready, guide included', 'Or bring your own book', 'AI features are optional: everything else works without them'],
    },
];
/**
 * The tour for someone new: the cat pitches the app in eight short cards after the welcome screen, shown once, and only
 * while the library is empty. It ends with the free sample book or the reader's own.
 */
export function Tour({ onDone }) {
    const [step, setStep] = useState(0);
    const [busy, setBusy] = useState('');
    const last = step === STEPS.length - 1;
    const s = STEPS[step];
    const ext = motionOk() ? 'gif' : 'png';
    async function finish(then) {
        await setTourSeen(true).catch(() => undefined);
        if (then === 'sample') {
            setBusy('Adding the sample…');
            try {
                const { addSampleBook } = await import('../sample');
                const id = await addSampleBook();
                onDone();
                go(`book/${id}`);
            }
            catch (e) {
                setBusy(e instanceof Error ? e.message : 'The sample book could not be added.');
            }
            return;
        }
        onDone(then === 'own');
    }
    return (_jsxs("main", { className: "tour", "aria-live": "polite", children: [_jsx("button", { type: "button", className: "link tour-skip", onClick: () => void finish(), children: "Skip" }), _jsxs("div", { className: "tour-speaker", children: [_jsx("img", { className: "tour-cat", src: `/mascot/cat-${s.cat}.${ext}`, alt: "", width: 160, height: 160, draggable: false }), _jsx("p", { className: "tour-says", "aria-label": `The cat says: ${s.says}`, children: s.says })] }, step), _jsx("h1", { children: s.title }), _jsx("ul", { className: "tour-points", children: s.points.map((point) => (_jsxs("li", { children: [_jsx(Check, { size: 18, strokeWidth: 2.6, "aria-hidden": "true" }), _jsx("span", { children: point })] }, point))) }), _jsx("div", { className: "tour-dots", role: "tablist", "aria-label": "Tour", children: STEPS.map((x, i) => (_jsx("button", { type: "button", role: "tab", "aria-selected": i === step, "aria-label": `${i + 1} of ${STEPS.length}: ${x.title}`, className: i === step ? 'on' : '', onClick: () => setStep(i) }, x.title))) }), _jsx("div", { className: "tour-actions", children: last ? (_jsxs(_Fragment, { children: [_jsx("button", { type: "button", className: "btn primary wide", disabled: busy === 'Adding the sample…', onClick: () => void finish('sample'), children: busy === 'Adding the sample…' ? busy : 'Try the free sample book' }), _jsx("button", { type: "button", className: "btn wide", onClick: () => void finish('own'), children: "Add my own book" }), busy && busy !== 'Adding the sample…' && _jsx("p", { className: "warn small center", children: busy })] })) : (_jsx("button", { type: "button", className: "btn primary wide", onClick: () => setStep(step + 1), children: "Next" })) })] }));
}
