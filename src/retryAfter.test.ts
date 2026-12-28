import { afterEach, describe, expect, it, vi } from 'vitest';
import { fetchPage, SlowDown } from './import/web';
import { retryAfterMs } from './retryAfter';
import { chat } from './translate/api';
import { EMPTY_SETTINGS } from './translate/run';

const busy = (after?: string) => new Response('{"error":"Too many requests at once. Try again in 20 seconds."}', { status: 429, headers: after ? { 'retry-after': after } : {} });
afterEach(() => vi.unstubAllGlobals());

describe('being asked to slow down', () => {
  it('reads the wait, within a minute or so', () => {
    expect(retryAfterMs(busy('20'))).toBe(20_250);
    expect(retryAfterMs(busy('9999'))).toBe(65_250);
    expect(retryAfterMs(busy())).toBeUndefined();
    expect(retryAfterMs(new Response('', { headers: { 'retry-after': '5' } }))).toBeUndefined();
  });
  it('tells the chapter import how long to wait', async () => {
    vi.stubGlobal('fetch', async () => busy('20'));
    const e = await fetchPage('https://a.b/c').catch((x: unknown) => x);
    expect(e).toBeInstanceOf(SlowDown);
    expect((e as SlowDown).waitMs).toBe(20_250);
  });
  it('makes a translation wait that long, then carry on', async () => {
    let n = 0;
    vi.stubGlobal('fetch', async () => (n++ ? new Response('data: {"choices":[{"delta":{"content":"Hi"}}]}\n\ndata: [DONE]\n\n') : busy('20')));
    const waits: number[] = [];
    const r = await chat({ ...EMPTY_SETTINGS, mode: 'own', baseUrl: 'https://x.y/v1', apiKey: 'k' }, 'm', [{ role: 'user', content: 'q' }], undefined, undefined, async (ms) => void waits.push(ms));
    expect(r.text).toBe('Hi');
    expect(waits).toEqual([20_250]);
  });
});
