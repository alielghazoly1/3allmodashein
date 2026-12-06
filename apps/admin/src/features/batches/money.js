import { PERMISSIONS as P } from '@3allmoda/shared';

/** A GSH's account (paid / still to pay) is for the GSH team and the people who see money (as the API decides). */
export const canSeeBatchMoney = (permissions = []) => permissions.includes(P.BATCHES_MANAGE) || permissions.includes(P.FINANCE_READ);
