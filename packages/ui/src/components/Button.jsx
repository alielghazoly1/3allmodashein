import { LoaderCircle } from 'lucide-react';
import { cn } from '../utils/cn.js';

const VARIANTS = {
  primary: 'bg-blush-600 text-white shadow-sm shadow-blush-900/10 hover:bg-blush-700 active:bg-blush-800',
  dark: 'bg-ink text-cream-50 hover:bg-ink/90',
  secondary: 'border border-line bg-white text-ink hover:border-blush-300 hover:bg-blush-50/50',
  ghost: 'text-ink-soft hover:bg-blush-50 hover:text-ink',
  danger: 'bg-rose-600 text-white hover:bg-rose-700',
  'danger-soft': 'bg-rose-50 text-rose-700 hover:bg-rose-100',
  success: 'bg-emerald-600 text-white hover:bg-emerald-700',
  whatsapp: 'bg-[#25D366] text-white hover:bg-[#1fb757]',
};

const SIZES = {
  sm: 'h-9 gap-1.5 rounded-xl px-3.5 text-sm',
  md: 'h-11 gap-2 rounded-xl px-5 text-[15px]',
  lg: 'h-13 gap-2.5 rounded-2xl px-6 text-base',
  icon: 'size-10 rounded-xl',
  'icon-sm': 'size-8 rounded-lg',
};

/**
 * <Button variant="primary" size="md" loading icon={Plus}>…</Button>
 * <Button as={Link} to="/orders/new">…</Button>  — any component can be styled as a button
 */
export function Button({
  as: Component = 'button',
  variant = 'primary',
  size = 'md',
  loading = false,
  icon: Icon,
  iconEnd: IconEnd,
  fullWidth = false,
  className,
  children,
  disabled,
  type = 'button',
  ...props
}) {
  const isButton = Component === 'button';
  return (
    <Component
      type={isButton ? type : undefined}
      disabled={isButton ? disabled || loading : undefined}
      aria-disabled={!isButton && disabled ? true : undefined}
      aria-busy={loading || undefined}
      className={cn(
        'inline-flex shrink-0 select-none items-center justify-center font-semibold whitespace-nowrap transition-all duration-150 active:scale-[0.98] disabled:pointer-events-none disabled:opacity-55 aria-disabled:pointer-events-none aria-disabled:opacity-55',
        VARIANTS[variant],
        SIZES[size],
        fullWidth && 'w-full',
        className,
      )}
      {...props}
    >
      {loading ? (
        <LoaderCircle className="size-[1.15em] animate-spin" aria-hidden />
      ) : (
        Icon && <Icon className="size-[1.15em]" aria-hidden />
      )}
      {children}
      {IconEnd && !loading && <IconEnd className="size-[1.1em]" aria-hidden />}
    </Component>
  );
}
