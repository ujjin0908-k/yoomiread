import { AI_OFF_FOR_FAN_WORK, aiAllowedFor } from '../import/ao3Book';
import { LANGUAGES, sourceOf, targetOf, TARGETS } from '../languages';
import { db } from '../db';
import { newId, paragraphs } from '../logic';
import { chat } from './api';
import { addSpend, callCost, loadSettings, modelFor } from './run';
/**
 * The English paragraph holding `offset` (a position in the translation) and the original paragraph it was translated
 * from. Translations keep one paragraph per paragraph, so the same number is the same paragraph; when the counts
 * differ, the one at the same place in the chapter is taken.
 */
export function pairAt(original, english, offset) {
    const en = paragraphs(english);
    const zh = paragraphs(original);
    if (!en.length || !zh.length)
        return undefined;
    let index = en.findIndex((p, i) => offset >= p.start && (i === en.length - 1 || offset < en[i + 1].start));
    if (index < 0)
        index = 0;
    const exact = en.length === zh.length;
    const at = exact ? index : Math.min(zh.length - 1, Math.round((index / Math.max(1, en.length - 1)) * (zh.length - 1)));
    return { english: en[index].text, original: zh[at].text, index, exact };
}
export function fixMessages(input) {
    const src = input.source ?? LANGUAGES.zh;
    const into = (input.target ?? TARGETS.en).name;
    return [
        {
            role: 'system',
            content: `You check one line of a ${src.novel} translated into ${into}. The reader selected words in the ${into} that look wrong. ` +
                `Find the ${src.name} words in the original paragraph that became the selected ${into}, and say what they really mean in this line. ` +
                `Reply with one JSON object and nothing else: {"original": "the ${src.name} words, copied exactly from the paragraph", ` +
                '"literal": "word-for-word meaning", "meaning": "what it means here, in one short sentence", ' +
                `"suggestion": "the ${into} to use instead in this line, short, in the same voice", ` +
                '"kind": "person|place|god|group|term"} (kind: term for an expression, catchphrase, item or rule).',
        },
        {
            role: 'user',
            content: [
                `Selected English: ${input.quote}`,
                `English paragraph: ${input.english}`,
                `Original paragraph: ${input.original}`,
                ...(input.neighbours ? [`Nearby original text (for context): ${input.neighbours}`] : []),
            ].join('\n'),
        },
    ];
}
/** Reads the model's reply. The Chinese must be in the paragraph, or it is not trusted. */
export function parseFix(reply, paragraph) {
    const json = reply.slice(reply.indexOf('{'), reply.lastIndexOf('}') + 1);
    let raw;
    try {
        raw = JSON.parse(json);
    }
    catch {
        return undefined;
    }
    const original = String(raw.original ?? '').trim();
    if (!original || !paragraph.includes(original))
        return undefined;
    const text = (v) => (typeof v === 'string' && v.trim() ? v.trim() : undefined);
    const kinds = ['person', 'place', 'god', 'group', 'term'];
    return {
        original,
        literal: text(raw.literal),
        meaning: text(raw.meaning),
        suggestion: text(raw.suggestion),
        kind: kinds.includes(raw.kind) ? raw.kind : 'term',
    };
}
/** Asks the model which Chinese became the selected English. Costs one small call, added to the book's spend. */
export async function askOriginal(bookId, pair, quote) {
    const settings = await loadSettings();
    const book = await db.books.get(bookId);
    if (!aiAllowedFor(book))
        throw new Error(AI_OFF_FOR_FAN_WORK);
    const model = modelFor(settings, book?.model);
    const messages = fixMessages({ original: pair.original, english: pair.english, quote, source: sourceOf(book), target: targetOf(book) });
    const result = await chat(settings, model.id, messages);
    const spend = callCost(model, messages, result);
    await addSpend(bookId, spend.cost, spend.estimated);
    const answer = parseFix(result.text, pair.original);
    if (!answer)
        throw new Error(`The answer did not name words from this paragraph. Select the ${(sourceOf(book) ?? LANGUAGES.zh).name} yourself below.`);
    return answer;
}
/** The text with `start`–`end` replaced. */
export function replaceAt(text, start, end, by) {
    return text.slice(0, start) + by + text.slice(end);
}
/**
 * Saves a fix: the new English in this chapter's translation (when given), and a glossary entry so later chapters
 * use it (when given). An entry with the same Chinese is updated; the fix is locked so scans never change it.
 */
export async function saveFix(input) {
    const now = Date.now();
    await db.transaction('rw', db.translations, db.glossary, async () => {
        if (input.replacement !== undefined) {
            const t = await db.translations.get(input.chapterId);
            if (t)
                await db.translations.update(input.chapterId, { text: replaceAt(t.text, input.start, input.end, input.replacement) });
        }
        const e = input.entry;
        if (e && e.original.trim() && e.english.trim()) {
            const there = (await db.glossary.where('bookId').equals(input.bookId).toArray()).find((g) => g.original === e.original.trim());
            if (there) {
                await db.glossary.update(there.id, { english: e.english.trim(), note: e.note?.trim() || there.note, status: 'ok', locked: true, updatedAt: now });
            }
            else {
                const row = {
                    id: newId(),
                    bookId: input.bookId,
                    original: e.original.trim(),
                    english: e.english.trim(),
                    kind: e.kind,
                    note: e.note?.trim() || undefined,
                    status: 'ok',
                    locked: true,
                    createdAt: now,
                    updatedAt: now,
                };
                await db.glossary.add(row);
            }
        }
    });
}
