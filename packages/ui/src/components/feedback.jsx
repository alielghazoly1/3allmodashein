import { CircleAlert, CircleCheckBig, Info, LoaderCircle, PackageOpen, TriangleAlert } from 'lucide-react';
import { cn } from '../utils/cn.js';
import { LogoMark } from './brand.jsx';

const ALERT_TONES = {
  info: { box: 'border-sky-200 bg-sky-50 text-sky-900', icon: Info, iconClass: 'text-sky-600' },
  success: { box: 'border-emerald-200 bg-emerald-50 text-emerald-900', icon: CircleCheckBig, iconClass: 'text-emerald-600' },
  warning: { box: 'border-amber-200 bg-amber-50 text-amber-900', icon: TriangleAlert, iconClass: 'text-amber-600' },
  danger: { box: 'border-rose-200 bg-rose-50 text-rose-900', icon: CircleAlert, iconClass: 'text-rose-600' },
  brand: { box: 'border-blush-200 bg-blush-50/70 text-ink', icon: Info, iconClass: 'text-blush-600' },
};

export function Alert({ tone = 'info', title, icon, action, className, children }) {
  const style = ALERT_TONES[tone];
  const Icon = icon ?? style.icon;
  return (
    <div role={tone === 'danger' ? 'alert' : 'status'} className={cn('flex gap-3 rounded-2xl border p-4', style.box, className)}>
      <Icon className={cn('mt-0.5 size-5 shrink-0', style.iconClass)} aria-hidden />
      <div className="min-w-0 flex-1 text-sm leading-relaxed wrap-anywhere">
        {title && <p className="font-bold">{title}</p>}
        {children && <div className={cn(title && 'mt-0.5', 'opacity-90')}>{children}</div>}
        {action && <div className="mt-3">{action}</div>}
      </div>
    </div>
  );
}

export function EmptyState({ icon: Icon = PackageOpen, title, description, action, className }) {
  return (
    <div className={cn('flex flex-col items-center px-6 py-14 text-center', className)}>
      <div className="relative mb-5">
        <div className="absolute inset-0 -z-10 scale-150 rounded-full bg-blush-100/70 blur-2xl" />
        <span className="grid size-16 place-items-center rounded-3xl bg-white shadow-soft ring-1 ring-line">
          <Icon className="size-7 text-blush-600" aria-hidden />
        </span>
      </div>
      <h3 className="text-lg font-bold text-ink">{title}</h3>
      {description && <p className="mt-1.5 max-w-sm text-sm leading-relaxed text-ink-soft">{description}</p>}
      {action && <div className="mt-6">{action}</div>}
    </div>
  );
}

export function Spinner({ className }) {
  return <LoaderCircle className={cn('size-5 animate-spin text-blush-600', className)} aria-label="جاري التحميل" />;
}

/** Full-page loading state (app start, lazy pages). */
export function PageLoader({ label = 'جاري التحميل…' }) {
  return (
    <div className="grid min-h-[60dvh] place-items-center">
      <div className="flex flex-col items-center gap-4">
        <LogoMark className="size-14 animate-pulse" />
        <span className="text-sm text-ink-muted">{label}</span>
      </div>
    </div>
  );
}

export function Skeleton({ className }) {
  return <div className={cn('animate-pulse rounded-xl bg-cream-200/80', className)} />;
}
