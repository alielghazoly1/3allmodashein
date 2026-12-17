import { api } from '../../app/api';

const post = (path) => ({ query: (body) => ({ url: `/data-reset${path}`, method: 'POST', body }) });

/** The answer is the new state: shown at once. */
const saveState = {
  async onQueryStarted(_body, { dispatch, queryFulfilled }) {
    const { data } = await queryFulfilled.catch(() => ({}));
    if (data) dispatch(dataResetApi.util.upsertQueryData('getDataReset', undefined, data));
  },
};

/** «تصفير بيانات التجربة» — TEMPORARY (how to remove it: packages/shared/src/dataReset.js). */
const dataResetApi = api.injectEndpoints({
  endpoints: (build) => ({
    /** → { linked, counts: { orders, customers, batches, tickets } } */
    getDataReset: build.query({ query: () => '/data-reset', keepUnusedDataFor: 0 }),
    /** → { secret, uri } — for the app to scan, shown once */
    linkAuthenticator: build.mutation(post('/authenticator')),
    confirmAuthenticator: build.mutation({ ...post('/authenticator/confirm'), ...saveState }),
    unlinkAuthenticator: build.mutation({ ...post('/authenticator/unlink'), ...saveState }),
    wipeData: build.mutation(post('')),
  }),
});

export const { useGetDataResetQuery, useLinkAuthenticatorMutation, useConfirmAuthenticatorMutation, useUnlinkAuthenticatorMutation, useWipeDataMutation } =
  dataResetApi;
