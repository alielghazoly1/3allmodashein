import { createSlice, isAnyOf } from '@reduxjs/toolkit';
import { authApi } from './authApi';
import { sessionExpired } from '../../app/actions';

const { me, login, register, logout } = authApi.endpoints;

/**
 * status: 'checking'      → app just opened, asking the API who we are
 *         'authenticated' → user is signed in
 *         'guest'         → signed out (the API said so)
 *         'unreachable'   → couldn't ask (no internet / server down) — retried; nobody is sent to the login page for that
 */
const initialState = { user: null, status: 'checking' };

const signOut = (state) => {
  state.user = null;
  state.status = 'guest';
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {},
  extraReducers: (builder) => {
    builder
      .addCase(sessionExpired, signOut)
      .addMatcher(logout.matchFulfilled, signOut)
      .addMatcher(me.matchRejected, (state, action) => {
        if (action.meta.condition) return; // skipped: already answered
        if (action.payload?.status === 401) signOut(state);
        else if (state.status !== 'authenticated') state.status = 'unreachable';
      })
      .addMatcher(isAnyOf(me.matchFulfilled, login.matchFulfilled, register.matchFulfilled), (state, { payload }) => {
        state.user = payload ?? null; // /auth/me answers null for visitors
        state.status = payload ? 'authenticated' : 'guest';
      });
  },
});

export default authSlice.reducer;

export const selectAuth = (state) => state.auth;
