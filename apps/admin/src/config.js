/** Optional original logo file (put it in /public and set VITE_LOGO_URL=/logo.png). */
export const LOGO_URL = import.meta.env.VITE_LOGO_URL || undefined;

/** Validated chart colors (dataviz validator: all checks pass on the white card surface). */
export const CHART = Object.freeze({
  series: '#c24e72', // blush-600 — the one data series
  seriesHover: '#a23c5e', // blush-700
  track: '#fdf3f6', // blush-50 — unfilled meter track (same ramp)
  grid: '#f1e7dd', // hairline, one step off the surface
  crosshair: '#cbb8ad',
  axisText: '#8d7b82', // ink-muted text token
});
