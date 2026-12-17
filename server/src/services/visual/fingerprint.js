import { availableParallelism } from 'node:os';
import { MODEL, modelBytes } from './model.js';

/**
 * A photo → its fingerprint: vectors of shared VISUAL.dims signed bytes, one after the other.
 *   piece — the piece in hand: the middle of the photo and a closer look, as one vector; of a tall one (a screenshot):
 *           its top and its middle (the bottom of a shop's page is the same on every product)
 *   photo — a customer's photo: its middle square; a tall one: its top, middle and bottom
 * onnxruntime and sharp are loaded on first use only: on Vercel just one function carries them (api/visual.js).
 */

/** A photo this much longer than wide is read in parts. */
const TALL = 1.4;

/** The squares of a photo to read — { squares: [{ left, top, side }], merge } (merge: their average is one vector). */
export function cropsOf(width, height, mode) {
  const side = Math.min(width, height);
  const at = (position, size = side) => ({
    left: Math.round((width - size) * (width > height ? position : 0.5)),
    top: Math.round((height - size) * (width > height ? 0.5 : position)),
    side: size,
  });
  const tall = height / width > TALL;
  if (mode === 'piece') return tall ? { squares: [at(0), at(0.5)], merge: false } : { squares: [at(0.5), at(0.5, Math.round(side * 0.72))], merge: true };
  return { squares: Math.max(width, height) / side > TALL ? [at(0), at(0.5), at(1)] : [at(0.5)], merge: false };
}

const unit = (vector) => {
  const length = Math.hypot(...vector) || 1;
  return vector.map((value) => value / length);
};
const average = (vectors) => unit(vectors.map(unit).reduce((sum, vector) => sum.map((value, i) => value + vector[i])));

/** Only the direction of a vector matters: kept as signed bytes. */
function pack(vectors) {
  return Buffer.concat(
    vectors.map((vector) => {
      const top = Math.max(...vector.map(Math.abs)) || 1;
      return Buffer.from(Int8Array.from(vector, (value) => Math.round((value / top) * 127)).buffer);
    }),
  );
}

/* ───────────── the model: one photo at a time, the piece in hand before everything else ───────────── */

let engine;
async function load() {
  const [{ InferenceSession, Tensor }, bytes] = await Promise.all([import('onnxruntime-node').then((module) => module.default ?? module), modelBytes()]);
  const session = await InferenceSession.create(bytes, { intraOpNumThreads: Math.min(4, availableParallelism()), logSeverityLevel: 3 });
  const read = async (input) => {
    const { image_embeds: output } = await session.run({ pixel_values: new Tensor('float32', input, [1, 3, MODEL.size, MODEL.size]) });
    return Array.from(output.data);
  };
  await read(new Float32Array(3 * MODEL.size * MODEL.size)); // the first run is the slow one: not the team's
  return read;
}

/** Loads the model (once); a failure is tried again the next time. */
export function ready() {
  engine ??= load().catch((err) => {
    engine = undefined;
    throw err;
  });
  return engine;
}

const queue = [];
let working = false;
async function work() {
  if (working) return;
  working = true;
  while (queue.length) {
    const { input, resolve, reject } = queue.shift();
    try {
      resolve(await (await ready())(input));
    } catch (err) {
      reject(err);
    }
  }
  working = false;
}
const run = (input, first) =>
  new Promise((resolve, reject) => {
    queue[first ? 'unshift' : 'push']({ input, resolve, reject });
    work();
  });

/** RGB pixels of a square → the model's input (channels first, normalized). */
function toInput(rgb) {
  const pixels = rgb.length / 3;
  const input = new Float32Array(rgb.length);
  for (let i = 0; i < pixels; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * pixels + i] = (rgb[i * 3 + c] / 255 - MODEL.mean[c]) / MODEL.std[c];
  }
  return input;
}

/** The squares of a photo, ready for the model. Throws when the file can't be read as a photo. */
export async function readSquares(file, mode) {
  const { default: sharp } = await import('sharp');
  const { data, info } = await sharp(file, { limitInputPixels: 50_000_000 })
    .rotate() // the way the phone was held
    .flatten({ background: '#fff' })
    .toColourspace('srgb')
    .raw()
    .toBuffer({ resolveWithObject: true });
  const { squares, merge } = cropsOf(info.width, info.height, mode);
  const inputs = await Promise.all(
    squares.map(async ({ left, top, side }) =>
      toInput(
        await sharp(data, { raw: { width: info.width, height: info.height, channels: info.channels } })
          .extract({ left, top, width: side, height: side })
          .resize(MODEL.size, MODEL.size, { kernel: 'cubic' })
          .raw()
          .toBuffer(),
      ),
    ),
  );
  return { inputs, merge };
}

/** The fingerprint (a Buffer) of a photo's file. mode: 'piece' | 'photo' */
export async function fingerprint(file, mode) {
  const { inputs, merge } = await readSquares(file, mode);
  const vectors = await Promise.all(inputs.map((input) => run(input, mode === 'piece')));
  return pack(merge ? [average(vectors)] : vectors);
}
