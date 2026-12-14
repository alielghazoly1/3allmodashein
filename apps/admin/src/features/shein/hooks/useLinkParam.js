import { useMemo } from 'react';
import { useSearchParams } from 'react-router';
import { sheinLookupSchema } from '@3allmoda/shared';

/**
 * The SHEIN link a page shows lives in its address (?link=…): a reload, back / forward and a shared address keep it.
 *   const [link, setLink] = useLinkParam();   // link: cleaned by sheinLookupSchema, or null
 */
export function useLinkParam() {
  const [params, setParams] = useSearchParams();
  const raw = params.get('link');
  const link = useMemo(() => {
    const parsed = raw ? sheinLookupSchema.safeParse({ link: raw }) : null;
    return parsed?.success ? parsed.data.link : null;
  }, [raw]);
  return [link, (next) => setParams(next ? { link: next } : {})];
}
