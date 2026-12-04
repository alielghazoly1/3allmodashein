import { TRACKING_PARAMS, detectTrafficSource } from '@3allmoda/shared';

/**
 * Where this visit came from — WhatsApp, Instagram, a tracking link… (detectTrafficSource) — read once, as the site
 * opens and before the router reads the address. The tracking parameters are then removed from the address bar,
 * so a link the customer copies and sends on doesn't carry our labels to someone else.
 *
 * • The page's source goes with its first presence beat (signed-in customers): it becomes the visit's source.
 * • The first source this browser ever saw is kept for 90 days and sent with the sign-up: that's where the customer
 *   came from, even when they sign up days after their first visit. A label, never personal data.
 */
const FIRST_SOURCE_KEY = '3allmodashein:first-source';
const FIRST_SOURCE_MS = 90 * 24 * 60 * 60 * 1000;

let pageSource = null;
let pageSourceSent = false;

function storedSource() {
  try {
    const stored = JSON.parse(localStorage.getItem(FIRST_SOURCE_KEY) ?? 'null');
    const age = Date.now() - Date.parse(stored?.at);
    return stored?.channel && age >= 0 && age < FIRST_SOURCE_MS ? stored : null;
  } catch {
    return null; // storage blocked (private mode…) or damaged
  }
}

function rememberFirstSource(source) {
  const stored = storedSource();
  // the first source wins — except a «direct» one, which a later known channel replaces (it said nothing)
  if (stored && !(stored.channel === 'direct' && source.channel !== 'direct')) return;
  try {
    localStorage.setItem(FIRST_SOURCE_KEY, JSON.stringify(source));
  } catch {
    // storage blocked — the sign-up sends this page's source instead
  }
}

function cleanAddressBar(url) {
  const tracking = [...url.searchParams.keys()].filter((key) => TRACKING_PARAMS.includes(key.toLowerCase()));
  if (!tracking.length) return;
  tracking.forEach((key) => url.searchParams.delete(key));
  window.history.replaceState(window.history.state, '', `${url.pathname}${url.search}${url.hash}`);
}

/** Runs once when the site opens (features/tracking/capture.js). */
export function captureEntry() {
  const url = new URL(window.location.href);
  pageSource = {
    ...detectTrafficSource({ url: url.href, referrer: document.referrer, userAgent: navigator.userAgent }),
    landing: url.pathname,
    at: new Date().toISOString(),
  };
  rememberFirstSource(pageSource);
  cleanAddressBar(url);
}

/** This page's source until the server has it (the first presence beat that gets through). */
export const pendingPageSource = () => (pageSourceSent ? null : pageSource);
export function pageSourceDelivered() {
  pageSourceSent = true;
}

/** Where this customer first came from — sent with the sign-up. */
export const firstSource = () => storedSource() ?? pageSource;
