import { describe, expect, it } from 'vitest';
import { later, readyOrTimeout } from './later';

const Page = () => null;

describe('pages fetched later', () => {
  it('is fetched once and then ready', async () => {
    let times = 0;
    const p = later(async () => (times++, Page));
    expect(p.ready()).toBe(false);
    await Promise.all([p.prepare(), p.prepare()]);
    expect(p.ready()).toBe(true);
    expect(times).toBe(1);
  });
  it('can be tried again after a failure', async () => {
    let times = 0;
    const p = later(async () => {
      if (!times++) throw new Error('offline');
      return Page;
    });
    await expect(p.prepare()).rejects.toThrow('could not be fetched');
    await p.prepare();
    expect(p.ready()).toBe(true);
  });
  it('does not hold a page change up for long', async () => {
    const p = later(() => new Promise<typeof Page>(() => {}));
    await readyOrTimeout(p, 10);
    expect(p.ready()).toBe(false);
  });
});
