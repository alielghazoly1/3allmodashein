import { Navigate, Outlet, isRouteErrorResponse, useLocation, useRouteError } from 'react-router';
import { RefreshCw, SearchX, TriangleAlert } from 'lucide-react';
import { EmptyState } from './feedback.jsx';
import { Button } from './Button.jsx';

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
