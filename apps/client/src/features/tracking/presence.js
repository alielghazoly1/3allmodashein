import { PRESENCE } from '@3allmoda/shared';
import { API_URL } from '../../config';
import { deviceHints } from './deviceHints';
import { pageSourceDelivered, pendingPageSource } from './entry';

/** Anything the customer does on the page counts as «still here». */
const INPUT_EVENTS = ['pointerdown', 'keydown', 'touchstart', 'wheel', 'scroll'];
const LISTEN = { passive: true, capture: true };

/**
 * Tells the API that this signed-in customer is on the site (server: services/presence.js):
 *   • a beat right away and every PRESENCE.beatMs while the page is on screen and in use;
 *   • «away» the moment it is hidden (another app, another tab, screen locked), closed, or left untouched for
 *     PRESENCE.idleAfterMs — sent with `keepalive`, so it still leaves while the page is closing.
 * Nothing at all in between: a phone in a pocket costs the server nothing. The first beat of the page also says
 * where the visit came from and which device this is.
 * Plain browser code, no React state: beats never re-render anything.
 *
 *   const stop = startPresence({ onSignedOut });
 */
export function startPresence({ onSignedOut }) {
  let here = false; // what the server was last told
  let stopped = false;
  let described = false; // the server knows this page's device
  let timer;
  let lastInput = Date.now();

  async function send(body, { keepalive = false } = {}) {
    try {
      const res = await fetch(`${API_URL}/presence`, {
        method: 'POST',
        credentials: 'include',
        keepalive,
        headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
        body: JSON.stringify(body),
      });
      if (res.status === 401) onSignedOut(); // signed out from another device / account disabled
      return res.ok;
    } catch {
      return false; // offline — the next beat, or coming back online, catches up
    }
  }

  const inUse = () => document.visibilityState === 'visible' && Date.now() - lastInput < PRESENCE.idleAfterMs;

  function leave() {
    clearTimeout(timer);
    if (!here || stopped) return;
    here = false;
    send({ state: 'away' }, { keepalive: true });
  }

  async function beat() {
    clearTimeout(timer);
    if (stopped) return;
    if (!inUse()) {
      leave();
      return;
    }
    here = true;
    timer = setTimeout(beat, PRESENCE.beatMs);

    const body = { state: 'active' };
    const source = pendingPageSource();
    if (source) body.source = source;
    if (!described) body.device = await deviceHints();
    if (stopped || !here) return; // left (or signed out) while the device was being read

    if (await send(body)) {
      if (body.device) described = true;
      if (source) pageSourceDelivered();
    }
  }

  const onVisibility = () => (document.visibilityState === 'visible' ? beat() : leave());
  const onInput = () => {
    lastInput = Date.now();
    if (!here && document.visibilityState === 'visible') beat(); // back after being idle
  };
  const onPageShow = (event) => event.persisted && beat(); // restored from the back/forward cache
  const onOnline = () => inUse() && beat();

  document.addEventListener('visibilitychange', onVisibility);
  window.addEventListener('pagehide', leave);
  window.addEventListener('pageshow', onPageShow);
  window.addEventListener('online', onOnline);
  INPUT_EVENTS.forEach((type) => window.addEventListener(type, onInput, LISTEN));
  beat();

  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener('visibilitychange', onVisibility);
    window.removeEventListener('pagehide', leave);
    window.removeEventListener('pageshow', onPageShow);
    window.removeEventListener('online', onOnline);
    INPUT_EVENTS.forEach((type) => window.removeEventListener(type, onInput, LISTEN));
  };
}
