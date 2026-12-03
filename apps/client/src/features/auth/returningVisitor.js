/**
 * Whether this browser has been signed in before — only decides which page a visitor sees first:
 * new visitors → «اعمل حسابك», people who logged out → «تسجيل الدخول».
 * Just a "yes" flag (never a token or personal data — the session lives in an httpOnly cookie).
 */
const KEY = '3allmodashein:returning';

export function isReturningVisitor() {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false; // storage blocked (private mode…)
  }
}

export function rememberReturningVisitor() {
  try {
    localStorage.setItem(KEY, '1');
  } catch {
    // storage blocked — visitors just see the sign-up page first
  }
}

/** Where a signed-out visitor is sent. */
export const guestLandingPath = () => (isReturningVisitor() ? '/login' : '/register');
