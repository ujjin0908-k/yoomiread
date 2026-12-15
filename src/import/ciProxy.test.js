import { describe, expect, it, vi } from 'vitest';
import ciProxy, { MAX_BODY_BYTES, fromOtherSite } from '../../netlify/edge-functions/ci-proxy';
const SITE = 'https://yoomiread.pages.dev';
const upstreamOk = () => vi.fn(async () => new Response('{"ok":true}', { status: 200, headers: { 'content-type': 'application/json' } }));
const post = (path, body, headers = {}) => new Request(SITE + path, { method: 'POST', body, headers: { origin: SITE, 'content-type': 'application/json', ...headers } });
describe('translation pass-through', () => {
    it('passes the app\'s own chat request on, with only the key and content type', async () => {
        const f = upstreamOk();
        const res = await ciProxy(post('/api/ci/v1/chat/completions', '{"model":"m"}', { authorization: 'Bearer k', cookie: 'x=1' }), { fetch: f });
        expect(res.status).toBe(200);
        const [url, init] = f.mock.calls[0];
        expect(url).toBe('https://api.cheaperinference.com/v1/chat/completions');
        const sent = new Headers(init.headers);
        expect(sent.get('authorization')).toBe('Bearer k');
        expect(sent.get('cookie')).toBeNull();
        expect(new TextDecoder().decode(init.body)).toBe('{"model":"m"}');
    });
    it('lets the app list models with GET', async () => {
        const f = upstreamOk();
        const res = await ciProxy(new Request(SITE + '/api/ci/v1/models'), { fetch: f });
        expect(res.status).toBe(200);
    });
    it('is off in a public deployment', async () => {
        const f = upstreamOk();
        const res = await ciProxy(post('/api/ci/v1/chat/completions', '{}'), { off: true, fetch: f });
        expect(res.status).toBe(404);
        expect(f).not.toHaveBeenCalled();
    });
    it('refuses requests sent by another website', async () => {
        const f = upstreamOk();
        const res = await ciProxy(post('/api/ci/v1/chat/completions', '{}', { origin: 'https://evil.example' }), { fetch: f });
        expect(res.status).toBe(403);
        expect(f).not.toHaveBeenCalled();
    });
    it('refuses other paths and wrong methods', async () => {
        const f = upstreamOk();
        expect((await ciProxy(post('/api/ci/v1/files', '{}'), { fetch: f })).status).toBe(404);
        expect((await ciProxy(new Request(SITE + '/api/ci/v1/chat/completions'), { fetch: f })).status).toBe(405);
        expect(f).not.toHaveBeenCalled();
    });
    it('refuses a body that is too large, without calling the provider', async () => {
        const f = upstreamOk();
        const big = 'x'.repeat(MAX_BODY_BYTES + 1);
        expect((await ciProxy(post('/api/ci/v1/chat/completions', big), { fetch: f })).status).toBe(413);
        const stream = new ReadableStream({
            start(c) {
                for (let i = 0; i < 3; i++)
                    c.enqueue(new Uint8Array(MAX_BODY_BYTES / 2));
                c.close();
            },
        });
        const req = new Request(SITE + '/api/ci/v1/chat/completions', { method: 'POST', body: stream, headers: { origin: SITE }, duplex: 'half' });
        expect((await ciProxy(req, { fetch: f })).status).toBe(413);
        expect(f).not.toHaveBeenCalled();
    });
    it('tells same-site, other-site and opaque origins apart', () => {
        expect(fromOtherSite(new Request(SITE + '/x'))).toBe(false);
        expect(fromOtherSite(new Request(SITE + '/x', { headers: { origin: SITE } }))).toBe(false);
        expect(fromOtherSite(new Request(SITE + '/x', { headers: { origin: 'https://a.example' } }))).toBe(true);
        expect(fromOtherSite(new Request(SITE + '/x', { headers: { origin: 'null' } }))).toBe(true);
    });
});
