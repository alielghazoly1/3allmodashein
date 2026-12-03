import argon2 from 'argon2';

/**
 * Argon2id — the algorithm recommended by OWASP for password storage.
 * Each hash has its own random salt; the plain password is never stored or logged.
 */
const OPTIONS = Object.freeze({ type: argon2.argon2id, memoryCost: 19_456, timeCost: 2, parallelism: 1 });

export function hashPassword(plain) {
  return argon2.hash(plain, OPTIONS);
}

export async function verifyPassword(hash, plain) {
  try {
    return await argon2.verify(hash, plain);
  } catch {
    return false;
  }
}

let dummyHash;

/**
 * Spends the same time as a real check when the account does not exist,
 * so response timing cannot reveal which phone numbers are registered.
 */
export async function burnPasswordCheck(plain) {
  dummyHash ??= hashPassword('timing-equalizer-not-a-real-password');
  await verifyPassword(await dummyHash, plain);
}
