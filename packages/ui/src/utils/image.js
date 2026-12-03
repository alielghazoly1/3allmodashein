import { UPLOAD_LIMITS, formatBytes } from '@3allmoda/shared';

const SMALL_ENOUGH_BYTES = 350 * 1024;

const canvasToBlob = (canvas, type, quality) => new Promise((resolve) => canvas.toBlob(resolve, type, quality));

/**
 * Makes photos small in the browser before uploading:
 * longest side ≤ 1600px, WebP (or JPEG where WebP isn't available) at 82%.
 * A 6 MB phone photo becomes ~200–400 KB → fast on mobile data and light on Cloudinary,
 * while receipts stay sharp enough to read every number.
 * Anything the browser cannot decode (e.g. HEIC on Chrome) is sent as-is — the server shrinks it.
 */
export async function compressImage(file, { maxDimension = UPLOAD_LIMITS.maxStoredDimension, quality = 0.82 } = {}) {
  const isImage = file?.type?.startsWith('image/') || /\.(jpe?g|png|webp|avif)$/i.test(file?.name ?? '');
  if (!isImage || /hei[cf]/i.test(file.type) || /\.hei[cf]$/i.test(file.name)) return file;

  try {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const longest = Math.max(bitmap.width, bitmap.height);
    if (longest <= maxDimension && file.size <= SMALL_ENOUGH_BYTES) {
      bitmap.close?.();
      return file; // already small — keep the original quality
    }

    const scale = Math.min(1, maxDimension / longest);
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const context = canvas.getContext('2d');
    context.fillStyle = '#fff'; // transparent PNG screenshots → white, not black
    context.fillRect(0, 0, canvas.width, canvas.height);
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();

    let blob = await canvasToBlob(canvas, 'image/webp', quality);
    if (blob?.type !== 'image/webp') blob = await canvasToBlob(canvas, 'image/jpeg', quality);
    if (!blob || blob.size >= file.size) return file;

    const extension = blob.type === 'image/webp' ? 'webp' : 'jpg';
    return new File([blob], `${file.name.replace(/\.[^.]+$/, '') || 'image'}.${extension}`, { type: blob.type, lastModified: Date.now() });
  } catch {
    return file;
  }
}

/**
 * Compresses, then makes sure the photo fits the upload limit.
 * Throws an Error with a message the customer understands.
 */
export async function prepareImage(file) {
  const ready = await compressImage(file);
  if (ready.size > UPLOAD_LIMITS.maxImageBytes) {
    throw new Error(
      `الصورة لسه كبيرة (${formatBytes(ready.size)}) حتى بعد الضغط — خد سكرين شوت أو اختار صورة أصغر من ${UPLOAD_LIMITS.maxImageSizeMB} ميجا`,
    );
  }
  return ready;
}

/** Several photos at once (same rules as prepareImage). */
export const prepareImages = (files) => Promise.all(files.map(prepareImage));
