import { cn } from '../utils/cn.js';

export function Card({ as: Tag = 'section', className, children, ...props }) {
  return (
    <Tag className={cn('rounded-3xl border border-line/80 bg-white shadow-soft', className)} {...props}>
      {children}
    </Tag>
  );
}

/** Card title row. Pass `step` for numbered form sections or `icon` for a soft icon tile. */
export function CardHeader({ title, description, icon: Icon, step, action, className }) {
  return (
    <div className={cn('flex items-start justify-between gap-3 px-5 pt-5 sm:px-6 sm:pt-6', className)}>
      <div className="flex min-w-0 items-start gap-3">
        {step != null ? (
          <span className="grid size-8 shrink-0 place-items-center rounded-full bg-ink text-sm font-bold text-cream-50">{step}</span>
        ) : (
          Icon && (
            <span className="grid size-10 shrink-0 place-items-center rounded-2xl bg-blush-50 text-blush-600 ring-1 ring-blush-100">
              <Icon className="size-5" aria-hidden />
            </span>
          )
        )}
        <div className="min-w-0">
          <h2 className="text-base font-bold text-ink sm:text-lg">{title}</h2>
          {description && <p className="mt-0.5 text-sm leading-relaxed text-ink-soft">{description}</p>}
        </div>
      </div>
      {action && <div className="shrink-0">{action}</div>}
    </div>
  );
}

export function CardBody({ className, ...props }) {
  return <div className={cn('p-5 sm:p-6', className)} {...props} />;
}
