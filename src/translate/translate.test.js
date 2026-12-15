import 'fake-indexeddb/auto';
import { describe, expect, it } from 'vitest';
import { chat, readStream, TranslateError } from './api';
import { callCost, DEFAULT_MODELS, loadSettings, saveSettings } from './run';
import { db } from '../db';
import { isRefusal } from './prompt';
import { CENSORED, chapterMessages, cleanTitle, costOf, estimateTokens, formatCost, NEW_TERMS, parseTerms, pronounWarnings, SUMMARY, splitReply, titleMessages } from './prompt';
import { translationWarnings } from './run';
const entry = (over) => ({
    id: over.original ?? 'x',
    bookId: 'b1',
    original: '梅',
    english: 'Mei',
    kind: 'person',
    gender: 'she',
    locked: false,
    status: 'ok',
    createdAt: 1,
    updatedAt: 1,
    ...over,
});
function sse(lines) {
    const enc = new TextEncoder();
    return new ReadableStream({
        start(c) {
            // Split oddly on purpose: pieces must be stitched back together.
            const all = lines.map((l) => `data: ${l}\n\n`).join('');
            for (let i = 0; i < all.length; i += 7)
                c.enqueue(enc.encode(all.slice(i, i + 7)));
            c.close();
        },
    });
}
const delta = (s) => JSON.stringify({ choices: [{ delta: { content: s } }] });
describe('prompt', () => {
    it('uses only approved glossary entries, with pronouns', () => {
        const msgs = chapterMessages({
            bookTitle: 'B',
            chapterTitle: '第一章',
            text: '梅走了。',
            glossary: [entry({}), entry({ original: '渡口', english: 'the Ferry', kind: 'place', gender: undefined, status: 'review' })],
        });
        expect(msgs[1].content).toContain('梅 = Mei (she)');
        expect(msgs[1].content).not.toContain('渡口');
        expect(msgs[0].content).toContain(NEW_TERMS);
    });
    it('sends only glossary entries named in this chapter (by name or other name)', () => {
        const msgs = chapterMessages({
            bookTitle: 'B',
            chapterTitle: '第一章',
            text: '梅走到渡口。阿梅笑了。',
            glossary: [
                entry({}),
                entry({ original: '渡口', english: 'the Ferry', kind: 'place', gender: undefined }),
                entry({ original: '极乐城', english: 'Bliss City', kind: 'place', gender: undefined }),
                entry({ original: 'Fertility', english: 'Fertility', kind: 'god', gender: undefined }),
            ],
        });
        expect(msgs[1].content).toContain('渡口 = the Ferry (place)');
        expect(msgs[1].content).not.toContain('Bliss City');
        expect(msgs[1].content).not.toContain('Fertility');
    });
});
describe('reading the reply', () => {
    it('splits the translation from new terms and tidies paragraphs', () => {
        const reply = `Mei walked on.\n\n\nThe river was quiet.\n${NEW_TERMS}\n{"original": "船夫", "english": "the ferryman", "kind": "person", "gender": "he"}\n`;
        const { text, terms } = splitReply(reply);
        expect(text).toBe('Mei walked on.\n\nThe river was quiet.');
        expect(terms).toEqual([{ original: '船夫', english: 'the ferryman', kind: 'person', gender: 'he', note: undefined }]);
    });
    it('copes with no marker, bullets, junk and duplicates', () => {
        expect(splitReply('Just text.').terms).toEqual([]);
        const terms = parseTerms('- {"original":"灯","english":"Deng","kind":"person","gender":"he"}\nnot json\n{"original":"灯","english":"again","kind":"person"}\n{"english":"no original"}');
        expect(terms).toEqual([{ original: '灯', english: 'Deng', kind: 'person', gender: 'he', note: undefined }]);
    });
    it('keeps only names from the Chinese text', () => {
        const terms = parseTerms('{"original":"enigma","english":"enigma","kind":"person"}\n{"original":"HE","english":"HE","kind":"person"}\n{"original":"灯","english":"Deng","kind":"person"}');
        expect(terms.map((t) => t.original)).toEqual(['灯']);
    });
    it('proposes only character names: places and terms are dropped', () => {
        expect(parseTerms('{"original":"河","english":"River","kind":"place"}\n{"original":"灵气","english":"qi","kind":"term"}')).toEqual([]);
        expect(parseTerms('{"original":"梅","english":"Mei","kind":"person","gender":"she"}')[0].gender).toBe('she');
    });
    it('takes the story-so-far summary out of the reply, before the new names', () => {
        const reply = `Mei walked on.\n${SUMMARY}\nMei crossed the river to find the ferryman.\n${NEW_TERMS}\n{"original": "船夫", "english": "the ferryman", "kind": "person", "gender": "he"}`;
        const { text, summary, terms } = splitReply(reply);
        expect(text).toBe('Mei walked on.');
        expect(summary).toBe('Mei crossed the river to find the ferryman.');
        expect(terms).toHaveLength(1);
    });
    it('has no summary when the model left the marker out', () => {
        expect(splitReply(`Mei walked on.\n${NEW_TERMS}\n`).summary).toBeUndefined();
    });
    it('adds the book style and the sample to the request, and leaves them out when unset', () => {
        const styled = chapterMessages({
            bookTitle: 'B',
            chapterTitle: '第一章',
            text: '梅。',
            glossary: [],
            style: { tone: 'literary', honorifics: 'romanised', notes: 'Keep cultivation terms in pinyin', sample: 'A sample line.' },
        });
        expect(styled[0].content).toContain('Literary English');
        expect(styled[0].content).toContain('romanised');
        expect(styled[0].content).toContain('Keep cultivation terms in pinyin');
        expect(styled[1].content).toContain('Style sample');
        expect(styled[1].content).toContain('A sample line.');
        const plain = chapterMessages({ bookTitle: 'B', chapterTitle: '第一章', text: '梅。', glossary: [] });
        expect(plain[0].content).not.toContain('Style for this book');
        expect(plain[1].content).not.toContain('Style sample');
    });
    it('passes the story so far into the next chapter, or says it is the start', () => {
        const next = chapterMessages({ bookTitle: 'B', chapterTitle: '第二章', text: '梅。', glossary: [], previousSummary: 'Mei crossed the river.' });
        expect(next[1].content).toContain('Story so far (before this chapter):\nMei crossed the river.');
        const first = chapterMessages({ bookTitle: 'B', chapterTitle: '第一章', text: '梅。', glossary: [] });
        expect(first[1].content).toContain('this is the start of the book');
    });
});
describe('cost', () => {
    it('estimates tokens for Chinese text and prices them', () => {
        const { input, output } = estimateTokens('字'.repeat(4000));
        expect(input).toBeGreaterThan(4000);
        expect(output).toBeGreaterThan(3000);
        // Haiku on the owner's provider: a 4,000-character chapter is well under a cent.
        const cost = costOf({ id: 'h', label: 'h', inputPrice: 0.066, outputPrice: 0.332 }, input, output);
        expect(cost).toBeGreaterThan(0.0005);
        expect(cost).toBeLessThan(0.01);
        expect(costOf({ id: 'x', label: 'x' }, 1, 1)).toBeUndefined();
    });
});
describe('pronoun check', () => {
    const g = [entry({}), entry({ original: '少年', english: 'Lan', gender: 'he' })];
    it('flags a person whose pronouns flip', () => {
        const text = 'Mei lifted his lantern. He smiled.\n\nMei said he would wait. His coat was wet.';
        expect(pronounWarnings(text, g)[0]).toContain('Mei is "she"');
    });
    it('ignores paragraphs with two people, and correct ones', () => {
        expect(pronounWarnings('Mei and Lan crossed. He laughed. He waved. His hat flew.', g)).toEqual([]);
        expect(pronounWarnings('Mei raised her lantern. She waited.', g)).toEqual([]);
    });
});
describe('streaming', () => {
    it('stitches split chunks and reads usage', async () => {
        const got = [];
        const r = await readStream(sse([delta('Mei '), delta('walked.'), JSON.stringify({ choices: [], usage: { prompt_tokens: 12, completion_tokens: 3 } }), '[DONE]']), (p) => got.push(p));
        expect(r).toEqual({ text: 'Mei walked.', inputTokens: 12, outputTokens: 3, truncated: false });
        expect(got.join('')).toBe('Mei walked.');
    });
    it('notices when the reply stops at the output limit', async () => {
        const r = await readStream(sse([JSON.stringify({ choices: [{ delta: { content: 'Mei' }, finish_reason: 'length' }] }), '[DONE]']), () => { });
        expect(r.truncated).toBe(true);
    });
    it('turns an error event into a TranslateError', async () => {
        await expect(readStream(sse([JSON.stringify({ error: { message: 'overloaded' } })]), () => { })).rejects.toThrow('overloaded');
    });
});
describe('chat retries', () => {
    const settings = { baseUrl: 'https://example.test/v1', apiKey: 'k', models: [], defaultModel: 'm' };
    const realFetch = globalThis.fetch;
    it('retries a 503 before any text arrived, then succeeds', async () => {
        let calls = 0;
        globalThis.fetch = (async () => {
            calls++;
            return calls === 1 ? new Response('busy', { status: 503 }) : new Response(sse([delta('ok'), '[DONE]']), { status: 200 });
        });
        try {
            const r = await chat(settings, 'm', [], () => { }, undefined, async () => { });
            expect(r.text).toBe('ok');
            expect(calls).toBe(2);
        }
        finally {
            globalThis.fetch = realFetch;
        }
    });
    it('does not retry a refused key, and says why', async () => {
        let calls = 0;
        globalThis.fetch = (async () => {
            calls++;
            return new Response('nope', { status: 401 });
        });
        try {
            await expect(chat(settings, 'm', [], () => { }, undefined, async () => { })).rejects.toThrow(/refused the API key/);
            expect(calls).toBe(1);
        }
        finally {
            globalThis.fetch = realFetch;
        }
    });
    it('asks for settings when the key is missing', async () => {
        await expect(chat({ ...settings, apiKey: ' ' }, 'm', [])).rejects.toBeInstanceOf(TranslateError);
    });
});
describe('book title', () => {
    it('asks for only the English title', () => {
        const m = titleMessages('灯下的河', '测试作者');
        expect(m[0].content).toMatch(/only the English title/);
        expect(m[1].content).toBe('Title: 灯下的河\nAuthor: 测试作者');
    });
    it('cleans quotes, labels and extra lines from the reply', () => {
        expect(cleanTitle('"The River Under the Lamp"\n(literally: river under lamp)')).toBe('The River Under the Lamp');
        expect(cleanTitle('English title: 《The Lantern Courier》')).toBe('The Lantern Courier');
        expect(cleanTitle('\n\n  Title: Night Road  ')).toBe('Night Road');
        expect(cleanTitle('   ')).toBe('');
    });
});
describe('what a call cost', () => {
    const haiku = { id: 'h', label: 'h', inputPrice: 0.066, outputPrice: 0.332 };
    it('uses the tokens the provider reported', () => {
        expect(callCost(haiku, [], { text: 'x', inputTokens: 1_000_000, outputTokens: 1_000_000 })).toEqual({ cost: 0.398, estimated: false });
    });
    it('estimates when no tokens were reported, and says so', () => {
        const r = callCost(haiku, [{ role: 'user', content: '字'.repeat(4000) }], { text: 'word '.repeat(2000) });
        expect(r.estimated).toBe(true);
        expect(r.cost).toBeGreaterThan(0);
    });
    it('has no cost when the model has no prices', () => {
        expect(callCost({ id: 'x', label: 'x' }, [], { text: 'x', inputTokens: 5, outputTokens: 5 }).cost).toBeUndefined();
    });
});
describe('money on screen', () => {
    it('shows cents under a dollar, dollars above', () => {
        expect(formatCost(0.0013)).toBe('0.13¢');
        expect(formatCost(0.0128)).toBe('1.28¢');
        expect(formatCost(0.42)).toBe('42.0¢');
        expect(formatCost(3.5)).toBe('$3.50');
        expect(formatCost(undefined)).toBe('price not set');
    });
});
describe('refusals are not translations', () => {
    it('spots a refusal at the start of the reply', () => {
        expect(isRefusal("I can't translate this one. The chapter is labeled as …")).toBe(true);
        expect(isRefusal('  I cannot help with that request.')).toBe(true);
        expect(isRefusal('Sorry, but I can’t continue with this text.')).toBe(true);
    });
    it('does not flag real translations', () => {
        expect(isRefusal('I can see the river from my window, and she waited.')).toBe(false);
        expect(isRefusal('Mei walked along the riverbank.')).toBe(false);
    });
});
describe('model list', () => {
    it('adds models that are new in this version, and keeps the owner\'s saved ones', async () => {
        await db.settings.clear();
        await saveSettings({ baseUrl: 'b', apiKey: 'k', defaultModel: 'claude-haiku-5.5', models: [{ id: 'claude-haiku-5.5', label: 'Mine', inputPrice: 1, outputPrice: 2 }] });
        const s = await loadSettings();
        expect(s.models.find((m) => m.id === 'claude-haiku-5.5')?.label).toBe('Mine');
        expect(s.models.map((m) => m.id)).toEqual(['claude-haiku-5.5', ...DEFAULT_MODELS.slice(1).map((m) => m.id)]);
        expect(s.models.map((m) => m.id)).toContain('minimax-m3');
    });
    it('drops the model names from earlier versions', async () => {
        await db.settings.clear();
        await saveSettings({ baseUrl: 'b', apiKey: 'k', defaultModel: 'MiniMax-M2', models: [{ id: 'MiniMax-M2', label: 'Old', inputPrice: 1, outputPrice: 2 }] });
        const s = await loadSettings();
        expect(s.models.map((m) => m.id)).not.toContain('MiniMax-M2');
        expect(s.models.map((m) => m.id)).toContain('minimax-m2');
    });
});
describe('English replies are not translations', () => {
    it('treats "already in English" as a refusal', () => {
        expect(isRefusal('The provided text is already in English. Please provide the Chinese source text.')).toBe(true);
    });
});
describe('skipped passages', () => {
    it('turns any spelling of the marker into its own paragraph', () => {
        const reply = 'Mei walked on.\n[censored]\nThe rain stopped.\n[[ CENSORED ]]\nThe end.';
        const { text } = splitReply(reply);
        expect(text.split('\n\n')).toEqual(['Mei walked on.', CENSORED, 'The rain stopped.', CENSORED, 'The end.']);
    });
    it('tells the model to mark skipped passages instead of dropping them', () => {
        const [system] = chapterMessages({ bookTitle: 'B', chapterTitle: 'C', text: '梅。', glossary: [] });
        expect(system.content).toContain(`"${CENSORED}"`);
        expect(system.content).toContain('never drop it silently');
    });
    it('warns about marked passages and about missing paragraphs', () => {
        const original = ['一。', '二。', '三。', '四。', '五。', '六。'].join('\n\n');
        const marked = translationWarnings(original, ['One.', CENSORED, 'Three.', 'Four.', 'Five.', 'Six.'].join('\n\n'), []);
        expect(marked.join(' ')).toContain('1 passage marked in red');
        expect(marked.join(' ')).not.toContain('may be missing');
        const short = translationWarnings(original, ['One.', 'Two.'].join('\n\n'), []);
        expect(short.join(' ')).toContain('may be missing');
    });
    it('stays quiet for a complete translation', () => {
        const original = ['一。', '二。', '三。', '四。', '五。'].join('\n\n');
        expect(translationWarnings(original, ['A.', 'B.', 'C.', 'D.', 'E.'].join('\n\n'), [])).toEqual([]);
    });
});
describe('reading the cast of a book that is already in English', () => {
    const reply = [
        '{"original": "Lin Mei", "english": "Lin Mei", "kind": "person", "gender": "she", "note": "the ferry girl"}',
        '{"english": "Old Jun", "kind": "person", "gender": "he"}',
        '{"original": "Jade Harbor", "english": "Jade Harbor", "kind": "place"}',
        '{"original": "Lin Mei", "english": "Lin Mei", "kind": "person"}',
    ].join('\n');
    it('keeps names written in Latin letters, once each, and still only people', () => {
        expect(parseTerms(reply, true).map((t) => t.english)).toEqual(['Lin Mei', 'Old Jun']);
        expect(parseTerms(reply, true)[1].original).toBe('Old Jun');
    });
    it('still drops English words from the list of a Chinese book', () => {
        expect(parseTerms(reply)).toEqual([]);
    });
});
