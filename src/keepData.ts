import { db } from './db';

/**
 * Keeping the phone's books safe from the browser's clean-up (2026-12-12).
 *
 * Browsers may clear a website's saved data when space runs low, and Safari on iPhone and iPad clears it after about
 * 7 days without a visit, unless the site was added to the Home Screen. So at start-up the app asks the browser to keep
 * its data (`navigator.storage.persist()`), and Home shows a short note to readers who are still at risk: in Safari,
 * not opened from the Home Screen, and not syncing.
 */

const DISMISS_KEY = 'keepDataNoteHidden';

export interface KeepDataEnv {
  /** The browser said it will keep this site's data. */
  persisted: boolean;
  /** Opened from the Home Screen (an installed app). */
  installed: boolean;
  /** Safari on an iPhone or iPad (where the 7-day clean-up happens). */
  appleMobile: boolean;
  /** Books are also kept in the reader's account. */
  syncing: boolean;
}

/** Whether to show the "add to Home Screen" note. */
export function atRisk(env: KeepDataEnv): boolean {
  if (env.installed || env.syncing) return false;
  // Safari keeps the 7-day rule even when it grants persistence to a site in a tab, so it always gets the note.
  return env.appleMobile || !env.persisted;
}

/** Asks the browser to keep this site's data. True when it will. Safe to call on every start. */
export async function askToKeepData(): Promise<boolean> {
  const storage = typeof navigator !== 'undefined' ? navigator.storage : undefined;
  if (!storage?.persist) return false;
  try {
    if (storage.persisted && (await storage.persisted())) return true;
    return await storage.persist();
  } catch {
    return false;
  }
}

export function isInstalled(): boolean {
  if (typeof window === 'undefined') return false;
  const nav = navigator as Navigator & { standalone?: boolean };
  return nav.standalone === true || window.matchMedia?.('(display-mode: standalone)').matches === true;
}

export function isAppleMobile(ua = typeof navigator !== 'undefined' ? navigator.userAgent : '', touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints : 0): boolean {
  // iPadOS asks for desktop pages and calls itself a Mac; it is the only "Mac" with a touch screen.
  return /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && touchPoints > 1);
}

export async function keepDataNoteHidden(): Promise<boolean> {
  return !!(await db.settings.get(DISMISS_KEY))?.value;
}

export async function hideKeepDataNote(): Promise<void> {
  await db.settings.put({ key: DISMISS_KEY, value: true });
}

/** Everything Home needs for the note: whether to show it, and for which kind of phone. */
export async function keepDataNote(syncing: () => Promise<boolean>): Promise<{ show: boolean; apple: boolean }> {
  const apple = isAppleMobile();
  if (await keepDataNoteHidden()) return { show: false, apple };
  let persisted = false;
  try {
    persisted = !!(await navigator.storage?.persisted?.());
  } catch {
    // Unknown: treat as not kept.
  }
  const show = atRisk({ persisted, installed: isInstalled(), appleMobile: apple, syncing: await syncing().catch(() => false) });
  return { show, apple };
}
