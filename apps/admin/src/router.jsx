import { lazy } from 'react';
import { createBrowserRouter } from 'react-router';
import { PERMISSIONS as P } from '@3allmoda/shared';
import { GuestOnly, RequireAuth, RouteError } from '@3allmoda/ui';
import RootLayout from './components/layout/RootLayout';
import AdminLayout from './components/layout/AdminLayout';
import { RequirePermission } from './components/RequirePermission';
import { useAuth } from './features/auth/useAuth';

const LoginPage = lazy(() => import('./features/auth/LoginPage'));
const DashboardPage = lazy(() => import('./features/dashboard/DashboardPage'));
const OrdersPage = lazy(() => import('./features/orders/pages/OrdersPage'));
const OrderDetailsPage = lazy(() => import('./features/orders/pages/OrderDetailsPage'));
const BatchesPage = lazy(() => import('./features/batches/pages/BatchesPage'));
const BatchDetailsPage = lazy(() => import('./features/batches/pages/BatchDetailsPage'));
const TrackingPage = lazy(() => import('./features/batches/pages/TrackingPage'));
const SortingPage = lazy(() => import('./features/sorting/pages/SortingPage'));
const ShortagesPage = lazy(() => import('./features/shortages/pages/ShortagesPage'));
const ShippingPage = lazy(() => import('./features/shipping/pages/ShippingPage'));
const CustomersPage = lazy(() => import('./features/customers/pages/CustomersPage'));
const CustomerDetailsPage = lazy(() => import('./features/customers/pages/CustomerDetailsPage'));
const TeamPage = lazy(() => import('./features/team/pages/TeamPage'));
const MemberPage = lazy(() => import('./features/team/pages/MemberPage'));
const AccountPage = lazy(() => import('./features/account/AccountPage'));
const SupportInboxPage = lazy(() => import('./features/support/pages/SupportInboxPage'));
const SupportTicketPage = lazy(() => import('./features/support/pages/SupportTicketPage'));
const ActivityPage = lazy(() => import('./features/activity/ActivityPage'));
const SettingsPage = lazy(() => import('./features/settings/SettingsPage'));
const SheinPage = lazy(() => import('./features/shein/SheinPage'));
const SheinCustomerPage = lazy(() => import('./features/shein/SheinCustomerPage'));
const NotFoundPage = lazy(() => import('./pages/NotFoundPage'));

function PrivateRoutes() {
  const { isAuthenticated } = useAuth();
  return <RequireAuth allowed={isAuthenticated} redirectTo="/login" />;
}

function PublicRoutes() {
  const { isAuthenticated } = useAuth();
  return <GuestOnly allowed={!isAuthenticated} redirectTo="/" />;
}

const guard = (permission, element) => <RequirePermission permission={permission}>{element}</RequirePermission>;

// "/" locally, "/admin" when the dashboard is served under /admin/ (Vercel)
const basename = import.meta.env.BASE_URL.replace(/\/$/, '') || '/';

export const router = createBrowserRouter([
  {
    element: <RootLayout />,
    errorElement: <RouteError />,
    children: [
      { element: <PublicRoutes />, children: [{ path: 'login', element: <LoginPage /> }] },
      {
        element: <PrivateRoutes />,
        children: [
          {
            element: <AdminLayout />,
            children: [
              { index: true, element: <DashboardPage /> },
              { path: 'orders', element: guard(P.ORDERS_READ, <OrdersPage />) },
              { path: 'orders/:id', element: guard(P.ORDERS_READ, <OrderDetailsPage />) },
              { path: 'gsh', element: guard(P.BATCHES_READ, <BatchesPage />) },
              { path: 'gsh/:id', element: guard(P.BATCHES_READ, <BatchDetailsPage />) },
              { path: 'tracking', element: guard(P.BATCHES_READ, <TrackingPage />) },
              { path: 'sorting', element: guard(P.WAREHOUSE_MANAGE, <SortingPage />) },
              { path: 'shortages', element: guard(P.SHORTAGES_MANAGE, <ShortagesPage />) },
              { path: 'shipping', element: guard(P.SHIPPING_MANAGE, <ShippingPage />) },
              { path: 'shein', element: guard(P.SHEIN_LOOKUP, <SheinPage />) },
              { path: 'shein/customer', element: guard(P.SHEIN_LOOKUP, <SheinCustomerPage />) },
              { path: 'customers', element: guard(P.CUSTOMERS_READ, <CustomersPage />) },
              { path: 'customers/:id', element: guard(P.CUSTOMERS_READ, <CustomerDetailsPage />) },
              { path: 'support', element: guard(P.SUPPORT_MANAGE, <SupportInboxPage />) },
              { path: 'support/:id', element: guard(P.SUPPORT_MANAGE, <SupportTicketPage />) },
              { path: 'team', element: guard(P.ADMINS_MANAGE, <TeamPage />) },
              { path: 'team/:id', element: guard(P.ADMINS_MANAGE, <MemberPage />) },
              { path: 'activity', element: guard(P.ACTIVITY_READ, <ActivityPage />) },
              { path: 'settings', element: guard(P.SETTINGS_MANAGE, <SettingsPage />) },
              { path: 'account', element: <AccountPage /> },
              { path: '*', element: <NotFoundPage /> },
            ],
          },
        ],
      },
    ],
  },
], { basename });
