import { lazy } from 'react';
import { Navigate, createBrowserRouter } from 'react-router';
import { GuestOnly, RequireAuth, RouteError } from '@3allmoda/ui';
import RootLayout from './components/layout/RootLayout';
import AppLayout from './components/layout/AppLayout';
import { useAuth } from './features/auth/useAuth';
import { guestLandingPath } from './features/auth/returningVisitor';

// Pages are split into their own chunks and loaded on demand.
const AuthLayout = lazy(() => import('./features/auth/components/AuthLayout'));
const LoginPage = lazy(() => import('./features/auth/pages/LoginPage'));
const RegisterPage = lazy(() => import('./features/auth/pages/RegisterPage'));
const OrdersPage = lazy(() => import('./features/orders/pages/OrdersPage'));
const NewOrderPage = lazy(() => import('./features/orders/pages/NewOrderPage'));
const OrderDetailsPage = lazy(() => import('./features/orders/pages/OrderDetailsPage'));
const AccountPage = lazy(() => import('./features/account/AccountPage'));
const SupportPage = lazy(() => import('./features/support/pages/SupportPage'));
const NewTicketPage = lazy(() => import('./features/support/pages/NewTicketPage'));
const TicketPage = lazy(() => import('./features/support/pages/TicketPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

/** Signed-out visitors land on «اعمل حسابك» — or on «تسجيل الدخول» if this device had an account before. */
function PrivateRoutes() {
  const { isAuthenticated } = useAuth();
  return <RequireAuth allowed={isAuthenticated} redirectTo={guestLandingPath()} />;
}

function PublicRoutes() {
  const { isAuthenticated } = useAuth();
  return <GuestOnly allowed={!isAuthenticated} redirectTo="/orders" />;
}

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      {
        element: <PublicRoutes />,
        children: [
          {
            element: <AuthLayout />,
            children: [
              { path: 'login', element: <LoginPage /> },
              { path: 'register', element: <RegisterPage /> },
            ],
          },
        ],
      },
      {
        element: <PrivateRoutes />,
        children: [
          {
            element: <AppLayout />,
            children: [
              { index: true, element: <Navigate to="/orders" replace /> },
              { path: 'orders', element: <OrdersPage /> },
              { path: 'orders/new', element: <NewOrderPage /> },
              { path: 'orders/:id', element: <OrderDetailsPage /> },
              { path: 'account', element: <AccountPage /> },
              { path: 'support', element: <SupportPage /> },
              { path: 'support/new', element: <NewTicketPage /> },
              { path: 'support/:id', element: <TicketPage /> },
            ],
          },
        ],
      },
      { path: '*', element: <NotFoundPage /> },
    ],
  },
]);
