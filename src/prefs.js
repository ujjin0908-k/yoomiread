import { useEffect, useState } from 'react';
export const DEFAULT_PREFS = { size: 2, font: 'serif', theme: 'paper', spacing: 'normal', dropCap: true, storyPictures: true, sceneCast: true, lineFaces: false };
export const FONT_SIZES = [16, 17.5, 19, 21, 23.5];
const KEY = 'yoomiread.reader';
function load() {
    try {
        return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
    }
    catch {
        return DEFAULT_PREFS;
    }
}
/** Reader look, remembered on this device. */
export function useReaderPrefs() {
    const [prefs, setPrefs] = useState(load);
    useEffect(() => {
        try {
            localStorage.setItem(KEY, JSON.stringify(prefs));
        }
        catch {
            // Private mode: keep the choice for this visit only.
        }
    }, [prefs]);
    return [prefs, (change) => setPrefs((p) => ({ ...p, ...change }))];
}
