import { db } from '../db';
export const TROUBLE_KEY = 'mascot.trouble';
/** Remembers that a translation went wrong, so the cat can be cross about it. Stays on this phone. */
export async function noteTrouble(kind, chapter, chapterId, error, now = Date.now()) {
    await db.settings.put({ key: TROUBLE_KEY, value: { at: now, kind, chapter, chapterId, error } });
}
/** A translation went through cleanly: nothing to be cross about any more. */
export async function clearTrouble() {
    await db.settings.delete(TROUBLE_KEY);
}
