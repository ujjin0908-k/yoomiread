/** How long a server that said "too many requests" (429) asks to wait, in ms: never more than about a minute. */
export function retryAfterMs(res: Response): number | undefined {
  if (res.status !== 429) return undefined;
  const seconds = Number(res.headers.get('retry-after') ?? NaN);
  return Number.isFinite(seconds) && seconds > 0 ? Math.min(seconds, 65) * 1000 + 250 : undefined;
}
