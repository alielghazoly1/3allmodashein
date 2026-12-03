import { Suspense } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';
import { OfflineBanner, PageLoader, ReconnectScreen } from '@3allmoda/ui';
import { useSessionCheck } from '../../features/auth/useAuth';

/** Waits for the session check before rendering any page (no login-page flash). */
export default function RootLayout() {
  const { status, retry, isRetrying } = useSessionCheck();

  return (
    <>
      <OfflineBanner />
      {status === 'checking' ? (
        <PageLoader />
      ) : status === 'unreachable' ? (
        <ReconnectScreen onRetry={retry} retrying={isRetrying} />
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
