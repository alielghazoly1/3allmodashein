import { useCallback, useMemo, useReducer } from 'react';
import { SHEIN_MAX_QTY } from '@3allmoda/shared';
import { totalsOf, unitSar } from '../pricing';

/**
 * What the team keeps of a shared bag: per item, whether it is counted, how many pieces (SHEIN's share has no
 * quantities — each item starts at one) and the size, when the team changed it. Items SHEIN says are sold out start
 * out of the count.
 *   const bag = useBagChoices(items, rate);
 *   bag.lines → [{ item, included, qty, size, sar }] · bag.totals → { pieces, sar, egp, missing }
 *   bag.setQty(key, n) · bag.toggle(key) · bag.setSize(key, size | null)
 */

const initialChoice = (item) => ({ included: item.availability === 'available', qty: 1, size: null });

function reducer(state, action) {
  const current = state[action.key];
  if (!current) return state;
  switch (action.type) {
    case 'qty':
      return { ...state, [action.key]: { ...current, qty: Math.min(SHEIN_MAX_QTY, Math.max(1, action.qty)) } };
    case 'toggle':
      return { ...state, [action.key]: { ...current, included: !current.included } };
    case 'size':
      return { ...state, [action.key]: { ...current, size: action.size } };
    default:
      return state;
  }
}

export function useBagChoices(items, rate) {
  const [choices, dispatch] = useReducer(reducer, items, (list) => Object.fromEntries(list.map((item) => [item.key, initialChoice(item)])));

  const lines = useMemo(
    () => items.map((item) => ({ item, ...choices[item.key], sar: unitSar(item.price, choices[item.key].size) })),
    [items, choices],
  );
  const totals = useMemo(() => totalsOf(lines.filter((line) => line.included), rate), [lines, rate]);

  const setQty = useCallback((key, qty) => dispatch({ type: 'qty', key, qty }), []);
  const toggle = useCallback((key) => dispatch({ type: 'toggle', key }), []);
  const setSize = useCallback((key, size) => dispatch({ type: 'size', key, size }), []);

  return { lines, totals, setQty, toggle, setSize };
}
