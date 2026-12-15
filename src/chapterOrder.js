import { useEffect, useState } from 'react';
const key = (bookId) => `yoomiread.order.${bookId}`;
const listeners = new Set();
function read(bookId) {
    try {
        return localStorage.getItem(key(bookId)) === 'end' ? 'end' : 'start';
    }
    catch {
        return 'start';
    }
}
export function useChapterOrder(bookId) {
    const [order, setOrder] = useState(() => (bookId ? read(bookId) : 'start'));
    useEffect(() => {
        if (!bookId)
            return;
        setOrder(read(bookId));
        const update = () => setOrder(read(bookId));
        listeners.add(update);
        return () => void listeners.delete(update);
    }, [bookId]);
    return [
        order,
        (o) => {
            if (!bookId)
                return;
            try {
                localStorage.setItem(key(bookId), o);
            }
            catch {
                // Private mode: the choice lasts for this visit.
            }
            setOrder(o);
            listeners.forEach((l) => l());
        },
    ];
}
/** The list in the chosen order (a copy; the original stays start to end). */
export function inOrder(list, order) {
    return order === 'end' ? [...list].reverse() : list;
}
