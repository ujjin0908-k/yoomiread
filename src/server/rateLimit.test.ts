import { describe, expect, it } from 'vitest';
import { connectionOf, ruleFor, RULES, tooOften } from './rateLimit';

const T = 1_800_000_000_000; // the start of a minute
const ask = (path: string, ip?: string) => new Request(`https://yoomiread.pages.dev${path}`, { headers: ip ? { 'cf-connecting-ip': ip } : {} });
const later: Promise<unknown>[] = [];
const waitUntil = (p: Promise<unknown>) => void later.push(p);

function fakeStore() {
  const kept = new Map<string, string>();
  return {
    kept,
    match: async (k: RequestInfo | URL) => (kept.has(String(k)) ? new Response(kept.get(String(k))) : undefined),
    put: async (k: RequestInfo | URL, r: Response) => void kept.set(String(k), await r.text()),
  };
}

describe('rate limits', () => {
  it('gives each path its rule', () => {
    expect(ruleFor('/api/fetch')).toBe(RULES.pages);
    expect(ruleFor('/api/ai/chat')).toBe(RULES.ai);
    expect(ruleFor('/api/ci/v1/chat/completions')).toBe(RULES.ai);
    expect(ruleFor('/api/account/delete')).toBe(RULES.account);
    for (const p of ['/api/ai/models', '/api/ai/usage', '/api/ci/v1/models', '/api/nothing']) expect(ruleFor(p)).toBe(RULES.other);
  });

  it('counts requests sent at the same moment, and says when to come back', async () => {
    const all = await Promise.all(Array.from({ length: 65 }, () => tooOften(ask('/api/ai/chat', '1.1.1.1'), { waitUntil, now: T + 15_000 })));
    const refused = all.filter((r) => r !== undefined);
    expect(refused).toHaveLength(5);
    expect(refused[0].status).toBe(429);
    expect(refused[0].headers.get('retry-after')).toBe('45');
    expect(((await refused[0].json()) as { error: string }).error).toContain('45 seconds');
  });

  it('starts again the next minute, and counts other people and other paths apart', async () => {
    const go = (path: string, ip: string, now: number) => tooOften(ask(path, ip), { waitUntil, now });
    for (let i = 0; i < 5; i++) expect(await go('/api/account/delete', '2.2.2.2', T)).toBeUndefined();
    expect((await go('/api/account/delete', '2.2.2.2', T))?.status).toBe(429);
    expect(await go('/api/account/delete', '3.3.3.3', T)).toBeUndefined();
    expect(await go('/api/ai/chat', '2.2.2.2', T)).toBeUndefined();
    expect(await go('/api/account/delete', '2.2.2.2', T + 60_000)).toBeUndefined();
  });

  it('counts what another copy of the server already saw', async () => {
    const store = fakeStore();
    await tooOften(ask('/api/account/delete', '4.4.4.4'), { store, waitUntil, now: T });
    await Promise.all(later);
    const [address] = store.kept.keys();
    expect(store.kept.get(address)).toBe('1');
    store.kept.set(address, '5');
    expect((await tooOften(ask('/api/account/delete', '4.4.4.4'), { store, waitUntil, now: T }))?.status).toBe(429);
  });

  it('lets the request through when counting fails or there is nothing to count by', async () => {
    const broken = { match: () => Promise.reject(new Error('x')), put: () => Promise.reject(new Error('x')) };
    expect(await tooOften(ask('/api/fetch', '5.5.5.5'), { store: broken, waitUntil, now: T })).toBeUndefined();
    await Promise.all(later);
    for (let i = 0; i < 10; i++) expect(await tooOften(ask('/api/account/delete'), { waitUntil, now: T })).toBeUndefined();
  });

  it('counts one home once, whatever its IPv6 address', () => {
    expect(connectionOf('2001:db8:1:2:aaaa::1')).toBe('2001:db8:1:2');
    expect(connectionOf('2001:0DB8:0001:0002:9:8:7:6')).toBe('2001:db8:1:2');
    expect(connectionOf('2001:db8::1')).toBe('2001:db8:0:0');
    expect(connectionOf('9.8.7.6')).toBe('9.8.7.6');
  });
});
