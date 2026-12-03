import { z } from 'zod';
import { ACTIVITY_GROUP_LIST, ACTIVITY_LIST, activitiesOfGroup, objectIdSchema } from '@3allmoda/shared';
import { Activity } from '../../../models/Activity.js';
import { cursorPage, cursorQuery, cursorResponse } from '../../../core/http.js';
import { ACTIVITY_POPULATE, toActivity, toActivityFor } from '../../../services/activity.js';

const optionalDate = z.coerce.date().optional().catch(undefined);

export const activityQuery = cursorQuery.extend({
  actor: objectIdSchema.optional().catch(undefined),
  group: z.enum(ACTIVITY_GROUP_LIST).optional().catch(undefined),
  /** One exact action (e.g. only the payments a member verified). */
  action: z.enum(ACTIVITY_LIST).optional().catch(undefined),
  order: objectIdSchema.optional().catch(undefined),
  customer: objectIdSchema.optional().catch(undefined),
  /** Time window — e.g. "today" on a team member's page. */
  from: optionalDate,
  to: optionalDate,
});

/** "Who did what, and when" — the whole team's actions, newest first (infinite scroll). */
export async function listActivity(req, res) {
  const { cursor, limit, actor, group, action, order, customer, from, to } = req.validated.query;
  const filter = {
    ...(actor && { actor }),
    ...(action ? { action } : group && { action: { $in: activitiesOfGroup(group) } }),
    ...(order && { order }),
    ...(customer && { customer }),
    ...((from || to) && { at: { ...(from && { $gte: from }), ...(to && { $lt: to }) } }),
  };

  const page = await cursorPage(Activity, { filter, sortField: 'at', cursor, limit, populate: ACTIVITY_POPULATE });
  res.json(cursorResponse(page.rows.map((row) => toActivityFor(toActivity(row), req.admin)), page));
}
