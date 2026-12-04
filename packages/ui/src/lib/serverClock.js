/**
 * The server's clock, as seen from this browser. A computer whose clock is a few minutes off would otherwise show
 * «online now» and every «5 minutes ago» wrong. Learnt from the Date header of the API's responses (whole seconds —
 * plenty for minutes); differences under 2 seconds are noise and are ignored, so the clock stays steady.
 */
let offset = 0;

/** Called by createBaseQuery with each response's Date header and when the request was sent / answered. */
export function learnServerTime(dateHeader, sentAt, receivedAt) {
  const serverTime = Date.parse(dateHeader ?? '');
  // a slow round trip can't tell when the header was written
  if (!Number.isFinite(serverTime) || receivedAt - sentAt > 4000) return;
  // the header is rounded down to the second and was written between sending and receiving
  const measured = serverTime + 500 - (sentAt + receivedAt) / 2;
  if (Math.abs(measured - offset) >= 2000) offset = measured;
}

/** Date.now() on the server's clock. */
export const serverNow = () => Date.now() + offset;
