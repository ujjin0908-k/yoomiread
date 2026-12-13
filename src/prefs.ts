import { useEffect, useState } from 'react';

export interface ReaderPrefs {
  /** 0 (small) to 4 (large). */
  size: number;
  font: 'serif' | 'sans' | 'garamond' | 'old' | 'caslon' | 'antique';
  theme: 'paper' | 'sepia' | 'parchment' | 'mint' | 'rose' | 'night';
  spacing: 'snug' | 'normal' | 'airy';
  dropCap: boolean;
  /** The picture book: big pictures of places, gods and groups in the chapter. */
  storyPictures: boolean;
  /** A row of round faces at the top: everyone in the scene being read (src/sceneCast.ts). */
  sceneCast: boolean;
  /** A face beside each line whose speaker is found. Off by default: the scene row replaces it. */
  lineFaces: boolean;
}

export const DEFAULT_PREFS: ReaderPrefs = { size: 2, font: 'serif', theme: 'paper', spacing: 'normal', dropCap: true, storyPictures: true, sceneCast: true, lineFaces: false };
export const FONT_SIZES = [16, 17.5, 19, 21, 23.5];
const KEY = 'yoomiread.reader';

function load(): ReaderPrefs {
  try {
    return { ...DEFAULT_PREFS, ...JSON.parse(localStorage.getItem(KEY) ?? '{}') };
  } catch {
    return DEFAULT_PREFS;
  }
}

/** Reader look, remembered on this device. */
export function useReaderPrefs(): [ReaderPrefs, (change: Partial<ReaderPrefs>) => void] {
  const [prefs, setPrefs] = useState(load);
  useEffect(() => {
    try {
      localStorage.setItem(KEY, JSON.stringify(prefs));
    } catch {
      // Private mode: keep the choice for this visit only.
    }
  }, [prefs]);
  return [prefs, (change) => setPrefs((p) => ({ ...p, ...change }))];
}
