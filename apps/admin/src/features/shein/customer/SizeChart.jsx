import { useMemo, useState } from 'react';
import { Ruler } from 'lucide-react';
import { Modal, cn } from '@3allmoda/ui';

const CM_ONLY = /^[\d.,\s–-]+cm$/i;

/** SHEIN writes "44 cm": the customer reads "44 سم" (inches "بوصة"). */
const inArabic = (value) =>
  value
    .replace(/\s*\bcm\b/gi, ' سم')
    .replace(/\s*\binch(?:es)?\b/gi, ' بوصة')
    .trim();

/** The chart as a table: { names (columns), rows: [{ size, values }], inCm } — "44 cm" → "44" when all are centimetres. */
function chartOf(measurements) {
  const names = [...new Set(measurements.flatMap((row) => row.values.map((entry) => entry.name)))].slice(0, 10);
  const inCm = measurements.every((row) => row.values.every((entry) => CM_ONLY.test(entry.value)));
  const shown = (value) => (value == null ? '—' : inCm ? value.replace(/\s*cm$/i, '') : inArabic(value));
  return {
    names,
    inCm,
    rows: measurements.map((row) => ({ size: row.size, values: names.map((name) => shown(row.values.find((entry) => entry.name === name)?.value)) })),
  };
}

/**
 * The chosen size's measurements, right under the sizes — the customer doesn't have to open the chart.
 *   <SizeMeasurements measurements={product.measurements} size="M" />
 */
export function SizeMeasurements({ measurements, size }) {
  const row = measurements.find((entry) => entry.size === size);
  if (!row) return null;
  return (
    <ul className="flex flex-wrap gap-1.5" aria-label={`قياسات المقاس ${size}`}>
      {row.values.map((entry) => (
        <li key={entry.name} className="rounded-lg bg-cream-50 px-2 py-1 text-xs text-ink-soft ring-1 ring-line">
          {entry.name} <span className="font-bold text-ink tabular-nums">{inArabic(entry.value)}</span>
        </li>
      ))}
    </ul>
  );
}

/**
 * «جدول المقاسات»: SHEIN's chart of the product, the chosen size highlighted. On a phone the table scrolls sideways
 * with the sizes kept in view.
 *   <SizeChart measurements={product.measurements} selected="M" />
 */
export function SizeChart({ measurements, selected }) {
  const [open, setOpen] = useState(false);
  const chart = useMemo(() => chartOf(measurements), [measurements]);
  if (!chart.rows.length) return null;

  const cell = 'border-b border-line px-3 py-2.5 text-center whitespace-nowrap';
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex items-center gap-1 rounded-lg px-1.5 py-1 text-xs font-bold text-blush-700 transition hover:bg-blush-50"
      >
        <Ruler className="size-3.5" aria-hidden /> جدول المقاسات
      </button>

      <Modal
        open={open}
        onClose={() => setOpen(false)}
        icon={Ruler}
        title="جدول المقاسات"
        description={chart.inCm ? 'القياسات بالسنتيمتر، زي ما شي إن كاتباها.' : 'القياسات زي ما شي إن كاتباها.'}
        size="lg"
      >
        <div className="-mx-5 overflow-x-auto px-5 sm:-mx-6 sm:px-6">
          <table className="w-full border-separate border-spacing-0 text-sm">
            <thead>
              <tr className="text-xs text-ink-muted">
                <th scope="col" className={cn(cell, 'sticky start-0 bg-white font-bold')}>
                  المقاس
                </th>
                {chart.names.map((name) => (
                  <th key={name} scope="col" className={cn(cell, 'font-semibold')}>
                    {name}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {chart.rows.map((row) => {
                const chosen = row.size === selected;
                return (
                  <tr key={row.size} className={cn(chosen ? 'bg-blush-50 font-bold text-ink' : 'text-ink-soft')} aria-current={chosen || undefined}>
                    <th scope="row" dir="ltr" className={cn(cell, 'sticky start-0 font-extrabold text-ink', chosen ? 'bg-blush-50' : 'bg-white')}>
                      {row.size}
                    </th>
                    {row.values.map((value, index) => (
                      <td key={chart.names[index]} className={cn(cell, 'tabular-nums')}>
                        {value}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        {chart.names.length > 4 && <p className="mt-3 text-center text-xs font-semibold text-ink-muted sm:hidden">اسحب الجدول للجنب عشان تشوف باقي القياسات</p>}
      </Modal>
    </>
  );
}
