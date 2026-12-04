import { useState } from 'react';
import { Activity, MousePointerClick } from 'lucide-react';
import { VISITS, formatCount, formatHour, formatNumber, formatTimeSpent } from '@3allmoda/shared';
import { Card, CardBody, CardHeader, EmptyState, Skeleton, cn } from '@3allmoda/ui';
import { CountChart } from '../../../components/CountChart';
import { ChannelIcon } from './ChannelIcon';
import { sourceName } from './display';

const VIEWS = [
  { value: 'days', label: 'كل يوم' },
  { value: 'hours', label: 'ساعات اليوم' },
];
const VISIT_UNIT = ['زيارة', 'زيارات'];

function Kpi({ label, value, hint }) {
  return (
    <div className="rounded-2xl border border-line/80 bg-cream-50 p-3.5">
      <dt className="text-xs font-semibold text-ink-muted">{label}</dt>
      <dd className="mt-1.5 text-xl leading-tight font-bold text-ink">{value}</dd>
      {hint && <dd className="mt-1 text-xs text-balance text-ink-muted">{hint}</dd>}
    </div>
  );
}

/** Two-button switch between the two charts (same data, two angles). */
function ViewSwitch({ value, onChange }) {
  return (
    <div className="inline-flex rounded-xl bg-cream-200/70 p-1" role="tablist" aria-label="طريقة العرض">
      {VIEWS.map((view) => (
        <button
          key={view.value}
          type="button"
          role="tab"
          aria-selected={value === view.value}
          onClick={() => onChange(view.value)}
          className={cn(
            'rounded-lg px-3 py-1.5 text-xs font-bold transition',
            value === view.value ? 'bg-white text-ink shadow-sm' : 'text-ink-soft hover:text-ink',
          )}
        >
          {view.label}
        </button>
      ))}
    </div>
  );
}

/** Where the visits came from — ranked bars, one hue (the icon and name say which app). */
function ChannelsBreakdown({ channels }) {
  const max = channels[0]?.count ?? 0;
  return (
    <ul className="space-y-2.5">
      {channels.map((row) => (
        <li key={row.channel} className="flex items-center gap-3">
          <ChannelIcon channel={row.channel} size="md" />
          <span className="min-w-0 flex-1">
            <span className="flex items-baseline justify-between gap-2 text-sm">
              <span className="truncate font-semibold text-ink">
                <bdi>{sourceName({ channel: row.channel })}</bdi>
              </span>
              <b className="shrink-0 text-ink tabular-nums">{formatNumber(row.count)}</b>
            </span>
            {/* meter: the unfilled track is a lighter step of the same ramp */}
            <span className="mt-1.5 block h-1.5 rounded-full bg-blush-50" aria-hidden>
              <span className="block h-full rounded-full bg-blush-600" style={{ width: `${(row.count / max) * 100}%` }} />
            </span>
          </span>
        </li>
      ))}
    </ul>
  );
}

/** «نشاطه على الموقع»: how often, how long, at what time of day and from where the customer opens the site. */
export function SiteActivityCard({ insights, isLoading, isFetching }) {
  const [view, setView] = useState('days');

  if (isLoading || !insights) {
    return (
      <Card>
        <CardHeader icon={Activity} title="نشاطه على الموقع" />
        <CardBody className="space-y-3">
          <Skeleton className="h-20" />
          <Skeleton className="h-56" />
        </CardBody>
      </Card>
    );
  }

  const { stats, daily, hours, channels } = insights;
  const months = Math.round(stats.historyDays / 30);

  return (
    <Card className={cn('@container transition-opacity', isFetching && 'opacity-70')}>
      <CardHeader
        icon={Activity}
        title="نشاطه على الموقع"
        description={`بيفتح الموقع قد إيه، بيقعد قد إيه، وبيدخل إمتى. الزيارات بتتحفظ آخر ${months} شهور.`}
      />
      <CardBody>
        <dl className="grid grid-cols-2 gap-2.5 @xl:grid-cols-4">
          <Kpi label="عدد الزيارات" value={formatNumber(stats.visits)} hint={`آخر 30 يوم: ${formatNumber(stats.last30Days)}`} />
          <Kpi label="آخر 7 أيام" value={formatCount(stats.last7Days, VISITS)} />
          <Kpi
            label="متوسط الزيارة"
            value={stats.visits ? formatTimeSpent(stats.avgVisitSec) : '—'}
            hint={stats.totalActiveSec ? `الإجمالي: ${formatTimeSpent(stats.totalActiveSec)}` : undefined}
          />
          <Kpi
            label="بيدخل غالباً الساعة"
            value={stats.peakHour != null ? formatHour(stats.peakHour) : '—'}
            hint={stats.peakHour != null ? 'أنسب وقت تكلّمه فيه' : 'محتاجين زيارات أكتر'}
          />
        </dl>

        {stats.visits === 0 && !daily.length ? (
          <EmptyState icon={MousePointerClick} title="لسه مفيش زيارات" description="أول ما يفتح الموقع وهو مسجّل دخول، هتظهر زياراته هنا." className="mt-4" />
        ) : (
          <>
            <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
              <h3 className="text-sm font-bold text-ink">{view === 'days' ? 'الزيارات في كل يوم — آخر 30 يوم' : 'بيفتح الموقع الساعة كام (بتوقيت القاهرة)'}</h3>
              <ViewSwitch value={view} onChange={setView} />
            </div>
            {view === 'days' ? (
              <CountChart series={daily} days={30} unit={VISIT_UNIT} caption="عدد الزيارات في كل يوم — آخر 30 يوم" className="mt-3" />
            ) : (
              <CountChart series={hours} hourly unit={VISIT_UNIT} caption="عدد الزيارات في كل ساعة من اليوم" className="mt-3" />
            )}

            {channels.length > 0 && (
              <div className="mt-6 border-t border-line pt-5">
                <h3 className="mb-3 text-sm font-bold text-ink">زياراته جاية منين</h3>
                <ChannelsBreakdown channels={channels} />
              </div>
            )}
          </>
        )}
      </CardBody>
    </Card>
  );
}
