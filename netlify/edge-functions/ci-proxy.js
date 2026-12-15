// Passes the app's translation requests to the provider on the same site, so the browser never
// calls the provider directly (it blocks that). The API key comes from the phone, in the request header.
//
// It is not an open relay (2026-12-12):
// - a public deployment turns it off (the Cloudflare wrapper passes `off` when VITE_EDITION=public);
// - only the app's own page may use it from a browser: a request sent by another website is refused;
// - only the three paths and methods the app uses are passed on;
// - a request body larger than MAX_BODY_BYTES is refused before anything is sent to the provider.
const UPSTREAM = 'https://api.cheaperinference.com';
const ALLOWED = /^\/api\/ci\/v1\/(chat\/completions|messages|models)$/;
/** Largest request passed on. A long chapter plus its glossary is well under 1 MB, even in Chinese. */
export const MAX_BODY_BYTES = 2_000_000;
const answer = (status, error) => new Response(JSON.stringify({ error }), { status, headers: { 'content-type': 'application/json' } });
/** True when a browser says the request came from a page on another site. */
export function fromOtherSite(request) {
    const origin = request.headers.get('origin');
    if (!origin || origin === 'null')
        return origin === 'null';
    try {
        return new URL(origin).host !== new URL(request.url).host;
    }
    catch {
        return true;
    }
}
/** The request body, or undefined once it passes `max` bytes (reading stops there). */
export async function readCapped(request, max) {
    const declared = Number(request.headers.get('content-length'));
    if (Number.isFinite(declared) && declared > max)
        return undefined;
    if (!request.body)
        return new Uint8Array();
    const reader = request.body.getReader();
    const parts = [];
    let size = 0;
    for (;;) {
        const { done, value } = await reader.read();
        if (done)
            break;
        size += value.length;
        if (size > max) {
            await reader.cancel().catch(() => undefined);
            return undefined;
        }
        parts.push(value);
    }
    const all = new Uint8Array(size);
    let at = 0;
    for (const p of parts) {
        all.set(p, at);
        at += p.length;
    }
    return all;
}
export default async (request, options = {}) => {
    if (options.off)
        return answer(404, 'Not part of this app.');
    const url = new URL(request.url);
    const match = ALLOWED.exec(url.pathname);
    if (!match)
        return answer(404, 'not found');
    const method = match[1] === 'models' ? 'GET' : 'POST';
    if (request.method !== method)
        return answer(405, 'Method not allowed.');
    if (fromOtherSite(request))
        return answer(403, 'Only YoomiRead can use this.');
    const headers = new Headers();
    for (const name of ['authorization', 'content-type']) {
        const value = request.headers.get(name);
        if (value)
            headers.set(name, value);
    }
    let body;
    if (method === 'POST') {
        body = await readCapped(request, MAX_BODY_BYTES);
        if (!body)
            return answer(413, 'This request is too large.');
    }
    const upstream = await (options.fetch ?? fetch)(UPSTREAM + url.pathname.replace(/^\/api\/ci/, ''), { method, headers, body });
    // Pass the answer through as it arrives, so the phone shows text while it streams.
    return new Response(upstream.body, { status: upstream.status, headers: { 'content-type': upstream.headers.get('content-type') ?? 'application/json' } });
};
