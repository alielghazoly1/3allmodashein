import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { api } from './api';
import authReducer from '../features/auth/authSlice';
import { authApi } from '../features/auth/authApi';

/* When the signed-in account changes, forget every cached response of the previous one. */
const listener = createListenerMiddleware();
listener.startListening({
  matcher: isAnyOf(
    authApi.endpoints.login.matchFulfilled,
    authApi.endpoints.register.matchFulfilled,
    authApi.endpoints.logout.matchFulfilled,
  ),
  effect: (_action, { dispatch }) => {
    dispatch(api.util.resetApiState());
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
