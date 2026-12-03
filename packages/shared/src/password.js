/** Password strength: 0 (very weak) → 4 (very strong). Used by the strength meter. */
export function passwordScore(password = '') {
  if (!password) return 0;
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/\p{Lu}/u.test(password) && /\p{Ll}/u.test(password)) score += 1;
  if (/\d/.test(password) && /\p{L}/u.test(password)) score += 1;
  if (/[^\p{L}\d]/u.test(password)) score += 1;
  return Math.min(score, 4);
}

export const PASSWORD_STRENGTH_LABELS = Object.freeze(['ضعيفة جداً', 'ضعيفة', 'متوسطة', 'قوية', 'قوية جداً']);

/** Readable random password (used when an admin resets someone's password). */
export function generateTemporaryPassword(length = 10) {
  const letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ';
  const digits = '23456789';
  const all = letters + digits;
  const values = new Uint32Array(length);
  globalThis.crypto.getRandomValues(values);
  const chars = Array.from(values, (v) => all[v % all.length]);
  chars[0] = letters[values[0] % letters.length];
  chars[length - 1] = digits[values[length - 1] % digits.length];
  return chars.join('');
}
