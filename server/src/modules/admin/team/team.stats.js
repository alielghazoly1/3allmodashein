import mongoose from 'mongoose';
import { z } from 'zod';
import { ACTIVITY_LIST, ACTIVITY_META, TIME_ZONE, cairoStartOfDay } from '@3allmoda/shared';
import { Admin } from '../../../models/Admin.js';
import { Activity } from '../../../models/Activity.js';
import { ApiError } from '../../../core/ApiError.js';
import { toAdminUser } from '../../../serializers/user.serializer.js';

/** 1 = today (since midnight Cairo), 7 / 30 = the last 7 / 30 days including today. */
export const RANGES = [1, 7, 30];

export const memberStatsQuery = z.object({
  days: z.coerce
    .number()
    .refine((value) => RANGES.includes(value))
    .catch(1),
});

/** For each member: actions today, all-time count, and the time of their last action (team cards). */
export async function teamWorkload(adminIds) {
  const today = cairoStartOfDay();
  const [todayRows, perMember] = await Promise.all([
    Activity.aggregate([{ $match: { at: { $gte: today } } }, { $group: { _id: '$actor', actions: { $sum: 1 }, orders: { $addToSet: '$order' } } }]),
    // per member through the { actor, at } index — never a scan of the whole log
    Promise.all(
      adminIds.map(async (id) => {
        const [total, last] = await Promise.all([
          Activity.countDocuments({ actor: id }),
          Activity.findOne({ actor: id }).sort({ at: -1, _id: -1 }).select('at').lean(),
        ]);
        return [String(id), { total, lastActionAt: last?.at ?? null }];
      }),
    ),
  ]);

  const todayBy = new Map(todayRows.map((row) => [String(row._id), row]));
  const allTime = new Map(perMember);
  return (id) => {
    const key = String(id);
    const day = todayBy.get(key);
    return {
      actionsCount: allTime.get(key)?.total ?? 0,
      lastActionAt: allTime.get(key)?.lastActionAt ?? null,
      today: { actions: day?.actions ?? 0, orders: day?.orders.filter(Boolean).length ?? 0 },
    };
  };
}

/**
 * One team member's work over a period: how many actions, how many different orders / customers / conversations,
 * how many of each action (payments verified, orders sorted, replies…), per hour (today) or per day.
 */
export async function memberStats(req, res) {
  const { id } = req.validated.params;
  const { days } = req.validated.query;
  const admin = await Admin.findById(id).lean();
  if (!admin) throw ApiError.notFound('العضو ده مش موجود');

  const from = cairoStartOfDay(days - 1);
  const actor = new mongoose.Types.ObjectId(String(id));
  const bucket = days === 1 ? { $hour: { date: '$at', timezone: TIME_ZONE } } : { $dateToString: { format: '%Y-%m-%d', date: '$at', timezone: TIME_ZONE } };

  const [[facets], allTime, last] = await Promise.all([
    Activity.aggregate([
      { $match: { actor, at: { $gte: from } } },
      {
        $facet: {
          totals: [
            {
              $group: {
                _id: null,
                actions: { $sum: 1 },
                orders: { $addToSet: '$order' },
                customers: { $addToSet: '$customer' },
                tickets: { $addToSet: '$ticket' },
                first: { $min: '$at' },
                last: { $max: '$at' },
              },
            },
          ],
          byAction: [{ $group: { _id: '$action', count: { $sum: 1 } } }],
          series: [{ $group: { _id: bucket, count: { $sum: 1 } } }],
        },
      },
    ]),
    Activity.countDocuments({ actor }),
    Activity.findOne({ actor }).sort({ at: -1, _id: -1 }).select('at').lean(),
  ]);

  const totals = facets.totals[0];
  const byAction = Object.fromEntries(ACTIVITY_LIST.map((action) => [action, 0]));
  for (const row of facets.byAction) byAction[row._id] = row.count;
  const byGroup = {};
  for (const [action, count] of Object.entries(byAction)) {
    const { group } = ACTIVITY_META[action];
    byGroup[group] = (byGroup[group] ?? 0) + count;
  }

  res.json({
    member: { ...toAdminUser(admin), actionsCount: allTime, lastActionAt: last?.at ?? null },
    range: { days, from: from.toISOString() },
    totals: {
      actions: totals?.actions ?? 0,
      orders: totals?.orders.filter(Boolean).length ?? 0,
      customers: totals?.customers.filter(Boolean).length ?? 0,
      tickets: totals?.tickets.filter(Boolean).length ?? 0,
      firstActionAt: totals?.first ?? null,
      lastActionAt: totals?.last ?? null,
    },
    byAction,
    byGroup,
    // today: 24 hours (0–23, Cairo time) · otherwise: one entry per day, oldest first
    series: facets.series.map((row) => ({ key: row._id, count: row.count })),
  });
}
