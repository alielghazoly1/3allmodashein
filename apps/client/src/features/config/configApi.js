import { BRAND } from '@3allmoda/shared';
import { api } from '../../app/api';

/** Public settings from the API: support contacts + whether photo uploads work right now. */
export const configApi = api.injectEndpoints({
  endpoints: (build) => ({
    getConfig: build.query({
      query: () => '/config',
      keepUnusedDataFor: 600,
    }),
  }),
});

export const { useGetConfigQuery } = configApi;

const FALLBACK = { support: { whatsapp: null, instagram: BRAND.instagram }, uploads: { available: true } };

/** Always returns usable settings (falls back to defaults while loading or offline). */
export function useAppConfig() {
  const { data } = useGetConfigQuery(undefined, { pollingInterval: 5 * 60_000 });
  return data ?? FALLBACK;
}
