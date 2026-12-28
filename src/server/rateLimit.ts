/**
 * How often one connection may call the app's server, per minute (runs in functions/api/_middleware.ts, never in the app).
 *
 * Cloudflare's own rate limit rules need a domain of our own; on yoomiread.pages.dev the server counts by itself. Counts
 * are kept in this server copy's memory and in Cloudflare's cache for that location, so other copies nearby see them.
 * That makes the limit approximate: it stops one connection hammering the server, not an attack from many places. Money
 * is guarded separately and exactly by the AI spending limits (aiGateway.ts). If counting fails, the request goes through.
 */

export interface Rule {
  name: string;
  /** Requests per minute from one connection. */
  limit: number;
}

/** Above what the app itself can ask for: an import reads at most about 85 pages a minute, and three chapters translate at once. */
export const RULES = {
  pages: { name: 'pages', limit: 120 },
  ai: { name: 'ai', limit: 60 },
  account: { name: 'account', limit: 5 },
  other: { name: 'other', limit: 30 },
} satisfies Record<string, Rule>;

export function ruleFor(pathname: string): Rule {
  if (pathname === '/api/fetch') return RULES.pages;
  if (pathname === '/api/ai/chat' || /^\/api\/ci\/v1\/(chat\/completions|messages)$/.test(pathname)) return RULES.ai;
  if (pathname.startsWith('/api/account/')) return RULES.account;
  return RULES.other;
}

/** One home has one IPv4 address but a whole /64 of IPv6 ones, so those count as one connection. */
export function connectionOf(ip: string): string {
  if (!ip.includes(':') || ip.includes('.')) return ip;
  const [head, tail] = ip.toLowerCase().split('::');
  const left = head ? head.split(':') : [];
  const right = tail ? tail.split(':') : [];
  const all = tail === undefined ? left : [...left, ...Array<string>(Math.max(0, 8 - left.length - right.length)).fill('0'), ...right];
  return all.slice(0, 4).map((p) => p.replace(/^0+(?=.)/, '')).join(':');
}

const WINDOW_S = 60;
const MAX_KEPT = 5_000;
type Store = Pick<Cache, 'match' | 'put'>;

const counts = new Map<string, { window: number; n: number }>();

async function countIn(store: Store, address: string): Promise<number> {
  try {
    const n = Number(await (await store.match(address))?.text());
    return Number.isFinite(n) ? n : 0;
  } catch {
    return 0;
  }
}

/** The refusal when this connection has used up its minute, otherwise undefined (carry on). */
export async function tooOften(
  request: Request,
  { store, waitUntil, now = Date.now() }: { store?: Store; waitUntil: (p: Promise<unknown>) => void; now?: number },
): Promise<Response | undefined> {
  // Set by Cloudflare itself; a caller cannot choose it. Absent when run elsewhere: nothing to count by.
  const ip = request.headers.get('cf-connecting-ip');
  if (!ip) return undefined;
  const rule = ruleFor(new URL(request.url).pathname);
  const seconds = Math.floor(now / 1000);
  const window = Math.floor(seconds / WINDOW_S);
  const key = `${rule.name}/${encodeURIComponent(connectionOf(ip))}`;
  const address = `https://rate-limit.yoomiread.invalid/${key}/${window}`;

  // This copy's own count goes up before anything is waited for, so requests sent at the same moment all count.
  let mine = counts.get(key);
  if (mine?.window !== window) {
    if (counts.size >= MAX_KEPT) for (const [k, c] of counts) if (c.window !== window || counts.size >= MAX_KEPT) counts.delete(k);
    counts.set(key, (mine = { window, n: 0 }));
  }
  mine.n++;
  if (mine.n <= rule.limit && store) {
    const shared = await countIn(store, address);
    mine.n = Math.max(mine.n, shared + 1);
    const n = mine.n;
    waitUntil(store.put(address, new Response(String(n), { headers: { 'cache-control': `max-age=${WINDOW_S}` } })).catch(() => undefined));
  }
  if (mine.n <= rule.limit) return undefined;

  const wait = WINDOW_S - (seconds % WINDOW_S);
  return new Response(JSON.stringify({ error: `Too many requests at once. Try again in ${wait === 1 ? 'a second' : `${wait} seconds`}.` }), {
    status: 429,
    headers: { 'content-type': 'application/json', 'retry-after': String(wait), 'cache-control': 'no-store' },
  });
}
