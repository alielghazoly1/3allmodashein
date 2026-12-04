import { useEffect } from 'react';
import { useDispatch } from 'react-redux';
import { sessionExpired } from '../../app/actions';
import { startPresence } from './presence';

/**
 * While a signed-in customer has the site open, the team sees them «online now» (see presence.js).
 * Mounted once, in the signed-in layout; it stops by itself when the customer signs out.
 */
export function usePresence() {
  const dispatch = useDispatch();
  useEffect(() => startPresence({ onSignedOut: () => dispatch(sessionExpired()) }), [dispatch]);
}
