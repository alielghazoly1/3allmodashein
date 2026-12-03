import { ShieldX } from 'lucide-react';
import { Card, EmptyState } from '@3allmoda/ui';
import { usePermissions } from '../features/auth/useAuth';

/** Shows its children only to admins holding `permission`. */
export function RequirePermission({ permission, children }) {
  const { can } = usePermissions();
  if (can(permission)) return children;
  return (
    <Card>
      <EmptyState icon={ShieldX} title="مش مسموح لك تفتح الصفحة دي" description="الصفحة دي محتاجة صلاحية مش موجودة في حسابك. لو محتاجها كلّم المالك." />
    </Card>
  );
}

/** Inline version: <Can permission={P.FINANCE_READ}>…</Can> */
export function Can({ permission, children, fallback = null }) {
  const { can } = usePermissions();
  return can(permission) ? children : fallback;
}
