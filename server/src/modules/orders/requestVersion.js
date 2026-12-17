import { canTeamEditRequest } from '@3allmoda/shared';

/** The version of an order's request — every change (customer's or team's) is saved only over the version it was read in. */
export const requestAt = (rev) => ({ requestRev: rev || { $in: [0, null] } }); // orders of before the field: none

/** A photo's own id, for the page: the random name storage gave it. */
export const attachmentId = (media) => String(media.publicId).split('/').at(-1);

/** The edit that can be undone: the last one not undone yet, with nothing changed after it (else null). */
export function latestEdit(order) {
  if (!canTeamEditRequest(order.status)) return null;
  const last = (order.edits ?? []).findLast((edit) => !edit.revertedAt);
  return last && last.rev === (order.requestRev ?? 0) ? last : null;
}
