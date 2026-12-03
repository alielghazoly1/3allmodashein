import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { api } from './api';
import authReducer from '../features/auth/authSlice';
import { authApi } from '../features/auth/authApi';
import { rememberReturningVisitor } from '../features/auth/returningVisitor';

const { login, register, logout, me } = authApi.endpoints;
const listener = createListenerMiddleware();

/* When the signed-in account changes, forget every cached response of the previous one. */
listener.startListening({
  matcher: isAnyOf(login.matchFulfilled, register.matchFulfilled, logout.matchFulfilled),
  effect: (_action, { dispatch }) => {
    dispatch(api.util.resetApiState());
  },
});

/* Someone has an account on this device → after a logout they see «تسجيل الدخول» instead of «اعمل حسابك». */
listener.startListening({
  matcher: isAnyOf(login.matchFulfilled, register.matchFulfilled, me.matchFulfilled),
  effect: ({ payload }) => {
    if (payload) rememberReturningVisitor();
  },
});

export const store = configureStore({
  reducer: {
    [api.reducerPath]: api.reducer,
    auth: authReducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().prepend(listener.middleware).concat(api.middleware),
});

setupListeners(store.dispatch); // refetch on window focus / reconnect
