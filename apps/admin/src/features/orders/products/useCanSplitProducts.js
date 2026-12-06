import { ORDER_STATUS, canEditProducts } from '@3allmoda/shared';
import { usePermissions } from '../../auth/useAuth';

/** Can this member split the order into its products (the payment reviewer, the GSH team) — while it is still open? */
export function useCanSplitProducts(order) {
  const { permissions } = usePermissions();
  return canEditProducts(permissions) && order.status !== ORDER_STATUS.DELIVERED;
}
