import { createHash } from 'node:crypto';

/**
 * How the dashboard names a photo the customer sent with an order (never its storage id): stable as long as the photo
 * is in the order — used to tie a photo to the SHEIN link of the product it shows.
 */
export const imageRef = (attachment) => createHash('sha256').update(String(attachment.publicId)).digest('base64url').slice(0, 16);
