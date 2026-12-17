import { useEffect, useState } from 'react';
import { useDispatch } from 'react-redux';
import { sortingApi } from './sortingApi';

const IDLE_MS = 60_000;

/** What an older version downloaded to search on the device itself (~110 MB): given back. */
function dropOldDownload() {
  globalThis.caches?.delete('visual-model-1').catch(() => {});
  try {
    localStorage.removeItem('visual-ready:visual-model-1');
  } catch {
    // private window: nothing was kept
  }
}

/**
 * While the desk is open the server gets ready for search by photo: its model is loaded, then photos it hasn't read yet
 * are read, a few seconds at a time. Nothing is downloaded here. → { left, total } (null until known)
 */
export function usePhotoSearchReady() {
  const dispatch = useDispatch();
  const [counts, setCounts] = useState(null);

  useEffect(() => {
    dropOldDownload();
    let stopped = false;
    let timer;
    const round = async () => {
      let wait = IDLE_MS; // all read: look again in a minute (a new bag arrived…)
      if (!document.hidden) {
        try {
          const now = await dispatch(sortingApi.endpoints.preparePhotos.initiate(undefined, { track: false })).unwrap();
          if (stopped) return;
          setCounts(now);
          if (now.left) wait = 0;
        } catch {
          // no connection: in a minute
        }
      }
      if (!stopped) timer = setTimeout(round, wait);
    };
    round();
    return () => {
      stopped = true;
      clearTimeout(timer);
    };
  }, [dispatch]);

  return counts;
}
