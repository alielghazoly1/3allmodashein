/**
 * Puts the photo-search model next to the server's code, before Vercel packs the functions ("installCommand" in
 * vercel.json). If it can't be downloaded now, the deployment goes on: the function fetches it itself when needed.
 */
import { modelBytes } from '../server/src/services/visual/model.js';

for (let attempt = 1; attempt <= 3; attempt += 1) {
  try {
    const { length } = await modelBytes();
    console.log(`✓ photo-search model ready (${Math.round(length / 1e6)} MB)`);
    break;
  } catch (err) {
    console.warn(`photo-search model, attempt ${attempt}: ${err.message}`);
  }
}
