import { Suspense } from 'react';
import { Outlet, ScrollRestoration } from 'react-router';
import { OfflineBanner, PageLoader, ReconnectScreen, StatusAudience } from '@3allmoda/ui';
import { useSessionCheck } from '../../features/auth/useAuth';

export default function RootLayout() {
  const { status, retry, isRetrying } = useSessionCheck();

  // the team's names of the stages everywhere in the dashboard («في انتظار التسعير», «في انتظار الفرز»…)
  return (
    <StatusAudience value="team">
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
    </StatusAudience>
  );
}
