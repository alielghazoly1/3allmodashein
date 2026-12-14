import { useMemo, useState } from 'react';
import { SHEIN_MAX_QTY } from '@3allmoda/shared';
import { lineTotal, unitSar } from '../pricing';

/**
 * The size and quantity picked for one product (mount it again — key={goodsId} — for another product or colour).
 *   const choice = useProductChoice(product, rate);
 *   choice.size · choice.setSize(key) · choice.qty · choice.setQty(n) · choice.unit (riyals) · choice.total { sar, egp }
 *   choice.needsSize — the product has sizes and none is picked yet
 * A single size in stock is picked by itself; the quantity never goes over the size's stock when SHEIN gives it.
 */
export function useProductChoice(product, rate) {
  const inStock = product.sizes.filter((size) => size.inStock);
  const [sizeKey, setSizeKey] = useState(inStock.length === 1 ? inStock[0].key : null);
  const [wantedQty, setQty] = useState(1);

  const size = product.sizes.find((item) => item.key === sizeKey) ?? null;
  const maxQty = Math.max(1, Math.min(SHEIN_MAX_QTY, size?.stock || product.stock || SHEIN_MAX_QTY));
  const qty = Math.min(wantedQty, maxQty);
  const unit = unitSar(product.price, size);

  return useMemo(
    () => ({
      size,
      setSize: setSizeKey,
      qty,
      setQty,
      maxQty,
      unit,
      total: lineTotal(unit, qty, rate),
      needsSize: product.sizes.length > 0 && !size,
    }),
    [size, qty, maxQty, unit, rate, product.sizes.length],
  );
}
