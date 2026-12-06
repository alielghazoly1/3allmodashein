import { configureStore, createListenerMiddleware, isAnyOf } from '@reduxjs/toolkit';
import { setupListeners } from '@reduxjs/toolkit/query';
import { api } from './api';
import { sessionExpired } from './actions';
import authReducer from '../features/auth/authSlice';
import { authApi } from '../features/auth/authApi';
import { rememberReturningVisitor } from '../features/auth/returningVisitor';
import orderDraftReducer, { orderDraftActions } from '../features/orders/draft/orderDraftSlice';
import { draftFiles } from '../features/orders/draft/draftFiles';
import { forgetDraft, saveDraft } from '../features/orders/draft/draftStorage';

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

/* The order being prepared is saved on this device as it changes (a reload, or the phone killing the tab, loses nothing). */
listener.startListening({
  predicate: (action) => action.type.startsWith('orderDraft/'),
  effect: async (action, { getState, cancelActiveListeners, delay }) => {
    cancelActiveListeners();
    // a sent order leaves the device at once: a reload right after sending must never bring it back
    if (!orderDraftActions.draftSent.match(action)) await delay(300);
    saveDraft(getState().orderDraft);
  },
});

/* Signing out takes this account's draft off the device. A session that ended keeps it for when they sign in again. */
listener.startListening({
  matcher: isAnyOf(logout.matchFulfilled, sessionExpired.match),
  effect: (action, { dispatch, getState }) => {
    if (logout.matchFulfilled(action)) forgetDraft(getState().orderDraft.owner);
    draftFiles.clear();
    dispatch(orderDraftActions.draftClosed());
  },
});

export const store = configureStore({
  reducer: {
    [api.reducerPath]: api.reducer,
    auth: authReducer,
    orderDraft: orderDraftReducer,
  },
  middleware: (getDefaultMiddleware) => getDefaultMiddleware().prepend(listener.middleware).concat(api.middleware),
});

setupListeners(store.dispatch); // refetch on window focus / reconnect
