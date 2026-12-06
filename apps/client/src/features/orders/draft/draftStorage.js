import { ADDRESS_LIMITS, EG_GOVERNORATES, ORDER_LIMITS, ORDER_UPLOADS } from '@3allmoda/shared';

/**
 * The draft of an order, saved on this device for its account: what was written and the files already uploaded
 * (their stored copies — a file still on its way can't be kept across a reload). Forgotten a few hours before the
 * server deletes files nobody sent, when the order is sent, and when the customer signs out.
 */
const VERSION = 1;
const HOUR = 60 * 60 * 1000;
const keyOf = (owner) => `3m-order-draft:${owner}`;

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return null; // private mode / blocked storage: the draft simply isn't saved
  }
};

/** A file saved earlier, if it still looks right (storage is the device's: never trusted blindly). */
const savedItem = (item, purpose) =>
  item && typeof item.key === 'string' && item.purpose === purpose && /^[a-f\d]{24}$/i.test(item.upload?.id ?? '') ? { ...item, status: 'uploaded' } : null;

const keepItem = (item) =>
  item?.status === 'uploaded' && item.upload
    ? { key: item.key, purpose: item.purpose, name: item.name, size: item.size, duration: item.duration, waveform: item.waveform, upload: item.upload, status: 'uploaded' }
    : null;

const text = (value, max) => (typeof value === 'string' ? value.slice(0, max) : '');

/** An address saved earlier, if it still looks right (a governorate from the list, short texts). */
const savedAddress = (address) => ({
  governorate: EG_GOVERNORATES.includes(address?.governorate) ? address.governorate : '',
  area: text(address?.area, ADDRESS_LIMITS.areaMax * 2),
  details: text(address?.details, ADDRESS_LIMITS.detailsMax * 2),
});

const hasAddress = (address) => Object.values(address ?? {}).some((value) => typeof value === 'string' && value.trim());

/** Saves the draft in the store (or forgets it when there is nothing left in it). */
export function saveDraft(draft) {
  const store = storage();
  if (!store || !draft?.owner) return;
  const receipt = keepItem(draft.receipt);
  const images = draft.images.map(keepItem).filter(Boolean);
  const voice = keepItem(draft.voice);
  try {
    if (!draft.details.trim() && !receipt && !images.length && !voice && !hasAddress(draft.address)) {
      store.removeItem(keyOf(draft.owner));
      return;
    }
    store.setItem(
      keyOf(draft.owner),
      JSON.stringify({ v: VERSION, savedAt: Date.now(), draftId: draft.draftId, details: draft.details, receipt, images, voice, address: draft.address }),
    );
  } catch {
    // storage full or blocked — the draft still lives in this tab
  }
}

/** The draft saved for this account, if it is recent enough → { draftId, details, receipt, images, voice, address? } | undefined */
export function loadDraft(owner) {
  const store = storage();
  if (!store || !owner) return undefined;
  try {
    const saved = JSON.parse(store.getItem(keyOf(owner)) ?? 'null');
    const fresh = saved?.v === VERSION && Date.now() - saved.savedAt < ORDER_UPLOADS.draftKeepHours * HOUR;
    if (!fresh) {
      store.removeItem(keyOf(owner));
      return undefined;
    }
    return {
      ...(/^[A-Za-z0-9_-]{8,64}$/.test(saved.draftId ?? '') && { draftId: saved.draftId }),
      details: typeof saved.details === 'string' ? saved.details.slice(0, ORDER_LIMITS.maxDetailsLength) : '',
      receipt: savedItem(saved.receipt, 'receipt'),
      images: (Array.isArray(saved.images) ? saved.images : [])
        .map((item) => savedItem(item, 'image'))
        .filter(Boolean)
        .slice(0, ORDER_LIMITS.maxRequestImages),
      voice: savedItem(saved.voice, 'voice'),
      ...(hasAddress(saved.address) && { address: savedAddress(saved.address) }),
    };
  } catch {
    return undefined;
  }
}

export function forgetDraft(owner) {
  try {
    if (owner) storage()?.removeItem(keyOf(owner));
  } catch {
    // nothing to forget
  }
}
