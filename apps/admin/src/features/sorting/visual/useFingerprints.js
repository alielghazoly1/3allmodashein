import { useEffect, useState, useSyncExternalStore } from 'react';
import { useDispatch } from 'react-redux';
import { VISUAL } from '@3allmoda/shared';
import { sortingApi } from '../sortingApi';
import { embedPhoto, getState, prepare, subscribe, wasPrepared } from './engine';

/** { status, progress } of the search engine on this device. */
export const useVisualEngine = () => useSyncExternalStore(subscribe, getState);

/**
 * While the desk is open: makes the fingerprints still missing, a few at a time, quietly — only on a device where search
 * by photo was prepared. Each one is made once for the whole team. → { left, total } (null until known)
 */
export function useFingerprints() {
  const dispatch = useDispatch();
  const { status } = useVisualEngine();
  const [counts, setCounts] = useState(null);

  useEffect(() => {
    if (wasPrepared()) prepare().catch(() => {}); // shown as «error», with its own button
  }, []);

  useEffect(() => {
    if (status !== 'ready') return undefined;
    let stopped = false;
    let timer;
    const skipped = new Set(); // photos this device couldn't read
    const round = async () => {
      let wait = 60_000; // nothing missing: look again in a minute (a new bag arrived…)
      try {
        const missing = await dispatch(sortingApi.endpoints.getMissingVectors.initiate(Math.min(60, VISUAL.batch + skipped.size), { forceRefetch: true, subscribe: false })).unwrap();
        if (stopped) return;
        setCounts({ left: missing.left, total: missing.total });
        const todo = missing.items.filter((item) => !skipped.has(item.id)).slice(0, VISUAL.batch);
        const items = [];
        for (const { id, url } of todo) {
          if (stopped) return;
          try {
            items.push({ id, vector: await embedPhoto(url) });
          } catch {
            skipped.add(id);
          }
        }
        if (items.length) await dispatch(sortingApi.endpoints.saveVectors.initiate({ version: VISUAL.version, items })).unwrap();
        if (todo.length) wait = 0;
      } catch {
        wait = 30_000; // no connection: later
      }
      if (!stopped) timer = setTimeout(round, wait);
    };
    round();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [status, dispatch]);

  return counts;
}
