export const NO_CONNECTION = 'No connection to the app\'s server.';
export const DROPPED = 'The connection dropped while the page was coming in.';
/** Asks the site's page through the app's own server, which only reads the sites it allows. */
export async function fetchPage(url) {
    let res;
    try {
        res = await fetch(`/api/fetch?url=${encodeURIComponent(url)}`);
    }
    catch {
        throw new Error(NO_CONNECTION);
    }
    // A body that stops halfway (the phone lost its connection, or the app went to the background) is not JSON.
    const body = (await res.json().catch(() => undefined));
    if (!body)
        throw new Error(res.ok ? DROPPED : `The app's server answered ${res.status}.`);
    if (!res.ok || typeof body.html !== 'string')
        throw new Error(body.error ?? 'Could not read that page.');
    return { url: body.url ?? url, html: body.html };
}
const NOISE = 'script, style, noscript, iframe, nav, header, footer, aside, form, button, svg, [aria-hidden="true"]';
/** How much paragraph text an element holds. */
const paraLength = (el) => [...el.querySelectorAll('p')].reduce((n, p) => n + (p.textContent?.trim().length ?? 0), 0);
/**
 * The box a site marks as its post or chapter text (WordPress `itemprop="text"` / `entry-content`, or a
 * "chapter-content" box). When one box sits inside another and holds most of its text, the inner one wins, so a
 * donation card or a series summary next to the story is left out. Nothing when no such box holds real text.
 */
function storyBox(doc) {
    const boxes = [...doc.querySelectorAll('[itemprop="text"], .entry-content, [class*="chapter-content"], #chapter-content')];
    let best = boxes.sort((a, b) => paraLength(b) - paraLength(a))[0];
    if (!best || paraLength(best) < 200)
        return undefined;
    for (;;) {
        const outer = best;
        const inner = boxes.find((b) => b !== outer && outer.contains(b) && paraLength(b) >= paraLength(outer) * 0.8);
        if (!inner)
            return best;
        best = inner;
    }
}
/** Takes the chapter title and the paragraphs of the story out of a web page. Menus and ads are dropped. */
export function extractChapter(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    // A heading kept inside the page's <header> (52shuku.net) is removed with the menus; it still counts when the page
    // title starts with it, so a site name in the header never wins.
    const headerHeading = [...doc.querySelectorAll('header h1')]
        .map((h) => h.textContent?.replace(/\s+/g, ' ').trim() ?? '')
        .find((h) => h && doc.title.trim().startsWith(h));
    doc.querySelectorAll(NOISE).forEach((el) => el.remove());
    // The heading, unless it is some other part of the page ("Related Novels") and the page title names the chapter.
    // The page title comes without the site's own name on the end ("Chapter 1 – Some Site").
    const heading = doc.querySelector('h1')?.textContent?.replace(/\s+/g, ' ').trim() ||
        headerHeading;
    const pageTitle = doc.title.replace(/\s+[–—|-]\s+([^–—|]+)$/, (whole, last) => (CHAPTER_WORD.test(last) ? whole : '')).trim();
    const title = heading && (!pageTitle || pageTitle.toLowerCase().includes(heading.toLowerCase()) || !CHAPTER_WORD.test(pageTitle)) ? heading : pageTitle || heading || 'Chapter';
    // The story is usually the block with the most paragraph text. A WordPress page marks its post text as the story box
    // (itemprop="text" or "entry-content"): when that box holds the story it wins, so the series summary printed under
    // a chapter (blume-verse.com) is not added to it. A chapter locked behind a paywall has no story at all.
    if (isLocked(doc))
        return { title, text: '' };
    const box = storyBox(doc);
    const candidates = box ? [box] : [...doc.querySelectorAll('article, main, section, div')];
    let best = doc.body;
    let bestLength = 0;
    for (const el of candidates) {
        const length = paraLength(el);
        if (length > bestLength) {
            best = el;
            bestLength = length;
        }
    }
    // The biggest block can hold the story and, below it, a reactions or comments box: go into the child that holds
    // nearly all of the story text (rainylotus.com).
    // Only boxes (div, section, article, main) count, never a single paragraph, and not inside a site's own story box.
    for (; !box && bestLength;) {
        const inner = [...best.children].find((child) => /^(DIV|SECTION|ARTICLE|MAIN)$/.test(child.tagName) && paraLength(child) >= bestLength * 0.9);
        if (!inner)
            break;
        best = inner;
    }
    // A breadcrumb can leave a "> " at the start of the first paragraph.
    // Some sites write a whole chapter as one paragraph with line breaks (<br>) between the real paragraphs.
    best.querySelectorAll('br').forEach((br) => br.replaceWith('\n'));
    // A line of links to the previous and next chapter ("<Previous Chapter<Table of Contents>Next Chapter>") is not story.
    // A closing line of site links with a short label ("传送门：排行榜单 | 作者") is dropped when it ends the page.
    const linkLines = new Set();
    best.querySelectorAll('p').forEach((p) => {
        if (isNavLine(p))
            p.remove();
        else if (isLinkLine(p))
            linkLines.add((p.textContent ?? '').replace(/\s+/g, ' ').trim());
    });
    let paragraphs = [...best.querySelectorAll('p')].flatMap((p) => (p.textContent ?? '').split(/\n+/).map((line) => line.replace(/\s+/g, ' ').replace(/^[>›»]\s+/, '').trim()));
    if (paragraphs.filter(Boolean).length < 3) {
        // Pages without <p> tags: use the line breaks of the text.
        paragraphs = (best.textContent ?? '').split(/\n+/).map((l) => l.replace(/\s+/g, ' ').trim());
    }
    paragraphs = paragraphs.filter(Boolean);
    // The chapter's heading printed again as its first line.
    // Also a short "Chapter 131" line when the title ends with it ("Some Novel Chapter 131").
    const first = paragraphs[0]?.toLowerCase() ?? '';
    if (paragraphs.length > 1 && (first === title.toLowerCase() || (first.length <= 40 && title.toLowerCase().endsWith(` ${first}`))))
        paragraphs.shift();
    // A translator's note asking for support (Ko-fi, Patreon) at the start or end of the chapter.
    while (paragraphs.length > 1 && (isSupportNote(paragraphs[paragraphs.length - 1]) || linkLines.has(paragraphs[paragraphs.length - 1])))
        paragraphs.pop();
    while (paragraphs.length > 1 && isSupportNote(paragraphs[0]))
        paragraphs.shift();
    // Blogs end a post with empty labels such as "By:" and "Posted in:". They are not part of the story.
    while (paragraphs.length && /^[\w ]{1,20}:$/.test(paragraphs[paragraphs.length - 1]))
        paragraphs.pop();
    const text = paragraphs.join('\n\n');
    // A page that says the chapter is locked, with only a few lines (a price, a sign-in prompt), has no story to read.
    if (text.length < 300 && LOCK_WORDS.test(doc.body?.textContent ?? ''))
        return { title, text: '' };
    return { title, text };
}
/** Link words of a chapter's navigation: previous, next, the contents page. */
const NAV_LINK = /^(previous|prev|next)( chapter)?$|^(table of )?contents$|^(index|toc|chapter list|all chapters?)$|^[<>«»‹›←→]+$|^(上一[章页頁]|下一[章页頁]|(返回)?目录|(返回)?目錄|首页|尾页|末页)$/i;
/** A paragraph made only of navigation links and arrows or brackets between them. */
function isNavLine(p) {
    const links = [...p.querySelectorAll('a')];
    if (!links.length || !links.every((a) => NAV_LINK.test((a.textContent ?? '').replace(/\s+/g, ' ').trim())))
        return false;
    let rest = p.textContent ?? '';
    for (const a of links)
        rest = rest.replace(a.textContent ?? '', '');
    // Only arrows, brackets, bars or a "_" between the links ("<< _ >>", "TOC >>").
    return !/[\p{L}\p{N}]/u.test(rest);
}
/** A link inside running text: its paragraph has more than 20 letters of words outside any link. */
function inProse(a) {
    const box = a.closest('p, li, td, dd');
    if (!box)
        return false;
    let rest = box.textContent ?? '';
    for (const link of box.querySelectorAll('a'))
        rest = rest.replace(link.textContent ?? '', '');
    return (rest.match(/[\p{L}\p{N}]/gu) ?? []).length > 20;
}
/** A paragraph of links with at most a short label beside them ("传送门：", "See also:"). */
function isLinkLine(p) {
    const links = [...p.querySelectorAll('a')];
    if (!links.length)
        return false;
    let rest = p.textContent ?? '';
    for (const a of links)
        rest = rest.replace(a.textContent ?? '', '');
    return rest.replace(/[\s|｜/·•,，:：]/g, '').length <= 8;
}
/** A short note asking readers to support the translator, not part of the story. */
function isSupportNote(line) {
    if (line.length >= 400)
        return false;
    // Also the site's own line asking to bookmark its address ("…记得收藏网址 https://…"), which no story line holds.
    return /\b(ko-?fi|patreon|buy me a coffee)\b/i.test(line) || (line.length < 200 && /https?:\/\/\S/.test(line));
}
/** A chapter the site only shows after logging in or buying: its story box holds a "buy this" notice instead. */
function isLocked(doc) {
    const box = doc.querySelector('[itemprop="text"], .entry-content');
    if (!box || box.querySelector('p'))
        return false;
    return !!box.querySelector('.mycred-sell-this-wrapper') || /premium content|buy access|log ?in to (read|buy)/i.test(box.textContent ?? '');
}
/** Words a site shows on a chapter that must be bought or needs a login ("This chapter is locked. Sign in to unlock it"). */
const LOCK_WORDS = /this chapter is locked|locked chapter|unlock (this|the) chapter|buy (this|the) chapter/i;
/** True when a chapter page is locked on the site (needs a login or buying), so it has no story text to read. */
export function lockedChapter(html) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    doc.querySelectorAll(NOISE).forEach((el) => el.remove());
    // Open chapters can carry the same words in a hidden popup, so the words count only when there is no story.
    return isLocked(doc) || (LOCK_WORDS.test(doc.body?.textContent ?? '') && !extractChapter(html).text);
}
const CHAPTER_WORD = /\bchapters?\b|\bch\.?\s*\d|\bepisode\b|\bep\.?\s*\d|\bprologue\b|\bepilogue\b|\bextra\b|\bside story\b|\bafterword\b|\binterlude\b|第\s*[0-9零一二三四五六七八九十百千两]+\s*[章话話回节節卷页頁]/i;
/** The chapter number written in a title ("Chapter 12: ...", "第12章"), if there is one. */
export function chapterNumber(title) {
    const m = /(?:chapter|ch\.?|episode|ep\.?)\s*(\d+)/i.exec(title) ??
        /第\s*(\d+)\s*[章话話回节節页頁]/.exec(title) ??
        // Korean: "제12화", "제 3 장", "12화".
        /제\s*(\d+)\s*[화장]/.exec(title) ??
        /(?:^|\s)(\d+)\s*화(?:\s|$|[:.])/.exec(title);
    return m ? Number(m[1]) : undefined;
}
/** Groups links by the shape of their address, digits ignored: "/2026/07/27/post" and "/2026/08/01/other" match. */
function addressShape(url) {
    const parts = new URL(url).pathname.split('/').filter(Boolean);
    return parts
        .slice(0, -1)
        .map((p) => (/\d/.test(p) ? '0' : p))
        .join('/');
}
/**
 * The chapters listed on a novel's contents page, in reading order. Menus, share buttons and links to other sites
 * are left out. Returns an empty list when the page does not look like a list of chapters.
 */
export function extractChapterLinks(html, pageUrl) {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    // Some sites keep the whole list inside <noscript>, which a script-free parser may hand over as plain text.
    doc.querySelectorAll('noscript').forEach((el) => {
        if (!el.children.length && (el.textContent ?? '').includes('<a'))
            el.innerHTML = el.textContent ?? '';
    });
    doc.querySelectorAll(NOISE.replace('noscript, ', '')).forEach((el) => el.remove());
    let base;
    try {
        base = new URL(pageUrl);
    }
    catch {
        return [];
    }
    // Every link on the page, in order. The same address can appear twice ("Start reading" and "Ch1 - Title").
    const raw = [];
    for (const a of doc.querySelectorAll('a[href]')) {
        let url;
        try {
            url = new URL(a.getAttribute('href'), base);
        }
        catch {
            continue;
        }
        if (url.hostname !== base.hostname || (url.protocol !== 'https:' && url.protocol !== 'http:'))
            continue;
        // Share buttons and reply links point back at the same page with a tag on the end.
        if (url.searchParams.has('share') || url.searchParams.has('replytocom'))
            continue;
        // A card that wraps another work's cover ("Latest updates": cover, title, "Read chapter →") is not this novel's list.
        // A small badge such as a lock picture ("Locked") does not count.
        if ([...a.querySelectorAll('img')].some((img) => { const alt = (img.getAttribute('alt') ?? '').trim(); return alt.length > 12 && !/lock/i.test(alt); }))
            continue;
        // A "Related Posts" box under the page links to other novels' latest chapters (awanderingpotato.com).
        if (a.closest('[class*="related"]'))
            continue;
        // Genre and tag links ("AgeGap", "Fantasy") are not chapters, though there can be many of them on one page.
        if (a.matches('[rel~="tag"]') || /^\/(genres?|tags?|categor(y|ies)|author)\//i.test(url.pathname))
            continue;
        url.hash = '';
        // A small badge inside the link ("Chinese" on a chapter that is not translated yet) is kept as a note.
        const label = a.cloneNode(true);
        label.querySelectorAll('small, sup').forEach((badge) => badge.replaceWith(` (${badge.textContent?.trim() ?? ''}) `));
        // A lock picture marks a chapter that must be bought (blume-verse.com); the date next to a title is not part of it.
        label.querySelectorAll('img[alt="Locked" i]').forEach((img) => img.replaceWith(' (Locked) '));
        label.querySelectorAll('[class*="date"], [class*="meta"]').forEach((extra) => extra.remove());
        // A link the site marks as locked (an attribute such as data-locked="1", or a lock icon inside it).
        const lockedLink = [...a.attributes].some((at) => /locked$/i.test(at.name) && /^(1|true)$/i.test(at.value)) ||
            !!a.querySelector('[data-icon="lock" i], [class~="fa-lock"], [class*="icon-lock"]') ||
            [...a.querySelectorAll('*')].some((el) => [...el.attributes].some((at) => /icon$/i.test(at.name) && /^lock$/i.test(at.value)));
        // Blocks inside a link ("Ch. 5" and "Title" in two boxes) are words apart even with no space between them.
        label.querySelectorAll('div, p, br').forEach((block) => {
            block.before(' ');
            block.after(' ');
        });
        let title = (label.textContent ?? '')
            .replace(/\s+/g, ' ')
            .replace(/\(\s*\)/g, '')
            .trim()
            // "6d ago", "3 hours ago" after a title is when it was posted, not part of it.
            .replace(/\s*\b\d+\s*(s|m|h|d|w|mo|y|secs?|mins?|hours?|days?|weeks?|months?|years?)\s+ago$/i, '')
            .trim();
        if (lockedLink && !/\(Locked\)/.test(title))
            title = `${title} (Locked)`;
        if (!title || url.href === base.href)
            continue;
        raw.push({ title, url: url.href, el: a });
    }
    const firstOfEach = (list) => {
        const seen = new Set();
        return list.filter((l) => !seen.has(l.url) && !!seen.add(l.url));
    };
    // "First Chapter" and "New Chapter" buttons above a list point at chapters listed again below: the list's place wins,
    // or the newest chapter would land second in a list read oldest first.
    const lastOfEach = (list) => firstOfEach([...list].reverse()).reverse();
    const all = firstOfEach(raw);
    let links = lastOfEach(raw.filter((l) => CHAPTER_WORD.test(l.title)));
    // A link to another novel ("Recommended: Some Novel Ch. 31") has another kind of address than the chapters around it.
    const shapes = new Map();
    for (const l of links)
        shapes.set(addressShape(l.url), (shapes.get(addressShape(l.url)) ?? 0) + 1);
    const [common, count] = [...shapes.entries()].sort((a, b) => b[1] - a[1])[0] ?? ['', 0];
    if (links.length >= 5 && count >= links.length * 0.8)
        links = links.filter((l) => addressShape(l.url) === common);
    // The novel's own list sits in one box; cards for other novels ("Latest updates") sit elsewhere on the page. The
    // deepest box that holds at least three quarters of the chapter links is the list, and links outside it are dropped.
    if (links.length >= 5) {
        const counts = new Map();
        for (const l of links)
            for (let up = l.el.parentElement; up && up !== doc.body; up = up.parentElement)
                counts.set(up, (counts.get(up) ?? 0) + 1);
        const depth = (el) => {
            let n = 0;
            for (let up = el.parentElement; up; up = up.parentElement)
                n++;
            return n;
        };
        const list = [...counts.entries()].filter(([, n]) => n >= links.length * 0.75).sort((a, b) => depth(b[0]) - depth(a[0]))[0]?.[0];
        if (list)
            links = links.filter((l) => list.contains(l.el));
    }
    // A new novel's page can list only a few chapters ("TOC: CH1 | CH2 | CH3" on awanderingpotato.com; the rest are
    // reached by each chapter's ">>" link). Three or more chapter links side by side in one box count, when none is a
    // "Next" or "Previous" link and the page has no chapter's worth of story (a chapter page links its neighbours).
    const few = links.length >= 3 &&
        links.every((l) => !NAV_LINK.test(l.title) && l.el.parentElement === links[0].el.parentElement) &&
        extractChapter(html).text.length < 2500
        ? links
        : [];
    if (links.length < 5) {
        // Titles that do not say "chapter": the biggest group of posts that share one kind of address.
        const groups = new Map();
        for (const l of all) {
            // A keyword linked inside a story sentence ("祁遇<a>穿书</a>了，还穿成了…" on 52shuku.net) is not a list entry.
            if (inProse(l.el))
                continue;
            const shape = addressShape(l.url);
            if (shape.split('/').filter(Boolean).length < 1)
                continue;
            // "/series/some-novel/" links are other novels (a sidebar of recommendations), not this novel's chapters.
            if (/^(series|novels?|books?|manga|stor(y|ies))$/i.test(shape))
                continue;
            groups.set(shape, [...(groups.get(shape) ?? []), l]);
        }
        const biggest = [...groups.values()].sort((a, b) => b.length - a.length)[0];
        links = biggest && biggest.length >= 5 ? biggest : few;
    }
    if (links.length < 2)
        return [];
    // Some sites list the newest chapter first. Reading order is oldest first.
    const first = chapterNumber(links[0].title);
    const last = chapterNumber(links[links.length - 1].title);
    if (first !== undefined && last !== undefined && first > last)
        links.reverse();
    // A blog whose posts are titled only by their number ("75", "76" on riceball07.blogspot.com) lists the newest first.
    else if (links.every((l) => /^\d{1,5}$/.test(l.title)))
        links.sort((a, b) => Number(a.title) - Number(b.title));
    return links.slice(0, 2000).map(({ title, url }) => ({ title, url }));
}
/**
 * From a single chapter's page, the address of its novel's contents page. Some sites (like futiledevices.blog)
 * keep a list of novels in a script on every chapter, as short code -> address, and put the code in the chapter's
 * title ("CL – Chapter 1") and web address ("/cl-chapter-1-..."). Returns nothing when the page gives no such hint.
 */
export function findContentsLink(html, pageUrl) {
    let base;
    try {
        base = new URL(pageUrl);
    }
    catch {
        return undefined;
    }
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const heading = doc.querySelector('meta[property="og:title"]')?.getAttribute('content') ?? doc.title;
    const fromTitle = /^\s*([A-Z][A-Z0-9]{0,5})\s*[–—-]\s/.exec(heading)?.[1];
    const fromAddress = base.pathname.split('/').filter(Boolean).pop()?.split('-')[0]?.toUpperCase();
    const codes = [fromTitle, fromAddress].filter((c) => !!c);
    for (const script of doc.querySelectorAll('script')) {
        const source = script.textContent ?? '';
        for (const code of codes) {
            const hit = new RegExp(`[{,\\s]${code}\\s*:\\s*['"](/[^'"]+/)['"]`).exec(source);
            if (hit)
                return new URL(hit[1], base.origin).href;
        }
    }
    // A link named for the contents page ("All Chapter", "Table of Contents") on the same site (lazygirltranslations.com).
    for (const a of doc.querySelectorAll('a[href]')) {
        const name = (a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim();
        if (!/^(all chapters?|(table of )?contents|chapter list|index|toc|(返回)?目[录錄])$/i.test(name))
            continue;
        try {
            const url = new URL(a.getAttribute('href'), base);
            if (url.origin === base.origin && url.pathname.replace(/\/+$/, '') !== base.pathname.replace(/\/+$/, ''))
                return url.href;
        }
        catch {
            // Not a web address: skip it.
        }
    }
    // Otherwise a link on the page to a parent address: /novel-tl/tour/tour-1/ sits under /novel-tl/tour/, which is the
    // novel's page. The caller checks that page really lists chapters, so a wrong guess is dropped.
    const linked = new Set();
    for (const a of doc.querySelectorAll('a[href]')) {
        try {
            const url = new URL(a.getAttribute('href'), base);
            if (url.origin === base.origin)
                linked.add(url.pathname.replace(/\/+$/, ''));
        }
        catch {
            // Not a web address: skip it.
        }
    }
    const parts = base.pathname.split('/').filter(Boolean);
    for (let n = parts.length - 1; n >= 1; n--) {
        const path = `/${parts.slice(0, n).join('/')}`;
        if (linked.has(path))
            return new URL(`${path}/`, base.origin).href;
    }
    return undefined;
}
/** Link words that lead to the next chapter. */
const NEXT_LINK = /^(next( chapter)?|next ?[>»›→]+|[>»›→]+|下一[章页頁])$/i;
/**
 * The next chapter's address, from the chapter's own "Next" or ">>" link, for sites whose contents page does not
 * list every chapter (awanderingpotato.com). Only the story box is searched when the page has one, because the
 * site's own "next post" link can lead to another novel.
 */
export function findNextLink(html, pageUrl) {
    let base;
    try {
        base = new URL(pageUrl);
    }
    catch {
        return undefined;
    }
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const area = storyBox(doc) ?? doc.body;
    if (!area)
        return undefined;
    const here = base.pathname.replace(/\/+$/, '');
    for (const a of area.querySelectorAll('a[href]')) {
        const name = (a.textContent || a.getAttribute('aria-label') || '').replace(/\s+/g, ' ').trim();
        if (!NEXT_LINK.test(name) && a.getAttribute('rel') !== 'next')
            continue;
        try {
            const url = new URL(a.getAttribute('href'), base);
            url.hash = '';
            if (url.origin === base.origin && url.pathname.replace(/\/+$/, '') !== here)
                return url.href;
        }
        catch {
            // Not a web address: skip it.
        }
    }
    return undefined;
}
/** The fewest chapter links a contents page has (most list many more; see extractChapterLinks). */
export const MIN_CONTENTS = 3;
/** True when a page is a list of chapters, not a chapter. */
export function looksLikeContents(html, pageUrl) {
    return extractChapterLinks(html, pageUrl).length >= MIN_CONTENTS;
}
/**
 * The chapter that is really the contents page itself (it was imported as if it were a chapter): it has no address
 * of its own, and it is the same text or the same title as the page, or its text names many of the listed chapters.
 */
export function findContentsChapter(existing, links, page) {
    const squash = (t) => t.replace(/\s+/g, ' ').trim().toLowerCase();
    const need = Math.min(5, Math.ceil(links.length / 2));
    return existing.find((c) => {
        if (c.url)
            return false;
        const text = squash(c.text);
        if (text && text === squash(page.text))
            return true;
        if (page.title && squash(c.title) === squash(page.title))
            return true;
        return links.filter((l) => text.includes(squash(l.title))).length >= need;
    })?.id;
}
/**
 * Sites whose chapter text is loaded by the site's own scripts behind a bot check, so the page reader never gets it.
 * Returns what to tell the reader instead of "no story text", or nothing for other sites.
 */
export function scriptOnlyReason(url) {
    let host;
    try {
        host = new URL(url).hostname.toLowerCase();
    }
    catch {
        return undefined;
    }
    if (host === 'wtr-lab.com' || host.endsWith('.wtr-lab.com')) {
        return "WTR-LAB loads its chapter text behind a bot check, so YoomiRead can't read it from a link. Save the chapters as an ePub on your own device, then use \"From a file\" on the book's page to add them, with a range like 521 to 1488.";
    }
    return undefined;
}
/**
 * Sites on the list that usually cannot be read, but are tried anyway. When a read from one fails, the message to show
 * instead of the plain error ("The site answered 403."). Nothing for other sites.
 */
export function failedReadReason(url) {
    let host;
    try {
        host = new URL(url).hostname.toLowerCase();
    }
    catch {
        return undefined;
    }
    if (host === 'dummynovels.com' || host.endsWith('.dummynovels.com')) {
        return "Dummy Novels didn't let YoomiRead read that page: its bot check turns the reader away. Open the chapter in Safari, copy its text and paste it instead: \"+ Chapter\" on the book's page, or \"Paste a chapter\" for a new book.";
    }
    if (host === 'ridibooks.com' || host.endsWith('.ridibooks.com')) {
        return "RIDI didn't let YoomiRead read that page: it puts a bot check in front of its pages, and chapters open in RIDI's own reader, usually after buying. Copy the chapter text in RIDI and paste it instead: \"Paste a chapter\" for a new book, or \"+ Chapter\" on a book's page.";
    }
    return undefined;
}
