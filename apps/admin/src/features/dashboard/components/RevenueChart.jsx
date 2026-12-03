import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { formatDate, formatMoney, formatNumberCompact, formatShortDate } from '@3allmoda/shared';
import { CHART } from '../../../config';

/** Tooltip: the value leads, the label follows; a short line-key marks the series. */
function ChartTooltip({ active, payload }) {
  if (!active || !payload?.length) return null;
  const day = payload[0].payload;
  return (
    <div dir="rtl" className="min-w-44 rounded-xl border border-line bg-white px-3.5 py-2.5 text-sm shadow-soft">
      <p className="text-xs text-ink-muted">{formatDate(day.date)}</p>
      <p className="mt-1.5 flex items-center gap-2">
        <span className="h-0.5 w-3.5 rounded-full" style={{ backgroundColor: CHART.series }} aria-hidden />
        <b className="text-ink">{formatMoney(day.received)}</b>
        <span className="text-ink-muted">محصّل</span>
      </p>
      <p className="mt-1 text-xs text-ink-soft">
        {day.orders} طلب مؤكد · ربح {formatMoney(day.profit)}
      </p>
    </div>
  );
}

/** Money received per day — one series, so no legend box (the card title names it). */
export function RevenueChart({ data }) {
  return (
    <div dir="ltr" className="h-72 w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={data} margin={{ top: 8, right: 8, bottom: 0, left: 0 }}>
          <CartesianGrid vertical={false} stroke={CHART.grid} strokeWidth={1} />
          <XAxis
            dataKey="date"
            tickFormatter={formatShortDate}
            tick={{ fill: CHART.axisText, fontSize: 12 }}
            axisLine={{ stroke: CHART.grid }}
            tickLine={false}
            minTickGap={28}
            tickMargin={8}
          />
          <YAxis
            tickFormatter={formatNumberCompact}
            tick={{ fill: CHART.axisText, fontSize: 12 }}
            axisLine={false}
            tickLine={false}
            width={52}
            allowDecimals={false}
          />
          <Tooltip cursor={{ stroke: CHART.crosshair, strokeWidth: 1 }} content={<ChartTooltip />} />
          <Area
            type="linear"
            dataKey="received"
            stroke={CHART.series}
            strokeWidth={2}
            strokeLinejoin="round"
            strokeLinecap="round"
            fill={CHART.series}
            fillOpacity={0.1}
            dot={false}
            activeDot={{ r: 5, fill: CHART.series, stroke: '#ffffff', strokeWidth: 2 }}
            isAnimationActive={false}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

/** The same numbers as a table (accessible alternative to the chart). */
export function RevenueTable({ data }) {
  const rows = data.filter((day) => day.orders > 0).reverse();
  if (rows.length === 0) return <p className="py-10 text-center text-sm text-ink-muted">مفيش مدفوعات مؤكدة في الفترة دي.</p>;
  return (
    <div className="max-h-72 overflow-auto rounded-2xl ring-1 ring-line">
      <table className="w-full text-sm">
        <thead className="sticky top-0 bg-cream-100 text-xs text-ink-muted">
          <tr>
            <th className="px-4 py-2.5 text-start font-semibold">اليوم</th>
            <th className="px-4 py-2.5 text-start font-semibold">الطلبات</th>
            <th className="px-4 py-2.5 text-start font-semibold">المحصّل</th>
            <th className="px-4 py-2.5 text-start font-semibold">التكلفة</th>
            <th className="px-4 py-2.5 text-start font-semibold">الربح</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-line tabular-nums">
          {rows.map((day) => (
            <tr key={day.date}>
              <td className="px-4 py-2.5">{formatDate(day.date)}</td>
              <td className="px-4 py-2.5">{day.orders}</td>
              <td className="px-4 py-2.5 font-semibold">{formatMoney(day.received)}</td>
              <td className="px-4 py-2.5">{formatMoney(day.cost)}</td>
              <td className="px-4 py-2.5">{formatMoney(day.profit)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
