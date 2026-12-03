import { Suspense } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';
import { OfflineBanner, PageLoader } from '@3allmoda/ui';
import { useSessionCheck } from '../../features/auth/useAuth';

/** Waits for the session check before rendering any page (no login-page flash). */
export default function RootLayout() {
  const status = useSessionCheck();

  return (
    <>
      <OfflineBanner />
      {status === 'checking' ? (
        <PageLoader />
      ) : (
        <>
          <ScrollRestoration />
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </>
      )}
    </>
  );
}
