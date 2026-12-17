import { ORDER_STATUS as S } from './orderStatus.js';

/**
 * The team changes what a customer asked for — the bag link, the words, the photos (a piece sold out, a bag sent
 * without photos…). Given on its own (orders:edit). Every edit is kept with who made it, what it was before and why,
 * shows only what it changed, and can be undone while nobody changed the request after it.
 */
export const ORDER_EDIT = Object.freeze({
  /** New photos in one save (the order itself holds ORDER_LIMITS.maxRequestImages). */
  maxNewImages: 10,
  maxReasonLength: 200,
  /** Edits kept on the order; the photos of older ones are deleted with them. */
  kept: 15,
});

/** Until the order is sorted: after that its pieces are already in the customer's bag. */
export const TEAM_EDIT_STATUSES = Object.freeze([S.PENDING, S.REJECTED, S.PAYMENT_VERIFIED, S.PRICED, S.ORDERED, S.IN_WAREHOUSE]);
export const canTeamEditRequest = (status) => TEAM_EDIT_STATUSES.includes(status);

/** The request as one text — orders sent before the free text box: their links, then their notes. */
export const requestText = ({ request, links = [], note }) => request?.text ?? (request ? '' : [...links, note].filter(Boolean).join('\n'));
