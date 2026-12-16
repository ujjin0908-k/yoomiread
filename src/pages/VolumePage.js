import { jsx as _jsx, jsxs as _jsxs } from "react/jsx-runtime";
import { usePictureUrl } from '../picture';
/**
 * The title page of a volume, above the first chapter of a volume in a book that holds them all in one file: the
 * volume's cover, its number, name and opening line.
 */
export function VolumeStart({ volume }) {
    const cover = usePictureUrl(volume.picture, `volume:${volume.label}:${volume.from}`);
    return (_jsxs("section", { className: "volume-start", "aria-label": `${volume.label}: ${volume.title}`, children: [cover && (_jsxs("figure", { className: "volume-cover", children: [_jsx("img", { src: cover, alt: `Cover of ${volume.label}: ${volume.title}` }), volume.credit && _jsx("figcaption", { children: volume.credit })] })), _jsx("p", { className: "volume-label", children: volume.label }), _jsx("h2", { className: "volume-title", children: volume.title }), volume.original && _jsx("p", { className: "volume-original", children: volume.original }), volume.quote && _jsxs("p", { className: "volume-quote", children: ["\u201C", volume.quote, "\u201D"] }), _jsx("span", { className: "volume-rule", "aria-hidden": "true", children: "\u2726" })] }));
}
/** The closing line after the last chapter of a volume. */
export function VolumeEnd({ volume }) {
    return (_jsxs("section", { className: "volume-end", "aria-label": `End of ${volume.label}`, children: [_jsx("span", { className: "volume-rule", "aria-hidden": "true", children: "\u2726" }), _jsxs("p", { className: "volume-label", children: ["End of ", volume.label] }), _jsx("p", { className: "volume-title", children: volume.title })] }));
}
