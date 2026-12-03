import { useCallback, useEffect, useLayoutEffect, useRef } from 'react';

/** Returns a function that runs `callback` only after the user stops calling it for `delay` ms. */
export function useDebouncedCallback(callback, delay = 350) {
  const callbackRef = useRef(callback);
  const timerRef = useRef(null);

  useLayoutEffect(() => {
    callbackRef.current = callback;
  });

  useEffect(() => () => clearTimeout(timerRef.current), []);

  return useCallback(
    (...args) => {
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(() => callbackRef.current(...args), delay);
    },
    [delay],
  );
}
