// U+200D joins multi-part emoji (families, professions) — the only invisible character we keep.
const ZERO_WIDTH_JOINER = String.fromCodePoint(0x200d);
const KEEP = new Set(['\n', '\t', ZERO_WIDTH_JOINER]);

/**
 * Cleans free text typed by users (notes, reasons…):
 * removes HTML tags, control characters and invisible formatting characters
 * (zero-width spaces, bidi overrides), collapses spaces, trims.
 * React already escapes everything it renders — this is defence in depth.
 */
export function sanitizeText(value) {
  return String(value ?? '')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/\r\n?/g, '\n')
    .replace(/[\p{Cc}\p{Cf}]/gu, (char) => (KEEP.has(char) ? char : ''))
    .replace(/[ \t]+/g, ' ')
    .replace(/ *\n */g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Escapes a string so it can be used literally inside a RegExp (safe search). */
export function escapeRegex(value) {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/** "Mohamed Ahmed" → "MA", "محمد أحمد" → "مأ" */
export function initials(name) {
  return String(name ?? '')
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0] ?? '')
    .join('')
    .toUpperCase();
}
