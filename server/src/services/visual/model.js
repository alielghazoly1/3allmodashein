import { createHash } from 'node:crypto';
import { mkdir, readFile, rename, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The model that makes a photo's fingerprint: Marqo-FashionCLIP — trained on clothes, Apache-2.0 — its image half,
 * 4-bit (~81 MB). It runs on our server: nothing is downloaded on the team's phones.
 * On Vercel it is put next to the code before the build (scripts/fetch-visual-model.mjs); anywhere else it is fetched
 * once, the first time it is needed. Either way: one exact version, used only if its SHA-256 is the one written here.
 * Measured on 586 products (one catalogue photo each) with rough photos of the same pieces: the right product is in the
 * first 5 results 88% of the time and in the first 12, 95%. Small models (under 25 MB) found it in the first 5 about 30%.
 */
export const MODEL = Object.freeze({
  url: 'https://huggingface.co/Marqo/marqo-fashionCLIP/resolve/44f4c655124ed71e90cbf528d82f508d69d8a81b/onnx/vision_model_q4.onnx',
  bytes: 80_900_704,
  sha256: '047e48d824a4f12c0b0651a703341ec8a2468bf4ceb214fc15cbe042ae96dd96',
  size: 224,
  mean: [0.48145466, 0.4578275, 0.40821073],
  std: [0.26862954, 0.26130258, 0.27577711],
});

const NAME = `fashion-clip-${MODEL.sha256.slice(0, 12)}.onnx`;
/** Next to the code (put there before the build; git-ignored) — or a temporary folder where the code is read-only. */
const FOLDERS = [fileURLToPath(new URL('../../../vision-model', import.meta.url)), path.join(tmpdir(), '3allmoda-vision-model')];

async function download(folder) {
  await mkdir(folder, { recursive: true }); // read-only: throws before anything is downloaded
  const partial = path.join(folder, `${NAME}.${process.pid}`);
  await writeFile(partial, '');
  try {
    const response = await fetch(MODEL.url, { signal: AbortSignal.timeout(120_000) });
    if (!response.ok) throw new Error(`The photo-search model could not be downloaded (${response.status})`);
    const bytes = Buffer.from(await response.arrayBuffer());
    if (createHash('sha256').update(bytes).digest('hex') !== MODEL.sha256) throw new Error('The photo-search model is not the expected file');
    await writeFile(partial, bytes);
    await rename(partial, path.join(folder, NAME)); // complete or not there at all
    return bytes;
  } catch (err) {
    await rm(partial, { force: true });
    throw err;
  }
}

/** The model's file as bytes, downloaded if it isn't here yet. */
export async function modelBytes() {
  for (const folder of FOLDERS) {
    const file = path.join(folder, NAME);
    const found = await stat(file).catch(() => null);
    if (found?.size === MODEL.bytes) return readFile(file);
  }
  return download(FOLDERS[0]).catch((err) => {
    if (!['EROFS', 'EACCES', 'EPERM', 'ENOENT'].includes(err.code)) throw err;
    return download(FOLDERS[1]);
  });
}
