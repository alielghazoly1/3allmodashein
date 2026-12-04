/** A signed-in device as its owner sees it (never the IP, the user-agent or anything secret). */
export const toSessionItem = (session, currentSessionId) => ({
  id: String(session._id),
  browser: session.browser ?? null,
  os: session.os ?? null,
  deviceType: session.deviceType ?? null,
  city: session.kind === 'admin' ? (session.city ?? null) : null, // customers: the country only (core/session.js)
  country: session.country ?? null,
  signedInAt: session.createdAt,
  lastSeenAt: session.lastSeenAt,
  current: String(session._id) === String(currentSessionId),
});
