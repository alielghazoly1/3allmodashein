import { createSlice, isAnyOf } from '@reduxjs/toolkit';
import { authApi } from './authApi';
import { sessionExpired } from '../../app/actions';

const { me, login, logout } = authApi.endpoints;

/** status: 'checking' | 'authenticated' | 'guest' */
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
        if (!action.meta.condition) signOut(state);
      })
      .addMatcher(isAnyOf(me.matchFulfilled, login.matchFulfilled), (state, { payload }) => {
        state.user = payload ?? null; // /auth/me answers null for visitors
        state.status = payload ? 'authenticated' : 'guest';
      });
  },
});

export default authSlice.reducer;

export const selectAuth = (state) => state.auth;
export const selectPermissions = (state) => state.auth.user?.permissions ?? [];
