import { useCallback, useMemo } from 'react';
import { useSearchParams } from 'react-router';

/**
 * Filters that live in the URL (?status=pending&q=010&page=2) — shareable links,
 * working back button, and they survive a page refresh.
 *   const [filters, setFilters] = useUrlState({ status: '', q: '', page: '1' });
 *   setFilters({ status: 'pending', page: undefined })
 * `defaults` must be a constant defined outside the component.
 * `preventScrollReset`: stay where the page is scrolled (state that opens things in place, not a new page of results).
 */
export function useUrlState(defaults, { preventScrollReset = false } = {}) {
  const [params, setParams] = useSearchParams();

  const state = useMemo(() => {
    const values = { ...defaults };
    for (const key of Object.keys(defaults)) {
      if (params.has(key)) values[key] = params.get(key);
    }
    return values;
  }, [params, defaults]);

  const update = useCallback(
    (patch) => {
      setParams(
        (previous) => {
          const next = new URLSearchParams(previous);
          for (const [key, value] of Object.entries(patch)) {
            if (value === undefined || value === null || value === '' || String(value) === defaults[key]) next.delete(key);
            else next.set(key, String(value));
          }
          return next;
        },
        { replace: true, preventScrollReset },
      );
    },
    [setParams, defaults, preventScrollReset],
  );

  return [state, update];
}
