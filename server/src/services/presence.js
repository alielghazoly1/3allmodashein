import mongoose from 'mongoose';
import { PRESENCE } from '@3allmoda/shared';
import { Customer } from '../models/Customer.js';
import { Session } from '../models/Session.js';
import { Visit } from '../models/Visit.js';
import { detectDevice, deviceKey } from '../core/device.js';
import { requestLocation } from '../core/session.js';

/**
 * «Online now» and visits of signed-in customers — cheap by design:
 *
 * • The customer's page sends a tiny beat every PRESENCE.beatMs only while it is on screen and in use, and «away»
 *   as soon as it is hidden, left idle or closed. Nothing at all while the phone is locked or the tab is in the back.
 * • Each beat gives the device a short lease (PRESENCE.leaseMs): online = the lease hasn't run out. So the team sees
 *   a customer leave right away, and a phone that dies without saying goodbye drops off within minutes.
 * • A beat writes only when the lease is due for renewal (PRESENCE.renewAfterMs): several open tabs or a burst of
 *   beats cost two indexed reads (the session check every request does anyway) and no write.
 * • A visit starts when the device was inactive for PRESENCE.newVisitAfterMs. It is claimed with one conditional
 *   update, so two tabs beating at the same instant can't count it twice.
 * • The device is read (core/device.js) only when its browser changed, never on every beat.
 */

const at = (ms) => new Date(ms);

/** Validated source → the fields stored on a visit / a customer. */
function sourceFields(source) {
  if (!source?.channel) return { channel: 'direct', via: 'none' };
  const { channel, via, label, medium, campaign, referrer, landing } = source;
  return Object.fromEntries(Object.entries({ channel, via, label, medium, campaign, referrer, landing }).filter(([, value]) => value));
}

/** Where a new customer came from — what their browser kept since their first visit. */
export function acquisitionFrom(source, now = Date.now()) {
  if (!source?.channel) return undefined;
  const firstSeen = source.at ? Date.parse(source.at) : NaN;
  // a date in the future or from years ago is a wrong device clock, not a real first visit
  const plausible = firstSeen <= now + 5 * 60_000 && firstSeen > now - 400 * 24 * 60 * 60_000;
  return { ...sourceFields(source), firstSeenAt: at(plausible ? firstSeen : now) };
}

/** The device to remember for this session, or null when the stored one is still right. */
async function readDeviceIfChanged(req, session, hints) {
  const userAgent = req.get('user-agent') ?? '';
  // only the first beat of a page describes the browser (`device`, {} when it has no hints) — later beats keep it
  if (!hints && session.device?.key) return null;
  const key = deviceKey(userAgent, hints);
  if (session.device?.key === key) return null;
  const device = await detectDevice(userAgent, hints);
  return device && { ...device, key };
}

/**
 * POST /presence from the customer's page: { state: 'active' | 'away', source?, device? }.
 * Use after requireCustomer (req.customer, req.authSession).
 */
export async function recordBeat(req, { state, source, device: hints }) {
  const session = req.authSession;
  const now = Date.now();
  if (state === 'away') return signOff(session, now);

  const lastActive = session.lastActiveAt?.getTime() ?? 0;
  const startsVisit = now - lastActive >= PRESENCE.newVisitAfterMs;
  const leased = session.onlineUntil?.getTime() > now;
  const device = await readDeviceIfChanged(req, session, hints);
  if (!startsVisit && !device && leased && now - lastActive < PRESENCE.renewAfterMs) return; // just renewed — nothing to write

  const lease = at(now + PRESENCE.leaseMs);
  const activity = { lastActiveAt: at(now), onlineUntil: lease, ...(device && { device }) };
  let visitToExtend = session.visit;

  if (startsVisit) {
    const visitId = new mongoose.Types.ObjectId();
    const place = requestLocation(req); // { country } the device is in now — on the visit, the device and the customer
    const claimed = await Session.updateOne(
      { _id: session._id, $or: [{ lastActiveAt: null }, { lastActiveAt: { $lte: at(now - PRESENCE.newVisitAfterMs) } }] },
      { $set: { ...activity, ...place, visit: visitId } },
    );
    if (claimed.modifiedCount === 1) {
      const { key: _key, ...snapshot } = device ?? session.device?.toObject?.() ?? {};
      await Promise.all([
        Visit.create({
          _id: visitId,
          customer: session.user,
          session: session._id,
          startedAt: at(now),
          lastActiveAt: at(now),
          ...sourceFields(source),
          ...(snapshot.type && { device: snapshot }),
          ...place,
        }),
        Customer.updateOne(
          { _id: session.user },
          { $inc: { visits: 1 }, $max: { lastSeenAt: at(now), onlineUntil: lease }, ...(place.country && { $set: { country: place.country } }) },
        ),
      ]);
      Object.assign(session, activity, { visit: visitId });
      return;
    }
    // another tab of this device started the visit a moment ago (it begins now) — this beat only renews the lease
    visitToExtend = null;
  }

  await Promise.all([
    Session.updateOne({ _id: session._id }, { $set: activity }),
    Customer.updateOne({ _id: session.user }, { $max: { lastSeenAt: at(now), onlineUntil: lease } }),
    visitToExtend && Visit.updateOne({ _id: visitToExtend }, { $max: { lastActiveAt: at(now) } }),
  ]);
  Object.assign(session, activity);
}

/**
 * The device left (page hidden, idle or closed — or the session ended): offline right away.
 * The customer stays online while another of their devices still holds a lease: when this device held the latest one,
 * the customer's lease falls back to the next device's (or ends now). Conditional on the lease this device set, so a
 * device renewing at the same moment always wins.
 */
export async function signOff(session, now = Date.now()) {
  if (!session || !(session.onlineUntil?.getTime() > now)) return; // already offline — nothing to write
  const ended = at(now);
  await Promise.all([
    Session.updateOne({ _id: session._id }, { $set: { lastActiveAt: ended, onlineUntil: ended } }),
    session.visit && Visit.updateOne({ _id: session.visit }, { $max: { lastActiveAt: ended } }),
  ]);
  const holdsLease = await Customer.exists({ _id: session.user, onlineUntil: session.onlineUntil });
  const otherDevice =
    holdsLease &&
    (await Session.findOne({ user: session.user, kind: 'customer', _id: { $ne: session._id }, onlineUntil: { $gt: ended } })
      .sort({ onlineUntil: -1 })
      .select('onlineUntil')
      .lean());
  await Customer.updateOne(
    { _id: session.user, onlineUntil: session.onlineUntil },
    { $set: { onlineUntil: otherDevice?.onlineUntil ?? ended }, $max: { lastSeenAt: ended } },
  );
  Object.assign(session, { lastActiveAt: ended, onlineUntil: ended });
}

/** Account disabled / password reset (every device signed out): offline now. */
export function forceOffline(customerId, now = Date.now()) {
  return Customer.updateOne({ _id: customerId, onlineUntil: { $gt: at(now) } }, { $set: { onlineUntil: at(now) } });
}
