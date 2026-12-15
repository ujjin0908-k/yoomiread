import { jsx as _jsx } from "react/jsx-runtime";
import { useRoute } from './hooks';
import { JoinPage } from './buddy/JoinPage';
import { BookPage } from './pages/BookPage';
import { ChapterPage } from './pages/ChapterPage';
import { CharacterPage } from './pages/Character';
import { GlossaryPage } from './pages/Glossary';
import { Home } from './pages/Home';
import { Library } from './pages/Library';
import { BookQuotesPage, QuoteCard } from './pages/Quotes';
import { Ask } from './pages/Ask';
import { WrappedPage } from './pages/Wrapped';
import { TheoriesPage } from './pages/Theories';
import { FriendLinkPage, Friends } from './pages/Friends';
import { Settings } from './pages/Settings';
import { Stats } from './pages/Stats';
import { Welcome } from './pages/Welcome';
import { showTour, Tour } from './pages/Tour';
import { WorldPage } from './pages/World';
import { useEffect, useState } from 'react';
import { rememberAhead } from './hooks';
import { aiSpent, allBooks, allChapters, allQuotes, statsInput } from './queries';
import { animatePage, markIntent } from './motion';
export function App() {
    const [page, id, sub] = useRoute();
    // The first page shows every time the app is opened, then the app opens as usual.
    const [welcomed, setWelcomed] = useState(false);
    // The tour, once, for someone new (see showTour), or again when asked for in Settings.
    const [touring, setTouring] = useState('check');
    const [addOwn, setAddOwn] = useState(false);
    useEffect(() => {
        void (async () => {
            setTouring((await showTour()) ? 'show' : 'no');
        })();
    }, []);
    // A head start for the tabs: their data is read once while nothing else is happening, so each opens complete.
    useEffect(() => {
        const idle = typeof window.requestIdleCallback === 'function';
        const later = (fn) => (idle ? window.requestIdleCallback(fn, { timeout: 3000 }) : window.setTimeout(fn, 1500));
        const id = later(() => {
            void (async () => {
                await rememberAhead('books', allBooks);
                await rememberAhead('chapters', allChapters);
                await rememberAhead('stats-input', statsInput);
                await rememberAhead('spent', aiSpent);
                await rememberAhead('quotes', allQuotes);
            })();
        });
        return () => (idle ? window.cancelIdleCallback(id) : window.clearTimeout(id));
    }, []);
    if (page === 'book' && id)
        return _jsx(BookPage, { id: id, sub: sub }, id);
    if (page === 'chapter' && id)
        return _jsx(ChapterPage, { id: id }, id);
    if (page === 'quote' && id)
        return _jsx(QuoteCard, { id: id });
    if (page === 'quotes' && id)
        return _jsx(BookQuotesPage, { bookId: id }, id);
    if (page === 'glossary' && id)
        return _jsx(GlossaryPage, { bookId: id }, id);
    if (page === 'character' && id)
        return _jsx(CharacterPage, { id: id }, id);
    if (page === 'world' && id)
        return _jsx(WorldPage, { bookId: id, tab: sub }, id);
    if (page === 'join' && id)
        return _jsx(JoinPage, { code: id });
    if (page === 'library')
        return _jsx(Library, {});
    if (page === 'ask')
        return _jsx(Ask, {});
    // The old Quotes tab: quotes are on each book's page now.
    if (page === 'quotes')
        return _jsx(Library, {});
    if (page === 'stats')
        return _jsx(Stats, {});
    if (page === 'friends')
        return _jsx(Friends, {});
    if (page === 'friend' && id)
        return _jsx(FriendLinkPage, { code: id }, id);
    if (page === 'wrapped')
        return _jsx(WrappedPage, { id: id }, id);
    if (page === 'theories' && id)
        return _jsx(TheoriesPage, { bookId: id, chapterId: sub }, id);
    if (page === 'settings')
        return _jsx(Settings, {});
    if (!welcomed) {
        return (_jsx(Welcome, { onStart: () => {
                markIntent();
                animatePage('open', () => setWelcomed(true));
            } }));
    }
    if (touring === 'show') {
        return (_jsx(Tour, { onDone: (own) => {
                setAddOwn(!!own);
                setTouring('no');
            } }));
    }
    return _jsx(Home, { openAdd: addOwn });
}
