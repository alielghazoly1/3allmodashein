import { createSlice, nanoid } from '@reduxjs/toolkit';

/**
 * The order the customer is preparing on «تأكيد طلب جديد» — kept in the store, so leaving the page (or the upload of
 * a photo still running) loses nothing, and saved on the device (draftStorage.js), so even a reload finds it.
 *
 *   owner    — the account it belongs to (another account on the same device never sees it)
 *   draftId  — made once per order: sending it twice returns the same order (see createOrderSchema)
 *   details  — what the customer writes: the bag / product links and, under them, what they want
 *   address  — where to ship it: { governorate, area, details } (the next order starts with the same one)
 *   receipt / images[] / voice — files, each one:
 *     { key, purpose, name, size, status: 'uploading' | 'uploaded' | 'failed', error, retryable, upload, duration, waveform }
 *     upload = what the API returned once stored ({ id, url, thumbUrl, … }); the file itself lives in draftFiles.js
 *   errors   — what stops it from being sent, shown where it applies: { receipt, details, files, address: { field: message } }
 *   sending  — 'idle' | 'waiting' (for the last uploads) | 'sending'
 *   sendError — why the last attempt failed (an API error, for <ErrorAlert>)
 */

export const newDraftId = () => `d-${nanoid(21)}`;

export const emptyAddress = () => ({ governorate: '', area: '', details: '' });

const emptyDraft = () => ({ draftId: newDraftId(), details: '', receipt: null, images: [], voice: null, address: emptyAddress() });

const initialState = { owner: null, ...emptyDraft(), errors: {}, sending: 'idle', sendError: null };

/** Every file of the draft, in the order they are sent. */
export const draftItems = (draft) => [draft.receipt, ...draft.images, draft.voice].filter(Boolean);

export const findItem = (draft, key) => draftItems(draft).find((item) => item.key === key) ?? null;

const fresh = (owner, saved) => ({ ...initialState, owner, ...emptyDraft(), ...saved });

/** A saved address the customer used before (their account), when the draft has none of its own. */
const withAddress = (draft, fallback) =>
  fallback && !Object.values(draft.address).some(Boolean)
    ? { ...draft, address: { governorate: fallback.governorate ?? '', area: fallback.area ?? '', details: fallback.details ?? '' } }
    : draft;

const hasFailedFiles = (state) => [...state.images, state.voice].some((item) => item?.status === 'failed');

const orderDraftSlice = createSlice({
  name: 'orderDraft',
  initialState,
  reducers: {
    /** The page opened for this account: its saved draft (or a new one) — with the address of their last order. */
    draftOpened: (_state, { payload: { owner, saved, address } }) => withAddress(fresh(owner, saved), address),

    detailsChanged(state, { payload }) {
      state.details = payload;
      delete state.errors.details;
      state.sendError = null;
    },

    addressChanged(state, { payload: { field, value } }) {
      state.address[field] = value;
      if (state.errors.address) {
        delete state.errors.address[field];
        if (!Object.keys(state.errors.address).length) delete state.errors.address;
      }
      state.sendError = null;
    },

    itemAdded(state, { payload: item }) {
      if (item.purpose === 'receipt') {
        state.receipt = item;
        delete state.errors.receipt;
      } else {
        if (item.purpose === 'voice') state.voice = item;
        else state.images.push(item);
        delete state.errors.details; // a photo or a voice note can say what to buy
      }
      state.sendError = null;
    },

    itemUpdated(state, { payload: { key, changes } }) {
      const item = findItem(state, key);
      if (!item) return;
      Object.assign(item, changes);
      if (item.purpose === 'receipt' && item.status !== 'failed') delete state.errors.receipt; // on its way again
      // the problem shown about the files goes once they are all up
      if (draftItems(state).every((other) => other.status === 'uploaded')) delete state.errors.files;
    },

    itemRemoved(state, { payload: key }) {
      if (state.receipt?.key === key) state.receipt = null;
      if (state.voice?.key === key) state.voice = null;
      state.images = state.images.filter((item) => item.key !== key);
      if (!hasFailedFiles(state)) delete state.errors.files;
    },

    errorsShown(state, { payload }) {
      state.errors = payload;
    },

    sendingChanged(state, { payload }) {
      state.sending = payload;
      if (payload !== 'idle') state.sendError = null;
    },

    sendFailed(state, { payload: error }) {
      state.sending = 'idle';
      state.sendError = error;
    },

    /** Sent: the next order starts empty (with its own draftId) — shipped to the same address unless changed. */
    draftSent: (state) => fresh(state.owner, { address: { ...state.address } }),

    /** Signed out, or the session ended: nothing of this account stays on screen. */
    draftClosed: () => fresh(null),
  },
});

export const orderDraftActions = orderDraftSlice.actions;
export default orderDraftSlice.reducer;

export const selectOrderDraft = (state) => state.orderDraft;

/** How the files of the draft are doing → { total, uploaded, uploading } (compare with shallowEqual). */
export const selectUploadSummary = (state) => {
  const items = draftItems(state.orderDraft);
  return {
    total: items.length,
    uploaded: items.filter((item) => item.status === 'uploaded').length,
    uploading: items.filter((item) => item.status === 'uploading').length,
  };
};
