import { useEffect, useState } from 'react';

/** Data-URL preview of a File (no object-URL leaks, safe under StrictMode). */
export function useFilePreview(file) {
  const [preview, setPreview] = useState({ file: null, url: null });

  useEffect(() => {
    if (!file) return undefined;
    let cancelled = false;
    const reader = new FileReader();
    reader.onload = () => {
      if (!cancelled) setPreview({ file, url: reader.result });
    };
    reader.readAsDataURL(file);
    return () => {
      cancelled = true;
      if (reader.readyState === FileReader.LOADING) reader.abort();
    };
  }, [file]);

  return file && preview.file === file ? preview.url : null;
}
