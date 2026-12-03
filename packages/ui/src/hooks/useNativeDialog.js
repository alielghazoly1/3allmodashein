import { useEffect, useRef } from 'react';

/** Drives a native <dialog> from React state (focus trap, Esc and top-layer for free). */
export function useNativeDialog(open) {
  const ref = useRef(null);

  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  return ref;
}
