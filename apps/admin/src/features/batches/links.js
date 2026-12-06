/** A new GSH starts from the paid orders: the orders page opens on them, ready to pick. */
export const NEW_GSH_URL = '/orders?status=payment_verified&select=1';

/** More paid orders into this GSH: the same page, with the GSH they go to. */
export const addToGshUrl = (batchId) => `${NEW_GSH_URL}&batch=${batchId}`;
