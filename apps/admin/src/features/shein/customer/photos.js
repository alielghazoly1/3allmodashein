import { sheinImage } from '@3allmoda/shared';

/**
 * The widths asked of SHEIN for a product photo — it serves any width up to the original's (about 1340 px). Measured
 * on 2026-12-14: 39 KB at 405 px, 95 KB at 750, 152 KB at 1080 (the full photo: 930 KB). The phone takes the one its
 * screen needs: a normal phone 750, a sharp one 1080, a computer the column's width.
 */
const WIDTHS = [405, 750, 1080];
const LARGEST = 1340;

/** How wide a photo is shown: the phone's width, or the customers' column (max-w-md) on a computer. */
export const PHOTO_SIZES = '(min-width: 480px) 448px, 100vw';

/** srcSet of a SHEIN photo (undefined for a photo from anywhere else: then only `src` is used). */
export function photoSrcSet(url) {
  if (sheinImage(url, WIDTHS[0]) === url) return undefined;
  return WIDTHS.map((width) => `${sheinImage(url, width)} ${width}w`).join(', ');
}

/** A photo for the full-screen viewer: the largest SHEIN has, with a small one shown blurred while it comes. */
export const viewerPhoto = (url) => ({ url: sheinImage(url, LARGEST), thumbUrl: sheinImage(url, WIDTHS[0]) });

/** The photo itself (`src`: what a browser without srcSet loads). */
export const photoSrc = (url) => sheinImage(url, 750);
