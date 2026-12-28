import { useEffect, useState, type RefCallback } from 'react';

/**
 * Whether an element is on screen or close to it (within `margin` px above or below).
 * Long lists of pictures use it so that only the pictures near the screen are decoded: a phone that decodes
 * every picture of a big guide at once (100+ pictures of 1600 px) runs out of memory and the page crashes.
 * Inside the World's own scrolling area the margin is counted from that area, not from the screen.
 * Without IntersectionObserver (old browsers, tests) everything counts as near.
 */
export function useNearScreen<T extends Element>(margin = 800): [RefCallback<T>, boolean] {
  const [el, setEl] = useState<T | null>(null);
  const [near, setNear] = useState(typeof IntersectionObserver === 'undefined');
  useEffect(() => {
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const watch = new IntersectionObserver((seen) => setNear(seen.some((s) => s.isIntersecting)), { root: el.closest('.world-scroll'), rootMargin: `${margin}px 0px` });
    watch.observe(el);
    return () => watch.disconnect();
  }, [el, margin]);
  return [setEl, near];
}
