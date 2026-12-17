import { afterAll, afterEach, beforeAll, inject, vi } from 'vitest';
import mongoose from 'mongoose';
import '../src/models/Customer.js';
import '../src/models/Admin.js';
import '../src/models/Order.js';
import '../src/models/OrderUpload.js';
import '../src/models/SupportTicket.js';
import '../src/models/Settings.js';
import '../src/models/Activity.js';
import '../src/models/Session.js';
import '../src/models/Visit.js';
import '../src/models/RateLimitCounter.js';
import '../src/models/Batch.js';
import '../src/models/PhotoVector.js';
import '../src/models/SheinCache.js';
import '../src/models/AdminAuthenticator.js';
import { clearSettingsCache } from '../src/services/settings.js';

/* Cloudinary is replaced by an in-memory fake — tests never touch the network. */
vi.mock('../src/services/storage.js', async (importOriginal) => {
  const actual = await importOriginal();
  let counter = 0;
  const fakeUpload = (folder) => ({
    publicId: `test/${folder}/image-${(counter += 1)}`,
    version: 1,
    format: 'png',
    width: 1,
    height: 1,
    bytes: 68,
  });
  return {
    classifyStorageError: actual.classifyStorageError, // the real classifier is unit-tested
    uploadImage: vi.fn(async (_buffer, { folder }) => fakeUpload(folder)),
    uploadImages: vi.fn(async (buffers, { folder }) => buffers.map(() => fakeUpload(folder))),
    uploadAudio: vi.fn(async (_buffer, { folder }) => ({ ...fakeUpload(folder), format: 'webm', duration: 4.2, kind: 'audio' })),
    deleteImages: vi.fn(async () => {}),
    deleteMedia: vi.fn(async () => {}),
    deleteFiles: vi.fn(async () => 0),
    imageUrl: vi.fn((image, variant = 'full') => `https://res.cloudinary.com/demo/${variant}/${image.publicId}`),
    audioUrl: vi.fn((audio) => `https://res.cloudinary.com/demo/audio/${audio.publicId}.mp3`),
    storageStatus: vi.fn(async () => ({ state: 'ok', detail: '', checkedAt: Date.now() })),
  };
});

beforeAll(async () => {
  await mongoose.connect(inject('mongoUri'), { dbName: `test_${process.pid}_${Date.now()}` });
  await Promise.all(Object.values(mongoose.models).map((model) => model.init())); // build unique indexes
});

afterEach(async () => {
  await Promise.all(Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})));
  clearSettingsCache();
  vi.clearAllMocks(); // clears calls and any one-off mockImplementationOnce
});

afterAll(async () => {
  await mongoose.connection.dropDatabase();
  await mongoose.disconnect();
});
