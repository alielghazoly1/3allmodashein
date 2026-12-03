import { useEffect } from 'react';
import { BRAND } from '@3allmoda/shared';

/** Sets the browser tab title: "طلباتي · 3allmodashein" */
export function useDocumentTitle(title, suffix = BRAND.name) {
  useEffect(() => {
    document.title = title ? `${title} · ${suffix}` : suffix;
  }, [title, suffix]);
}
