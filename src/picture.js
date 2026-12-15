import { useMemo } from 'react';
import { useObjectUrl } from './images';
export function isPicture(value) {
    return !!value && typeof value === 'object' && value.bytes instanceof ArrayBuffer && typeof value.type === 'string';
}
export async function toPicture(blob) {
    return { type: blob.type || 'image/jpeg', bytes: await blob.arrayBuffer() };
}
/** A Blob to show a picture. Pictures saved by older versions are still Blobs, and are passed through. */
export function pictureBlob(picture) {
    if (!picture)
        return undefined;
    if (picture instanceof Blob)
        return picture;
    return isPicture(picture) ? new Blob([picture.bytes], { type: picture.type }) : undefined;
}
/** The size in bytes of a picture (an old Blob or bytes), to tell one picture from another cheaply. */
export function pictureSize(picture) {
    return picture instanceof Blob ? picture.size : isPicture(picture) ? picture.bytes.byteLength : 0;
}
/** A picture address for showing a picture. With a `key` the address lasts across pages (see useObjectUrl). */
export function usePictureUrl(picture, key) {
    const blob = useMemo(() => pictureBlob(picture), [picture]);
    return useObjectUrl(blob, key);
}
/**
 * Turns an old Blob value into bytes. A Blob Safari can no longer read comes back empty: the record loses that
 * picture but can be saved again, instead of failing on every change.
 */
export async function asStored(value) {
    if (value === undefined || value === null)
        return undefined;
    if (isPicture(value))
        return value;
    if (value instanceof Blob) {
        try {
            return await toPicture(value);
        }
        catch {
            return undefined;
        }
    }
    return undefined;
}
