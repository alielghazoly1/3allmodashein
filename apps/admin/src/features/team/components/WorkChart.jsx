import { useMemo } from 'react';
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDate, formatHour, formatNumber, formatShortDate, lastCairoDays } from '@3allmoda/shared';
import { CHART } from '../../../config';

const HOURS = Array.from({ length: 24 }, (_, hour) => hour);

/**
 * The server sends only the hours/days with work → every hour of today (0–23) or every day of the range,
 * with 0 where nothing was done (gaps are information: "didn't work between 1 and 3").
 */
function fillSeries(series = [], days) {
  const counts = new Map(series.map((row) => [String(row.key), row.count]));
  if (days === 1) return HOURS.map((hour) => ({ key: hour, label: formatHour(hour), count: counts.get(String(hour)) ?? 0 }));
  return lastCairoDays(days).map((day) => ({ key: day, label: formatShortDate(`${day}T12:00:00Z`), count: counts.get(day) ?? 0 }));
}

/** Tooltip: the value leads, the period follows. */
function WorkTooltip({ active, payload, hourly }) {
  if (!active || !payload?.length) return null;
  const point = payload[0].payload;
  return (
    <div dir="rtl" className="min-w-36 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm shadow-soft">
      <p className="text-xs text-ink-muted">
        {hourly ? `من ${formatHour(point.key)} لـ ${formatHour((point.key + 1) % 24)}` : formatDate(`${point.key}T12:00:00Z`)}
      </p>
      <p className="mt-1.5 flex items-center gap-2">
        <span className="size-2.5 rounded-[3px]" style={{ backgroundColor: CHART.series }} aria-hidden />
        <b className="text-ink">{formatNumber(point.count)}</b>
        <span className="text-ink-muted">عملية</span>
      </p>
    </div>
  );
}

/**
 * A team member's actions per hour (today) or per day (7 / 30 days).
 *   <WorkChart series={stats.series} days={1} />
 * One series → no legend box (the card title names it); a hidden table gives screen readers the same numbers.
 */
export function WorkChart({ series, days }) {
  const hourly = days === 1;
  const data = useMemo(() => fillSeries(series, days), [series, days]);
  return (
    <figure>
      <div dir="ltr" className="h-56 w-full" aria-hidden>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 8, right: 4, bottom: 0, left: 0 }} barCategoryGap={2}>
            <CartesianGrid vertical={false} stroke={CHART.grid} strokeWidth={1} />
            <XAxis
              dataKey="label"
              tick={{ fill: CHART.axisText, fontSize: 11 }}
              axisLine={{ stroke: CHART.grid }}
              tickLine={false}
              interval={hourly ? 2 : 'preserveStartEnd'}
              minTickGap={hourly ? 4 : 20}
              tickMargin={8}
            />
            <YAxis tick={{ fill: CHART.axisText, fontSize: 11 }} axisLine={false} tickLine={false} width={36} allowDecimals={false} />
            {/* the whole column band is the hover target — much bigger than a thin bar */}
            <Tooltip cursor={{ fill: CHART.track }} content={<WorkTooltip hourly={hourly} />} />
            <Bar
              dataKey="count"
              fill={CHART.series}
              activeBar={{ fill: CHART.seriesHover }}
              radius={[4, 4, 0, 0]}
              maxBarSize={24}
              minPointSize={0}
              isAnimationActive={false}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
      <table className="sr-only">
        <caption>عدد العمليات {hourly ? 'في كل ساعة النهارده' : 'في كل يوم'}</caption>
        <thead>
          <tr>
            <th scope="col">{hourly ? 'الساعة' : 'اليوم'}</th>
            <th scope="col">العمليات</th>
          </tr>
        </thead>
        <tbody>
          {data
            .filter((point) => point.count > 0)
            .map((point) => (
              <tr key={point.key}>
                <td>{hourly ? formatHour(point.key) : formatDate(`${point.key}T12:00:00Z`)}</td>
                <td>{point.count}</td>
              </tr>
            ))}
        </tbody>
      </table>
    </figure>
  );
}
