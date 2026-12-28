import { useRef, type ReactNode } from 'react';
import { useNearScreen } from './nearScreen';

/** How many rows are drawn together. */
export const CHUNK = 40;

/** Splits a list into pieces of at most `size`. */
export function chunksOf<T>(items: T[], size = CHUNK): T[][] {
  const out: T[][] = [];
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size));
  return out;
}

/**
 * The rows of a long list (<li> elements), drawn a piece at a time as the screen comes near: a book of 1,400 chapters
 * opened slowly because every row was drawn at once. A piece not drawn yet holds its place with an empty row of about
 * the same height (`rowHeight` per row); once drawn it stays, so nothing jumps on the way back up.
 */
export function InChunks<T>({ items, rowHeight, children }: { items: T[]; rowHeight: number; children: (item: T) => ReactNode }) {
  return (
    <>
      {chunksOf(items).map((rows, i) => (
        <Chunk key={i} first={i === 0} height={rows.length * rowHeight}>
          {() => rows.map(children)}
        </Chunk>
      ))}
    </>
  );
}

function Chunk({ first, height, children }: { first: boolean; height: number; children: () => ReactNode }) {
  const [slot, near] = useNearScreen<HTMLLIElement>(1500);
  const drawn = useRef(first);
  if (near) drawn.current = true;
  return drawn.current ? <>{children()}</> : <li ref={slot} className="chunk-gap" aria-hidden="true" style={{ height }} />;
}
