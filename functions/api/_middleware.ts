// Cloudflare Pages: runs before every /api/ route and slows down anyone who asks too often (src/server/rateLimit.ts).
import { tooOften } from '../../src/server/rateLimit';

interface Context {
  request: Request;
  next: () => Promise<Response>;
  waitUntil: (p: Promise<unknown>) => void;
}

export const onRequest = async ({ request, next, waitUntil }: Context): Promise<Response> => {
  const store = (globalThis as { caches?: { default?: Cache } }).caches?.default;
  return (await tooOften(request, { store, waitUntil })) ?? next();
};
