import { Check, UserRound, X } from 'lucide-react';
import { ORDER_FLOW, ORDER_STATUS, STATUS_META, formatDateTime } from '@3allmoda/shared';
import { cn } from '../utils/cn.js';
import { STATUS_ICONS } from './status.jsx';
import { Avatar } from './misc.jsx';
import { RemoteImage } from './media.jsx';

const lastEvent = (timeline, status) => timeline.findLast((entry) => entry.status === status) ?? null;

/**
 * Turns (status + history) into the steps to draw:
 *  done     — milestone reached (with its date and note)
 *  active   — what is happening right now (pulsing)
 *  upcoming — not reached yet
 *  failed   — payment rejected
 */
export function buildTimelineSteps(status, timeline = [], flow = ORDER_FLOW) {
  if (status === ORDER_STATUS.REJECTED) {
    return [
      { status: ORDER_STATUS.PENDING, state: 'done', event: timeline.find((e) => e.status === ORDER_STATUS.PENDING) ?? null },
      { status: ORDER_STATUS.REJECTED, state: 'failed', event: lastEvent(timeline, ORDER_STATUS.REJECTED) },
    ];
  }

  const current = flow.indexOf(status);
  return flow.map((step, i) => ({
    status: step,
    state: i <= current ? 'done' : i === current + 1 ? 'active' : 'upcoming',
    event: i <= current ? lastEvent(timeline, step) : null,
  }));
}

function StepDot({ state, status }) {
  const Icon = STATUS_ICONS[status];
  if (state === 'done') {
    return (
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-linear-to-br from-blush-500 to-blush-600 text-white shadow-md shadow-blush-600/25 ring-4 ring-white">
        <Check className="size-5" strokeWidth={2.75} aria-hidden />
      </span>
    );
  }
  if (state === 'failed') {
    return (
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-rose-600 text-white ring-4 ring-white">
        <X className="size-5" strokeWidth={2.75} aria-hidden />
      </span>
    );
  }
  if (state === 'active') {
    return (
      <span className="grid size-10 shrink-0 animate-pulse-ring place-items-center rounded-full border-2 border-blush-400 bg-blush-50 text-blush-600 ring-4 ring-white">
        <Icon className="size-[18px]" aria-hidden />
      </span>
    );
  }
  return (
    <span className="grid size-10 shrink-0 place-items-center rounded-full border-2 border-dashed border-line bg-cream-50 text-ink-muted/70 ring-4 ring-white">
      <Icon className="size-[18px]" aria-hidden />
    </span>
  );
}

/** The waybill (بوليصة الشحن) under the shipping step: proof the order is with the courier. */
function WaybillThumb({ waybill, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="group mt-3 flex w-full max-w-xs items-center gap-3 rounded-2xl bg-sky-50/70 p-2 text-start ring-1 ring-sky-200/70 transition hover:bg-sky-50"
      aria-label="عرض بوليصة الشحن"
    >
      <span className="size-14 shrink-0 overflow-hidden rounded-xl bg-white ring-1 ring-sky-200">
        <RemoteImage src={waybill.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
      </span>
      <span className="min-w-0">
        <span className="block text-sm font-bold text-sky-900">بوليصة الشحن</span>
        <span className="block text-xs text-sky-800/80">اضغط عشان تكبّرها</span>
      </span>
    </button>
  );
}

/**
 * Vertical order-tracking timeline, shared by the customer app and the dashboard.
 *   photos       — sorting photos, shown under the "sorted" step
 *   waybill      — the waybill photo, shown under the "shipping" step
 *   showActors   — dashboard only: who performed each step (and the team's wording of what is happening now)
 *   flow         — the steps to draw: the team's (ORDER_FLOW) or the customer's (CUSTOMER_FLOW, without the GSH step)
 */
export function OrderTimeline({
  status,
  timeline = [],
  photos = [],
  onPhotoClick,
  waybill = null,
  onWaybillClick,
  showActors = false,
  flow = ORDER_FLOW,
  className,
}) {
  const steps = buildTimelineSteps(status, timeline, flow);
  const currentMeta = STATUS_META[status];
  const nowText = (showActors && currentMeta?.teamNext) || currentMeta?.next;

  return (
    <ol className={cn('relative', className)}>
      {steps.map((step, index) => {
        const meta = STATUS_META[step.status];
        const isLast = index === steps.length - 1;
        const stepPhotos = step.status === ORDER_STATUS.SORTED && step.state === 'done' ? photos : [];
        const stepWaybill = step.status === ORDER_STATUS.SHIPPING && step.state === 'done' && waybill?.thumbUrl ? waybill : null;

        return (
          <li key={step.status} className="relative flex gap-4 pb-7 last:pb-0">
            {!isLast && (
              <span
                className={cn(
                  'absolute start-[19px] top-11 bottom-1 w-0.5 rounded-full',
                  step.state === 'done' && steps[index + 1].state === 'done'
                    ? 'bg-linear-to-b from-blush-400 to-gold-300'
                    : 'bg-[repeating-linear-gradient(to_bottom,var(--color-line)_0_6px,transparent_6px_11px)]',
                )}
                aria-hidden
              />
            )}

            <StepDot state={step.state} status={step.status} />

            <div className="min-w-0 flex-1 pt-1.5">
              <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-0.5">
                <h3
                  className={cn(
                    'text-[15px] font-bold',
                    step.state === 'upcoming' && 'font-semibold text-ink-muted',
                    step.state === 'active' && 'text-blush-700',
                    step.state === 'failed' && 'text-rose-700',
                  )}
                >
                  {step.state === 'failed' ? 'تم رفض الدفع' : meta.step}
                </h3>
                {step.event?.at && <time className="text-xs text-ink-muted">{formatDateTime(step.event.at)}</time>}
              </div>

              {step.state === 'active' && <p className="mt-1 text-sm text-ink-soft">{nowText}…</p>}

              {step.event?.note && (
                <p
                  className={cn(
                    'mt-2 rounded-xl px-3 py-2 text-sm leading-relaxed whitespace-pre-line wrap-anywhere',
                    step.state === 'failed' ? 'bg-rose-50 text-rose-800' : 'bg-cream-100 text-ink-soft',
                  )}
                >
                  {step.event.note}
                </p>
              )}

              {showActors && step.event && (
                <p className="mt-2 inline-flex max-w-full items-center gap-1.5 rounded-full bg-cream-100 py-0.5 ps-0.5 pe-2.5 text-xs font-semibold text-ink-soft ring-1 ring-line">
                  {step.event.by?.name ? (
                    <>
                      <Avatar name={step.event.by.name} className="size-5 text-[9px] ring-0" />
                      <span className="truncate">بواسطة {step.event.by.name}</span>
                    </>
                  ) : (
                    <>
                      <span className="grid size-5 place-items-center rounded-full bg-white text-ink-muted ring-1 ring-line">
                        <UserRound className="size-3" aria-hidden />
                      </span>
                      بواسطة العميل
                    </>
                  )}
                </p>
              )}

              {stepWaybill && <WaybillThumb waybill={stepWaybill} onClick={() => onWaybillClick?.()} />}

              {stepPhotos.length > 0 && (
                <div className="mt-3 grid grid-cols-4 gap-2 sm:grid-cols-5">
                  {stepPhotos.slice(0, 8).map((photo, i) => (
                    <button
                      key={photo.thumbUrl ?? i}
                      type="button"
                      onClick={() => onPhotoClick?.(i)}
                      className="group relative aspect-square overflow-hidden rounded-xl bg-cream-200 ring-1 ring-line"
                      aria-label={`عرض الصورة ${i + 1}`}
                    >
                      <RemoteImage src={photo.thumbUrl} className="size-full" imgClassName="transition duration-300 group-hover:scale-105" />
                      {i === 7 && stepPhotos.length > 8 && (
                        <span className="absolute inset-0 grid place-items-center bg-ink/55 text-sm font-bold text-white">
                          +{stepPhotos.length - 8}
                        </span>
                      )}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
