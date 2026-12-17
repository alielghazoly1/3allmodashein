import { PERMISSIONS as P, canDeleteShortage, canReportShortage } from '@3allmoda/shared';
import { useAuth, usePermissions } from '../auth/useAuth';

/** Open ones first, then the settled ones — each group in the order they were written. */
export const openFirst = (shortages) => [...shortages.filter((item) => !item.resolved), ...shortages.filter((item) => item.resolved)];

/** What the signed-in member may do with an order's shortages (the server checks the same rules). */
export function useShortageRights(order) {
  const { user } = useAuth();
  const { can } = usePermissions();
  const manage = can(P.SHORTAGES_MANAGE);
  return {
    canAdd: manage && canReportShortage(order.status),
    canResolve: manage,
    canDelete: (shortage) => manage && canDeleteShortage(user, shortage),
  };
}
