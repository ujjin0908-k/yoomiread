import { later, type LaterPage } from './later';

/** Every page but the first ones (Welcome, Tour, Home, Library), each in a file of its own. */
export const BookPage = later(() => import('./pages/BookPage').then((m) => m.BookPage));
export const ChapterPage = later(() => import('./pages/ChapterPage').then((m) => m.ChapterPage));
export const CharacterPage = later(() => import('./pages/Character').then((m) => m.CharacterPage));
export const GlossaryPage = later(() => import('./pages/Glossary').then((m) => m.GlossaryPage));
export const BookQuotesPage = later(() => import('./pages/Quotes').then((m) => m.BookQuotesPage));
export const QuoteCard = later(() => import('./pages/Quotes').then((m) => m.QuoteCard));
export const Ask = later(() => import('./pages/Ask').then((m) => m.Ask));
export const WrappedPage = later(() => import('./pages/Wrapped').then((m) => m.WrappedPage));
export const TheoriesPage = later(() => import('./pages/Theories').then((m) => m.TheoriesPage));
export const Friends = later(() => import('./pages/Friends').then((m) => m.Friends));
export const FriendLinkPage = later(() => import('./pages/Friends').then((m) => m.FriendLinkPage));
export const Settings = later(() => import('./pages/Settings').then((m) => m.Settings));
export const Stats = later(() => import('./pages/Stats').then((m) => m.Stats));
export const WorldPage = later(() => import('./pages/World').then((m) => m.WorldPage));
export const JoinPage = later(() => import('./buddy/JoinPage').then((m) => m.JoinPage));

const BY_ROUTE: Record<string, LaterPage> = {
  book: BookPage,
  chapter: ChapterPage,
  character: CharacterPage,
  glossary: GlossaryPage,
  quote: QuoteCard,
  ask: Ask,
  wrapped: WrappedPage,
  theories: TheoriesPage,
  friends: Friends,
  friend: FriendLinkPage,
  settings: Settings,
  stats: Stats,
  world: WorldPage,
  join: JoinPage,
};

/** The page a route needs, when its code is not here yet. `#/quotes` alone is the Library. */
export function pageToFetch([route = '', id]: string[]): LaterPage | undefined {
  const page = route === 'quotes' && id ? BookQuotesPage : BY_ROUTE[route];
  return page && !page.ready() ? page : undefined;
}

/** Fetches every page while nothing else is happening, the ones opened most first, so later taps never wait. */
export async function fetchAllPages(): Promise<void> {
  for (const page of [BookPage, ChapterPage, Stats, Ask, Friends, GlossaryPage, CharacterPage, WorldPage, Settings, BookQuotesPage, QuoteCard, TheoriesPage, FriendLinkPage, WrappedPage, JoinPage]) {
    await page.prepare().catch(() => {});
  }
}
