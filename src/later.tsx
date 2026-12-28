import { useEffect, useState, type ComponentType } from 'react';

/** A page whose code is fetched when it is first needed, instead of with the first screen. */
export interface LaterPage {
  ready(): boolean;
  prepare(): Promise<void>;
}

/**
 * Wraps a page so its code is a file of its own. The router prepares it before the page change (src/hooks.ts), so it is
 * normally drawn at once; opened cold, it waits empty for a moment. If the code cannot be fetched, the crash screen says
 * so and offers to load again.
 */
export function later<P extends object>(load: () => Promise<ComponentType<P>>): ComponentType<P> & LaterPage {
  let Page: ComponentType<P> | undefined;
  let loading: Promise<void> | undefined;
  const prepare = () =>
    (loading ??= load().then(
      (c) => {
        Page = c;
      },
      () => {
        loading = undefined;
        throw new Error('This page could not be fetched. Check your internet, then load again.');
      },
    ));
  function Later(props: P) {
    const [, redraw] = useState(0);
    const [error, setError] = useState<Error>();
    useEffect(() => {
      if (Page) return;
      let live = true;
      prepare().then(
        () => live && redraw(1),
        (e: Error) => live && setError(e),
      );
      return () => {
        live = false;
      };
    }, []);
    if (error) throw error;
    return Page ? <Page {...props} /> : null;
  }
  return Object.assign(Later, { ready: () => !!Page, prepare });
}

/** Waits for a page's code, but not longer than `ms`: a tap must never seem to do nothing. */
export function readyOrTimeout(page: LaterPage, ms = 400): Promise<void> {
  return Promise.race([page.prepare().catch(() => {}), new Promise<void>((r) => setTimeout(r, ms))]);
}
