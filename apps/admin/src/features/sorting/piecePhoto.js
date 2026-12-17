import { VISUAL } from '@3allmoda/shared';

/**
 * A photo to search with, made small on the device before it is sent (tens of KB: quick on any network):
 *   { file, preview } — preview is a data address, so there is nothing to clean up after it.
 * `square`: only its middle, as the camera shows it. Drawn at once — the picture is the moment the button was pressed.
 */
export async function toPiece(source, { square = false } = {}) {
  const width = source.videoWidth || source.width;
  const height = source.videoHeight || source.height;
  const side = Math.min(width, height);
  const [w, h] = square ? [side, side] : [width, height];
  const scale = Math.min(1, VISUAL.searchSide / Math.min(w, h));
  const canvas = Object.assign(document.createElement('canvas'), { width: Math.round(w * scale), height: Math.round(h * scale) });
  const context = canvas.getContext('2d');
  context.fillStyle = '#fff';
  context.fillRect(0, 0, canvas.width, canvas.height);
  context.drawImage(source, (width - w) / 2, (height - h) / 2, w, h, 0, 0, canvas.width, canvas.height);
  const preview = canvas.toDataURL('image/jpeg', 0.6);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', 0.88));
  if (!blob) throw new Error('photo');
  return { file: new File([blob], 'piece.jpg', { type: 'image/jpeg' }), preview };
}

/** A photo chosen from the device. Throws when the browser can't open it. */
export async function fileToPiece(file) {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
  try {
    return await toPiece(bitmap);
  } finally {
    bitmap.close();
  }
}
