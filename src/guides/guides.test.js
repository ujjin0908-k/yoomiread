import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import { mergeProfile } from '../translate/profiles';
import { applyGuide, guideFileText, guideFor, parseGuide, pictureHash } from './index';
import { FOOLISH_GAME } from './foolish-game';
const book = (title) => ({ id: 'b', title });
const row = (extra) => ({ id: 'x', bookId: 'b', original: 'X', english: 'X', kind: 'person', status: 'ok', locked: false, createdAt: 1, updatedAt: 1, ...extra });
describe('book guides', () => {
    beforeEach(async () => {
        await db.glossary.clear();
    });
    it('finds the built-in guide by the book title', () => {
        expect(guideFor(book('Foolish Game of the Gods'))).toBeDefined();
        expect(guideFor(book('The Foolish Game of Gods'))).toBeDefined();
        expect(guideFor(book('诸神愚戏'))).toBeDefined();
        expect(guideFor(book('Another Book'))).toBeUndefined();
    });
    it('has no repeated names within one kind', () => {
        for (const kind of ['person', 'place', 'god', 'group', 'term']) {
            const names = FOOLISH_GAME.entries.filter((e) => e.kind === kind).flatMap((e) => [e.english, ...(e.aliases ?? [])].map((n) => n.toLowerCase()));
            expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
        }
    });
    it('fills in what is already there and adds the rest, approved', async () => {
        await db.glossary.bulkAdd([
            row({ id: 'cs', english: 'Cheng Shi', original: 'Cheng Shi', role: 'main', profile: { looks: [], about: [{ text: 'Mine', mine: true }], v: 2 } }),
            row({ id: 'fe', english: 'Fertility', original: 'Fertility', kind: 'god', note: 'my note' }),
        ]);
        const guide = parseGuide(JSON.stringify({
            book: 'Test',
            entries: [
                { english: 'Cheng Shi', original: '程实', kind: 'person', gender: 'he', about: ['Protagonist'], powers: ['Loom of Fate'] },
                { english: 'Birth', original: '诞育', kind: 'god', aliases: ['Fertility'], note: 'First god of Life', about: ['Rite: procreation'] },
                { english: 'Sea of Desire', original: '欲海', kind: 'place', note: "Corruption's domain" },
            ],
        }));
        expect(await applyGuide('b', guide, 5)).toEqual({ added: 1, filled: 2 });
        const cs = await db.glossary.get('cs');
        expect(cs?.gender).toBe('he');
        expect(cs?.profile?.about).toEqual([{ text: 'Mine', mine: true }, { text: 'Protagonist', guide: true }]);
        expect(cs?.profile?.powers).toEqual([{ text: 'Loom of Fate', guide: true }]);
        const fe = await db.glossary.get('fe');
        expect(fe?.note).toBe('my note');
        expect(fe?.aliases).toContain('Birth');
        const sea = (await db.glossary.toArray()).find((g) => g.english === 'Sea of Desire');
        expect(sea?.status).toBe('ok');
        // Running it again adds nothing twice.
        expect(await applyGuide('b', guide, 6)).toEqual({ added: 0, filled: 3 });
        expect((await db.glossary.get('cs'))?.profile?.about).toHaveLength(2);
    });
    it('settles an old-style profile: old scene lines go, the owner\'s lines, quote and chapter mark stay', async () => {
        await db.glossary.add(row({ id: 'old', english: 'Cheng Shi', profile: { line: 'Priest', looks: [{ text: 'smiles', chapter: 4 }], about: [{ text: 'drinks wine', chapter: 7 }, { text: 'Mine', mine: true }], quote: { text: 'I won’t.', chapter: 9 }, upTo: 17 } }));
        await applyGuide('b', parseGuide(JSON.stringify({ entries: [{ english: 'Cheng Shi', kind: 'person', about: ['Protagonist'] }] })));
        const p = (await db.glossary.get('old'))?.profile;
        expect(p?.v).toBe(2);
        expect(p?.looks).toEqual([]);
        expect(p?.about.map((f) => f.text)).toEqual(['Mine', 'Protagonist']);
        expect([p?.line, p?.quote?.text, p?.upTo]).toEqual(['Priest', 'I won’t.', 17]);
    });
    it('keeps guide lines when an old-style profile is rebuilt and when lists are full', () => {
        const after = mergeProfile({ looks: [], about: [{ text: 'old scene line', chapter: 3 }, { text: 'Protagonist', guide: true }] }, undefined, 2, 1);
        expect(after.about).toEqual([{ text: 'Protagonist', guide: true }]);
    });
    it('corrects what an earlier guide added, so filling in again gives the Nature Cult its own entry', async () => {
        await db.glossary.add(row({ id: 'na', english: 'Natural Alliance', original: '自然教派', kind: 'group', aliases: ['Nature Sect', 'Naturalist Sect'] }));
        await applyGuide('b', FOOLISH_GAME);
        const groups = (await db.glossary.toArray()).filter((g) => g.kind === 'group');
        expect(groups.filter((g) => g.english === 'Natural Alliance')).toHaveLength(1);
        expect((await db.glossary.get('na'))?.original).toBe('自然联盟');
        expect(groups.find((g) => g.english === 'Nature Cult')?.original).toBe('自然教派');
        expect(groups.some((g) => g.english === 'Logic Association')).toBe(true);
    });
    it('says plainly when a file is not a guide', () => {
        expect(() => parseGuide('hello')).toThrow(/not JSON/);
        expect(() => parseGuide('{"x": 1}')).toThrow(/entries/);
    });
    it('saves a guide picture on a new entry, and never replaces a picture already there', async () => {
        const dot = 'data:image/png;base64,iVBORw0KGgo=';
        await db.glossary.add(row({ id: 'mine', english: 'Backlund', kind: 'place', picture: { type: 'image/jpeg', bytes: new Uint8Array([7]).buffer } }));
        const guide = parseGuide(JSON.stringify({
            entries: [
                { english: 'Backlund', kind: 'place', picture: dot },
                { english: 'Tingen', kind: 'place', picture: dot },
                { english: 'Bad', kind: 'place', picture: 'https://example.com/x.png' },
            ],
        }));
        expect(guide.entries[2].picture).toBeUndefined();
        await applyGuide('b', guide);
        const all = await db.glossary.toArray();
        const mine = all.find((g) => g.english === 'Backlund');
        expect(new Uint8Array(mine.picture.bytes)).toEqual(new Uint8Array([7]));
        const tingen = all.find((g) => g.english === 'Tingen');
        expect(tingen.picture?.type).toBe('image/png');
        expect(new Uint8Array(tingen.picture.bytes).slice(0, 4)).toEqual(new Uint8Array([0x89, 0x50, 0x4e, 0x47]));
        expect(all.find((g) => g.english === 'Bad')?.picture).toBeUndefined();
    });
    it('reads a gzipped guide file as well as a plain one', async () => {
        const text = JSON.stringify({ entries: [{ english: 'Klein Moretti', kind: 'person' }] });
        const zipped = await new Response(new Blob([text]).stream().pipeThrough(new CompressionStream('gzip'))).arrayBuffer();
        expect(await guideFileText(new Blob([zipped]))).toBe(text);
        expect(await guideFileText(new Blob([text]))).toBe(text);
    });
    it('replaces a picture an earlier guide gave, and nothing else', async () => {
        const old = { type: 'image/jpeg', bytes: new Uint8Array([1, 2, 3]).buffer };
        const mine = { type: 'image/jpeg', bytes: new Uint8Array([9]).buffer };
        await db.glossary.bulkAdd([
            row({ id: 'a', english: 'Audrey Hall', picture: old }),
            row({ id: 'k', english: 'Kalvetua', picture: old }),
            row({ id: 'm', english: 'Melissa', picture: mine }),
        ]);
        const was = await pictureHash(old);
        expect(was).toMatch(/^[0-9a-f]{40}$/);
        const dot = 'data:image/png;base64,iVBORw0KGgo=';
        await applyGuide('b', parseGuide(JSON.stringify({
            entries: [
                { english: 'Audrey Hall', kind: 'person', picture: dot, replaces: [was, 'not-a-hash'] },
                { english: 'Kalvetua', kind: 'person', replaces: [was] },
                { english: 'Melissa', kind: 'person', picture: dot, replaces: [was] },
            ],
        })));
        expect((await db.glossary.get('a'))?.picture?.type).toBe('image/png');
        expect((await db.glossary.get('k'))?.picture).toBeUndefined();
        expect(new Uint8Array((await db.glossary.get('m')).picture.bytes)).toEqual(new Uint8Array([9]));
    });
    it("drops the guide's old picture line once the entry shows the guide's picture, never the owner's lines", async () => {
        const old = { type: 'image/jpeg', bytes: new Uint8Array([1, 2, 3]).buffer };
        const mine = { type: 'image/jpeg', bytes: new Uint8Array([9]).buffer };
        const dot = 'data:image/png;base64,iVBORw0KGgo=';
        const same = { type: 'image/png', bytes: new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]).buffer };
        const lines = (extra = []) => ({
            looks: [],
            about: [{ text: 'Type: Island', guide: true }, { text: 'Picture: AI-made, not official art.', guide: true }, ...extra],
            v: 2,
        });
        await db.glossary.bulkAdd([
            row({ id: 's', english: 'Swapped', kind: 'place', picture: old, profile: lines([{ text: 'Picture: my own note', mine: true }]) }),
            row({ id: 'g', english: 'Gone', kind: 'place', picture: old, profile: lines() }),
            row({ id: 'k', english: 'Kept', kind: 'place', picture: same, profile: lines() }),
            row({ id: 'o', english: 'Owners', kind: 'place', picture: mine, profile: lines() }),
        ]);
        const was = await pictureHash(old);
        const about = ['Type: Island', 'Picture: a painting (public domain).'];
        await applyGuide('b', parseGuide(JSON.stringify({
            entries: [
                { english: 'Swapped', kind: 'place', picture: dot, replaces: [was], about },
                { english: 'Gone', kind: 'place', replaces: [was], about: ['Type: Island'] },
                { english: 'Kept', kind: 'place', picture: dot, replaces: [was], about },
                { english: 'Owners', kind: 'place', picture: dot, replaces: [was], about },
            ],
        })));
        const texts = async (id) => (await db.glossary.get(id)).profile.about.map((f) => f.text);
        expect(await texts('s')).toEqual(['Type: Island', 'Picture: my own note', 'Picture: a painting (public domain).']);
        expect(await texts('g')).toEqual(['Type: Island']);
        expect(await texts('k')).toEqual(['Type: Island', 'Picture: a painting (public domain).']);
        expect(await texts('o')).toEqual(['Type: Island', 'Picture: AI-made, not official art.', 'Picture: a painting (public domain).']);
    });
    it("gives a character looks over the story, replacing an earlier guide's but never the owner's", async () => {
        const dot = 'data:image/png;base64,iVBORw0KGgo=';
        const mine = { from: 214, label: 'My Sherlock', picture: { type: 'image/jpeg', bytes: new Uint8Array([5]).buffer } };
        const old = { from: 100, label: 'Old guide look', picture: { type: 'image/jpeg', bytes: new Uint8Array([6]).buffer }, guide: true };
        await db.glossary.add(row({ id: 'k', english: 'Klein Moretti', stages: [mine, old] }));
        const guide = parseGuide(JSON.stringify({
            entries: [
                {
                    english: 'Klein Moretti',
                    kind: 'person',
                    stages: [
                        { from: 214, label: 'Sherlock Moriarty', picture: dot },
                        { from: 483, label: 'Gehrman Sparrow', picture: dot },
                        { from: 0, picture: dot },
                        { from: 900, picture: 'https://example.com/x.png' },
                    ],
                },
                { english: 'Audrey Hall', kind: 'person', stages: [{ from: 50, picture: dot }] },
            ],
        }));
        expect(guide.entries[0].stages?.map((s) => s.from)).toEqual([214, 483]);
        await applyGuide('b', guide);
        const k = (await db.glossary.get('k'));
        expect(k.stages?.map((s) => [s.from, s.label, !!s.guide])).toEqual([
            [214, 'My Sherlock', false],
            [483, 'Gehrman Sparrow', true],
        ]);
        const audrey = (await db.glossary.toArray()).find((g) => g.english === 'Audrey Hall');
        expect(audrey.stages?.[0].picture.type).toBe('image/png');
    });
});
describe('guide volumes', () => {
    const PNG = 'data:image/png;base64,iVBORw0KGgo=';
    it('keeps good volumes in order and drops broken ones', () => {
        const g = parseGuide(JSON.stringify({
            book: 'Saga',
            entries: [],
            volumes: [
                { from: 214, label: 'Volume 2', title: 'Faceless', picture: PNG, original: '无面人' },
                { from: 1, title: 'Clown', to: 213, quote: ' Everyone will die. ' },
                { from: 0, title: 'Bad start' },
                { from: 5, title: '  ' },
                { from: 900, title: 'Backwards', to: 800, picture: 'not a picture' },
            ],
        }));
        expect(g.volumes?.map((v) => [v.from, v.to, v.label, v.title, v.quote, !!v.picture])).toEqual([
            [1, 213, 'Volume', 'Clown', 'Everyone will die.', false],
            [214, undefined, 'Volume 2', 'Faceless', undefined, true],
            [900, undefined, 'Volume', 'Backwards', undefined, false],
        ]);
    });
    it('sets the volumes on the book, replacing older ones', async () => {
        await db.books.put({ id: 'saga', title: 'Saga', shelf: 'reading', createdAt: 1, updatedAt: 1, volumes: [{ from: 1, label: 'Old', title: 'Old' }] });
        await applyGuide('saga', parseGuide(JSON.stringify({ book: 'Saga', entries: [], volumes: [{ from: 1, title: 'Clown', picture: PNG }, { from: 214, title: 'Faceless' }] })));
        const book = await db.books.get('saga');
        expect(book?.volumes?.map((v) => v.title)).toEqual(['Clown', 'Faceless']);
        expect(book?.volumes?.[0].picture?.type).toBe('image/png');
        expect(book?.volumes?.[1].picture).toBeUndefined();
    });
});
