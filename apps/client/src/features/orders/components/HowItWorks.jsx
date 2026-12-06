import { CUSTOMER_FLOW, STATUS_META } from '@3allmoda/shared';
import { STATUS_ICONS } from '@3allmoda/ui';

/** The journey of an order, explained to first-time customers. */
export function HowItWorks() {
  return (
    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
      {CUSTOMER_FLOW.map((status, index) => {
        const Icon = STATUS_ICONS[status];
        return (
          <li key={status} className="rounded-2xl border border-line/80 bg-white/70 p-4 text-center">
            <span className="mx-auto grid size-11 place-items-center rounded-2xl bg-blush-50 text-blush-600 ring-1 ring-blush-100">
              <Icon className="size-5" aria-hidden />
            </span>
            <p className="mt-2.5 text-xs font-semibold text-gold-700">الخطوة {index + 1}</p>
            <p className="mt-0.5 text-sm font-bold">{STATUS_META[status].step}</p>
          </li>
        );
      })}
    </ol>
  );
}
