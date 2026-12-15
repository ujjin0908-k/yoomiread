// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { chapterNumber, extractChapter, extractChapterLinks, findContentsChapter, findContentsLink, findNextLink, lockedChapter, looksLikeContents } from './web';
import { ALLOWED_SITES, checkWebUrl } from '../../netlify/edge-functions/fetch-page';
import { LINK_SITES } from './sites';
describe('reading a web page', () => {
    it('keeps the story paragraphs and drops menus and scripts', () => {
        const html = `<html><head><title>Site</title><script>var x=1</script></head><body>
      <nav><a>Home</a><a>Ranking</a></nav>
      <div class="ad"><p>Buy now buy now</p></div>
      <div class="viewer"><h1>第3话 小白花</h1>
        <p>他走进房间。</p><p>灯还亮着。</p><p>她没有回头。</p>
        <button>Next</button></div>
      <footer><p>Terms of use</p></footer></body></html>`;
        const got = extractChapter(html);
        expect(got.title).toBe('第3话 小白花');
        expect(got.text).toBe('他走进房间。\n\n灯还亮着。\n\n她没有回头。');
    });
});
describe('a blog post', () => {
    it('takes the title without the site name, and drops the empty labels after the story', () => {
        const html = `<html><head><title>CL – Chapter 1: The Beginning – Some Scans</title></head><body>
      <header><h1>Some Scans</h1></header>
      <article><p>The snow was heavy.</p><p>He walked on.</p><p>The dog followed.</p><p>By:</p><p>Posted in:</p></article>
      </body></html>`;
        const chapter = extractChapter(html);
        expect(chapter.title).toBe('CL – Chapter 1: The Beginning');
        expect(chapter.text).toBe('The snow was heavy.\n\nHe walked on.\n\nThe dog followed.');
    });
});
describe('the page fetcher only reads allowed sites', () => {
    it('allows listed sites and their subdomains', () => {
        expect(checkWebUrl('https://page.kakao.com/content/1/viewer/2')).toBeInstanceOf(URL);
        expect(checkWebUrl('https://m.series.naver.com/novel/detail.series?productNo=1')).toBeInstanceOf(URL);
        expect(checkWebUrl('https://ridibooks.com/books/1234567')).toBeInstanceOf(URL);
    });
    it('allows exactly the sites shown in the link sheet', () => {
        expect(ALLOWED_SITES).toEqual(LINK_SITES.map((s) => s.host));
        for (const site of LINK_SITES)
            expect(checkWebUrl(`https://${site.host}/`)).toBeInstanceOf(URL);
    });
    it('refuses everything else', () => {
        expect(checkWebUrl('https://example.com/')).toMatch(/not on the list/);
        expect(checkWebUrl('http://127.0.0.1/')).toMatch(/not allowed/);
        expect(checkWebUrl('http://localhost/')).toMatch(/not allowed/);
        expect(checkWebUrl('http://localhost:9300/')).toMatch(/normal web ports/);
        expect(checkWebUrl('https://page.kakao.com.evil.test/')).toMatch(/not on the list/);
        // Only the one Blogspot blog, not every blog on blogspot.com.
        expect(checkWebUrl('https://someoneelse.blogspot.com/2025/07/1.html')).toMatch(/not on the list/);
        expect(checkWebUrl('https://blogspot.com/')).toMatch(/not on the list/);
        expect(checkWebUrl('file:///etc/passwd')).toMatch(/Only web/);
        expect(checkWebUrl('https://user:pw@page.kakao.com/')).toMatch(/login/);
        expect(checkWebUrl('https://page.kakao.com:8443/')).toMatch(/normal web ports/);
        expect(checkWebUrl('not a url')).toMatch(/not a web address/);
    });
});
describe('a contents page', () => {
    const page = (items) => `<html><head><title>CL – Some Novel – Some Scans</title></head><body>
    <header><nav><a href="/">Home</a><a href="/all-projects/">All Projects</a></nav></header>
    <h1>Some Novel</h1>
    <div class="entry"><p>A short blurb about the novel.</p>${items}</div>
    <a href="https://other.example/chapter-9">Chapter 9 elsewhere</a>
    <footer><a href="/about-us/">About Us</a></footer></body></html>`;
    const ch = (n) => `<p><a href="/2026/07/${String(n).padStart(2, '0')}/cl-chapter-${n}/?share=x">x</a><a href="/2026/07/${String(n).padStart(2, '0')}/cl-chapter-${n}/#comments">Chapter ${n}: Part ${n}</a></p>`;
    const six = [1, 2, 3, 4, 5, 6].map(ch).join('');
    it('lists the chapters in order, without menus, share links or other sites', () => {
        const links = extractChapterLinks(page(six), 'https://scans.example/some-novel/');
        expect(links.map((l) => l.title)).toEqual([1, 2, 3, 4, 5, 6].map((n) => `Chapter ${n}: Part ${n}`));
        expect(links[0].url).toBe('https://scans.example/2026/07/01/cl-chapter-1/');
    });
    it('puts a newest-first list into reading order', () => {
        const links = extractChapterLinks(page([6, 5, 4, 3, 2, 1].map(ch).join('')), 'https://scans.example/some-novel/');
        expect(links.map((l) => chapterNumber(l.title))).toEqual([1, 2, 3, 4, 5, 6]);
    });
    it('finds chapters whose titles do not say "chapter", by their addresses', () => {
        const items = ['Dawn', 'Noon', 'Dusk', 'Night', 'Rain', 'Snow'].map((t, i) => `<p><a href="/2026/08/0${i + 1}/${t.toLowerCase()}/">${t}</a></p>`).join('');
        expect(extractChapterLinks(page(items), 'https://scans.example/some-novel/').map((l) => l.title)).toEqual(['Dawn', 'Noon', 'Dusk', 'Night', 'Rain', 'Snow']);
    });
    it('is not fooled by a chapter page, which has no list of chapters', () => {
        const chapterPage = page(`<p>The snow was heavy.</p><p><a href="/2026/07/02/cl-chapter-2/">Next chapter</a></p>`);
        expect(looksLikeContents(chapterPage, 'https://scans.example/2026/07/01/cl-chapter-1/')).toBe(false);
        expect(looksLikeContents(page(six), 'https://scans.example/some-novel/')).toBe(true);
    });
    it('knows a chapter number from its title, in English and Chinese', () => {
        expect(chapterNumber('Chapter 12: The Quay')).toBe(12);
        expect(chapterNumber('第38章 小白花')).toBe(38);
        expect(chapterNumber('Prologue')).toBeUndefined();
    });
    it('spots the contents page that was saved as a chapter earlier', () => {
        const links = extractChapterLinks(page(six), 'https://scans.example/some-novel/');
        const here = { title: 'Some Novel', text: 'A short blurb about the novel.' };
        // Same text as the page, same title as the page, or a text that lists the chapters.
        expect(findContentsChapter([{ id: 'c1', title: 'x', text: 'A short blurb  about the novel.' }], links, here)).toBe('c1');
        expect(findContentsChapter([{ id: 'c1', title: 'Some Novel', text: 'other' }], links, here)).toBe('c1');
        expect(findContentsChapter([{ id: 'c1', title: 'x', text: links.map((l) => l.title).join('\n\n') }], links, here)).toBe('c1');
        expect(findContentsChapter([{ id: 'c1', title: 'Chapter 1', text: 'The snow was heavy.' }], links, here)).toBeUndefined();
        // A chapter that came from a link is never the contents page.
        expect(findContentsChapter([{ id: 'c1', url: 'https://scans.example/x', title: 'Some Novel', text: here.text }], links, here)).toBeUndefined();
    });
});
describe('finding the contents page from a chapter', () => {
    const chapter = (title) => `<html><head><title>${title} – Some Scans</title>
    <meta property="og:title" content="${title}"></head><body><p>Story.</p>
    <script>const P={AB:'/another-novel/',CL:'/crazy-novel-title/',DF:'/drunken/'};const N={};</script></body></html>`;
    it('uses the code in the title', () => {
        expect(findContentsLink(chapter('CL – Chapter 1: The Beginning'), 'https://scans.example/2026/07/27/something-else/')).toBe('https://scans.example/crazy-novel-title/');
    });
    it('uses the code in the web address when the title has none', () => {
        expect(findContentsLink(chapter('Chapter 1: The Beginning'), 'https://scans.example/2026/07/27/cl-chapter-1-the-beginning/')).toBe('https://scans.example/crazy-novel-title/');
    });
    it('says nothing when the page gives no hint', () => {
        expect(findContentsLink(chapter('ZZ – Chapter 1'), 'https://scans.example/2026/07/27/zz-chapter-1/')).toBeUndefined();
        expect(findContentsLink('<html><head><title>Plain</title></head><body><p>x</p></body></html>', 'https://scans.example/a/')).toBeUndefined();
    });
});
describe('sites with the chapters in the page', () => {
    it('keeps a small badge such as "Chinese" as a note on the chapter title', () => {
        const items = [1, 2, 3, 4, 5, 6]
            .map((n) => `<a href="/novel-tl/tour/tour-${n}/">${n < 3 ? `Ch${n} - Some Title` : `Chapter ${n}<small>Chinese</small>`}</a>`)
            .join('');
        const links = extractChapterLinks(`<html><body><h1>Tour</h1><section>${items}</section></body></html>`, 'https://garden.example/novel-tl/tour/');
        expect(links.map((l) => l.title)).toEqual(['Ch1 - Some Title', 'Ch2 - Some Title', 'Chapter 3 (Chinese)', 'Chapter 4 (Chinese)', 'Chapter 5 (Chinese)', 'Chapter 6 (Chinese)']);
        expect(chapterNumber(links[0].title)).toBe(1);
        expect(chapterNumber(links[5].title)).toBe(6);
    });
    it('finds the novel page from the link back to it on a chapter page', () => {
        const html = `<html><head><title>Ch1</title></head><body><a href="/">Home</a> / <a href="/novel-tl/tour/">Tour</a><p>Story.</p></body></html>`;
        expect(findContentsLink(html, 'https://garden.example/novel-tl/tour/tour-1/')).toBe('https://garden.example/novel-tl/tour/');
        expect(findContentsLink(`<html><body><a href="/">Home</a><p>Story.</p></body></html>`, 'https://garden.example/novel-tl/tour/tour-1/')).toBeUndefined();
    });
});
describe('the sites the page reader may read', () => {
    it.each(['https://chrysanthemumgarden.org/novel-tl/tour/', 'https://www.wuxiaworld.com/novel/13-mink-street/13ms-chapter-1', 'https://wtr-lab.com/en/novel/1/x/chapter-1'])('accepts %s', (u) => {
        expect(checkWebUrl(u)).toBeInstanceOf(URL);
    });
    it.each(['https://wuxiaworld.com.evil.test/', 'https://notwtr-lab.com/', 'https://chrysanthemumgarden.org.evil.test/x'])('refuses the look-alike %s', (u) => {
        expect(checkWebUrl(u)).toMatch(/not on the list/);
    });
});
describe('a WordPress reading theme (like blume-verse.com)', () => {
    const summary = '<div class="single-info"><h2>Some Novel</h2><div class="desc"><p>The summary of the whole novel, printed under every chapter.</p><p>It goes on for a while, longer than a line or two.</p><p>And ends here.</p></div></div>';
    const chapterPage = (box) => `<html><head><title>Some Novel 1 – Site</title></head><body>
    <div class="post"><h1>Some Novel 1</h1><div class="epcontent entry-content" itemprop="text">${box}</div>${summary}</div></body></html>`;
    it('takes only the story box, not the summary under it', () => {
        const story = [1, 2, 3, 4].map((n) => `<p>Paragraph ${n} of the story, long enough to count as real story text here.</p>`).join('');
        const got = extractChapter(chapterPage(story));
        expect(got.text).toContain('Paragraph 4 of the story');
        expect(got.text).not.toContain('summary');
    });
    it('does not take a chapter page for a contents page because of its genre tags or a list of other novels', () => {
        const tags = ['AgeGap', 'Fantasy', 'Harem', 'Comedy', 'Drama', 'FirstLove'].map((g) => `<a href="/genre/${g.toLowerCase()}/" rel="tag">${g}</a>`).join(' ');
        const html = chapterPage(`<p>An open chapter.</p>`).replace('<h2>Some Novel</h2>', `<h2>Some Novel</h2><div class="genxed">${tags}</div>`);
        const novels = ['a', 'b', 'c', 'd', 'e', 'f'].map((n) => `<a href="/series/novel-${n}/">Novel ${n.toUpperCase()}</a>`).join(' ');
        const sidebar = html.replace('</body>', `<div class="popular">${novels}</div></body>`);
        expect(extractChapterLinks(html, 'https://blume-verse.com/some-novel-1/')).toEqual([]);
        expect(extractChapterLinks(sidebar, 'https://blume-verse.com/some-novel-1/')).toEqual([]);
    });
    it('sees a locked chapter as locked, with no text', () => {
        const html = chapterPage('<div class="mycred-sell-this-wrapper"><h3>Premium Content</h3> Login to buy access to this content.</div>');
        expect(lockedChapter(html)).toBe(true);
        expect(extractChapter(html).text).toBe('');
        expect(lockedChapter(chapterPage('<p>An open chapter.</p>'))).toBe(false);
    });
    it('lists chapters oldest first, marks locked ones, and leaves out buttons, dates and other novels', () => {
        const item = (n, locked) => `<li><a href="/some-novel-${n}/"><div class="epl-num">Ch. ${n}</div><div class="epl-title">${locked ? '<img src="/lock.png" alt="Locked" />' : ''}Some Novel ${n}</div><div class="epl-date">November ${n}, 2026</div></a></li>`;
        const html = `<html><body><h1>Some Novel</h1>
      <div class="lastend"><a href="/some-novel-1/"><span>First Chapter</span> Chapter 1</a><a href="/some-novel-6/"><span>New Chapter</span> Chapter 6</a></div>
      <ul>${[6, 5, 4, 3, 2, 1].map((n) => item(n, n > 4)).join('')}</ul>
      <div class="recommended"><a href="/series/other-novel/">Other Novel Ch. 31</a></div></body></html>`;
        const links = extractChapterLinks(html, 'https://blume-verse.com/series/some-novel/');
        expect(links.map((l) => l.title)).toEqual([
            'Ch. 1 Some Novel 1',
            'Ch. 2 Some Novel 2',
            'Ch. 3 Some Novel 3',
            'Ch. 4 Some Novel 4',
            'Ch. 5 (Locked) Some Novel 5',
            'Ch. 6 (Locked) Some Novel 6',
        ]);
    });
});
describe('a reading site with an index and update cards (like velicresrealm.com)', () => {
    it('keeps the story box, splits paragraphs written with line breaks, and leaves out the donation card', () => {
        const html = `<html><head><title>Chapter 1 – Site</title></head><body><div class="post">
      <h1>Chapter 1</h1>
      <div class="kv-chapter-content"><p>First line of the story, long enough to count as story text here.<br /><br />Second line of the story, also long enough to count.<br /><br />Third line, the end of this chapter, long enough too.</p><p>A last paragraph of the chapter with some more words in it to pass the size check easily.</p></div>
      <div class="support-card"><p>Support the translator and unlock extra chapters!</p><p>25%: +3 · 50%: +3</p></div>
      </div></body></html>`;
        const got = extractChapter(html);
        expect(got.text.split('\n\n')).toHaveLength(4);
        expect(got.text).not.toContain('Support the translator');
    });
    it('lists only the index, without word counts, and not the cards for other novels', () => {
        const entry = (n) => `<a class="kv-index-chapter" href="/chapter/some-novel-${n}/"><span class="kv-index-number">Ch${n}</span><span> - </span><span class="kv-index-title">Arc (${n})</span><span class="kv-index-meta">4 months ago • 2,000 words</span></a>`;
        const card = (n) => `<a class="kv-novel-card" href="/chapter/other-${n}/"><img src="/c.jpg" alt="Another Novel Number ${n}" /><strong>Chapter ${n} Something</strong> Read chapter →</a>`;
        const html = `<html><body><h1>Some Novel</h1><div class="entry-content"><p>${'A long summary of the novel. '.repeat(80)}</p></div>
      <div class="kv-novel-index">${[1, 2, 3, 4, 5, 6].map(entry).join('')}</div>
      <div class="latest">${[7, 8, 9, 10, 11, 12].map(card).join('')}</div></body></html>`;
        const links = extractChapterLinks(html, 'https://velicresrealm.com/novel/some-novel/');
        expect(links.map((l) => l.title)).toEqual(['Ch1 - Arc (1)', 'Ch2 - Arc (2)', 'Ch3 - Arc (3)', 'Ch4 - Arc (4)', 'Ch5 - Arc (5)', 'Ch6 - Arc (6)']);
    });
    it('does not take a chapter page for a contents page because of the update cards on it', () => {
        const card = (n) => `<a class="kv-novel-card" href="/chapter/other-${n}/"><img src="/c.jpg" alt="Another Novel Number ${n}" /><strong>Chapter ${n} Something</strong></a>`;
        const html = `<html><body><div class="kv-chapter-content"><p>${'Story text. '.repeat(200)}</p></div><div>${[1, 2, 3, 4, 5, 6, 7].map(card).join('')}</div></body></html>`;
        expect(extractChapterLinks(html, 'https://velicresrealm.com/chapter/some-novel-1/')).toEqual([]);
    });
});
describe('a reading site with paid chapters and reactions (like rainylotus.com)', () => {
    it('marks locked chapters in the list and drops "6d ago"', () => {
        const row = (n) => `<div class="chapter-row"><a href="/novel/some-novel/chapter-${n}" data-ac-locked="${n > 4 ? 1 : 0}"><span>Chapter ${n}</span><div><svg data-ac-access-icon="${n > 4 ? 'lock' : 'open'}"></svg><span>6d ago</span></div></a></div>`;
        const html = `<html><body><h1>Some Novel</h1><div class="list">${[1, 2, 3, 4, 5, 6].map(row).join('')}</div></body></html>`;
        expect(extractChapterLinks(html, 'https://rainylotus.com/novel/some-novel').map((l) => l.title)).toEqual([
            'Chapter 1',
            'Chapter 2',
            'Chapter 3',
            'Chapter 4',
            'Chapter 5 (Locked)',
            'Chapter 6 (Locked)',
        ]);
    });
    it('keeps the story, not the heading repeated as its first line or the reactions box under it', () => {
        const story = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((n) => `<p>Story paragraph ${n}, with enough words in it to be the real text of the chapter.</p>`).join('');
        const html = `<html><head><title>Some Novel — Chapter 1 | Site</title></head><body><div class="reader">
      <div class="body"><h1>Chapter 1</h1><p>Chapter 1</p>${story}</div>
      <div class="community"><p>What did you think of this chapter?</p><p>0 reactions</p></div></div>
      <div class="popup"><p>This chapter is locked. Sign in to unlock it.</p></div></body></html>`;
        const got = extractChapter(html);
        expect(got.text.startsWith('Story paragraph 1')).toBe(true);
        expect(got.text).not.toMatch(/reactions|What did you think/);
        expect(lockedChapter(html)).toBe(false);
    });
    it('sees a page that only says the chapter is locked as locked', () => {
        const html = `<html><body><h1>Chapter 89</h1><div class="popup"><p>Locked chapter</p><p>This chapter is locked. Sign in to unlock it.</p><p>Price 10</p></div></body></html>`;
        expect(lockedChapter(html)).toBe(true);
        expect(extractChapter(html).text).toBe('');
    });
});
describe('a translation blog with chapter navigation in the text (like lazygirltranslations.com)', () => {
    const story = Array.from({ length: 6 }, (_, i) => `<p>Story paragraph ${i + 1} with enough words to be a real part of the chapter text.</p>`).join('');
    const page = `<html><head><title>Some Novel Chapter 131 – Site</title></head><body>
    <div class="entry-header"><h1>Some Novel Chapter 131</h1></div>
    <div class="nvs"><a href="https://site.example/series/some-novel/" aria-label="All Chapter"><i class="fas fa-list-ul"></i> All Chapter</a></div>
    <div class="entry-content" itemprop="text">
      <p><strong>Chapte</strong>r 131</p>
      <p>&lt;<a href="/some-novel-chapter-130">Previous Chapter</a>&lt;<a href="/some-novel/">Table of Contents</a>&gt;<a href="/some-novel-chapter-132">Next Chapter</a>&gt;</p>
      ${story}
      <p><em>If you love what I do, consider supporting me at <a href="https://ko-fi.com/x">Kofi</a>.</em></p>
      <p>&lt;<a href="/some-novel-chapter-130">Previous Chapter</a>&lt;<a href="/some-novel/">Table of Contents</a>&gt;<a href="/some-novel-chapter-132">Next Chapter</a>&gt;</p>
    </div></body></html>`;
    it('drops the navigation lines, the repeated chapter number and the support note', () => {
        const { title, text } = extractChapter(page);
        expect(title).toBe('Some Novel Chapter 131');
        expect(text.startsWith('Story paragraph 1')).toBe(true);
        expect(text.endsWith('real part of the chapter text.')).toBe(true);
        expect(text).not.toMatch(/Previous Chapter|Kofi|^Chapter 131/);
    });
    it('keeps a story line that only mentions the next chapter in words', () => {
        const html = `<html><body><div class="entry-content">${story}<p>He said <a href="/x">next</a> time he would come.</p></div></body></html>`;
        expect(extractChapter(html).text).toContain('He said next time he would come.');
    });
    it('finds the novel page from the "All Chapter" link', () => {
        expect(findContentsLink(page, 'https://site.example/some-novel-chapter-131/')).toBe('https://site.example/series/some-novel/');
    });
});
describe('a blog whose novel page lists only the first chapters (like awanderingpotato.com)', () => {
    const story = (n) => Array.from({ length: n }, (_, i) => `<p>Line ${i + 1} of the story, long enough to read as a real paragraph of the chapter text here.</p>`).join('');
    const related = `<div class="related-post"><h2>Related Posts</h2><a href="https://potato.example/2026/10/08/rules-ch-379/"><img alt="" src="x.jpg"></a><a href="https://potato.example/2026/10/08/rules-ch-379/">Rules Ch.379</a><a href="https://potato.example/2026/10/07/rules-ch-378/">Rules Ch.378</a></div>`;
    const novel = `<html><body><div class="entry-content">${story(4)}<p><strong>TOC</strong></p>
    <p><a href="https://potato.example/2026/01/15/skeleton-ch-1/">CH1</a> | <a href="https://potato.example/2026/01/16/skeleton-ch-2/">CH2</a> | <a href="https://potato.example/2026/01/16/skeleton-ch-3/">CH3</a></p></div>${related}</body></html>`;
    const chapter = `<html><head><title>Skeleton Ch.2</title></head><body><h1>Skeleton Ch.2</h1><div class="entry-content">${story(40)}
    <p class="has-text-align-center"><a href="https://potato.example/2026/01/15/skeleton-ch-1/">&lt;&lt;</a> _ <a href="https://potato.example/2026/01/01/skeleton/">TOC</a> <a href="https://potato.example/2026/01/16/skeleton-ch-3/">&gt;&gt;</a></p></div>
    <div class="post-navigation"><a href="https://potato.example/2026/01/17/other-novel-ch-9/" rel="next">Next post</a></div>${related}</body></html>`;
    it('takes the few listed chapters and leaves out "Related Posts"', () => {
        expect(extractChapterLinks(novel, 'https://potato.example/2026/01/01/skeleton/').map((l) => l.title)).toEqual(['CH1', 'CH2', 'CH3']);
    });
    it('does not take a chapter page for a contents page', () => {
        expect(extractChapterLinks(chapter, 'https://potato.example/2026/01/16/skeleton-ch-2/')).toEqual([]);
    });
    it('drops the "<< _ TOC >>" line from the story', () => {
        expect(extractChapter(chapter).text).not.toMatch(/<<|>>|TOC/);
    });
    it("finds the chapter's own >> link, not the site's next post", () => {
        expect(findNextLink(chapter, 'https://potato.example/2026/01/16/skeleton-ch-2/')).toBe('https://potato.example/2026/01/16/skeleton-ch-3/');
        expect(findNextLink(`<html><body><div class="entry-content">${story(10)}</div></body></html>`, 'https://potato.example/a/')).toBeUndefined();
    });
    it('finds the novel page from the TOC link', () => {
        expect(findContentsLink(chapter, 'https://potato.example/2026/01/16/skeleton-ch-2/')).toBe('https://potato.example/2026/01/01/skeleton/');
    });
});
describe('a Chinese book site that splits a book into pages (like 52shuku.net)', () => {
    const base = 'https://www.shuku.example/cs/b/abc';
    const book = `<html><body><h1 class="article-title">某书_作者【完结】</h1><article><p>小说简介：</p><p>一个故事。</p>
    <p><a class="blue" href="${base}_2.html">开始阅读</a> | <a href="/bookcase.html">阅读记录</a></p>
    <ul>${Array.from({ length: 6 }, (_, i) => `<li><a href="${base}_${i + 2}.html">第${i + 1}页</a></li>`).join('')}</ul></article></body></html>`;
    const story = Array.from({ length: 12 }, (_, i) => `<p>　　第${i + 1}句，故事在这里继续往下写，一直写到很长很长，读者看得很开心。</p>`).join('');
    const page = `<html><body><h1 class="article-title">某书_作者【完结】(2)</h1><article>
    <p>　　祁遇<a href="https://www.shuku.example/tuijian/chuanshu/">穿书</a>了，还穿成了书里偏执反派家的小玫瑰，这一天过得很奇怪。</p>
    <p>　　1V1<a href="https://www.shuku.example/tuijian/tian/">甜宠文</a><a href="https://www.shuku.example/tuijian/sheng/">生子</a>！</p>
    <p>　　第一章 <a href="https://www.shuku.example/tuijian/xitong/">系统</a></p>${story}
    <div class="pagination2"><ul><a href="${base}.html">目录</a> <a href="${base}.html">上一页</a> <a href="${base}_3.html">下一页</a> <a href="${base}_145.html">尾页</a></ul></div>
    <p>　　哦豁，小伙伴们如果觉得书库不错，记得收藏网址 https://www.shuku.example/ 或推荐给朋友哦~拜托啦 (>.<)</p>
    <p>　　传送门：<a href="https://www.shuku.example/Top/">排行榜单</a> | <a href="https://www.shuku.example/zuozhe/1.html">作者</a></p>
    </article></body></html>`;
    it("takes the book's name from the heading in the page header", () => {
        const html = `<html><head><title>某书_作者【完结】在线阅读_书库</title></head><body><header class="site"><h1>书库</h1></header>
      <header class="article-header"><h1 class="article-title">某书_作者【完结】</h1></header>${book.replace(/<h1[^]*?<\/h1>/, '').replace(/^<html><body>|<\/body><\/html>$/g, '')}</body></html>`;
        expect(extractChapter(html).title).toBe('某书_作者【完结】');
    });
    it('lists the pages by number, not as "开始阅读"', () => {
        const links = extractChapterLinks(book, `${base}.html`);
        expect(links.map((l) => l.title)).toEqual(['第1页', '第2页', '第3页', '第4页', '第5页', '第6页']);
        expect(chapterNumber(links[2].title)).toBe(3);
    });
    it('does not take keyword links in the story for a list of chapters', () => {
        expect(extractChapterLinks(page, `${base}_2.html`)).toEqual([]);
    });
    it("drops the page links, the site's bookmark line and the 传送门 line", () => {
        const { text } = extractChapter(page);
        expect(text.endsWith('读者看得很开心。')).toBe(true);
        expect(text).not.toMatch(/下一页|收藏网址|传送门/);
    });
    it('finds the next page and the book page', () => {
        expect(findNextLink(page, `${base}_2.html`)).toBe(`${base}_3.html`);
        expect(findContentsLink(page, `${base}_2.html`)).toBe(`${base}.html`);
    });
});
describe('a Blogger (Blogspot) post, as Riceball07 sends it', () => {
    const post = `<html><head><title>75</title></head><body>
    <header><h1 class='title'><a href='https://riceball07.blogspot.com/?m=1'>Riceball07</a></h1></header>
    <div class='post'><h3 class='post-title entry-title'>75</h3>
      <div class='post-body entry-content'><p>Bai Yu got dressed.</p><p>Lu Sheng appeared.</p><p>He was still half asleep.</p></div>
      <div id='blog-pager'><a class='blog-pager-newer-link' href='https://riceball07.blogspot.com/2025/07/76.html?m=1'>Next</a>
      <a class='blog-pager-older-link' href='https://riceball07.blogspot.com/2025/07/74.html?m=1'>Previous</a></div></div>
    </body></html>`;
    it('reads the story and finds the next post', () => {
        const chapter = extractChapter(post);
        expect(chapter.title).toBe('75');
        expect(chapter.text).toBe('Bai Yu got dressed.\n\nLu Sheng appeared.\n\nHe was still half asleep.');
        expect(findNextLink(post, 'https://riceball07.blogspot.com/2025/07/75.html?m=1')).toBe('https://riceball07.blogspot.com/2025/07/76.html?m=1');
    });
    it('reads a list page of posts as chapters, oldest first', () => {
        const list = `<html><head><title>Riceball07</title></head><body>
      ${[146, 78, 77, 76, 75].map((n) => `<article class='post-outer-container'><div class='post-title-container'>
        <h3 class='post-title entry-title'><a href='https://riceball07.blogspot.com/2025/07/${n}.html'>${n}</a></h3></div>
        <span class='byline post-timestamp'><a class='timestamp-link' href='https://riceball07.blogspot.com/2025/07/${n}.html' rel='bookmark'><time>July 17, 2025</time></a></span>
        <div class='container post-body entry-content'><div class='snippet-item'>Some words from post ${n}.</div>
        <a class='snippet-fade hidden' href='https://riceball07.blogspot.com/2025/07/${n}.html'></a></div></article>`).join('')}
      <a class='blog-pager-older-link' href='https://riceball07.blogspot.com/search?updated-max=2025-07-17T14:35:00%2B08:00&amp;max-results=5'>Older posts</a>
      </body></html>`;
        const url = 'https://riceball07.blogspot.com/search?max-results=5&m=1';
        expect(looksLikeContents(list, url)).toBe(true);
        expect(extractChapterLinks(list, url).map((l) => l.title)).toEqual(['75', '76', '77', '78', '146']);
    });
});
