import { Clock3, LogIn, MapPin, MonitorSmartphone, Smartphone } from 'lucide-react';
import { DEVICE_KIND_LABELS, deviceName, deviceSoftware, formatDate, formatDateTime, formatPlace } from '@3allmoda/shared';
import { Card, CardBody, CardHeader, Skeleton, cn, useNow } from '@3allmoda/ui';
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
 * «أجهزته» — every phone / computer the customer is signed in on, the one open right now first.
 * Device names never get cut: in a narrow column they wrap (an English name cut inside Arabic text loses its brand).
 */
export function DevicesCard({ devices, isLoading }) {
  const now = useNow();

  return (
    <Card className="@container">
      <CardHeader icon={Smartphone} title="أجهزته" description="الموبايلات والأجهزة اللي مسجّل منها. المكان تقريبي (من شبكة النت)." />
      <CardBody className="pt-4">
        {isLoading ? (
          <Skeleton className="h-24" />
        ) : !devices?.length ? (
          <p className="py-6 text-center text-sm text-ink-muted">مش مسجّل دخول من أي جهاز دلوقتي.</p>
        ) : (
          <ul className="space-y-2.5">
            {devices.map((item) => {
              const online = item.online && isOnline(item.onlineUntil, now);
              const Icon = DEVICE_ICONS[item.device?.type] ?? MonitorSmartphone;
              const software = deviceSoftware(item.device);
              const place = formatPlace(item.place ?? {});
              return (
                <li key={item.id} className={cn('rounded-2xl border p-3.5', online ? 'border-emerald-200 bg-emerald-50/50' : 'border-line/80 bg-white')}>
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
                    <Fact icon={MapPin} label="المكان">
                      {place ?? 'المكان مش معروف'}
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
        )}
      </CardBody>
    </Card>
  );
}
