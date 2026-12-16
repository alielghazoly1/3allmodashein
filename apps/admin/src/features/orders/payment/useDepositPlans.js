import { useGetSarRatesQuery } from '../ordersApi';

const NO_PLANS = Object.freeze([]);

/** «خطط الديبوزيت» as saved: { plans: [{ percent, rate }], updatedBy, updatedAt, isLoading } — for whoever prices orders. */
export function useDepositPlans() {
  const { data, isLoading } = useGetSarRatesQuery();
  const saved = data?.depositPlans;
  return { plans: saved?.plans ?? NO_PLANS, updatedBy: saved?.updatedBy ?? null, updatedAt: saved?.updatedAt ?? null, isLoading };
}
