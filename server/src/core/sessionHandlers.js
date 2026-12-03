import { ApiError } from './ApiError.js';
import { listSessions, revokeSessions } from './session.js';
import { Session } from '../models/Session.js';
import { toSessionItem } from '../serializers/session.serializer.js';

/**
 * «الأجهزة المسجّل منها» for the signed-in account (customers and team alike):
 *   GET    /sessions          the devices
 *   DELETE /sessions/others   sign out every other device
 *   DELETE /sessions/:id      sign out one device
 * Use after requireCustomer / requireAdmin.
 */
export function sessionHandlers(kind) {
  return {
    async list(req, res) {
      const sessions = await listSessions(kind, req[kind]);
      const items = sessions.map((session) => toSessionItem(session, req.authSession._id));
      items.sort((a, b) => Number(b.current) - Number(a.current)); // this device first, then most recently used
      res.json({ items });
    },

    async revokeOthers(req, res) {
      const { deletedCount } = await revokeSessions(kind, req[kind]._id, { except: req.authSession._id });
      res.json({ message: deletedCount ? 'تم تسجيل الخروج من كل الأجهزة التانية' : 'مفيش أجهزة تانية مسجّل منها', count: deletedCount });
    },

    async revoke(req, res) {
      const { id } = req.validated.params;
      if (id === String(req.authSession._id)) {
        throw ApiError.badRequest('ده الجهاز اللي إنت فاتح منه — استخدم «تسجيل الخروج»', undefined, 'CURRENT_SESSION');
      }
      const { deletedCount } = await Session.deleteOne({ _id: id, kind, user: req[kind]._id });
      if (!deletedCount) throw ApiError.notFound('الجهاز ده مش مسجّل دخول دلوقتي');
      res.json({ message: 'تم تسجيل الخروج من الجهاز ده' });
    },
  };
}
