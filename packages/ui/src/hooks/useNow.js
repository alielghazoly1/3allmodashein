import { useSyncExternalStore } from 'react';
import { serverNow } from '../lib/serverClock.js';

/**
 * The current time (on the server's clock) for «online now» and «5 minutes ago» that stay true while a page is open:
 *   const now = useNow();
 * One timer for the whole app however many components use it. It ticks every 15 seconds, stops while the tab is
 * hidden and catches up the moment it is shown again; only the components that use it re-render.
 */
const TICK_MS = 15_000;
const listeners = new Set();
let now = serverNow();
let timer = null;

function tick() {
  now = serverNow();
  listeners.forEach((listener) => listener());
}

function startTicking() {
  if (timer === null && document.visibilityState === 'visible') timer = setInterval(tick, TICK_MS);
}

function stopTicking() {
  clearInterval(timer);
  timer = null;
}

function onVisibilityChange() {
  if (document.visibilityState !== 'visible') return stopTicking();
  tick();
  return startTicking();
}

function subscribe(listener) {
  listeners.add(listener);
  if (listeners.size === 1) document.addEventListener('visibilitychange', onVisibilityChange);
  startTicking();
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    document.removeEventListener('visibilitychange', onVisibilityChange);
    stopTicking();
  };
}

function getSnapshot() {
  // nothing was ticking (first use, hidden tab): don't start from an old time
  if (timer === null && serverNow() - now >= TICK_MS) now = serverNow();
  return now;
}

export function useNow() {
  return useSyncExternalStore(subscribe, getSnapshot, getSnapshot);
}
