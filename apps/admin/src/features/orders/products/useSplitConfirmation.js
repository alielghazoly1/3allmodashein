import { toast } from 'sonner';
import { ORDER_STATUS } from '@3allmoda/shared';
import { notifyError } from '@3allmoda/ui';
import { useConfirmSplitMutation, useUnconfirmSplitMutation } from '../ordersApi';
import { useCanSplitProducts } from './useCanSplitProducts';

/**
 * «تأكيد التقسيم» of one order — its own step, by whoever splits, apart from confirming the money:
 *   needed  — there is a list, priced, and it is not confirmed yet (or was saved again after it was confirmed)
 *   priced  — the order has its price in riyals and its rate (confirming waits for them)
 *   confirm() — the list as shown (its version: someone saving in between → refresh) · undo() — taken back
 */
export function useSplitConfirmation(order) {
  const canSplit = useCanSplitProducts(order);
  const [confirmSplit, { isLoading: confirming }] = useConfirmSplitMutation();
  const [unconfirmSplit, { isLoading: undoing }] = useUnconfirmSplitMutation();
  const hasList = order.products.length > 0 && !order.productsLegacy;
  const canConfirm = canSplit && hasList && order.status !== ORDER_STATUS.REJECTED;
  // confirming needs the order priced (its price in riyals and its riyal rate)
  const priced = order.payment?.orderPriceSar != null && order.payment?.sarRate != null;

  const confirm = async () => {
    try {
      await confirmSplit({ id: order.id, rev: order.productsRev }).unwrap();
      toast.success('اتأكد التقسيم — المنتجات جاهزة تتطلب');
    } catch (err) {
      notifyError(err);
    }
  };

  const undo = async () => {
    try {
      await unconfirmSplit(order.id).unwrap();
      toast.success('اتلغى تأكيد التقسيم');
    } catch (err) {
      notifyError(err);
    }
  };

  return {
    canConfirm,
    priced,
    needed: canConfirm && priced && (!order.split || order.split.edited),
    confirm,
    undo,
    busy: confirming || undoing,
    confirming,
  };
}
