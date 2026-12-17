/**
 * The model that makes a photo's fingerprint (shared/sorting.js VISUAL): Marqo-FashionCLIP — trained on clothes,
 * Apache-2.0 — its image half, 4-bit. Downloaded once per device from its own page at an exact version, kept in the
 * browser's cache, and only used if its SHA-256 is the one written here.
 * Measured on 586 products (one catalogue photo each) with rough photos of the same pieces: the right product is in the
 * first 5 results 88% of the time and in the first 12, 95%.
 */
export const MODEL = Object.freeze({
  url: 'https://huggingface.co/Marqo/marqo-fashionCLIP/resolve/44f4c655124ed71e90cbf528d82f508d69d8a81b/onnx/vision_model_q4.onnx',
  bytes: 80_900_704,
  sha256: '047e48d824a4f12c0b0651a703341ec8a2468bf4ceb214fc15cbe042ae96dd96',
  cache: 'visual-model-1',
  size: 224,
  mean: [0.48145466, 0.4578275, 0.40821073],
  std: [0.26862954, 0.26130258, 0.27577711],
});

/** A photo this much longer than wide (a phone screenshot) is read in parts. */
const TALL = 1.4;

/**
 * The squares of a photo to read: [{ x, y, side }].
 *   piece — the photo just taken: the middle square, and a closer one (their average is one vector)
 *   photo — a customer's photo: its middle square; a screenshot: its start, middle and end
 */
export function cropsOf(width, height, mode) {
  const side = Math.min(width, height);
  const at = (position, size = side) => ({ x: Math.round((width - size) * (width >= height ? position : 0.5)), y: Math.round((height - size) * (width >= height ? 0.5 : position)), side: size });
  if (mode === 'piece') return [at(0.5), at(0.5, Math.round(side * 0.72))];
  return Math.max(width, height) / side > TALL ? [at(0), at(0.5), at(1)] : [at(0.5)];
}

/** RGBA pixels of a size×size square → the model's input (channels first, normalized). */
export function toInput(rgba) {
  const pixels = rgba.length / 4;
  const input = new Float32Array(pixels * 3);
  for (let i = 0; i < pixels; i += 1) {
    for (let c = 0; c < 3; c += 1) input[c * pixels + i] = (rgba[i * 4 + c] / 255 - MODEL.mean[c]) / MODEL.std[c];
  }
  return input;
}

const unit = (vector) => {
  const length = Math.hypot(...vector) || 1;
  return Float32Array.from(vector, (value) => value / length);
};

/** Vectors → one in the middle of them. */
export function average(vectors) {
  const sum = new Float32Array(vectors[0].length);
  for (const vector of vectors.map(unit)) for (let i = 0; i < sum.length; i += 1) sum[i] += vector[i];
  return unit(sum);
}

/** Vectors → base64 of signed bytes, one after the other (what the API keeps: only their direction matters). */
export function pack(vectors) {
  const all = vectors.flatMap((vector) => {
    const top = Math.max(...vector.map(Math.abs)) || 1;
    return Array.from(vector, (value) => Math.round((value / top) * 127) & 0xff);
  });
  return btoa(String.fromCharCode(...all));
}
