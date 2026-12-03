import { createAction } from '@reduxjs/toolkit';

/** Dispatched when the API answers 401 — the session ended or was revoked. */
export const sessionExpired = createAction('auth/sessionExpired');
