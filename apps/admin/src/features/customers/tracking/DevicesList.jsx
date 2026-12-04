import { Clock3, LogIn, MapPin, MonitorSmartphone } from 'lucide-react';
import { DEVICE_KIND_LABELS, deviceName, deviceSoftware, formatDate, formatDateTime } from '@3allmoda/shared';
import { Skeleton, cn, useNow } from '@3allmoda/ui';
import { QUIET, useGetCustomerInsightsQuery } from '../customersApi';
import { Country } from './Country';
import { DEVICE_ICONS, isOnline, seenAgo } from './display';
import { OnlineDot } from './Presence';

function Fact({ icon: Icon, label, children }) {
  return (
    <div className="flex min-w-0 items-center gap-1.5">
      <Icon className="size-3.5 shrink-0 text-ink-muted" aria-hidden />
      <span className="sr-only">{label}: </span>
      <span className="truncate">{children}</span>
    </div>
  );
}

/**
 * «أجهزته» (opened on the customer's page) — every phone / computer the customer is signed in on, the one open now first.
 * Device names never get cut: in a narrow column they wrap (an English name cut inside Arabic text loses its brand).
 */
export function DevicesList({ customerId }) {
  const { data, isLoading } = useGetCustomerInsightsQuery(customerId, QUIET);
  const now = useNow();
  const devices = data?.devices;

  if (isLoading) return <Skeleton className="m-5 h-24 sm:m-6" />;
  if (!devices?.length) return <p className="px-5 py-8 text-center text-sm text-ink-muted">مش مسجّل دخول من أي جهاز دلوقتي.</p>;

  return (
    // two columns once the section is wide enough; each device lays out its facts by its own width
    <div className="@container p-4 sm:p-5">
      <ul className="grid grid-cols-1 gap-2.5 @3xl:grid-cols-2">
        {devices.map((item) => {
          const online = item.online && isOnline(item.onlineUntil, now);
          const Icon = DEVICE_ICONS[item.device?.type] ?? MonitorSmartphone;
          const software = deviceSoftware(item.device);
          return (
            <li key={item.id} className={cn('@container rounded-2xl border p-3.5', online ? 'border-emerald-200 bg-emerald-50/50' : 'border-line/80 bg-white')}>
              <div className="flex items-start gap-3">
                <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-cream-100 text-ink-soft" aria-hidden>
                  <Icon className="size-5" />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="leading-snug font-bold text-ink">
                    <bdi>{deviceName(item.device) ?? DEVICE_KIND_LABELS.other}</bdi>
                  </p>
                  {software && (
                    <p className="mt-0.5 text-xs text-ink-soft">
                      <bdi>{software}</bdi>
                    </p>
                  )}
                  {online && (
                    <span className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-white px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
                      <OnlineDot className="size-2" />
                      فاتح دلوقتي
                    </span>
                  )}
                </div>
              </div>
              <div className="mt-3 grid grid-cols-1 gap-1.5 text-xs text-ink-soft @md:grid-cols-2">
                <Fact icon={MapPin} label="البلد">
                  <Country code={item.country} unknown="البلد مش معروف" />
                </Fact>
                {!online && item.lastActiveAt && (
                  <Fact icon={Clock3} label="آخر نشاط">
                    <time dateTime={item.lastActiveAt} title={formatDateTime(item.lastActiveAt)}>
                      آخر نشاط {seenAgo(item.lastActiveAt, now)}
                    </time>
                  </Fact>
                )}
                <Fact icon={LogIn} label="سجّل دخول">
                  سجّل دخول {formatDate(item.signedInAt)}
                </Fact>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
