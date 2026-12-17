import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { MODEL } from '../src/services/visual/model.js';
import { cropsOf, readSquares } from '../src/services/visual/fingerprint.js';

const photo = (width, height, background = '#c00') => sharp({ create: { width, height, channels: 3, background } });

describe('reading a photo for search', () => {
  it('reads the middle of a photo, and a long one in parts — never outside it', () => {
    expect(cropsOf(400, 300, 'photo')).toEqual({ squares: [{ left: 50, top: 0, side: 300 }], merge: false });
    expect(cropsOf(300, 900, 'photo').squares.map((square) => square.top)).toEqual([0, 300, 600]);
    expect(cropsOf(900, 300, 'photo').squares.map((square) => square.left)).toEqual([0, 300, 600]);
    expect(cropsOf(512, 512, 'piece')).toEqual({ squares: [{ left: 0, top: 0, side: 512 }, { left: 72, top: 72, side: 369 }], merge: true });
    // a screenshot to search with: never its bottom (the shop's buttons are the same on every product)
    expect(cropsOf(300, 900, 'piece')).toEqual({ squares: [{ left: 0, top: 0, side: 300 }, { left: 0, top: 300, side: 300 }], merge: false });
    for (const [w, h] of [[1, 1], [333, 479], [479, 333], [101, 1000], [1000, 101]]) {
      for (const mode of ['piece', 'photo']) {
        for (const { left, top, side } of cropsOf(w, h, mode).squares) {
          expect(left >= 0 && top >= 0 && side > 0 && left + side <= w && top + side <= h).toBe(true);
        }
      }
    }
  });

  it('opens what people send: JPEG, WebP, a see-through or grey PNG, a photo held sideways — and refuses the rest', async () => {
    const value = (level, channel) => (level / 255 - MODEL.mean[channel]) / MODEL.std[channel];
    const first = async (file) => {
      const { inputs } = await readSquares(file, 'photo');
      expect(inputs[0]).toHaveLength(3 * MODEL.size * MODEL.size);
      return [0, 1, 2].map((channel) => inputs[0][channel * MODEL.size * MODEL.size]);
    };
    const [r, g, b] = await first(await photo(300, 300).png().toBuffer());
    expect([r, g, b].map((n) => n.toFixed(2))).toEqual([value(0xcc, 0), value(0, 1), value(0, 2)].map((n) => n.toFixed(2)));
    await first(await photo(300, 400).jpeg().toBuffer());
    await first(await photo(300, 400).webp().toBuffer());
    await first(await photo(300, 400).greyscale().png().toBuffer());
    const clear = await sharp({ create: { width: 50, height: 50, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).png().toBuffer();
    expect((await first(clear))[0]).toBeCloseTo(value(255, 0), 2); // white, not black
    const sideways = await photo(900, 300).jpeg().withMetadata({ orientation: 6 }).toBuffer();
    expect((await readSquares(sideways, 'piece')).merge).toBe(false); // tall, as it was held
    await expect(readSquares(Buffer.from('not a photo'), 'piece')).rejects.toThrow();
  });
});
