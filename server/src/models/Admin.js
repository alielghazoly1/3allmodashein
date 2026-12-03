import mongoose from 'mongoose';
import { ROLE_LIST, permissionsForRoles } from '@3allmoda/shared';
import { loginProtection } from './plugins/loginProtection.js';

const adminSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 60 },
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, match: /^[a-z0-9._-]{3,30}$/ },
    passwordHash: { type: String, required: true, select: false },
    roles: {
      type: [{ type: String, enum: ROLE_LIST }],
      validate: { validator: (roles) => roles.length > 0, message: 'An admin needs at least one role' },
    },
    isActive: { type: Boolean, default: true },
    tokenVersion: { type: Number, default: 0 },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'Admin' },
  },
  { timestamps: true },
);

adminSchema.virtual('permissions').get(function permissions() {
  return permissionsForRoles(this.roles);
});

adminSchema.methods.can = function can(permission) {
  return this.permissions.includes(permission);
};

adminSchema.plugin(loginProtection);

export const Admin = mongoose.model('Admin', adminSchema);
