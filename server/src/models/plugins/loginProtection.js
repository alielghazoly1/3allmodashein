/**
 * Account-wide brute-force protection shared by customers and admins:
 * after 10 wrong passwords in a row — from any networks — the account is locked for 15 minutes.
 * (One network is already stopped after 5 wrong tries on the account: core/loginGuard.js.)
 * Counters are updated atomically, so parallel attempts cannot bypass the limit.
 */
export const LOGIN_PROTECTION = Object.freeze({ maxAttempts: 10, lockMinutes: 15 });

export function loginProtection(schema) {
  schema.add({
    failedLoginAttempts: { type: Number, default: 0, select: false },
    lockUntil: { type: Date, select: false },
    lastLoginAt: { type: Date },
  });

  schema.methods.isLocked = function isLocked() {
    return Boolean(this.lockUntil && this.lockUntil.getTime() > Date.now());
  };

  schema.statics.recordFailedLogin = async function recordFailedLogin(id) {
    const doc = await this.findOneAndUpdate(
      { _id: id },
      { $inc: { failedLoginAttempts: 1 } },
      { returnDocument: 'after' },
    )
      .select('+failedLoginAttempts')
      .lean();

    if (doc && doc.failedLoginAttempts >= LOGIN_PROTECTION.maxAttempts) {
      await this.updateOne(
        { _id: id },
        { $set: { failedLoginAttempts: 0, lockUntil: new Date(Date.now() + LOGIN_PROTECTION.lockMinutes * 60_000) } },
      );
    }
  };

  schema.statics.recordSuccessfulLogin = function recordSuccessfulLogin(id) {
    return this.updateOne(
      { _id: id },
      { $set: { failedLoginAttempts: 0, lastLoginAt: new Date() }, $unset: { lockUntil: 1 } },
    );
  };
}
