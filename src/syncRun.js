import { useEffect, useState } from 'react';
import { accountsAvailable, currentUserId, onAccountChange, signedIn, supabaseClient } from './account';
import { PUBLIC } from './edition';
import { SAMPLE_TITLE } from './sample';
import { db } from './db';
import { newId } from './logic';
import { batches, keepBooks, sendable, lastSyncUndo, loadSyncState, syncOnce, undoLastSync } from './sync';
/**
 * When sync runs: when the app opens, every 5 minutes while it is open and online, when it is put away (best
 * effort), and on "Sync now". Only for a signed-in reader who has not turned sync off. One sync at a time.
 */
const ON_KEY = 'syncOn';
const TEXT_KEY = 'syncText';
/** The account this phone's library was last synced with (kept after sign-out, to notice a different account). */
const OWNER_KEY = 'syncOwner';
const DEVICE_KEY = 'syncDevice';
const EVERY = 5 * 60_000;
let status = { running: false };
/** Rows the current sync left out as too large (counted by `push`). */
let skipped = 0;
const listeners = new Set();
const tell = (change) => {
    status = { ...status, ...change };
    listeners.forEach((l) => l());
};
export async function syncOn() {
    return (await db.settings.get(ON_KEY))?.value ?? true;
}
export async function setSyncOn(on) {
    await db.settings.put({ key: ON_KEY, value: on });
    if (on)
        void syncNow();
}
/**
 * Whether book text and translations sync too. The public app asks once (undefined until then, "off" preselected);
 * the owner's app syncs them without asking.
 */
export async function syncTextChoice() {
    return (await db.settings.get(TEXT_KEY))?.value ?? (PUBLIC ? undefined : true);
}
export async function syncText() {
    return (await syncTextChoice()) ?? false;
}
export async function setSyncText(on) {
    await db.settings.put({ key: TEXT_KEY, value: on });
    tell({ askText: false });
    void syncNow();
}
/** Books whose text always syncs: the free public-domain sample. */
async function sampleBookIds() {
    return (await db.books.toArray()).filter((b) => b.sample || b.title === SAMPLE_TITLE).map((b) => b.id);
}
/** This phone's own name for the server, so it never takes back its own changes. */
async function deviceId() {
    const saved = (await db.settings.get(DEVICE_KEY))?.value;
    if (saved)
        return saved;
    const id = newId();
    await db.settings.put({ key: DEVICE_KEY, value: id });
    return id;
}
/** The real server: the `sync_rows` table in Supabase (supabase/sync.sql). */
async function supabaseRemote() {
    const c = await supabaseClient();
    const device = await deviceId();
    return {
        async push(all) {
            const { rows, tooLarge } = sendable(all);
            skipped += tooLarge;
            for (const part of batches(rows)) {
                const { error } = await c.from('sync_rows').upsert(part.map((r) => ({ tbl: r.tbl, id: r.id, data: r.data, deleted: r.deleted, device })), { onConflict: 'user_id,tbl,id' });
                if (error)
                    throw new Error(error.message);
            }
        },
        async pull(since) {
            const out = [];
            for (let from = 0;; from += 500) {
                let q = c.from('sync_rows').select('tbl,id,data,deleted,updated_at').neq('device', device).order('updated_at').range(from, from + 499);
                if (since)
                    q = q.gte('updated_at', since);
                const { data, error } = await q;
                if (error)
                    throw new Error(error.message);
                out.push(...(data ?? []));
                if (!data || data.length < 500)
                    return out;
            }
        },
    };
}
/** Runs one sync now, unless one is running or sync cannot run. */
export async function syncNow(opts = {}) {
    if (status.running || !accountsAvailable || !signedIn() || !(await syncOn()))
        return;
    if (typeof navigator !== 'undefined' && navigator.onLine === false)
        return;
    // Another account on a phone that already synced with someone: merge nothing until the reader chooses.
    const owner = (await db.settings.get(OWNER_KEY))?.value;
    const me = currentUserId();
    if (owner && me && owner !== me && (await db.books.count()) > 0) {
        tell({ otherAccount: true });
        return;
    }
    // The first sync waits until the reader has said whether book text goes too, so nothing is sent before that.
    const text = await syncTextChoice();
    if (text === undefined) {
        tell({ askText: true });
        return;
    }
    skipped = 0;
    tell({ running: true, error: undefined, held: undefined, otherAccount: false, askText: false });
    try {
        const r = await syncOnce(db, await supabaseRemote(), { allowBookDeletes: opts.allowBookDeletes, noBookText: !text, textAlways: await sampleBookIds() });
        if (me)
            await db.settings.put({ key: OWNER_KEY, value: me });
        const undo = await lastSyncUndo(db);
        tell({ running: false, lastAt: r.held ? status.lastAt : Date.now(), held: r.held?.books, undoAt: undo?.at, tooLarge: skipped || undefined });
    }
    catch (e) {
        tell({ running: false, error: e instanceof Error ? e.message : 'Sync failed.' });
    }
}
/** The reader's answer to "remove these books?": yes removes them; no sends them back to the server. */
export async function answerHeld(remove) {
    const held = status.held ?? [];
    tell({ held: undefined });
    if (remove)
        return syncNow({ allowBookDeletes: true });
    await keepBooks(db, held.map((b) => b.id));
    return syncNow();
}
/** The reader's answer when another account signed in: merge this phone's library into it, or stop syncing here. */
export async function answerOtherAccount(merge) {
    tell({ otherAccount: false });
    if (!merge)
        return setSyncOn(false);
    const me = currentUserId();
    if (me)
        await db.settings.put({ key: OWNER_KEY, value: me });
    return syncNow();
}
/** Puts back what the last sync changed on this phone, then syncs so the other devices get it back too. */
export async function undoSync() {
    const n = await undoLastSync(db);
    tell({ undoAt: undefined });
    await syncNow();
    return n;
}
let started = false;
/** Starts the schedule (once). */
export function startSync() {
    if (started || !accountsAvailable)
        return;
    started = true;
    void loadSyncState(db).then((s) => tell({ lastAt: s.lastAt }));
    void lastSyncUndo(db).then((u) => tell({ undoAt: u?.at }));
    void syncNow();
    // Signed in: sync straight away. Signed out: forget what was synced, so another account on this phone starts
    // fresh (its first sync then merges this phone's library with that account's).
    onAccountChange(() => {
        if (signedIn())
            void syncNow();
        else
            void db.settings.delete('sync').then(() => tell({ lastAt: undefined, error: undefined }));
    });
    setInterval(() => {
        if (document.visibilityState === 'visible')
            void syncNow();
    }, EVERY);
    document.addEventListener('visibilitychange', () => void syncNow());
    window.addEventListener('online', () => void syncNow());
}
/** The sync status, kept up to date, for Settings. */
export function useSyncStatus() {
    const [, bump] = useState(0);
    useEffect(() => {
        const l = () => bump((n) => n + 1);
        listeners.add(l);
        return () => void listeners.delete(l);
    }, []);
    return status;
}
