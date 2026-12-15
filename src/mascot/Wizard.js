import { jsx as _jsx } from "react/jsx-runtime";
import { motionOk } from '../motion';
/** The cat in the wizard hat (the owner's own pictures, in public/mascot/), one pose per mood. */
const POSE = {
    happy: 'cat-happy',
    idle: 'cat-idle',
    sad: 'cat-sad',
    high: 'cat-high',
    angry: 'cat-angry',
};
/**
 * Each pose is a short animated picture. When animations are off (Settings, or the phone's own
 * "Reduce Motion"), the still version of the same pose is shown instead.
 */
export function Wizard({ mood, size = 64, sly }) {
    // The sly look (paw raised) while he thinks about a question and answers it.
    const src = `/mascot/${sly ? 'cat-sly' : POSE[mood]}.${motionOk() ? 'gif' : 'png'}`;
    return (_jsx("span", { className: `wizard-wrap mood-${mood}`, style: { width: size, height: size }, children: _jsx("img", { className: "wizard", src: src, alt: "", width: size, height: size, style: { objectFit: 'contain' }, draggable: false }) }));
}
