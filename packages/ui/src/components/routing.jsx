import { Navigate, Outlet, isRouteErrorResponse, useLocation, useRouteError } from 'react-router';
import { CloudOff, RefreshCw, SearchX, TriangleAlert, WifiOff } from 'lucide-react';
import { EmptyState } from './feedback.jsx';
import { Button } from './Button.jsx';
import { useOnlineStatus } from '../hooks/useOnlineStatus.js';

/** Renders the child routes only for signed-in users; others go to the login page. */
export function RequireAuth({ allowed, redirectTo = '/login' }) {
  const location = useLocation();
  if (allowed) return <Outlet />;
  return <Navigate to={redirectTo} replace state={{ from: `${location.pathname}${location.search}` }} />;
}

/** Login / register pages: signed-in users are sent back where they came from. */
export function GuestOnly({ allowed, redirectTo = '/' }) {
  const location = useLocation();
  if (allowed) return <Outlet />;
  return <Navigate to={location.state?.from ?? redirectTo} replace />;
}

/**
 * The app couldn't ask the server who is signed in (no internet, server down). Nobody is signed out
 * for that: the session is still there, and the check runs again by itself when the connection is back.
 */
export function ReconnectScreen({ onRetry, retrying }) {
  const online = useOnlineStatus();
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <EmptyState
        icon={online ? CloudOff : WifiOff}
        title={online ? 'مش قادرين نوصل للسيرفر' : 'إنت مش متصل بالإنترنت'}
        description={
          online
            ? 'حسابك زي ما هو — بنحاول تاني لوحدنا كل شوية، أو اضغط «جرب تاني».'
            : 'حسابك زي ما هو — أول ما النت يرجع هنكمل من مكانك.'
        }
        action={
          <Button icon={RefreshCw} loading={retrying} onClick={onRetry}>
            جرب تاني
          </Button>
        }
      />
    </div>
  );
}

export function RouteError() {
  const error = useRouteError();
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  return (
    <div className="grid min-h-dvh place-items-center p-6">
      <EmptyState
        icon={notFound ? SearchX : TriangleAlert}
        title={notFound ? 'الصفحة دي مش موجودة' : 'حصلت مشكلة غير متوقعة'}
        description={notFound ? 'ممكن يكون الرابط غلط أو الصفحة اتنقلت.' : 'جرّب تحدّث الصفحة، ولو المشكلة فضلت تواصل معانا.'}
        action={
          <Button icon={RefreshCw} onClick={() => window.location.assign(import.meta.env.BASE_URL ?? '/')}>
            الرجوع للرئيسية
          </Button>
        }
      />
    </div>
  );
}
