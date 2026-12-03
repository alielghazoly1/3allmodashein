import { ACTIVITY, ROLES } from '@3allmoda/shared';
import { Admin } from '../../../models/Admin.js';
import { ApiError } from '../../../core/ApiError.js';
import { hashPassword } from '../../../core/password.js';
import { revokeSessions } from '../../../core/session.js';
import { logActivity } from '../../../services/activity.js';
import { toAdminUser } from '../../../serializers/user.serializer.js';
import { teamWorkload } from './team.stats.js';

/** Team members + how much each one did (today, all time, last action). */
export async function listTeam(_req, res) {
  const admins = await Admin.find().sort({ createdAt: 1 }).lean();
  const workOf = await teamWorkload(admins.map((admin) => admin._id));
  res.json({ items: admins.map((admin) => ({ ...toAdminUser(admin), ...workOf(admin._id) })) });
}

export async function createMember(req, res) {
  const { password, ...data } = req.validated.body;
  const admin = await Admin.create({ ...data, passwordHash: await hashPassword(password), createdBy: req.admin._id });
  await logActivity(req.admin, ACTIVITY.MEMBER_CREATED, { member: admin, details: { roles: admin.roles } });
  res.status(201).json({ admin: toAdminUser(admin) });
}

export async function updateMember(req, res) {
  const { name, roles, isActive, password } = req.validated.body;
  const target = await Admin.findById(req.validated.params.id);
  if (!target) throw ApiError.notFound('العضو ده مش موجود');

  const isSelf = target._id.equals(req.admin._id);
  if (isSelf && (roles !== undefined || isActive === false)) {
    throw ApiError.badRequest('مينفعش تغيّر صلاحياتك أو توقف حسابك بنفسك');
  }
  if (isSelf && password !== undefined) {
    throw ApiError.badRequest('غيّر كلمة المرور بتاعتك من صفحة «حسابي»');
  }

  const losesOwnerAccess =
    target.isActive && target.roles.includes(ROLES.OWNER) && ((roles && !roles.includes(ROLES.OWNER)) || isActive === false);
  if (losesOwnerAccess) {
    const otherOwners = await Admin.countDocuments({ _id: { $ne: target._id }, roles: ROLES.OWNER, isActive: true });
    if (otherOwners === 0) throw ApiError.conflict('لازم يفضل مالك واحد على الأقل في النظام');
  }

  const wasActive = target.isActive;
  const changed = [];
  if (name !== undefined && name !== target.name) changed.push('name');
  if (roles !== undefined && [...roles].sort().join() !== [...target.roles].sort().join()) changed.push('roles');
  if (password !== undefined) changed.push('password');

  if (name !== undefined) target.name = name;
  if (roles !== undefined) target.roles = roles;
  if (isActive !== undefined) target.isActive = isActive;
  if (password !== undefined) target.passwordHash = await hashPassword(password);
  const signOutEverywhere = password !== undefined || isActive === false;
  if (signOutEverywhere) target.tokenVersion += 1;

  await target.save();
  if (signOutEverywhere) await revokeSessions('admin', target._id);

  if (isActive !== undefined && isActive !== wasActive) {
    await logActivity(req.admin, isActive ? ACTIVITY.MEMBER_ENABLED : ACTIVITY.MEMBER_DISABLED, { member: target });
  }
  if (changed.length) {
    await logActivity(req.admin, ACTIVITY.MEMBER_UPDATED, {
      member: target,
      details: { changed, ...(changed.includes('roles') && { roles: target.roles }) },
    });
  }
  res.json({ admin: toAdminUser(target) });
}
