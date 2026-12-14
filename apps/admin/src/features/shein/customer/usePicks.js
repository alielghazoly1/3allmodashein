import { useEffect, useState } from 'react';
import { sheinImage } from '@3allmoda/shared';
import { MAX_PICKS, loadPicks, pickId, savePicks } from './picksStorage';

/** A product as picked → a line of the order. */
export const pickOf = ({ product, size, qty, maxQty, sar }) => ({
  id: pickId(product.goodsId, size),
  goodsId: product.goodsId,
  name: product.name,
  color: product.color ?? null,
  size: size ? { key: size.key, label: size.label } : null,
  qty,
  maxQty,
  sar,
  image: product.images[0] ? sheinImage(product.images[0], 220) : null,
  link: product.link ?? null,
});

/**
 * «طلبك»: the products a customer picked, kept on this device for `owner` (the signed-in account).
 *   const order = usePicks(user.id);
 *   order.picks · order.add(pick) → 'added' | 'more' (same product and size: quantity added) | 'full'
 *   order.setQty(id, qty) · order.remove(id) · order.restore(pick, index) (undo a removal) · order.clear()
 */
export function usePicks(owner) {
  const [picks, setPicks] = useState(() => loadPicks(owner));

  useEffect(() => {
    savePicks(owner, picks);
  }, [owner, picks]);

  const add = (pick) => {
    const same = picks.find((line) => line.id === pick.id);
    if (!same && picks.length >= MAX_PICKS) return 'full';
    setPicks(
      same
        ? picks.map((line) => (line.id === pick.id ? { ...pick, qty: Math.min(pick.maxQty, line.qty + pick.qty) } : line))
        : [...picks, pick],
    );
    return same ? 'more' : 'added';
  };

  return {
    picks,
    add,
    setQty: (id, qty) => setPicks((lines) => lines.map((line) => (line.id === id ? { ...line, qty: Math.min(line.maxQty, Math.max(1, qty)) } : line))),
    remove: (id) => setPicks((lines) => lines.filter((line) => line.id !== id)),
    restore: (pick, index) =>
      setPicks((lines) => (lines.some((line) => line.id === pick.id) || lines.length >= MAX_PICKS ? lines : [...lines.slice(0, index), pick, ...lines.slice(index)])),
    clear: () => setPicks([]),
  };
}
