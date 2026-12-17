/**
 * Vercel: the same API (./index.js) as a second function, for search by photo only (/api/admin/sorting/visual/*).
 * It alone carries the model and its runtime (vercel.json "functions"), so the rest of the API stays small and quick.
 */
export { default } from './index.js';
