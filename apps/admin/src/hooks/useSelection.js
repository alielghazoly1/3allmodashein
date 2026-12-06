import { useCallback, useMemo, useState } from 'react';

/**
 * Rows picked in a list, kept while more pages load (an infinite list): id → the row itself, so the actions know
 * what was picked (its status, its customer…) even after it scrolled away.
 *   const selection = useSelection();
 *   selection.toggle(row) · selection.setMany(rows, true) · selection.clear() · selection.has(id) · selection.rows
 */
export function useSelection() {
  const [picked, setPicked] = useState(() => new Map());

  const toggle = useCallback((row) => {
    setPicked((current) => {
      const next = new Map(current);
      if (next.has(row.id)) next.delete(row.id);
      else next.set(row.id, row);
      return next;
    });
  }, []);

  const setMany = useCallback((rows, on) => {
    setPicked((current) => {
      const next = new Map(current);
      for (const row of rows) {
        if (on) next.set(row.id, row);
        else next.delete(row.id);
      }
      return next;
    });
  }, []);

  const clear = useCallback(() => setPicked(new Map()), []);

  return useMemo(
    () => ({
      rows: [...picked.values()],
      ids: [...picked.keys()],
      count: picked.size,
      has: (id) => picked.has(id),
      toggle,
      setMany,
      clear,
    }),
    [picked, toggle, setMany, clear],
  );
}
