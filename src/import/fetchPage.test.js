import { afterEach, describe, expect, it, vi } from 'vitest';
import { DROPPED, NO_CONNECTION, fetchPage } from './web';
afterEach(() => vi.unstubAllGlobals());
describe('fetchPage says what went wrong', () => {
    it('when the connection drops halfway through the answer', async () => {
        vi.stubGlobal('fetch', async () => new Response('{"url":"https://x.test/","html":"<html><bo', { status: 200 }));
        await expect(fetchPage('https://x.test/')).rejects.toThrow(DROPPED);
    });
    it('when there is no connection at all', async () => {
        vi.stubGlobal('fetch', async () => {
            throw new TypeError('Load failed');
        });
        await expect(fetchPage('https://x.test/')).rejects.toThrow(NO_CONNECTION);
    });
    it("when the app's server fails without an answer", async () => {
        vi.stubGlobal('fetch', async () => new Response('<html>error</html>', { status: 503 }));
        await expect(fetchPage('https://x.test/')).rejects.toThrow(/answered 503/);
    });
    it("passes on the server's own reason", async () => {
        vi.stubGlobal('fetch', async () => new Response(JSON.stringify({ error: 'The site answered 429.' }), { status: 502 }));
        await expect(fetchPage('https://x.test/')).rejects.toThrow('The site answered 429.');
    });
});
