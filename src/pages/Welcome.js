import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { BookOpen } from 'lucide-react';
import { useEffect, useState } from 'react';
import { motionOk } from '../motion';
/**
 * The first screen each time the app is opened: the name, the cat opening his eyes, and one round
 * button. Tapping it (or the cat) floods the screen with red, then the library appears.
 */
export function Welcome({ onStart }) {
    const [going, setGoing] = useState(false);
    // The strip behind the phone's clock takes the page colour, so the screen is one colour to the very top.
    useEffect(() => {
        const metas = [...document.querySelectorAll('meta[name="theme-color"]')];
        const before = metas.map((m) => m.content);
        const ground = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim();
        if (ground)
            for (const m of metas)
                m.content = going ? '#e8320e' : ground;
        return () => metas.forEach((m, i) => (m.content = before[i]));
    }, [going]);
    function start() {
        if (going)
            return;
        setGoing(true);
        window.setTimeout(onStart, motionOk() ? 650 : 0);
    }
    return (_jsxs("main", { className: `hello${going ? ' go' : ''}`, children: [_jsx("h1", { "aria-label": "YoomiRead", children: ['Yoomi', 'Read'].map((word, w) => (_jsx("span", { className: "hello-word", "aria-hidden": "true", children: [...word].map((letter, i) => (_jsx("span", { style: { '--i': w * 5 + i }, children: letter }, i))) }, word))) }), _jsx("p", { className: "hello-tag", children: "Read any world" }), _jsxs("button", { type: "button", className: "hello-cat", onClick: start, "aria-label": "Start reading", children: [_jsx("span", { className: "hello-moon", "aria-hidden": "true" }), _jsx("img", { src: `/mascot/cat-closeup.${motionOk() ? 'gif' : 'png'}`, alt: "", draggable: false })] }), _jsxs("button", { type: "button", className: "hello-start", onClick: start, "aria-label": "Tap to start reading", children: [_jsx("i", { className: "hello-halo", "aria-hidden": "true" }), _jsx("i", { className: "hello-halo late", "aria-hidden": "true" }), _jsxs("svg", { className: "hello-ring", viewBox: "0 0 100 100", "aria-hidden": "true", children: [_jsx("defs", { children: _jsx("path", { id: "hello-circle", d: "M50 50 m-41 0 a41 41 0 1 1 82 0 a41 41 0 1 1 -82 0" }) }), _jsx("text", { children: _jsx("textPath", { href: "#hello-circle", children: "TAP TO READ \u00B7 TAP TO READ \u00B7 " }) })] }), _jsx("span", { className: "hello-core", children: _jsx(BookOpen, { size: 30, strokeWidth: 2.2 }) })] })] }));
}
