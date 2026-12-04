/** Optional original logo file (put it in /public and set VITE_LOGO_URL=/logo.png). */
export const LOGO_URL = import.meta.env.VITE_LOGO_URL || undefined;

/** The API — same site by default (/api), so the session cookie stays first-party. */
export const API_URL = import.meta.env.VITE_API_URL || '/api';
