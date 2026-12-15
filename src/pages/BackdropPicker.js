import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { DEFAULT_COVER, saveBookBackdrop } from '../backdrop';
import { shrinkImage } from '../images';
import { toPicture, usePictureUrl } from '../picture';
import { useState } from 'react';
/** This book's reading background: a picture of your own behind the pages, under the page colour. */
export function BackdropPicker({ book }) {
    const backdrop = book.backdrop;
    const url = usePictureUrl(backdrop?.picture, `backdrop-${book.id}`);
    const [busy, setBusy] = useState(false);
    return (_jsxs("div", { className: "backdrop-pick", children: [_jsx("span", { className: "backdrop-title", children: "Background for this book" }), url && (_jsxs("div", { className: "backdrop-preview", style: { backgroundImage: `url(${url})` }, children: [_jsx("span", { style: { opacity: backdrop.cover } }), _jsx("p", { children: "How a page looks over it." })] })), _jsxs("div", { className: "row", children: [_jsxs("label", { className: "btn", children: [busy ? 'Saving…' : backdrop ? 'Change picture' : 'Choose a picture', _jsx("input", { type: "file", accept: "image/*", hidden: true, onChange: async (e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (!f)
                                        return;
                                    setBusy(true);
                                    try {
                                        await saveBookBackdrop(book.id, { picture: await toPicture(await shrinkImage(f, 1800)), cover: backdrop?.cover ?? DEFAULT_COVER });
                                    }
                                    finally {
                                        setBusy(false);
                                    }
                                } })] }), backdrop && (_jsx("button", { type: "button", className: "btn ghost", onClick: () => void saveBookBackdrop(book.id, undefined), children: "Remove" }))] }), backdrop && (_jsxs("label", { children: ["Picture strength", _jsx("input", { type: "range", min: 0.5, max: 0.95, step: 0.05, value: 1.45 - backdrop.cover, onChange: (e) => void saveBookBackdrop(book.id, { ...backdrop, cover: Math.round((1.45 - Number(e.target.value)) * 100) / 100 }) })] }))] }));
}
