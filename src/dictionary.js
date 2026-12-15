// Offline dictionaries, shortened and shipped with the app (credits in public/dict/NOTICE.txt and Settings):
// English (WordNet definitions, ECDICT pronunciations; two files: common words, then the rest), Chinese (CC-CEDICT),
// Japanese (JMdict, in two files: common words, then the rest) and Korean
// (Wiktionary via Kaikki, with inflected forms pointing to their dictionary word).
// Each file loads the first time it is needed, then stays on the phone for offline use.
import { gzipJson } from './gzipJson';
const loaded = {};
/** Fetches a dictionary file. `get` can be replaced in tests. */
let get = (file) => fetch(`/dict/${file}.json.gz`);
export function setDictionaryFetch(f) {
    get = f;
    for (const k of Object.keys(loaded))
        delete loaded[k];
}
async function load(file) {
    loaded[file] ??= (async () => {
        const res = await get(file);
        if (!res.ok)
            throw new Error('The dictionary could not be loaded.');
        return gzipJson(res);
    })().catch((e) => {
        delete loaded[file];
        throw e;
    });
    return loaded[file];
}
/**
 * Dictionary forms a conjugated Japanese word could come from, nearest first (つぶやいた → つぶやく, 開けて → 開ける,
 * 静かな → 静か). Rough rules on purpose: every guess is checked against the dictionary, so a wrong one costs nothing.
 */
export function japaneseBases(word) {
    const out = [word];
    const stems = [];
    const add = (stem, ends) => {
        ends.forEach((e) => out.push(stem + e));
        stems.push(stem);
    };
    const rules = [
        [/(ませんでした|ません|ました|ます|ましょう)$/, ['る', 'う', 'く', 'す', 'つ', 'ぬ', 'む', 'ぶ', 'ぐ']],
        [/(なかった|ない|なくて)$/, ['る', 'う']],
        [/(っていた|ってい|った|って)$/, ['う', 'つ', 'る']],
        [/(んでいた|んだ|んで)$/, ['む', 'ぶ', 'ぬ']],
        [/(いていた|いた|いて)$/, ['く']],
        [/(いでいた|いだ|いで)$/, ['ぐ']],
        [/(していた|した|して|します|しない)$/, ['する', 'す']],
        [/(ていた|ている|てる|た|て|られる|られた|させる|れる|よう)$/, ['る']],
        [/(かった|くて|くない|く|さ|そう|すぎる)$/, ['い']],
        [/(な|に|だ|だった|です|でした)$/, ['']],
    ];
    for (const [re, ends] of rules) {
        const m = re.exec(word);
        if (m && m.index > 0)
            add(word.slice(0, m.index), ends);
    }
    // Godan stems before ます/ない: 書き → 書く, 書か → 書く.
    const iRow = { き: 'く', ぎ: 'ぐ', し: 'す', ち: 'つ', に: 'ぬ', び: 'ぶ', み: 'む', り: 'る', い: 'う' };
    const aRow = { か: 'く', が: 'ぐ', さ: 'す', た: 'つ', な: 'ぬ', ば: 'ぶ', ま: 'む', ら: 'る', わ: 'う' };
    for (const stem of stems) {
        const last = stem.slice(-1);
        if (iRow[last])
            out.push(stem.slice(0, -1) + iRow[last]);
        if (aRow[last])
            out.push(stem.slice(0, -1) + aRow[last]);
    }
    // The bare stem last (書き is also a noun, but 書く is the better guess).
    out.push(...stems.filter(Boolean));
    return [...new Set(out)];
}
/**
 * Base forms an English word could come from (windows → window, murmured → murmur, running → run, quieter → quiet,
 * tower's → tower). Irregular forms (ran, mice) are in the dictionary itself, pointing to their base word.
 */
export function englishBases(word) {
    const w = word.toLowerCase().replace(/[’']s$/, '');
    const out = [w];
    const tryEnd = (end, ...repl) => {
        if (w.length > end.length + 1 && w.endsWith(end))
            for (const r of repl)
                out.push(w.slice(0, -end.length) + r);
    };
    tryEnd('ies', 'y');
    tryEnd('ied', 'y');
    tryEnd('iest', 'y');
    tryEnd('ier', 'y');
    tryEnd('es', '');
    tryEnd('s', '');
    tryEnd('ing', '', 'e');
    tryEnd('ed', '', 'e');
    tryEnd('est', '', 'e');
    tryEnd('er', '', 'e');
    // A doubled last letter before -ing, -ed, -er, -est: running → run, stopped → stop, bigger → big.
    const doubled = /([b-df-hj-np-tv-z])\1(ing|ed|er|est)$/.exec(w);
    if (doubled)
        out.push(w.slice(0, doubled.index + 1));
    return [...new Set(out)];
}
/** Korean particles and endings that attach to a word (민준은, 도시를, 탑에서), longest first. */
const KO_PARTICLES = ['으로부터', '에게서', '한테서', '이라고', '께서', '에서', '에게', '한테', '으로', '까지', '부터', '처럼', '보다', '마다', '이랑', '하고', '이나', '라고',
    '은', '는', '이', '가', '을', '를', '에', '의', '도', '만', '로', '와', '과', '랑', '나', '야', '아'];
/** The word, then the word without a particle (도시를 → 도시). */
export function koreanBases(word) {
    const out = [word];
    for (const p of KO_PARTICLES)
        if (word.length > p.length && word.endsWith(p))
            out.push(word.slice(0, -p.length));
    return [...new Set(out)];
}
const entryOf = (hit, headword) => ({ pron: hit[0], text: hit[1], headword });
/** Looks a word up in the bundled dictionary. Undefined when the word is not in it. */
export async function lookup(lang, word) {
    if (lang === 'zh') {
        const hit = (await load('zh'))[word];
        return hit ? entryOf(hit) : undefined;
    }
    if (lang === 'en') {
        // Common words first; the larger file loads only when a word is not among them.
        const bases = englishBases(word);
        for (const file of ['en', 'en-more']) {
            const dict = await load(file);
            for (const base of bases) {
                const hit = dict[base];
                if (!hit)
                    continue;
                if (hit[0].startsWith('=')) {
                    const head = hit[0].slice(1);
                    const main = (await load('en'))[head] ?? (await load('en-more'))[head];
                    if (main)
                        return entryOf(main, head);
                    continue;
                }
                return entryOf(hit, base === word.toLowerCase() ? undefined : base);
            }
        }
        return undefined;
    }
    // Spanish and French: no offline dictionary yet (the word sheet links to RAE and Larousse).
    if (lang === 'es' || lang === 'fr')
        return undefined;
    if (lang === 'ko') {
        const dict = await load('ko');
        for (const base of koreanBases(word)) {
            const hit = dict[base];
            if (!hit)
                continue;
            // An inflected form points to its dictionary word: "=먹다".
            if (hit[0].startsWith('=')) {
                const head = hit[0].slice(1);
                const main = dict[head];
                if (main)
                    return entryOf(main, head);
                continue;
            }
            return entryOf(hit, base === word ? undefined : base);
        }
        return undefined;
    }
    // Japanese: common words first; the larger file loads only when a word is not among them.
    const bases = japaneseBases(word);
    for (const file of ['ja', 'ja-more']) {
        const dict = await load(file);
        for (const base of bases) {
            const hit = dict[base];
            if (hit)
                return entryOf(hit, base === word ? undefined : base);
        }
    }
    return undefined;
}
