import { Suspense, useMemo } from 'react';
import { NavLink, Outlet } from 'react-router';
import { Boxes, Calculator, Headset, History, LayoutDashboard, LogOut, Menu, Package, PackageX, Radar, ScanLine, Settings2, Truck, UserCog, UserRound, Users, X } from 'lucide-react';
import { BATCH_STAGE, ORDER_STATUS, ORDER_STATUS_LIST, PERMISSIONS as P, ROLE_META, availableTransitions } from '@3allmoda/shared';
import { Avatar, BrandName, LogoMark, PageLoader, cn, useDisclosure } from '@3allmoda/ui';
import { useAuth, useLogout, usePermissions } from '../../features/auth/useAuth';
import { useGetOrdersSummaryQuery } from '../../features/orders/ordersApi';
import { useGetTicketsSummaryQuery } from '../../features/support/supportApi';
import { useGetBatchesSummaryQuery } from '../../features/batches/batchesApi';
import { useGetShortagesSummaryQuery } from '../../features/shortages/shortagesApi';
import { GlobalSearch } from '../../features/search/GlobalSearch';
import { SystemBanner } from '../../features/system/SystemBanner';
import { LOGO_URL } from '../../config';

const NAV = [
  { to: '/', label: 'الرئيسية', icon: LayoutDashboard, end: true },
  { to: '/orders', label: 'الطلبات', icon: Package, permission: P.ORDERS_READ, badge: 'orders' },
  { to: '/gsh', label: 'GSH', icon: Boxes, permission: P.BATCHES_READ },
  { to: '/tracking', label: 'التراك', icon: Radar, permission: P.BATCHES_READ, badge: 'tracking' },
  { to: '/sorting', label: 'الفرز', icon: ScanLine, permission: P.WAREHOUSE_MANAGE, badge: 'sorting' },
  { to: '/shortages', label: 'النواقص', icon: PackageX, permission: P.SHORTAGES_MANAGE, badge: 'shortages' },
  { to: '/shipping', label: 'الشحن', icon: Truck, permission: P.SHIPPING_MANAGE, badge: 'shipping' },
  { to: '/shein', label: 'تسعير شي إن', icon: Calculator, permission: P.SHEIN_LOOKUP },
  { to: '/support', label: 'الدعم', icon: Headset, permission: P.SUPPORT_MANAGE, badge: 'support' },
  { to: '/customers', label: 'العملاء', icon: Users, permission: P.CUSTOMERS_READ },
  { to: '/team', label: 'الفريق والصلاحيات', icon: UserCog, permission: P.ADMINS_MANAGE },
  { to: '/activity', label: 'سجل العمليات', icon: History, permission: P.ACTIVITY_READ },
  { to: '/settings', label: 'إعدادات الموقع', icon: Settings2, permission: P.SETTINGS_MANAGE },
  { to: '/account', label: 'حسابي', icon: UserRound },
];

const LIVE = { pollingInterval: 60_000, skipPollingIfUnfocused: true };

const BADGE_TITLES = {
  orders: 'طلبات مستنية إجراء منك',
  support: 'رسايل مستنية رد',
  tracking: 'GSH مستنية منك تراك أو تأكيد وصول السعودية',
  shipping: 'طلبات اتفرزت وجاهزة للشحن',
  sorting: 'طلبات في انتظار الفرز',
  shortages: 'طلبات فيها نواقص لسه متحلتش',
};

/**
 * Badges: orders waiting for an action this admin can take, conversations waiting for a reply, GSH waiting for their
 * tracking number, orders ready for the courier, orders with a shortage still open. Orders that have their own desk (shipping, sorting) are counted there.
 */
function useBadges() {
  const { permissions, can } = usePermissions();
  const canShip = can(P.SHIPPING_MANAGE);
  const canSort = can(P.WAREHOUSE_MANAGE);
  const { data: orders } = useGetOrdersSummaryQuery(undefined, { ...LIVE, skip: !can(P.ORDERS_READ) });
  const { data: tickets } = useGetTicketsSummaryQuery(undefined, { ...LIVE, skip: !can(P.SUPPORT_MANAGE) });
  const canTrack = can(P.TRACKING_MANAGE);
  const canSaudi = can(P.SAUDI_RECEIVE);
  const { data: batches } = useGetBatchesSummaryQuery(undefined, { ...LIVE, skip: !canTrack && !canSaudi });
  const { data: shortages } = useGetShortagesSummaryQuery(undefined, { ...LIVE, skip: !can(P.SHORTAGES_MANAGE) });

  return useMemo(
    () => ({
      orders: ORDER_STATUS_LIST.filter((status) => availableTransitions(status, permissions).length > 0)
        .filter((status) => !(canShip && status === ORDER_STATUS.SORTED) && !(canSort && status === ORDER_STATUS.IN_WAREHOUSE))
        .reduce((sum, status) => sum + (orders?.counts[status] ?? 0), 0),
      support: tickets?.counts.open ?? 0,
      // what this member does next on the tracking page: tracking numbers, and/or bags reaching Saudi Arabia
      tracking: (canTrack ? (batches?.counts[BATCH_STAGE.ORDERED] ?? 0) : 0) + (canSaudi ? (batches?.counts[BATCH_STAGE.IN_TRANSIT] ?? 0) : 0),
      shipping: canShip ? (orders?.counts[ORDER_STATUS.SORTED] ?? 0) : 0,
      sorting: canSort ? (orders?.counts[ORDER_STATUS.IN_WAREHOUSE] ?? 0) : 0,
      shortages: shortages?.open ?? 0,
    }),
    [orders, tickets, batches, shortages, permissions, canShip, canSort, canTrack, canSaudi],
  );
}

function Sidebar({ open, onClose }) {
  const { user } = useAuth();
  const { can } = usePermissions();
  const { logout, isLoggingOut } = useLogout();
  const badges = useBadges();

  return (
    <>
      <div
        className={cn('fixed inset-0 z-40 bg-ink/50 backdrop-blur-[2px] transition-opacity lg:hidden', open ? 'opacity-100' : 'pointer-events-none opacity-0')}
        onClick={onClose}
        aria-hidden
      />
      <aside
        className={cn(
          'fixed inset-y-0 start-0 z-50 flex w-[272px] flex-col bg-ink text-cream-50 transition-transform duration-300 lg:sticky lg:top-0 lg:h-dvh lg:translate-x-0',
          open ? 'translate-x-0' : 'translate-x-full',
        )}
      >
        <div
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{ backgroundImage: 'radial-gradient(22rem 18rem at 100% 0%, rgb(194 78 114 / 0.35), transparent 65%)' }}
          aria-hidden
        />
        <div className="relative flex items-center justify-between gap-2 px-5 pt-6 pb-8">
          <div className="flex items-center gap-3">
            <LogoMark src={LOGO_URL} className="size-11" />
            <div>
              <BrandName className="text-lg text-cream-50" />
              <p className="text-xs text-cream-50/55">لوحة التحكم</p>
            </div>
          </div>
          <button type="button" onClick={onClose} className="grid size-9 place-items-center rounded-xl text-cream-50/70 hover:bg-white/10 lg:hidden" aria-label="إغلاق القائمة">
            <X className="size-5" />
          </button>
        </div>

        <nav className="relative flex-1 space-y-1 overflow-y-auto px-3">
          {NAV.filter((item) => !item.permission || can(item.permission)).map(({ to, label, icon: Icon, end, badge }) => (
            <NavLink
              key={to}
              to={to}
              end={end}
              onClick={onClose}
              className={({ isActive }) =>
                cn(
                  'group flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-[15px] font-semibold transition',
                  isActive ? 'bg-white/10 text-white shadow-inner ring-1 ring-white/10' : 'text-cream-50/65 hover:bg-white/5 hover:text-white',
                )
              }
            >
              {({ isActive }) => (
                <>
                  <Icon className={cn('size-5', isActive ? 'text-gold-300' : 'text-cream-50/50 group-hover:text-cream-50/80')} />
                  <span className="flex-1">{label}</span>
                  {badge && badges[badge] > 0 && (
                    <span
                      className="min-w-6 rounded-full bg-blush-500 px-1.5 py-0.5 text-center text-xs font-bold text-white tabular-nums"
                      title={BADGE_TITLES[badge]}
                    >
                      {badges[badge]}
                    </span>
                  )}
                </>
              )}
            </NavLink>
          ))}
        </nav>

        <div className="relative m-3 rounded-2xl bg-white/5 p-3 ring-1 ring-white/10">
          <div className="flex items-center gap-3">
            <Avatar name={user?.name} className="size-10 ring-white/20" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{user?.name}</p>
              <p className="truncate text-xs text-cream-50/55">{user?.roles.map((role) => ROLE_META[role]?.label).join(' · ')}</p>
            </div>
            <button
              type="button"
              onClick={logout}
              disabled={isLoggingOut}
              className="grid size-9 place-items-center rounded-xl text-cream-50/60 transition hover:bg-white/10 hover:text-white"
              aria-label="تسجيل الخروج"
              title="تسجيل الخروج"
            >
              <LogOut className="size-[18px]" />
            </button>
          </div>
        </div>
      </aside>
    </>
  );
}

export default function AdminLayout() {
  const drawer = useDisclosure();
  const { can } = usePermissions();

  return (
    <div className="min-h-dvh bg-cream-100 lg:grid lg:grid-cols-[272px_minmax(0,1fr)]">
      <Sidebar open={drawer.isOpen} onClose={drawer.close} />

      <div className="min-w-0">
        <header className="sticky top-0 z-30 border-b border-line/70 bg-cream-100/85 backdrop-blur-xl">
          <div className="mx-auto flex w-full max-w-7xl items-center gap-3 px-4 py-3 sm:px-6 lg:px-10">
            <button type="button" onClick={drawer.open} className="grid size-10 shrink-0 place-items-center rounded-xl text-ink hover:bg-white lg:hidden" aria-label="فتح القائمة">
              <Menu className="size-6" />
            </button>
            <LogoMark src={LOGO_URL} className="size-9 shrink-0 lg:hidden" />
            {can(P.ORDERS_READ) && can(P.CUSTOMERS_READ) && <GlobalSearch className="min-w-0 flex-1 lg:max-w-2xl" />}
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl px-4 py-6 sm:px-6 lg:px-10 lg:py-8">
          <SystemBanner />
          <Suspense fallback={<PageLoader />}>
            <Outlet />
          </Suspense>
        </main>
      </div>
    </div>
  );
}
