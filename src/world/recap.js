import { db } from '../db';
import { needsTranslation } from '../logic';
import { chat } from '../translate/api';
import { addSpend, callCost, loadSettings, modelFor } from '../translate/run';
import { nameFinder } from './seen';
const LAST = 3;
/** The reading text of the last chapters at or before the line: the translation when the book needs one. */
async function lastChapters(data, line) {
    const chapters = data.chapters.filter((c) => c.number <= line).slice(-LAST);
    const out = [];
    for (const chapter of chapters) {
        const original = (await db.texts.get(chapter.id))?.text;
        const translated = needsTranslation(data.book, original) ? (await db.translations.get(chapter.id))?.text : undefined;
        out.push({ chapter, text: translated ?? original ?? '' });
    }
    return out;
}
export async function freeRecap(data, world, now = Date.now()) {
    const line = world.line;
    const chapter = [...data.chapters].reverse().find((c) => c.number <= line);
    const numberOf = new Map(data.chapters.map((c) => [c.id, c.number]));
    let soFar;
    await db.translations.where('bookId').equals(data.book.id).each((t) => {
        const n = numberOf.get(t.chapterId);
        if (t.summary && n !== undefined && n <= line && (!soFar || n > soFar.chapter))
            soFar = { text: t.summary, chapter: n };
    });
    const find = nameFinder(world.entries);
    const named = new Set();
    for (const { text } of await lastChapters(data, line))
        for (const id of find(text))
            named.add(id);
    const weight = (e) => (e.role === 'main' ? 0 : e.kind === 'person' ? 1 : e.kind === 'place' ? 2 : e.kind === 'god' ? 3 : 4);
    return {
        line,
        chapter,
        daysAway: data.book.lastReadAt ? Math.floor((now - data.book.lastReadAt) / 86_400_000) : undefined,
        soFar,
        events: world.events.filter((e) => e.chapter !== undefined).slice(-4).reverse(),
        onPage: world.entries.filter((e) => named.has(e.id) && e.kind !== 'term').sort((a, b) => weight(a) - weight(b) || a.english.localeCompare(b.english)).slice(0, 14),
        newFaces: world.entries
            .filter((e) => e.kind !== 'term' && e.firstChapter !== undefined && e.firstChapter > line - 15)
            .sort((a, b) => b.firstChapter - a.firstChapter)
            .slice(0, 8),
        marks: world.notes.slice(-2).reverse(),
    };
}
const keyOf = (bookId, line, long) => `recap:${bookId}:${line}:${long ? 'long' : 'short'}`;
export async function savedCatRecap(bookId, line, long) {
    return (await db.settings.get(keyOf(bookId, line, long)))?.value;
}
/** What is sent for the cat's recap. Only names already met, and only text at or before the line. */
export function recapMessages(input) {
    const words = input.long ? 350 : 150;
    return [
        {
            role: 'system',
            content: 'You are a friendly cat in a wizard hat who reads this novel alongside the reader. The reader is coming back after some days away. ' +
                `Write a "Previously on…" recap of where the story stands, in about ${words} words, in the present tense, as plain paragraphs with no headings or lists. ` +
                'Say who matters right now, where they are, what is at stake, and end with exactly what was happening when the reader stopped. ' +
                'Use only the material given. Never reveal, hint at or guess anything that comes after it.',
        },
        {
            role: 'user',
            content: `Book: ${input.title}\n` +
                (input.names.length ? `Names met so far: ${input.names.join(', ')}\n` : '') +
                (input.soFar ? `\nThe story so far (earlier chapters):\n${input.soFar}\n` : '') +
                `\nThe last chapters read:\n` +
                input.chapters.map((c) => `Chapter ${c.number}: ${c.title}\n${c.text}`).join('\n\n'),
        },
    ];
}
/** Asks for the cat's recap (costs a little), keeps it, and adds the cost to the book's spend. */
export async function askCatRecap(data, world, long) {
    const saved = await savedCatRecap(data.book.id, world.line, long);
    if (saved)
        return saved;
    const settings = await loadSettings();
    const model = modelFor(settings, data.book.model);
    const free = await freeRecap(data, world);
    const chapters = (await lastChapters(data, world.line)).map(({ chapter, text }) => ({ number: chapter.number, title: chapter.title, text: text.slice(-(long ? 9000 : 6000)) }));
    if (!chapters.some((c) => c.text.trim()))
        throw new Error('There is no chapter text to recap yet.');
    const names = world.entries.filter((e) => e.kind !== 'term').map((e) => e.english).slice(0, 120);
    const messages = recapMessages({ title: data.book.title, names, soFar: free.soFar?.text, chapters, long });
    const result = await chat(settings, model.id, messages);
    const spend = callCost(model, messages, result);
    await addSpend(data.book.id, spend.cost, spend.estimated);
    const recap = { text: result.text.trim(), cost: spend.cost, estimated: spend.estimated };
    await db.settings.put({ key: keyOf(data.book.id, world.line, long), value: recap });
    return recap;
}
