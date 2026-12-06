import { Suspense } from 'react';
import { Link, NavLink, Outlet } from 'react-router';
import { Headset, LogOut, Package, Plus, UserRound } from 'lucide-react';
import { BRAND } from '@3allmoda/shared';
import { Avatar, Button, InstagramIcon, Logo, PageLoader, cn } from '@3allmoda/ui';
import { useAuth, useLogout } from '../../features/auth/useAuth';
import { useGetUnreadSupportQuery } from '../../features/support/supportApi';
import { usePresence } from '../../features/tracking/usePresence';
import { LOGO_URL } from '../../config';

/** Unread replies from the team (polled every minute). */
function useUnreadSupport() {
  const { data = 0 } = useGetUnreadSupportQuery(undefined, { pollingInterval: 60_000, skipPollingIfUnfocused: true });
  return data;
}

function Badge({ count, className }) {
  if (!count) return null;
  return (
    <span className={cn('min-w-5 rounded-full bg-blush-600 px-1.5 text-center text-[11px] leading-5 font-bold text-white tabular-nums', className)}>
      {count > 9 ? '9+' : count}
    </span>
  );
}

const NAV = [
  { to: '/orders', label: 'طلباتي', icon: Package, end: true },
  { to: '/support', label: 'الدعم', icon: Headset, badge: true },
  { to: '/account', label: 'حسابي', icon: UserRound },
];

/**
 * Phones: a floating bar — My orders · New order · Support (the account is the avatar in the header).
 * Rounded, on frosted glass above the page, clear of the phone's home bar; the current page is marked.
 */
function MobileTabBar({ unread }) {
  const tab = ({ isActive }) =>
    cn(
      'relative flex h-12 flex-1 flex-col items-center justify-center gap-0.5 rounded-[18px] text-[11px] font-semibold transition-colors',
      isActive ? 'bg-blush-50 text-blush-700' : 'text-ink-muted active:bg-cream-100',
    );

  return (
    <nav
      aria-label="القائمة"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-30 sm:hidden"
    >
      <div className="mx-auto flex max-w-sm items-center gap-1.5 rounded-[24px] border border-white/70 bg-white/85 p-1.5 shadow-[0_12px_32px_-12px_rgb(64_24_40/0.35)] ring-1 ring-line/60 backdrop-blur-xl">
        <NavLink to="/orders" end className={tab}>
          {({ isActive }) => (
            <>
              <Package className="size-[22px]" strokeWidth={isActive ? 2.3 : 1.9} aria-hidden />
              طلباتي
            </>
          )}
        </NavLink>
        <NavLink
          to="/orders/new"
          className={({ isActive }) =>
            cn(
              'flex h-12 flex-[1.35] items-center justify-center gap-1.5 rounded-[18px] bg-linear-to-br from-blush-500 to-blush-700 px-3 text-sm font-bold text-white shadow-md shadow-blush-900/20 transition active:scale-[0.98]',
              isActive && 'ring-2 ring-blush-200 ring-offset-2 ring-offset-white',
            )
          }
        >
          <Plus className="size-5" strokeWidth={2.6} aria-hidden />
          طلب جديد
        </NavLink>
        <NavLink to="/support" className={tab}>
          {({ isActive }) => (
            <>
              <span className="relative">
                <Headset className="size-[22px]" strokeWidth={isActive ? 2.3 : 1.9} aria-hidden />
                <Badge count={unread} className="absolute -end-3 -top-1.5 ring-2 ring-white" />
              </span>
              الدعم
            </>
          )}
        </NavLink>
      </div>
    </nav>
  );
}

export default function AppLayout() {
  const { user } = useAuth();
  const { logout, isLoggingOut } = useLogout();
  const unread = useUnreadSupport();
  usePresence(); // the team sees the customer «online now»

  return (
    <div className="flex min-h-dvh flex-col bg-brand-glow">
      <header className="sticky top-0 z-30 border-b border-line/70 bg-cream-100/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-4 px-4 sm:h-[72px] sm:px-6">
          <Link to="/orders" aria-label="الرئيسية">
            <Logo src={LOGO_URL} markClassName="size-10" />
          </Link>

          <nav className="hidden items-center gap-1 sm:flex">
            {NAV.map(({ to, label, icon: Icon, end, badge }) => (
              <NavLink
                key={to}
                to={to}
                end={end}
                className={({ isActive }) =>
                  cn(
                    'inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition',
                    isActive ? 'bg-white text-ink shadow-sm ring-1 ring-line' : 'text-ink-soft hover:text-ink',
                  )
                }
              >
                <Icon className="size-4" />
                {label}
                {badge && <Badge count={unread} />}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <Button as={Link} to="/orders/new" size="sm" icon={Plus} className="hidden sm:inline-flex">
              طلب جديد
            </Button>
            <div className="flex items-center gap-2 sm:border-s sm:border-line sm:ps-3">
              <Link to="/account" aria-label="حسابي" className="flex items-center gap-2 rounded-full transition hover:opacity-85">
                <Avatar name={user?.name} className="size-9" />
                <span className="hidden max-w-32 truncate text-sm font-semibold lg:block">{user?.name}</span>
              </Link>
              <Button variant="ghost" size="icon-sm" onClick={logout} disabled={isLoggingOut} aria-label="تسجيل الخروج" title="تسجيل الخروج" className="hidden sm:inline-flex">
                <LogOut className="size-4" />
              </Button>
            </div>
          </div>
        </div>
      </header>

      <main className="mx-auto w-full max-w-5xl flex-1 px-4 pt-6 pb-[calc(7rem+env(safe-area-inset-bottom))] sm:px-6 sm:pt-10 sm:pb-14">
        <Suspense fallback={<PageLoader />}>
          <Outlet />
        </Suspense>
      </main>

      <footer className="hidden border-t border-line/70 sm:block">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-6 text-sm text-ink-muted">
          <span>
            © {new Date().getFullYear()} <span dir="ltr">{BRAND.name}</span>
          </span>
          <div className="flex items-center gap-5">
            <Link to="/support" className="transition hover:text-blush-700">
              الدعم وخدمة العملاء
            </Link>
            <a href={BRAND.instagram} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 transition hover:text-blush-700">
              <InstagramIcon className="size-4" />
              <span dir="ltr">@{BRAND.name}</span>
            </a>
          </div>
        </div>
      </footer>

      <MobileTabBar unread={unread} />
    </div>
  );
}
