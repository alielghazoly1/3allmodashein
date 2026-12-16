/** A new GSH starts from the priced orders («في انتظار الطلب من شي إن»): the orders page opens on them, ready to pick. */
export const NEW_GSH_URL = '/orders?status=priced&select=1';

/** More priced orders into this GSH: the same page, with the GSH they go to. */
export const addToGshUrl = (batchId) => `${NEW_GSH_URL}&batch=${batchId}`;
