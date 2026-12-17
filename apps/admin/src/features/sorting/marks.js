import { toast } from 'sonner';
import { notifyError } from '@3allmoda/ui';
import { useSetFoundMutation } from './sortingApi';

/** The photos of orders, one after the other: [{ photo, order }]. */
export const entriesOf = (orders = []) => orders.flatMap((order) => order.photos.map((photo) => ({ photo, order })));

/** Every photo of the order was found. */
export const isComplete = (order) => order.photos.length > 0 && order.photos.every((photo) => photo.found);

/**
 * «لقيتها» on a photo, or taken back. `onComplete(order)`: that was the order's last piece.
 * `code`: the barcode scanned on the piece, remembered for the next time it is scanned.
 */
export function useMarkFound({ onComplete } = {}) {
  const [setFound, { isLoading }] = useSetFoundMutation();
  const mark = async ({ photo, order }, found, code) => {
    try {
      const saved = await setFound({ id: order.id, photo: photo.id, found, code }).unwrap();
      if (found && isComplete(saved)) onComplete?.(saved);
      else if (found) toast.success(`اتعلّمت لـ ${saved.customer?.name ?? order.customer?.name ?? 'العميل'} — فاضل ${saved.photos.filter((item) => !item.found).length}`);
      return saved;
    } catch (err) {
      notifyError(err);
      return null;
    }
  };
  return { mark, isMarking: isLoading };
}
